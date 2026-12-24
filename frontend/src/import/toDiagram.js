// toDiagram.js: one Visio page → one Map-Panel diagram { title, lanes, nodes, edges, ... }.
//
//   lanes     Visio swimlanes (or containers stacked as bands); vertical lanes are turned so
//             the editor's rows read the same way (columns become rows, top-down flow → left-right)
//   nodes     every step shape, with the editor's nearest shape type, look (filled / outline /
//             dashed), its text, and its Visio shape data + comments in the step's info
//   edges     connectors glued to two steps (or ending on them), direction from the arrow heads,
//             side of each box from where the connector touches it, its text as the label
//   numbers   the numbers written in the texts ("1. ..."), else the order of the flow
// Free texts become the text of an empty shape next to them, an arrow's label, or a note.
import { preferElbows } from './elbows.js';
import { resolvePage, apply } from './visio/resolve.js';
import { classify, innerText } from './visio/classify.js';
import { repackLanes } from '../components/laneRepack.js';
import { nodeDefaults } from '../components/nodeStyle.js';

const LEFT = 110;          // first column x (after the 56px lane rail)
const GAP_X = 70, GAP_Y = 36;
const isHex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c.trim());
const isWhite = (c) => isHex(c) && parseInt(c.slice(1, 3), 16) > 238 && parseInt(c.slice(3, 5), 16) > 238 && parseInt(c.slice(5, 7), 16) > 238;
const GENERIC_PAGE = /^(page|səhifə|seite|страница|sayfa|page-)\s*-?\d*$/i;

/** Visio wraps text with hard breaks to fit narrow boxes; the editor wraps by itself. */
export function unwrap(text) {
  return String(text || '')
    .split(/\n{2,}/)
    .map(par => par.split('\n').reduce((acc, line) => {
      if (!acc) return line;
      if (/^\s*([-•*–]|\d+[.)])\s/.test(line)) return `${acc}\n${line}`;
      if (/-$/.test(acc) && /^[a-zəöüğışç]/i.test(line)) return acc.slice(0, -1) + line;
      return `${acc} ${line}`;
    }, ''))
    .join('\n')
    .replace(/ {2,}/g, ' ')
    .trim();
}

function estimateHeight(type, w, text) {
  const def = nodeDefaults(type);
  if (!text) return def.h;
  const pad = type === 'pill' ? 26 : 24;
  const inset = { diamond: 0.45, parallelogram: 0.72, preparation: 0.55, manualinput: 0.9, document: 0.92 }[type] || 1;
  const cw = Math.max(40, (w - pad * 2 - 28) * inset);
  const cpl = Math.max(6, Math.floor(cw / 6.6));
  const lines = String(text).split('\n').reduce((a, l) => a + Math.max(1, Math.ceil(l.length / cpl)), 0);
  let h = lines * 17.3 + (type === 'pill' ? 26 : 24);
  if (type === 'diamond') h = (lines * 17.3 + 18) / 0.6;
  return Math.ceil(Math.max(def.h, h) / 10) * 10;
}

function widthFor(type, text) {
  const def = nodeDefaults(type).w;
  if (type === 'diamond') return Math.min(220, Math.max(def, 110 + String(text || '').length * 1.6));
  const n = String(text || '').length;
  return Math.round(Math.min(330, Math.max(def + 10, def + (n - 34) * 2.2)) / 10) * 10;
}

const distToBox = (p, b) => {
  const dx = Math.max(b.x - p[0], 0, p[0] - (b.x + b.w));
  const dy = Math.max(b.y - p[1], 0, p[1] - (b.y + b.h));
  return Math.hypot(dx, dy);
};
function distToSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
/** A connector's route on the page (its geometry, else straight begin → end). */
function routeOf(it) {
  const pts = [];
  for (const g of it.geoms) for (const r of g.rows) {
    const x = Number(r.X), y = Number(r.Y);
    if (Number.isFinite(x) && Number.isFinite(y)) pts.push(apply(it.M, x * it.w, y * it.h));
  }
  if (pts.length >= 2) return pts;
  return it.begin && it.end ? [it.begin, it.end] : [[it.cx, it.cy]];
}
const distToRoute = (p, route) => {
  if (route.length === 1) return Math.hypot(p[0] - route[0][0], p[1] - route[0][1]);
  let d = Infinity;
  for (let i = 1; i < route.length; i++) d = Math.min(d, distToSeg(p, route[i - 1], route[i]));
  return d;
};

/**
 * doc: a read Visio document, page: one of its pages.
 * opts: { keepColors, measure(node) → height, fileName }
 * → { diagram, title, stats, warnings, notes, skipped }
 */
export function convertPage(doc, page, opts = {}) {
  const R = resolvePage(doc, page);
  const { items, byId, connects } = R;
  const warnings = [];
  const notes = [];

  // ---------- what is connected (ends of glued connectors) ----------
  const gluedTo = new Set(connects.map(c => String(c.to)));
  const connectedCache = new Map();
  const isConnected = (it) => {
    if (connectedCache.has(it.id)) return connectedCache.get(it.id);
    const v = gluedTo.has(it.id) || it.children.some(isConnected);
    connectedCache.set(it.id, v);
    return v;
  };

  // ---------- roles ----------
  const lanes = [], containers = [], frames = [], cand = [], connectors = [], texts = [];
  let skippedDecor = 0, images = 0;
  const visit = (it, fromGroup) => {
    const cl = classify(it, { connected: isConnected(it) });
    switch (cl.role) {
      case 'lane': if (cl.label) it._laneLabel = cl.label; lanes.push(it); break;
      case 'frame': frames.push(it); break;
      case 'container': containers.push(it); break;
      case 'connector': connectors.push(it); break;
      case 'image': images++; break;
      case 'group': it.children.forEach(c => visit(c, true)); break;
      case 'text': if (fromGroup) it._fromGroup = true; texts.push(it); break;
      case 'node': {
        // a stencil object with no text of its own is called by its inner text or its master
        const text = it.text || (cl.named ? innerText(it) || it.masterNameLocal.replace(/\.\d+$/, '') || it.masterName.replace(/\.\d+$/, '') : '');
        cand.push({ it, type: cl.type, fromGroup, text });
        break;
      }
      default: if (cl.why === 'decor') skippedDecor++;
    }
  };
  items.filter(i => !i.parentId).forEach(i => visit(i, false));

  // containers stacked like lanes act as lanes when the page has no swimlanes
  let laneItems = lanes;
  if (!laneItems.length && containers.length >= 2) laneItems = containers;
  else if (containers.length) containers.forEach(c => { const t = innerText(c); if (t) notes.push(`Qrup: ${t}`); });

  // ---------- orientation: vertical lanes are turned into rows ----------
  const vertical = laneItems.length > 0 && laneItems.filter(l => l.box.h > l.box.w * 1.2).length > laneItems.length / 2;
  const PH = R.height || 11;
  const F = vertical ? (x, y) => [PH - y, x] : (x, y) => [x, PH - y];
  const flowBox = (b) => {
    const a = F(b.x, b.y), c = F(b.x + b.w, b.y + b.h);
    return { x: Math.min(a[0], c[0]), y: Math.min(a[1], c[1]), w: Math.abs(c[0] - a[0]), h: Math.abs(c[1] - a[1]) };
  };

  // ---------- lanes ----------
  let L = laneItems.map((it, i) => {
    const fb = flowBox(it.box);
    return { it, fb, label: (innerText(it) || it._laneLabel || '').replace(/\s*\n\s*/g, ' ').trim(), i };
  }).sort((a, b) => a.fb.y - b.fb.y);
  // overlapping "lanes" are not bands: keep the outermost of nested ones
  L = L.filter(a => !L.some(b => b !== a && b.fb.y <= a.fb.y + 0.01 && b.fb.y + b.fb.h >= a.fb.y + a.fb.h - 0.01 && b.fb.h > a.fb.h + 0.01));

  // ---------- title ----------
  let title = '';
  if (frames.length) {
    // the CFF frame's own header (its first text that is not a lane's)
    const laneTexts = new Set(L.map(l => l.label));
    const walk = (it) => { if (it.text && !laneTexts.has(it.text) && !/^phase$/i.test(it.text)) return it.text; for (const c of it.children) { const t = walk(c); if (t) return t; } return ''; };
    title = frames.map(walk).find(Boolean) || '';
  }

  // ---------- nodes ----------
  const nodeIds = new Set();
  let nodes = cand.map(c => ({ ...c, text: c.text ?? c.it.text, fb: flowBox(c.it.box) }));
  // shapes from inside an unconnected group outside any lane are a side panel (tips, legend)
  const inLaneBand = (fb) => L.some(l => fb.y + fb.h / 2 >= l.fb.y && fb.y + fb.h / 2 <= l.fb.y + l.fb.h && fb.x + fb.w / 2 >= l.fb.x && fb.x + fb.w / 2 <= l.fb.x + l.fb.w);
  const before = nodes.length;
  nodes = nodes.filter(n => !n.fromGroup || isConnected(n.it) || inLaneBand(n.fb));
  // a small shape with no text that no arrow touches is decoration (a stray stencil icon), not a step
  nodes = nodes.filter(n => String(n.text || '').trim() || isConnected(n.it)
    || ['offpage', 'circle'].includes(n.type) || n.it.box.w * n.it.box.h > 0.6);
  if (nodes.length < before) skippedDecor += before - nodes.length;
  nodes.forEach(n => nodeIds.add(n.it.id));
  // texts of a loose side group far from every step (Visio's tips pane) are not part of the map
  if (nodes.length) {
    const nb = { x: Math.min(...nodes.map(n => n.it.box.x)) - 0.6, y: Math.min(...nodes.map(n => n.it.box.y)) - 0.6 };
    nb.w = Math.max(...nodes.map(n => n.it.box.x + n.it.box.w)) + 0.6 - nb.x;
    nb.h = Math.max(...nodes.map(n => n.it.box.y + n.it.box.h)) + 0.6 - nb.y;
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      if (t._fromGroup && distToBox([t.cx, t.cy], nb) > 0 && !L.some(l => distToBox([t.cx, t.cy], l.it.box) === 0)) { texts.splice(i, 1); skippedDecor++; }
    }
  }
  const nodeOf = (id) => {
    let it = byId.get(String(id));
    while (it) { if (nodeIds.has(it.id)) return it.id; it = it.parentId ? byId.get(it.parentId) : null; }
    return null;
  };
  const N = new Map(nodes.map(n => [n.it.id, n]));

  // the title is the biggest text at the top when there is no frame
  if (!title && texts.length) {
    const topNode = nodes.length ? Math.min(...nodes.map(n => n.fb.y)) : Infinity;
    const cands = texts.filter(t => !t._fromGroup && flowBox(t.box).y + flowBox(t.box).h <= topNode + 0.05 && t.text.length <= 120);
    cands.sort((a, b) => (b.charSize || 0) - (a.charSize || 0) || flowBox(a.box).y - flowBox(b.box).y);
    if (cands[0] && (cands[0].charSize || 0) >= 0.16 || (cands[0] && cands.length === 1 && !L.length)) {
      title = cands[0].text;
      texts.splice(texts.indexOf(cands[0]), 1);
    }
  }
  if (!title && page.name && !GENERIC_PAGE.test(page.name)) title = page.name;

  // ---------- edges ----------
  const ends = new Map(); // connector id -> { begin, end }
  for (const c of connects) {
    const e = ends.get(String(c.from)) || {};
    if (/^Begin/i.test(c.fromCell)) e.begin = c.to;
    else if (/^End/i.test(c.fromCell)) e.end = c.to;
    ends.set(String(c.from), e);
  }
  const attach = (p) => {
    if (!p) return null;
    let best = null, bd = 0.22;
    for (const n of nodes) { const d = distToBox(p, n.it.box); if (d < bd) { bd = d; best = n.it.id; } }
    return best;
  };
  const edges = [];
  let loose = 0;
  const routes = new Map();
  for (const c of connectors) {
    const g = ends.get(c.id) || {};
    let a = g.begin != null ? nodeOf(g.begin) : null;
    let b = g.end != null ? nodeOf(g.end) : null;
    if (a == null) a = attach(c.begin);
    if (b == null) b = attach(c.end);
    routes.set(c.id, routeOf(c));
    if (a == null || b == null || a === b) { if (a != null || b != null) loose++; continue; }
    let from = a, to = b, pf = c.begin, pt = c.end;
    if (c.beginArrow > 0 && !(c.endArrow > 0)) { from = b; to = a; pf = c.end; pt = c.begin; }
    edges.push({ cid: c.id, from, to, pf, pt, label: c.text ? c.text.replace(/\s*\n\s*/g, ' ') : '', dashed: c.linePattern > 1, color: c.line });
  }

  // ---------- free texts ----------
  for (const t of texts) {
    const p = [t.cx, t.cy];
    // 1) the name of an empty shape right next to it ("Process Start" under a circle)
    let best = null, bd = 0.55;
    for (const n of nodes) { if (n.text) continue; const d = distToBox(p, n.it.box); if (d < bd) { bd = d; best = n; } }
    if (best) { best.text = t.text; continue; }
    // 2) an arrow's label
    let be = null; bd = 0.35;
    for (const e of edges) { if (e.label) continue; const d = distToRoute(p, routes.get(e.cid)); if (d < bd) { bd = d; be = e; } }
    if (be) { be.label = t.text.replace(/\s*\n\s*/g, ' '); continue; }
    // 3) a note on the nearest step
    best = null; bd = 1.0;
    for (const n of nodes) { const d = distToBox(p, n.it.box); if (d < bd) { bd = d; best = n; } }
    if (best) { (best.extra ||= []).push(`Qeyd: ${unwrap(t.text)}`); continue; }
    notes.push(unwrap(t.text));
  }

  // ---------- lanes in the editor ----------
  let lanesOut;
  if (L.length) {
    lanesOut = L.map((l, i) => ({ id: `lane-${i + 1}`, label: l.label || `Panel ${i + 1}`, top: l.fb.y, bottom: l.fb.y + l.fb.h, left: l.fb.x, right: l.fb.x + l.fb.w }));
  } else {
    const top = nodes.length ? Math.min(...nodes.map(n => n.fb.y)) - 0.3 : 0;
    const bottom = nodes.length ? Math.max(...nodes.map(n => n.fb.y + n.fb.h)) + 0.3 : 1;
    lanesOut = [{ id: 'lane-1', label: '', top, bottom, left: -Infinity, right: Infinity }];
  }
  const laneOf = (n) => {
    const cy = n.fb.y + n.fb.h / 2;
    let best = lanesOut[0], bd = Infinity;
    for (const l of lanesOut) {
      if (cy >= l.top && cy <= l.bottom) return l;
      const d = Math.min(Math.abs(cy - l.top), Math.abs(cy - l.bottom));
      if (d < bd) { bd = d; best = l; }
    }
    return best;
  };

  // ---------- sizes ----------
  const keep = !!opts.keepColors;
  const out = nodes.map(n => {
    const it = n.it;
    const text = unwrap(n.text);
    const filled = it.fillPattern !== 0 && it.geoms.some(g => !g.noShow && !g.noFill) && !(isHex(it.fill) && isWhite(it.fill));
    const style = filled ? 'solid' : it.linePattern > 1 ? 'dashed' : 'stroke';
    // tiny round markers (start / end circles) stay small
    const tiny = it.box.w < 0.55 && it.box.h < 0.55;
    const w = tiny && n.type === 'pill' ? Math.max(130, Math.min(200, 90 + text.length * 5)) : widthFor(n.type, text);
    const node = { key: it.id, type: n.type, style, w, h: 0, text, lane: laneOf(n), fb: n.fb };
    const h = opts.measure ? opts.measure({ type: n.type, style, w }, text) : estimateHeight(n.type, w, text);
    node.h = Math.max(h || 0, estimateHeight(n.type, w, ''));
    if (keep) {
      const col = filled ? it.fill : it.line;
      if (isHex(col) && !isWhite(col)) node.color = col.toLowerCase();
    }
    const general = [];
    for (const p of it.props || []) {
      const v = String(p.value ?? '').trim();
      // empty template fields ("Cost: 0") and the lane / phase Visio fills in by itself say nothing new
      if (!v || v === '0' || /^(false|0\.0+)$/i.test(v)) continue;
      if (/^(function|phase|swimlane|lane)$/i.test(p.key || '') || v === node.lane.label) continue;
      general.push(p.key === 'comment' ? `Şərh: ${v}` : `${p.label || p.key}: ${v}`);
    }
    if (n.extra) general.push(...n.extra);
    for (let i = general.length - 1; i >= 0; i--) if (general.indexOf(general[i]) !== i) general.splice(i, 1);
    node.info = { general: general.length ? general : [''] };
    return node;
  });

  // ---------- scale: keep the drawing's layout, wide enough that boxes never touch ----------
  // the 85th percentile of what each pair of neighbours needs: one crowded corner must not
  // stretch the whole map; boxes that still touch are pushed apart afterwards
  const needX = [], needY = [];
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const a = out[i], b = out[j];
    const ca = [a.fb.x + a.fb.w / 2, a.fb.y + a.fb.h / 2], cb = [b.fb.x + b.fb.w / 2, b.fb.y + b.fb.h / 2];
    const dx = Math.abs(ca[0] - cb[0]), dy = Math.abs(ca[1] - cb[1]);
    const overlapY = a.fb.y < b.fb.y + b.fb.h && b.fb.y < a.fb.y + a.fb.h;
    const overlapX = a.fb.x < b.fb.x + b.fb.w && b.fb.x < a.fb.x + a.fb.w;
    if (overlapY && dx > 0.05) needX.push(((a.w + b.w) / 2 + GAP_X) / dx);
    if (overlapX && dy > 0.05 && a.lane === b.lane) needY.push(((a.h + b.h) / 2 + GAP_Y) / dy);
  }
  const pct = (arr, q) => { if (!arr.length) return 0; const s = [...arr].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };
  const kx = Math.min(420, Math.max(120, pct(needX, 0.85)));
  const ky = Math.min(360, Math.max(110, pct(needY, 0.85)));

  // ---------- place ----------
  const minX = out.length ? Math.min(...out.map(n => n.fb.x + n.fb.w / 2)) : 0;
  const laneTop0 = lanesOut[0].top;
  const lanesPx = lanesOut.map(l => ({ id: l.id, label: l.label, y: Math.round(20 + (l.top - laneTop0) * ky), h: Math.max(60, Math.round((l.bottom - l.top) * ky)) }));
  const lanePx = new Map(lanesOut.map((l, i) => [l.id, { l, px: lanesPx[i] }]));
  for (const n of out) {
    const { l, px } = lanePx.get(n.lane.id);
    const cx = (n.fb.x + n.fb.w / 2 - minX) * kx;
    const cy = px.y + (n.fb.y + n.fb.h / 2 - l.top) * ky;
    n.x = Math.round(LEFT + n.w / 2 + cx - n.w / 2 - 0);
    n.x = Math.round(LEFT + cx);
    n.y = Math.round(Math.max(px.y + 16, cy - n.h / 2));
  }
  // centres were placed at LEFT + cx: move so boxes start at LEFT
  const minLeft = out.length ? Math.min(...out.map(n => n.x - n.w / 2)) : LEFT;
  for (const n of out) n.x = Math.round(n.x - n.w / 2 - minLeft + LEFT);
  // nothing overlaps inside a lane: push right what still touches
  for (const lane of lanesOut) {
    const row = out.filter(n => n.lane === lane).sort((a, b) => a.x - b.x || a.y - b.y);
    for (let i = 0; i < row.length; i++) for (let j = 0; j < i; j++) {
      const a = row[j], b = row[i];
      const hitY = a.y < b.y + b.h + 8 && b.y < a.y + a.h + 8;
      // the gap leaves room for an arrow between the two (clearance either side)
      if (hitY && b.x < a.x + a.w + 64) b.x = a.x + a.w + 64;
    }
  }

  // ---------- numbers ----------
  // "7 ...", "10.1 ...", and letter branches "A.1 ...", "B.1.2 ..." (a letter needs at least one .number)
  const NUM = /^\s*(\d{1,3}(?:\.\d{1,3}){0,4}|[A-Z](?:\.\d{1,3}){1,4})[.)]?\s+(\S[\s\S]*)$/;
  const numbered = out.map(n => NUM.exec(n.text));
  const nums = numbered.filter(Boolean).map(m => m[1]);
  // shapes that never carry a number (empty page markers, BPMN start / end events) don't count
  const countable = out.filter(n => String(n.text || '').trim() && !/^(start|end|intermediate)? ?event$/i.test(String(n.text).trim())).length;
  const useWritten = out.length > 0 && nums.length >= Math.ceil(countable * 0.6) && new Set(nums).size === nums.length;
  const idOf = new Map();
  const autoKeys = new Set();   // ids made up here (not written in the file): they give way when pages are joined
  if (useWritten) {
    let next = Math.max(0, ...nums.filter(x => /^\d+$/.test(x)).map(Number)) + 1;
    out.forEach((n, i) => {
      const m = numbered[i];
      if (m) { n.text = m[2].trim(); idOf.set(n.key, /^\d+$/.test(m[1]) ? Number(m[1]) : m[1]); }
      else { idOf.set(n.key, next++); autoKeys.add(n.key); }
    });
  } else {
    // the order of the flow: follow the arrows from the start, leftmost / topmost first
    const inDeg = new Map(out.map(n => [n.key, 0]));
    const nexts = new Map(out.map(n => [n.key, []]));
    for (const e of edges) { if (!inDeg.has(e.from) || !inDeg.has(e.to)) continue; inDeg.set(e.to, inDeg.get(e.to) + 1); nexts.get(e.from).push(e.to); }
    const pos = new Map(out.map(n => [n.key, n]));
    const laneIx = new Map(lanesOut.map((l, i) => [l.id, i]));
    const order = (a, b) => { const A = pos.get(a), B = pos.get(b); return A.x - B.x || laneIx.get(A.lane.id) - laneIx.get(B.lane.id) || A.y - B.y; };
    const done = new Set();
    let k = 1;
    // steps no arrow touches (systems, notes) are numbered after the flow
    const linked = new Set(edges.flatMap(e => [e.from, e.to]));
    const flow = out.filter(n => linked.has(n.key));
    let ready = flow.filter(n => inDeg.get(n.key) === 0).map(n => n.key);
    while (done.size < flow.length) {
      if (!ready.length) ready = [flow.filter(n => !done.has(n.key)).map(n => n.key).sort(order)[0]];
      ready.sort(order);
      const cur = ready.shift();
      if (done.has(cur)) continue;
      done.add(cur);
      idOf.set(cur, k++); autoKeys.add(cur);
      for (const t of nexts.get(cur)) { inDeg.set(t, inDeg.get(t) - 1); if (inDeg.get(t) <= 0 && !done.has(t)) ready.push(t); }
    }
    const rest = out.filter(n => !linked.has(n.key)).sort((a, b) => laneIx.get(a.lane.id) - laneIx.get(b.lane.id) || a.x - b.x || a.y - b.y);
    for (const n of rest) { idOf.set(n.key, k++); autoKeys.add(n.key); }
  }

  // ---------- sides ----------
  const side = (n, p, other) => {
    let u, v;
    if (p) {
      const fp = F(p[0], p[1]);
      u = (fp[0] - (n.fb.x + n.fb.w / 2)) / Math.max(0.01, n.fb.w / 2);
      v = (fp[1] - (n.fb.y + n.fb.h / 2)) / Math.max(0.01, n.fb.h / 2);
    }
    if (!p || (Math.abs(u) < 0.35 && Math.abs(v) < 0.35)) {
      u = (other.x + other.w / 2) - (n.x + n.w / 2);
      v = ((other.y + other.h / 2) - (n.y + n.h / 2)) * 1.4;
    }
    return Math.abs(u) >= Math.abs(v) ? (u > 0 ? 'right' : 'left') : (v > 0 ? 'bottom' : 'top');
  };
  const byKey = new Map(out.map(n => [n.key, n]));
  const seen = new Set();
  const edgesOut = [];
  for (const e of edges) {
    const A = byKey.get(e.from), B = byKey.get(e.to);
    if (!A || !B) continue;
    const k = `${e.from}>${e.to}`;
    if (seen.has(k)) { const prev = edgesOut.find(x => x._k === k); if (prev && !prev.label && e.label) prev.label = e.label; continue; }
    seen.add(k);
    const edge = { _k: k, from: idOf.get(e.from), to: idOf.get(e.to), s: side(A, e.pf, B), e: side(B, e.pt, A) };
    if (e.label) edge.label = e.label;
    if (e.dashed) edge.dashed = true;
    if (keep && isHex(e.color) && !isWhite(e.color) && e.color.toLowerCase() !== '#000000') edge.color = e.color.toLowerCase();
    edgesOut.push(edge);
  }
  edgesOut.forEach(e => delete e._k);

  // ---------- assemble + let the editor's own repack fit lanes to their boxes ----------
  const nodesOut = out.map(n => {
    const o = { id: idOf.get(n.key), type: n.type, style: n.style, x: n.x, y: n.y, w: n.w, h: n.h, laneId: n.lane.id, text: n.text, info: n.info };
    // a shape the file gives no number (page marker, data block, unnumbered decision) shows none:
    // its id is only an inner key, so no made-up "30", "31" appears next to the real steps
    if (useWritten && autoKeys.has(n.key)) o.hideNum = true;
    if (n.color) o.color = n.color;
    return o;
  }).sort((a, b) => String(a.id).localeCompare(String(b.id), undefined, { numeric: true }));
  const packed = repackLanes(lanesPx, nodesOut);
  // 2.2.27: an L (one bend) instead of a Z where nothing is in the way: fewer crossings
  preferElbows(packed.nodes, edgesOut);
  const right = packed.nodes.length ? Math.max(...packed.nodes.map(n => n.x + n.w)) : 1200;
  const bottom = packed.lanes.length ? Math.max(...packed.lanes.map(l => l.y + l.h)) : 600;

  if (loose) warnings.push(`${loose} oxun bir ucu heç bir formaya bağlı deyil, atlandı.`);
  if (images) warnings.push(`${images} şəkil atlandı (diaqramda şəkil forması yoxdur).`);
  if (skippedDecor) warnings.push(`${skippedDecor} bəzək forması (fon, xətt, izah paneli) atlandı.`);
  if (!L.length && nodes.length) warnings.push('Visio faylında zolaq (swimlane) yoxdur: bütün addımlar bir paneldədir.');
  if (vertical) warnings.push('Şaquli zolaqlar üfüqi panellərə çevrildi.');

  return {
    title: title.replace(/\s*\n\s*/g, ' ').trim(),
    diagram: {
      width: Math.max(1600, Math.round(right + 200)),
      height: Math.max(600, Math.round(bottom + 60)),
      lanes: packed.lanes,
      nodes: packed.nodes,
      edges: edgesOut
    },
    stats: { nodes: packed.nodes.length, edges: edgesOut.length, lanes: L.length, texts: texts.length },
    warnings,
    notes,
    autoIds: [...autoKeys].map(k => String(idOf.get(k)))
  };
}
