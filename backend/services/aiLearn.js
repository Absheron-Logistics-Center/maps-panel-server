// aiLearn.js
// ALM-AI's own memory: it studies the team's diagrams in the background and
// keeps what it learns in data/ai/ (same store as everything else → MongoDB +
// the server's data/ folder, so every PC and every model uses the same
// knowledge).
//
//   data/ai/knowledge.json   conventions learned from ALL diagrams (shapes,
//                            styles, numbering, lanes, arrow labels…) + an
//                            index of every diagram
//   data/ai/examples.json    every diagram converted to the exact spec format
//                            the assistant writes (used as worked examples)
//   data/ai/lessons.json     rules the admin taught it in chat ("page
//                            connector is not a step", …) — editable
//   data/ai/learn-log.json   what it did and when
//
// On the own server it runs 24/7 (startBackgroundLearning: shortly after
// start, then every few hours, and again whenever diagrams changed). On
// Vercel there is no background process — it learns on demand instead.

import crypto from 'crypto';
import { getFile, putFile, listJson } from './store.js';
import { dataDir, homePath, diagramPath } from './paths.js';
import { homeWithoutHidden } from './devOnly.js';

const base = () => `${dataDir()}/ai`;
const P = {
  knowledge: () => `${base()}/knowledge.json`,
  examples: () => `${base()}/examples.json`,
  lessons: () => `${base()}/lessons.json`,
  log: () => `${base()}/learn-log.json`
};

async function readJson(p, fallback) {
  try { const f = await getFile(p); return f?.content ?? fallback; } catch { return fallback; }
}

/* ------------------------------------------------------------------ */
/* log                                                                 */
/* ------------------------------------------------------------------ */
let logChain = Promise.resolve();
export function learnLog(type, message, extra = {}) {
  logChain = logChain.catch(() => {}).then(async () => {
    const cur = await readJson(P.log(), []);
    const list = Array.isArray(cur) ? cur : [];
    list.unshift({ at: Date.now(), type, message: String(message).slice(0, 400), ...extra });
    await putFile(P.log(), list.slice(0, 300));
  }).catch(e => console.warn('[ai-learn] log failed:', e.message));
  return logChain;
}

/* ------------------------------------------------------------------ */
/* diagram → spec (the format the assistant itself writes)             */
/* ------------------------------------------------------------------ */
function clusters(values, gap) {
  const s = [...new Set(values)].sort((a, b) => a - b);
  const out = [];
  for (const v of s) {
    if (!out.length || v - out[out.length - 1][out[out.length - 1].length - 1] > gap) out.push([v]);
    else out[out.length - 1].push(v);
  }
  return out;
}

export function diagramToSpec(d) {
  const lanes = Array.isArray(d?.lanes) ? d.lanes : [];
  const nodes = Array.isArray(d?.nodes) ? d.nodes : [];
  const edges = Array.isArray(d?.edges) ? d.edges : [];
  const laneNo = new Map(lanes.map((l, i) => [l.id, i + 1]));
  const colGroups = clusters(nodes.map(n => Math.round(n.x || 0)), 120);
  const colOf = x => Math.max(0, colGroups.findIndex(g => x >= g[0] - 1 && x <= g[g.length - 1] + 1));
  const specNodes = nodes
    .filter(n => laneNo.has(n.laneId))
    .map(n => {
      const inLane = nodes.filter(m => m.laneId === n.laneId);
      const rowGroups = clusters(inLane.map(m => Math.round(m.y || 0)), 50);
      const row = Math.max(0, rowGroups.findIndex(g => g.includes(Math.round(n.y || 0))));
      let shape = n.type, style = n.style;
      if (shape === 'stroke') { shape = 'rect'; style = style || 'stroke'; }
      if (shape === 'dashed') { shape = 'rect'; style = style || 'dashed'; }
      return {
        id: String(n.id),
        lane: laneNo.get(n.laneId),
        col: colOf(Math.round(n.x || 0)),
        row,
        shape: shape || 'rect',
        style: style || 'solid',
        text: String(n.text || '').replace(/\s*\n\s*/g, ' ').trim()
      };
    })
    .sort((a, b) => a.lane - b.lane || a.row - b.row || a.col - b.col);
  return {
    title: d?.title || '',
    lanes: lanes.map(l => ({ label: String(l.label || '').replace(/\s*\n\s*/g, ' ').trim() })),
    nodes: specNodes,
    edges: edges.map(e => ({
      from: String(e.from), to: String(e.to), s: e.s || 'right', e: e.e || 'left',
      ...(e.dashed ? { dashed: true } : {}), ...(e.label ? { label: String(e.label) } : {})
    }))
  };
}

/* ------------------------------------------------------------------ */
/* learning                                                            */
/* ------------------------------------------------------------------ */
const words = t => String(t || '').toLocaleLowerCase('az').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length >= 4);
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const topN = (map, n) => Object.entries(map).sort((x, y) => y[1] - x[1]).slice(0, n);

let learning = null;
let lastSignature = null;

/** Study every diagram. Returns the new knowledge object. */
export function learnAll({ reason = 'manual' } = {}) {
  if (learning) return learning;
  learning = (async () => {
    const t0 = Date.now();
    const home = homeWithoutHidden(await readJson(homePath('diagrams'), { groups: [], processes: [] }));
    const groups = new Map((home.groups || []).map(g => [String(g.id), g.name]));
    const meta = new Map();
    (home.processes || []).forEach(p => meta.set(String(p.id), { ...p, archived: false, group: groups.get(String(p.groupId)) || '' }));
    // only the diagrams in use: an archived or deleted diagram does not exist for Gemini (its file
    // stays on disk for the Arxiv page, but it is never read, learned, copied or offered)
    const ids = new Set(meta.keys());

    const stats = { diagrams: 0, nodes: 0, edges: 0 };
    const shape = {}, styleByShape = {}, laneNames = {}, edgeLabels = {}, idKinds = {};
    let dashedToStroke = 0, dashedTotal = 0, subIdStroke = 0, subIdTotal = 0, startPill = 0, firstNodes = 0;
    let numberInText = 0, sideRight = 0, sideBottom = 0, sides = 0;
    const examples = {};
    const index = [];

    for (const id of ids) {
      const d = await readJson(diagramPath(id), null);
      if (!d || !Array.isArray(d.nodes) || !d.nodes.length) continue;
      const m = meta.get(String(id)) || {};
      const aiMade = (d.edges || []).some(e => e.viaFor);
      stats.diagrams++;
      stats.nodes += d.nodes.length;
      stats.edges += (d.edges || []).length;
      const byId = new Map(d.nodes.map(n => [String(n.id), n]));
      for (const n of d.nodes) {
        let sh = n.type, st = n.style;
        if (sh === 'stroke') { sh = 'rect'; st = st || 'stroke'; }
        st = st || 'solid';
        shape[sh] = (shape[sh] || 0) + 1;
        styleByShape[`${sh}/${st}`] = (styleByShape[`${sh}/${st}`] || 0) + 1;
        const sid = String(n.id);
        const kind = /^\d+$/.test(sid) ? 'N' : /^\d+(\.\d+)+$/.test(sid) ? 'N.N' : /^[A-Z](\.\d+)+$/i.test(sid) ? 'A.N' : 'başqa';
        idKinds[kind] = (idKinds[kind] || 0) + 1;
        if (kind === 'N.N' || kind === 'A.N') { subIdTotal++; if (st !== 'solid') subIdStroke++; }
        if (new RegExp(`^${sid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[.)]?\\s`).test(String(n.text || ''))) numberInText++;
      }
      const first = d.nodes.find(n => String(n.id) === '1');
      if (first) { firstNodes++; if (first.type === 'pill') startPill++; }
      for (const l of d.lanes || []) {
        const k = String(l.label || '').replace(/\s+/g, ' ').trim();
        if (k) laneNames[k] = (laneNames[k] || 0) + 1;
      }
      for (const e of d.edges || []) {
        if (e.label) edgeLabels[String(e.label).trim()] = (edgeLabels[String(e.label).trim()] || 0) + 1;
        if (e.dashed) {
          dashedTotal++;
          const t = byId.get(String(e.to));
          if (t && (t.style === 'stroke' || t.style === 'dashed' || t.type === 'stroke' || t.type === 'subprocess')) dashedToStroke++;
        }
        sides++;
        if ((e.s || 'right') === 'right') sideRight++;
        if (e.s === 'bottom') sideBottom++;
      }
      if (!aiMade && d.nodes.length >= 3) {
        const spec = diagramToSpec(d);
        examples[String(id)] = spec;
      }
      index.push({
        id: /^\d+$/.test(String(id)) ? Number(id) : id,
        title: d.title || m.title || '',
        group: m.group || '',
        archived: !!m.archived,
        aiMade,
        lanes: (d.lanes || []).map(l => String(l.label || '').replace(/\s+/g, ' ').trim()),
        nodes: d.nodes.length,
        edges: (d.edges || []).length,
        keywords: [...new Set(words(`${d.title} ${(d.lanes || []).map(l => l.label).join(' ')} ${d.nodes.map(n => n.text).join(' ')}`))].slice(0, 80)
      });
    }

    const rules = [
      `Komandanın ${stats.diagrams} diaqramından öyrənilib (${stats.nodes} addım, ${stats.edges} ox).`,
      `Addım nömrəsi node id-dir; mətnin əvvəlində nömrə ${pct(numberInText, stats.nodes)}% hallarda yazılır — YAZMA.`,
      `Nömrə növləri: ${topN(idKinds, 4).map(([k, v]) => `${k} ${pct(v, stats.nodes)}%`).join(', ')} (N.N = alt addım "5.1", A.N = qol "A.1").`,
      `Alt addımlar (5.1, A.1…) ${pct(subIdStroke, subIdTotal)}% hallarda ağ fonlu (stroke/dashed) olur.`,
      `Kəsik oxların ${pct(dashedToStroke, dashedTotal)}%-i ağ fonlu alt addıma gedir.`,
      `1-ci addım ${pct(startPill, firstNodes)}% hallarda pill (başlanğıc) formasındadır.`,
      `Oxların ${pct(sideRight, sides)}%-i sağdan, ${pct(sideBottom, sides)}%-i aşağıdan çıxır (axın soldan sağa, sonra aşağı).`,
      `Ən çox işlənən formalar: ${topN(shape, 6).map(([k, v]) => `${k} ${pct(v, stats.nodes)}%`).join(', ')}.`,
      `Forma/stil cütləri: ${topN(styleByShape, 6).map(([k, v]) => `${k} ${v}`).join(', ')}.`,
      `Tez-tez ox etiketləri: ${topN(edgeLabels, 10).map(([k]) => `"${k}"`).join(', ') || '—'}.`,
      `Tez-tez panel adları: ${topN(laneNames, 14).map(([k]) => k).join(' · ')}.`
    ];

    const knowledge = {
      learnedAt: Date.now(),
      reason,
      tookMs: Date.now() - t0,
      stats,
      rules,
      shape, styleByShape, idKinds,
      laneNames: topN(laneNames, 60).map(([name, count]) => ({ name, count })),
      edgeLabels: topN(edgeLabels, 40).map(([label, count]) => ({ label, count })),
      index
    };
    await putFile(P.knowledge(), knowledge);
    await putFile(P.examples(), examples);
    lastSignature = await signature().catch(() => null);
    await learnLog('scan', `${stats.diagrams} diaqram öyrənildi (${Object.keys(examples).length} nümunə), ${knowledge.tookMs} ms`, { reason });
    return knowledge;
  })().finally(() => { learning = null; });
  return learning;
}

// cheap "did anything change" check: the diagram list + its size
async function signature() {
  const home = homeWithoutHidden(await readJson(homePath('diagrams'), { processes: [] }));
  const paths = await listJson(`${dataDir()}/diagrams/items/`).catch(() => []);
  return `${(home.processes || []).map(p => `${p.id}:${p.title}`).join('|').length}:${paths.length}:${(home.processes || []).length}`;
}

export async function getKnowledge() {
  const k = await readJson(P.knowledge(), null);
  if (k) return k;
  // never learned yet (e.g. fresh Vercel deploy) → learn now
  try { return await learnAll({ reason: 'first-use' }); } catch { return null; }
}

/** Ids of the diagrams in use (on the İş Axışları list). Archived / deleted ones are not there. */
export async function liveDiagramIds() {
  const home = homeWithoutHidden(await readJson(homePath('diagrams'), { processes: [] }));
  return new Set((home.processes || []).map(p => String(p.id)));
}

/** The diagrams most similar to what the admin is working on → worked examples. */
export async function findExamples(queryText, { limit = 2, exclude = [] } = {}) {
  const k = await getKnowledge();
  if (!k?.index?.length) return [];
  const q = new Set(words(queryText));
  if (!q.size) return [];
  const ex = await readJson(P.examples(), {});
  const skip = new Set(exclude.map(String));
  const live = await liveDiagramIds();
  return k.index
    .filter(d => !d.aiMade && ex[String(d.id)] && !skip.has(String(d.id)) && live.has(String(d.id)))
    .map(d => {
      const kw = new Set(d.keywords || []);
      let hit = 0;
      q.forEach(w => { if (kw.has(w)) hit++; });
      return { d, score: hit / Math.sqrt(q.size * Math.max(1, kw.size)) };
    })
    .filter(x => x.score > 0.12)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(x => ({ id: x.d.id, title: x.d.title, spec: ex[String(x.d.id)] }));
}

/**
 * Source material for a Word process document: the diagrams that best match the
 * request ("Anbar logistikası şöbəsi ... prosesi"), as SMALL plain text (lanes, numbered
 * steps, labelled arrows). Matching is by word STEMS (first 5 letters) because Azerbaijani
 * endings differ ("logistika" / "logistikası"). Diagram ids in `include` are always taken.
 */
const STEM_STOP = new Set(['word', 'docx', 'vord', 'prose', 'sənəd', 'yarat', 'hazır', 'tərti', 'fayl', 'şöbə', 'depar', 'bölmə', 'nümun', 'əsasə', 'üzrə', 'haqqı', 'ilə', 'üçün']);
const stemsOf = t => [...new Set(String(t || '').toLocaleLowerCase('az').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/)
  .filter(w => w.length >= 4).map(w => w.slice(0, 5)).filter(w => !STEM_STOP.has(w)))];

export async function findSources(queryText, { limit = 3, include = [] } = {}) {
  const k = await getKnowledge();
  if (!k?.index?.length) return [];
  const q = stemsOf(queryText);
  const forced = new Set(include.filter(x => x != null).map(String));
  const live = await liveDiagramIds();
  const scored = k.index
    .filter(d => !d.archived && live.has(String(d.id)))
    .map(d => {
      const title = new Set(stemsOf(d.title));
      const lanes = new Set(stemsOf((d.lanes || []).join(' ')));
      const kw = new Set((d.keywords || []).map(w => w.slice(0, 5)));
      let score = 0;
      for (const w of q) score += (title.has(w) ? 3 : 0) + (lanes.has(w) ? 2 : 0) + (kw.has(w) ? 1 : 0);
      if (forced.has(String(d.id))) score += 100;
      return { d, score };
    })
    .filter(x => x.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  const out = [];
  for (const { d } of scored) {
    const f = await readFlow(d.id, { cap: 12000 });
    if (!f) continue;
    out.push({ id: d.id, title: d.title, nodes: d.nodes, text: f.text, flow: f });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* reading a diagram the way a person reads it (for Word documents)    */
/* ------------------------------------------------------------------ */
const SHAPE_AZ = {
  pill: 'başlanğıc/son', rect: 'addım', diamond: 'qərar', parallelogram: 'məlumat giriş/çıxışı',
  subprocess: 'alt proses', manualinput: 'əl ilə daxiletmə', document: 'sənəd', preparation: 'hazırlıq',
  delay: 'gözləmə', trapezoid: 'mərhələ', triangledown: 'keçid nişanı', roundright: 'saxlanılan məlumat',
  circle: 'istinad', offpage: 'başqa səhifəyə keçid', database: 'verilənlər bazası', documents: 'çoxlu sənəd',
  display: 'ekran', looplimit: 'dövr həddi', annotation: 'qeyd', extract: 'çıxarış', storage: 'daxili yaddaş', card: 'kart', papertape: 'kağız lent', directdata: 'birbaşa məlumat', processes: 'çoxlu proses', msgto: 'istifadəçiyə mesaj', msgfrom: 'istifadəçidən mesaj'
};
const oneLine = t => String(t || '').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim();
const idKey = v => String(v).split('.').map(x => (Number.isFinite(Number(x)) ? Number(x) : 1e6));
const byIdNum = (a, b) => {
  const x = idKey(a), y = idKey(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? -1) - (y[i] ?? -1);
    if (d) return d;
  }
  return String(a).localeCompare(String(b));
};

/**
 * Fingerprint of what a diagram SAYS (title, panels, box texts/shapes/info, arrows). Box
 * positions are left out: moving a box does not change the meaning, so nothing is re-written.
 */
export function diagramHash(d) {
  const lanes = (Array.isArray(d?.lanes) ? d.lanes : []).map(l => [l.id, oneLine(l.label)]);
  const nodes = (Array.isArray(d?.nodes) ? d.nodes : []).map(n => [String(n.id), n.type, n.style, n.laneId, oneLine(n.text), n.info || null]);
  const edges = (Array.isArray(d?.edges) ? d.edges : []).map(e => [String(e.from), String(e.to), !!e.dashed, oneLine(e.label)]);
  return crypto.createHash('sha1').update(JSON.stringify([oneLine(d?.title), lanes, nodes, edges])).digest('hex').slice(0, 16);
}

/**
 * The whole diagram as plain text in FLOW order: every step with its panel (executor),
 * every arrow (where the work goes next, which panel takes it over, Bəli/Xeyr branches,
 * arrows that go back, dashed links) and what the admins wrote inside the box
 * (Ümumi məlumat, own sections, risks). This is what the Word text is written from.
 * Returns { id, title, text, steps, lanes }.
 */
export function flowOf(id, d, { cap = 16000 } = {}) {
  const lanes = Array.isArray(d?.lanes) ? d.lanes : [];
  const laneName = new Map(lanes.map(l => [l.id, oneLine(l.label) || 'Panel']));
  const nodes = (Array.isArray(d?.nodes) ? d.nodes : []).filter(n => n && n.id != null);
  const byId = new Map(nodes.map(n => [String(n.id), n]));
  const edges = (Array.isArray(d?.edges) ? d.edges : [])
    .filter(e => e && byId.has(String(e.from)) && byId.has(String(e.to)) && String(e.from) !== String(e.to));
  const outs = new Map(), ins = new Map();
  for (const e of edges) {
    const f = String(e.from), t = String(e.to);
    if (!outs.has(f)) outs.set(f, []);
    if (!ins.has(t)) ins.set(t, []);
    outs.get(f).push(e); ins.get(t).push(e);
  }
  const lane = n => laneName.get(n?.laneId) || '?';
  const text = n => oneLine(n?.text);
  const num = n => (/\d/.test(String(n.id)) ? String(n.id).trim() : '(nömrəsiz)');
  const ref = n => `${num(n)} [${lane(n)}]${text(n) ? ` "${text(n).slice(0, 90)}"` : ''}`;

  // flow order: from the starting boxes along the arrows (solid arrows first), then the rest
  const ids = nodes.map(n => String(n.id)).sort(byIdNum);
  const noIn = ids.filter(i => !(ins.get(i) || []).length);
  const starts = [...noIn.filter(i => byId.get(i).type === 'pill'), ...noIn.filter(i => byId.get(i).type !== 'pill')];
  const order = [], pos = new Map();
  // depth first: the main (solid) line to its end, then the side branches (dashed arrows, other answers)
  const onPath = new Set(), back = new Set();
  const visit = (i, depth = 0) => {
    if (pos.has(i) || depth > 400) return;
    pos.set(i, order.length); order.push(i); onPath.add(i);
    (outs.get(i) || []).slice()
      .sort((a, b) => (a.dashed ? 1 : 0) - (b.dashed ? 1 : 0) || byIdNum(String(a.to), String(b.to)))
      .forEach(e => {
        const t = String(e.to);
        if (onPath.has(t)) back.add(e);   // a real loop: the arrow goes back to an earlier step of the same path
        else visit(t, depth + 1);
      });
    onPath.delete(i);
  };
  (starts.length ? starts : ids.slice(0, 1)).forEach(i => visit(i));
  ids.forEach(i => { if (!pos.has(i)) visit(i); });

  const ends = order.filter(i => !(outs.get(i) || []).length);
  const lines = [
    `#${id} "${oneLine(d?.title)}"${d?.subtitle ? ` (${oneLine(d.subtitle)})` : ''}`,
    `Panellər (icraçılar, yuxarıdan aşağı): ${lanes.map(l => oneLine(l.label)).join(' | ') || '-'}`,
    `Başlanğıc: ${order.filter(i => starts.includes(i)).map(i => ref(byId.get(i))).join('; ') || '-'}`,
    `Son: ${ends.map(i => ref(byId.get(i))).join('; ') || '-'}`,
    `Addımlar axın ardıcıllığı ilə (${order.length} addım, ${edges.length} ox):`
  ];
  const handoffs = [];
  const loops = [];
  for (const i of order) {
    const n = byId.get(i);
    const kind = SHAPE_AZ[n.type] || 'addım';
    const st = n.style === 'dashed' ? ', kəsik çərçivə' : '';
    lines.push(` ${num(n)}. [${lane(n)}] (${kind}${st}) ${text(n) || '(mətnsiz)'}`);
    const info = n.info || {};
    const general = (Array.isArray(info.general) ? info.general : []).map(oneLine).filter(Boolean);
    if (general.length) lines.push(`    Ətraflı: ${general.join(' ')}`.slice(0, 900));
    for (const s of Array.isArray(info.sections) ? info.sections : []) {
      const items = (Array.isArray(s?.items) ? s.items : []).map(oneLine).filter(Boolean);
      if (items.length) lines.push(`    ${oneLine(s.title) || 'Qeyd'}: ${items.join('; ')}`.slice(0, 700));
    }
    const risks = (Array.isArray(info.risks) ? info.risks : []).map(oneLine).filter(Boolean);
    if (risks.length) lines.push(`    Risklər: ${risks.join('; ')}`.slice(0, 600));
    const out = (outs.get(i) || []).slice().sort((a, b) => byIdNum(String(a.to), String(b.to)));
    if (!out.length) { lines.push('    → (axın burada bitir)'); continue; }
    for (const e of out) {
      const t = byId.get(String(e.to));
      const notes = [];
      if (e.label) notes.push(`"${oneLine(e.label)}" budağı`);
      if (e.dashed) notes.push('kəsik ox: paralel/əlavə əlaqə');
      if (lane(t) !== lane(n)) {
        notes.push(`${lane(n)} → ${lane(t)} ötürülür`);
        handoffs.push(`${lane(n)} → ${lane(t)} (${num(n)}→${num(t)})`);
      }
      if (back.has(e)) {
        notes.push('geri qayıdır, təkrar icra');
        loops.push(`${num(n)}→${num(t)}${e.label ? ` "${oneLine(e.label)}"` : ''}`);
      }
      lines.push(`    → ${ref(t)}${notes.length ? ` (${notes.join('; ')})` : ''}`);
    }
    if (n.type === 'diamond' && out.length > 1 && !out.some(e => e.label)) lines.push('    (qərar budaqlarının etiketi yoxdur: hər budağı ayrıca izah et)');
  }
  if (handoffs.length) lines.push(`Panellər arası ötürmələr: ${[...new Set(handoffs)].join(', ')}`);
  if (loops.length) lines.push(`Geri qayıdan oxlar (təkrar dövrə): ${loops.join(', ')}`);
  let txt = lines.join('\n');
  if (txt.length > cap) txt = txt.slice(0, cap) + '\n…(qısaldıldı)';
  const items = order.map(i => { const n = byId.get(i); return { no: num(n), lane: lane(n), text: text(n), kind: n.type || 'rect' }; });
  const summary = `"${oneLine(d?.title)}": ${order.length} addım; panellər: ${lanes.map(l => oneLine(l.label)).join(', ') || '-'}; ` +
    `başlayır: ${order.filter(i => starts.includes(i)).map(i => text(byId.get(i))).filter(Boolean).join(' / ') || '-'}; ` +
    `bitir: ${ends.map(i => text(byId.get(i))).filter(Boolean).join(' / ') || '-'}`;
  return { id, hash: diagramHash(d), title: oneLine(d?.title), text: txt, steps: order.length, lanes: lanes.map(l => oneLine(l.label)), items, summary };
}

/** One diagram read for a Word document (null if it is not there). */
export async function readFlow(id, opts) {
  if (!(await liveDiagramIds()).has(String(id))) return null;     // archived / deleted: not there
  const d = await readJson(diagramPath(id), null);
  return d ? flowOf(id, d, opts) : null;
}

/**
 * The admin's shortcuts for Word process documents (list screen context):
 *   "<diagram title> prosesini düzəlt"      → that diagram
 *   "1.1 prosesini düzəlt"                  → folder 1.1: ALL its diagrams (sub-folders too) in ONE document
 *   "1 qrupun prosesini düzəlt (1.1 … 1.5)" → group 1 as ONE document with every diagram of 1.1 … 1.5
 *   "... ayrı-ayrı" / "hər biri ayrı"        → every folder as its OWN document
 * Returns the documents to write: [{ kind, label, name, no, diagramIds }].
 */
const normTxt = t => String(t || '').toLocaleLowerCase('az').replace(/[“”"«»]/g, ' ').replace(/[^\p{L}\p{N}.\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const noCmp = (a, b) => byIdNum(String(a.no || ''), String(b.no || ''));

export function resolveWordTargets(text, context) {
  const groups = context?.groups || [];
  const procs = context?.processes || [];
  const t = normTxt(text);
  const separate = /(?<![\p{L}])(ayrı|ayrıca|ayrı ayrı|hər biri|hər birini|hər birinə|hərəsi|hər alt qovluq|hər qovluq)(?![\p{L}])/u.test(t);
  const kidsOf = g => groups.filter(c => c.parentId != null && String(c.parentId) === String(g.id)).sort(noCmp);
  const tree = g => [g, ...kidsOf(g).flatMap(tree)];
  const idsIn = g => procs.filter(p => String(p.groupId) === String(g.id)).map(p => p.id);
  const idsDeep = g => tree(g).flatMap(idsIn);
  const docs = [];
  const seen = new Set();
  const folderDoc = (g, ids) => ({ kind: 'folder', label: `${g.no} ${g.name}`.trim(), name: g.name, no: g.no, diagramIds: ids });
  const addFolder = g => {
    if (separate) {
      for (const f of tree(g)) {
        const ids = idsIn(f);
        if (!ids.length || seen.has('g' + f.id)) continue;
        seen.add('g' + f.id);
        docs.push(folderDoc(f, ids));
      }
      return;
    }
    if (seen.has('g' + g.id)) return;
    tree(g).forEach(f => seen.add('g' + f.id));
    docs.push(folderDoc(g, idsDeep(g)));
  };

  // folder numbers; "1.1 to 1.5" / "1.1-1.5" are ranges
  const nums = [];
  const ranged = new Set();
  const range = /(?<![\d.])(\d+(?:\.\d+)*)\s*(?:to|-|–|…|\.\.\.|ilə|dən|-dən|qədər)\s*(\d+(?:\.\d+)*)(?![\d])/g;
  const rawT = String(text || '').toLocaleLowerCase('az').replace(/\s+/g, ' ');
  for (const m of rawT.matchAll(range)) {
    const a = m[1].split('.'), b = m[2].split('.');
    if (a.length === b.length && a.slice(0, -1).join('.') === b.slice(0, -1).join('.')) {
      const pre = a.slice(0, -1).join('.');
      for (let i = Number(a.at(-1)); i <= Number(b.at(-1)) && i < 200; i++) { const n = pre ? `${pre}.${i}` : String(i); nums.push(n); ranged.add(n); }
    }
  }
  for (const m of t.matchAll(/(?<![\d.])(\d+(?:\.\d+)*)(?![\d])/g)) if (!nums.includes(m[1])) nums.push(m[1]);
  let found = nums.map(n => groups.find(x => String(x.no) === n)).filter(Boolean);
  // a folder whose parent folder is also named is already inside the parent's document
  const inside = (g, other) => { let p = g; for (let k = 0; k < 20 && p; k++) { p = groups.find(x => String(x.id) === String(p.parentId)); if (p && String(p.id) === String(other.id)) return true; } return false; };
  found = found.filter(g => !found.some(o => o !== g && inside(g, o)));
  // "1.1-1.5" without the parent: one document for the range (named after their parent folder)
  const fromRange = found.filter(g => ranged.has(String(g.no)));
  if (!separate && fromRange.length > 1 && fromRange.every(g => String(g.parentId ?? '') === String(fromRange[0].parentId ?? ''))) {
    const parent = groups.find(g => String(g.id) === String(fromRange[0].parentId));
    const ids = fromRange.flatMap(idsDeep);
    fromRange.forEach(g => tree(g).forEach(f => seen.add('g' + f.id)));
    docs.push(parent
      ? { kind: 'folder', label: `${parent.no} ${parent.name}`.trim(), name: parent.name, no: parent.no, diagramIds: ids }
      : { kind: 'folder', label: fromRange.map(g => g.no).join(', '), name: fromRange.map(g => g.name).join(', '), no: '', diagramIds: ids });
    found = found.filter(g => !fromRange.includes(g));
  }
  found.forEach(addFolder);

  // folders said by NAME ("Biznes departamenti prosesini düzəlt"): every word of the folder name is in the
  // message (compared by the first 5 letters, so "departamentinin" still matches "departamenti")
  {
    const msgStems = new Set(t.split(' ').filter(w => w.length >= 3).map(w => w.slice(0, 5)));
    const named = groups.filter(g => {
      if (seen.has('g' + g.id)) return false;
      const words = normTxt(g.name).split(' ').filter(w => w.length >= 3 && w !== 'və');
      return words.some(w => w.length >= 4) && words.every(w => msgStems.has(w.slice(0, 5)));
    });
    // the most specific name wins when one name is inside another; a folder inside a named folder is already covered
    const best = named.filter(g => !named.some(o => o !== g && normTxt(o.name).length > normTxt(g.name).length && normTxt(o.name).includes(normTxt(g.name))));
    best.filter(g => !best.some(o => o !== g && inside(g, o))).forEach(addFolder);
  }

  // diagram titles said as they are
  const covered = new Set(docs.flatMap(d => d.diagramIds.map(String)));
  const filler = /\b(prosesini|prosesi|düzəlt|duzelt|hazırla|yarat|word|wordu|sənədi|ver)\b/g;
  const core = t.replace(filler, ' ').replace(/\s+/g, ' ').trim();
  for (const p of procs) {
    if (covered.has(String(p.id))) continue;
    const nt = normTxt(p.title);
    if (nt.length >= 12 && (t.includes(nt) || (core.length >= 15 && nt.includes(core)))) {
      docs.push({ kind: 'diagram', label: p.title, name: p.title, no: '', diagramIds: [p.id] });
    }
  }
  // "bu prosesi düzəlt" inside an open diagram
  if (!docs.length && context?.view === 'diagram' && context?.diagram?.id != null && /\bbu\s+proses/.test(t)) {
    docs.push({ kind: 'diagram', label: context.diagram.title || 'bu diaqram', name: context.diagram.title || '', no: '', diagramIds: [context.diagram.id] });
  }
  return docs.filter(d => d.diagramIds.length || d.kind === 'diagram');
}

/**
 * Source text for the documents: EVERY diagram of each document, read fully (flowOf).
 * Also returns the flows by id, so the per-diagram writer does not read them again.
 */
export async function sourcesForTargets(docs, { totalCap = 160000 } = {}) {
  const total = docs.reduce((s, d) => s + d.diagramIds.length, 0) || 1;
  const per = Math.max(3500, Math.min(16000, Math.floor(totalCap / total)));
  const parts = []; const read = []; const flows = new Map();
  for (let i = 0; i < docs.length; i++) {
    const d = docs[i];
    const head = `SƏNƏD ${i + 1}: ${d.kind === 'folder' ? `qovluq ${d.no} "${d.name}"` : `diaqram "${d.name}"`} — processIds: [${d.diagramIds.join(', ')}] (${d.diagramIds.length} iş axını, HAMISI bu sənədə daxildir)`;
    const body = [];
    for (const id of d.diagramIds) {
      const f = await readFlow(id, { cap: per });
      if (!f) continue;
      read.push({ id, title: f.title });
      flows.set(String(id), f);
      body.push(f.text);
    }
    parts.push(head + '\n' + (body.join('\n\n') || '(bu qovluqda diaqram yoxdur)'));
  }
  return { text: parts.join('\n\n'), read, flows };
}

/** Full content of one diagram, compact (for the read_diagram tool). */
export async function readDiagramCompact(id) {
  if (!(await liveDiagramIds()).has(String(id))) return null;     // archived / deleted: not there
  const d = await readJson(diagramPath(id), null);
  if (!d) return null;
  return { id, ...diagramToSpec(d) };
}

/* ------------------------------------------------------------------ */
/* lessons taught in chat                                              */
/* ------------------------------------------------------------------ */
let lessonChain = Promise.resolve();
export async function listLessons() {
  const l = await readJson(P.lessons(), []);
  return Array.isArray(l) ? l.filter(x => x && !x.removed) : [];
}
export function addLesson(text, { user, chatId } = {}) {
  const t = String(text || '').trim().slice(0, 300);
  if (t.length < 8) return Promise.resolve(null);
  lessonChain = lessonChain.catch(() => {}).then(async () => {
    const cur = await readJson(P.lessons(), []);
    const list = Array.isArray(cur) ? cur : [];
    const norm = s => s.toLocaleLowerCase('az').replace(/\s+/g, ' ').trim();
    const same = list.find(x => !x.removed && norm(x.text) === norm(t));
    if (same) { same.count = (same.count || 1) + 1; same.lastAt = Date.now(); }
    else list.unshift({ id: `l-${Date.now().toString(36)}`, text: t, by: user || null, chatId: chatId || null, at: Date.now(), count: 1 });
    await putFile(P.lessons(), list.slice(0, 200));
    if (!same) await learnLog('lesson', `Yeni qayda öyrənildi: ${t}`, { by: user || null });
    return same || list[0];
  });
  return lessonChain;
}
export function removeLesson(id, user) {
  lessonChain = lessonChain.catch(() => {}).then(async () => {
    const cur = await readJson(P.lessons(), []);
    const list = (Array.isArray(cur) ? cur : []).map(x => (x.id === id ? { ...x, removed: true, removedBy: user || null, removedAt: Date.now() } : x));
    await putFile(P.lessons(), list);
    await learnLog('lesson', `Qayda silindi: ${(list.find(x => x.id === id) || {}).text || id}`, { by: user || null });
    return { ok: true };
  });
  return lessonChain;
}

export async function readLog(limit = 60) {
  const l = await readJson(P.log(), []);
  return (Array.isArray(l) ? l : []).slice(0, limit);
}

/** Short text for the system prompt: rules + taught lessons. */
export async function promptKnowledge() {
  const [k, lessons] = await Promise.all([getKnowledge().catch(() => null), listLessons().catch(() => [])]);
  const parts = [];
  if (k?.rules?.length) parts.push('=== KOMANDANIN DİAQRAMLARINDAN ÖYRƏNDİKLƏRİN ===\n' + k.rules.map(r => `- ${r}`).join('\n'));
  if (lessons.length) {
    parts.push('=== ADMİNİN SƏNƏ ÖYRƏTDİYİ QAYDALAR (mütləq əməl et) ===\n' +
      lessons.slice(0, 60).map(l => `- ${l.text}`).join('\n'));
  }
  if (k?.index?.length) {
    parts.push('=== MÖVCUD DİAQRAMLAR (lazım olsa read_diagram ilə aç) ===\n' +
      k.index.slice(0, 150).map(d => `#${d.id} ${d.title}${d.archived ? ' (arxiv)' : ''}`).join('\n'));
  }
  return parts.join('\n\n');
}

/* ------------------------------------------------------------------ */
/* 24/7 on the own server                                              */
/* ------------------------------------------------------------------ */
let timer = null;
export function startBackgroundLearning({ everyHours = 6, checkMinutes = 15 } = {}) {
  if (timer || process.env.VERCEL) return;
  const run = (reason) => learnAll({ reason }).catch(e => learnLog('error', `Öyrənmə alınmadı: ${e.message}`));
  setTimeout(() => run('server-start'), 30 * 1000).unref?.();
  let lastFull = Date.now();
  timer = setInterval(async () => {
    try {
      const sig = await signature();
      if (Date.now() - lastFull > everyHours * 3600 * 1000) { lastFull = Date.now(); return run('schedule'); }
      if (lastSignature && sig !== lastSignature) { lastFull = Date.now(); return run('diagrams-changed'); }
    } catch { /* storage hiccup — try next time */ }
  }, checkMinutes * 60 * 1000);
  timer.unref?.();
}
