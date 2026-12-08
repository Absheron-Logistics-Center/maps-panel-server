// aiWord.js
// Builds a Word (.docx) process document from the company template
// (src/assets/word-template.docx: logo, cover, approval table, table of contents,
// numbering, tables, landscape annex pages) and the content the assistant wrote
// (the create_word_doc action). The picture of each İş axını is drawn from the
// real diagram in the app, the same way the PDF export does.
//
// The template keeps its 11 fixed headings; only the text under them is replaced.
// Numbering (1.1, 5.4.2 …), fonts, tables, headers and the logo come from the template
// itself, so the result looks like the documents the team already uses.

import JSZip from 'jszip';
import templateUrl from '../../assets/word-template.docx?url';
import { api } from '../../api/client.js';
import { buildDiagramSvg } from '../diagramExport.js';

const WNS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const W14 = 'http://schemas.microsoft.com/office/word/2010/wordml';
const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const PIC = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/* ---------------------------- small utilities ---------------------------- */
const str = v => (v == null ? '' : String(v)).replace(/—/g, '–').replace(/\s+/g, ' ').trim();   // the owner does not want em dashes in texts
const list = v => (Array.isArray(v) ? v : []);
// a clause may hold several parts: "5 sentences\n5 sentences" → one numbered item, a line break between the parts
const strLines = v => (v == null ? '' : String(v)).split(/\n+/).map(str).filter(Boolean).join('\n');
const isEl = (n, name) => n.nodeType === 1 && n.namespaceURI === WNS && (!name || n.localName === name);
const kidsOf = (n, name) => Array.from(n.childNodes).filter(c => isEl(c, name));

function todayAz() {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

// 5.4 → "5.4-cü", 5.5 → "5.5-ci", 5.6 → "5.6-cı" …
function ordinalSuffix(n) {
  const last = n % 10;
  if (last === 0) {
    const t = Math.floor(n / 10) % 10;
    return { 1: 'cu', 2: 'ci', 3: 'cu', 4: 'cı', 5: 'ci', 6: 'cı', 7: 'ci', 8: 'ci', 9: 'cı' }[t] || 'cu';
  }
  return { 1: 'ci', 2: 'ci', 3: 'cü', 4: 'cü', 5: 'ci', 6: 'cı', 7: 'ci', 8: 'ci', 9: 'cu' }[last];
}

/* ---------------------------- XML helpers ---------------------------- */
function el(doc, name) { return doc.createElementNS(WNS, 'w:' + name); }

function sanitize(node) {
  for (const tag of ['proofErr', 'lastRenderedPageBreak', 'bookmarkStart', 'bookmarkEnd']) {
    for (const e of Array.from(node.getElementsByTagNameNS(WNS, tag))) e.parentNode.removeChild(e);
  }
  const all = [node, ...Array.from(node.getElementsByTagName('*'))];
  for (const e of all) {
    e.removeAttributeNS(W14, 'paraId');
    e.removeAttributeNS(W14, 'textId');
  }
  return node;
}

function setRunText(doc, run, text) {
  for (const c of Array.from(run.childNodes)) if (!isEl(c, 'rPr')) run.removeChild(c);
  const parts = String(text).split('\n');
  parts.forEach((part, i) => {
    if (i) run.appendChild(el(doc, 'br'));
    const t = el(doc, 't');
    t.setAttributeNS(XML_NS, 'xml:space', 'preserve');
    t.textContent = part;
    run.appendChild(t);
  });
}

function baseRPr(p) {
  for (const r of p.getElementsByTagNameNS(WNS, 'r')) {
    const rp = kidsOf(r, 'rPr')[0];
    if (rp) return rp;
  }
  const ppr = kidsOf(p, 'pPr')[0];
  return ppr ? kidsOf(ppr, 'rPr')[0] : null;
}

function makeRun(doc, base, text, bold) {
  const run = el(doc, 'r');
  const rpr = base ? base.cloneNode(true) : el(doc, 'rPr');
  for (const tag of ['b', 'bCs']) kidsOf(rpr, tag).forEach(x => rpr.removeChild(x));
  if (bold) {
    const b = el(doc, 'b'); const bcs = el(doc, 'bCs');
    const fonts = kidsOf(rpr, 'rFonts')[0];
    const ref = fonts ? fonts.nextSibling : rpr.firstChild;
    rpr.insertBefore(b, ref); rpr.insertBefore(bcs, ref);
  }
  run.appendChild(rpr);
  setRunText(doc, run, text);
  return run;
}

/** Replace the text of a paragraph, keeping its properties and first run's look. */
function setParaText(doc, p, text) {
  const runs = kidsOf(p, 'r');
  let first = runs.find(r => r.getElementsByTagNameNS(WNS, 't').length) || runs[0];
  if (!first) {
    first = el(doc, 'r');
    const rp = baseRPr(p);
    if (rp) first.appendChild(rp.cloneNode(true));
    p.appendChild(first);
  }
  for (const r of runs) if (r !== first) p.removeChild(r);
  setRunText(doc, first, text);
  return p;
}

/** Paragraph from a prototype with several runs: [{ text, bold }]. */
function setParaSegments(doc, p, segs) {
  const base = baseRPr(p);
  for (const r of kidsOf(p, 'r')) p.removeChild(r);
  for (const s of segs) p.appendChild(makeRun(doc, base, s.text, !!s.bold));
  return p;
}

function setCellText(doc, tc, text) {
  const ps = kidsOf(tc, 'p');
  ps.slice(1).forEach(p => tc.removeChild(p));
  setParaText(doc, ps[0], text);
}

function fillTable(doc, protoTbl, rows, protoRowIdx = 1) {
  const tbl = sanitize(protoTbl.cloneNode(true));
  const trs = kidsOf(tbl, 'tr');
  const proto = trs[protoRowIdx].cloneNode(true);
  for (let i = protoRowIdx; i < trs.length; i++) tbl.removeChild(trs[i]);
  const data = rows.length ? rows : [[]];
  for (const cells of data) {
    const tr = proto.cloneNode(true);
    kidsOf(tr, 'tc').forEach((tc, i) => setCellText(doc, tc, cells[i] ?? ''));
    tbl.appendChild(tr);
  }
  return tbl;
}

const textLen = n => (n.textContent || '').length;

const numLevel = p => {
  const ppr = kidsOf(p, 'pPr')[0]; const np = ppr && kidsOf(ppr, 'numPr')[0]; const il = np && kidsOf(np, 'ilvl')[0];
  return il ? Number(il.getAttributeNS(WNS, 'val')) : -1;
};
const hasUnderline = p => Array.from(p.getElementsByTagNameNS(WNS, 'u')).some(u => (u.getAttributeNS(WNS, 'val') || 'single') !== 'none');

function addPageBreakBefore(doc, p) {
  let ppr = kidsOf(p, 'pPr')[0];
  if (!ppr) { ppr = el(doc, 'pPr'); p.insertBefore(ppr, p.firstChild); }
  if (kidsOf(ppr, 'pageBreakBefore').length) return;
  const after = ['pStyle', 'keepNext', 'keepLines'].map(n => kidsOf(ppr, n)).flat().pop();
  ppr.insertBefore(el(doc, 'pageBreakBefore'), after ? after.nextSibling : ppr.firstChild);
}

/* ---------------------------- diagram pictures ---------------------------- */
function loadImage(url) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Diaqram şəkli yaradıla bilmədi'));
    img.src = url;
  });
}

async function diagramPng(processId) {
  const proc = await api.getProcess(processId);
  const { svg, width, height } = buildDiagramSvg(proc, { padding: 16 });
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = await loadImage(url);
    const w = width || img.naturalWidth || 1600;
    const h = height || img.naturalHeight || 900;
    const scale = Math.min(2, 2600 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    return { title: str(proc.title), bytes: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ---------------------------- header / settings ---------------------------- */
function paraOf(node) {
  let n = node;
  while (n && !(isEl(n, 'p'))) n = n.parentNode;
  return n;
}

function patchHeader(xml, { title, code, date, rev }) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const ts = Array.from(doc.getElementsByTagNameNS(WNS, 't'));
  ts.forEach((t, i) => {
    const v = t.textContent;
    if (v.startsWith('NORMAYARATMA')) t.textContent = title;
    else if (v === 'ALC-IMS-PRC-PMOD-1/') { t.textContent = code; if (ts[i + 1]) ts[i + 1].textContent = ''; }
    else if (/^Təftiş\s?:\s?$/.test(v)) { if (ts[i + 1]) ts[i + 1].textContent = String(rev); }
    else if (v === 'Təftiş tarixi: ') {
      const p = paraOf(t);
      const rest = ts.slice(i + 1).filter(x => paraOf(x) === p);
      rest.forEach((x, k) => { x.textContent = k === 0 ? date : ''; });
    }
  });
  // "Səh. 5/38": the total was typed text, make it a live NUMPAGES field
  for (const p of Array.from(doc.getElementsByTagNameNS(WNS, 'p'))) {
    if (!/Səh/.test(p.textContent)) continue;
    const runs = kidsOf(p, 'r');
    const endIdx = runs.findIndex(r => Array.from(r.getElementsByTagNameNS(WNS, 'fldChar')).some(f => f.getAttributeNS(WNS, 'fldCharType') === 'end'));
    if (endIdx < 0) continue;
    const base = kidsOf(runs[endIdx + 1] || runs[endIdx], 'rPr')[0] || kidsOf(runs[endIdx], 'rPr')[0];
    runs.slice(endIdx + 1).forEach(r => p.removeChild(r));
    const mk = (fn) => { const r = el(doc, 'r'); if (base) r.appendChild(base.cloneNode(true)); fn(r); p.appendChild(r); };
    mk(r => setRunText(doc, r, '/'));
    mk(r => { const f = el(doc, 'fldChar'); f.setAttributeNS(WNS, 'w:fldCharType', 'begin'); r.appendChild(f); });
    mk(r => { const it = el(doc, 'instrText'); it.setAttributeNS(XML_NS, 'xml:space', 'preserve'); it.textContent = ' NUMPAGES  \\* Arabic  \\* MERGEFORMAT '; r.appendChild(it); });
    mk(r => { const f = el(doc, 'fldChar'); f.setAttributeNS(WNS, 'w:fldCharType', 'separate'); r.appendChild(f); });
    mk(r => setRunText(doc, r, '1'));
    mk(r => { const f = el(doc, 'fldChar'); f.setAttributeNS(WNS, 'w:fldCharType', 'end'); r.appendChild(f); });
  }
  return new XMLSerializer().serializeToString(doc);
}

function patchSettings(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const root = doc.documentElement;
  if (!root.getElementsByTagNameNS(WNS, 'updateFields').length) {
    const uf = el(doc, 'updateFields');
    uf.setAttributeNS(WNS, 'w:val', 'true');
    const before = ['hdrShapeDefaults', 'footnotePr', 'endnotePr', 'compat']
      .map(n => kidsOf(root, n)[0]).find(Boolean);
    root.insertBefore(uf, before || null);
  }
  return new XMLSerializer().serializeToString(doc);
}

/* ---------------------------- the document ---------------------------- */
function cleanSpec(spec) {
  const s = spec || {};
  const rows = (arr, max) => list(arr).slice(0, max).filter(Boolean);
  const title = str(s.title).toLocaleUpperCase('az') || 'PROSES';
  return {
    title,
    code: str(s.code) || 'ALC-IMS-PRC-____-1/1',
    fileName: str(s.fileName),
    processIds: list(s.processIds).filter(x => x != null && x !== '').slice(0, 80),
    preparedBy: str(s.preparedBy),
    purpose: list(s.purpose).map(strLines).filter(Boolean).slice(0, 6),
    audience: strLines(s.audience),
    scope: list(s.scope).map(str).filter(Boolean).slice(0, 30),
    responsibility: list(s.responsibility).map(strLines).filter(Boolean).slice(0, 10),
    definitions: rows(s.definitions, 30).map(d => ({ term: str(d.term), text: str(d.text) })).filter(d => d.term),
    abbreviations: rows(s.abbreviations, 80).map(d => ({ abbr: str(d.abbr), text: str(d.text) })).filter(d => d.abbr),
    inputs: rows(s.inputs, 30).map(r => [str(r.input), str(r.client), str(r.criteria)]),
    outputs: rows(s.outputs, 30).map(r => [str(r.output), str(r.user), str(r.criteria)]),
    steps: rows(s.steps, 300).map(r => ({ step: str(r.step), executor: str(r.executor), informed: str(r.informed), section: Number(r.section) || 0, clause: Number(r.clause) || 0, document: str(r.document) })),
    sections: rows(s.sections, 80).map(x => ({
      title: str(x.title),
      clauses: list(x.clauses).slice(0, 12).map(c => (typeof c === 'string'
        ? strLines(c)
        : Array.isArray(c) ? c.map(strLines).filter(Boolean).join('\n')
        : { text: str(c?.text), items: list(c?.items).map(str).filter(Boolean).slice(0, 10) })).filter(c => (typeof c === 'string' ? c : c.text))
    })).filter(x => x.title),
    monitoring: rows(s.monitoring, 20).map(r => [r.area, r.criterion, r.measurer, r.frequency, r.method, r.record, r.monFrequency, r.monMethod, r.monOwner, r.monRecord].map(str)),
    records: rows(s.records, 30).map(r => [str(r.info), str(r.registration), str(r.owner), str(r.place), str(r.period)])
  };
}

export async function buildProcessWord(rawSpec, { onStatus, flowLoader = diagramPng } = {}) {
  const spec = cleanSpec(rawSpec);
  const say = t => { try { onStatus?.(t); } catch { /* ignore */ } };
  const date = todayAz();

  say('Şablon yüklənir…');
  const res = await fetch(templateUrl);
  if (!res.ok) throw new Error('Word şablonu yüklənmədi');
  const zip = await JSZip.loadAsync(await res.arrayBuffer());

  /* ---- pictures of the İş axınları ---- */
  const flows = [];
  const missing = [];
  for (let i = 0; i < spec.processIds.length; i++) {
    const id = spec.processIds[i];
    say(`İş axını şəkli hazırlanır (${i + 1}/${spec.processIds.length}): #${id}`);
    try { flows.push(await flowLoader(id)); } catch (e) { console.warn('[word] diagram', id, e); missing.push(id); }
  }

  say('Sənəd tərtib olunur…');
  const docXml = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(docXml, 'application/xml');
  const body = doc.getElementsByTagNameNS(WNS, 'body')[0];
  const kids = Array.from(body.childNodes).filter(n => n.nodeType === 1);
  const proto = kids.map(k => k.cloneNode(true));   // untouched copies to generate from
  const P = i => sanitize(proto[i].cloneNode(true));

  // numbered level-3 item WITHOUT the underline some template paragraphs carry
  let L3 = 95;
  for (let i = 96; i < 273; i++) {
    if (isEl(kids[i], 'p') && numLevel(kids[i]) === 3 && !hasUnderline(kids[i])) { L3 = i; break; }
  }

  const out = [];
  const push = (...n) => n.forEach(x => x && out.push(x));
  const para = (i, text) => setParaText(doc, P(i), text);
  const segs = (i, s) => setParaSegments(doc, P(i), s);
  const keepHeading = i => { const h = kids[i]; for (const e of Array.from(h.getElementsByTagNameNS(WNS, 'lastRenderedPageBreak'))) e.parentNode.removeChild(e); return h; };
  const endMark = (t, last) => (/[.;:]$/.test(t) ? t : t + (last ? '.' : ';'));

  /* ---- cover (kids 0-23) ---- */
  for (let i = 0; i <= 23; i++) {
    const k = kids[i];
    if (i === 8) setParaText(doc, k, spec.title);
    if (i === 10) setParaText(doc, k, spec.code);
    if (i === 23) setParaText(doc, k, String(new Date().getFullYear()));
    push(k);
  }
  /* ---- approval table (24), signatures (26) ---- */
  for (const t of Array.from(kids[24].getElementsByTagNameNS(WNS, 't'))) {
    if (t.textContent.includes('2025')) t.textContent = t.textContent.replace('2025', String(new Date().getFullYear()));
  }
  push(kids[24], kids[25]);
  {
    const sig = kids[26];
    const rows = kidsOf(sig, 'tr');
    const cell = (r, c) => kidsOf(rows[r], 'tc')[c];
    const prep = kidsOf(cell(0, 1), 'p');
    if (prep[0]) setParaText(doc, prep[0], spec.preparedBy || 'Hazırlayan struktur vahidin rəhbəri:');
    if (prep[1]) setParaText(doc, prep[1], '');
    const dp = kidsOf(cell(5, 1), 'p')[0];
    if (dp) setParaText(doc, dp, `${date}-ci il`);
    push(sig);
  }
  /* ---- table of contents block (27-41) ---- */
  const tocStart = out.length;
  for (let i = 27; i <= 30; i++) push(kids[i]);   // 31-41 are blank fillers that only pushed section 1 to a new page
  {
    const sdtContent = kids[30].getElementsByTagNameNS(WNS, 'sdtContent')[0];
    const tocTitle = sdtContent && kidsOf(sdtContent, 'p')[0];
    if (tocTitle) addPageBreakBefore(doc, tocTitle);
  }

  const heads = [];   // { node, chars }
  const mark = () => heads.push(out.length);

  // a numbered item with several parts ("5 sentences\n5 sentences"): the number on the first, plain paragraphs after
  const longItem = (i, text) => {
    const parts = String(text).split('\n').filter(Boolean);
    push(para(i, parts[0] || ''));
    parts.slice(1).forEach(t => {
      const p = P(i);
      const ppr = kidsOf(p, 'pPr')[0];
      if (ppr) kidsOf(ppr, 'numPr').forEach(n => ppr.removeChild(n));
      push(setParaText(doc, p, t));
    });
  };

  /* ---- 1. Məqsəd və təyinat ---- */
  mark(); { const h1 = keepHeading(42); addPageBreakBefore(doc, h1); push(h1); }
  (spec.purpose.length ? spec.purpose : ['Bu Proses Cəmiyyətdə prosesin təşkili qaydalarını, struktur vahidlərin iştirakını və məsuliyyət çərçivəsini tənzimləyir.'])
    .forEach(t => longItem(43, t));

  /* ---- 2. Tətbiq sahəsi ---- */
  mark(); push(keepHeading(45));
  longItem(46, spec.audience || 'Bu Proses Cəmiyyətdə proseslərdə iştirak edən bütün əməkdaşlara şamil edilir.');
  push(para(47, 'Bu Proses Cəmiyyətdə aşağıdakı prosesləri tənzimləyir:'));
  spec.scope.forEach((t, i) => push(para(48, endMark(t, i === spec.scope.length - 1))));
  push(P(53), P(54));

  /* ---- 3. Məsuliyyət ---- */
  mark(); push(keepHeading(55));
  spec.responsibility.forEach(t => longItem(56, t));
  push(P(57), P(60), P(61));

  /* ---- 4. Anlayışlar və qısaltmalar ---- */
  mark(); push(keepHeading(62));
  if (spec.definitions.length) {
    push(P(63));
    spec.definitions.forEach((d, i) => push(segs(65, [{ text: d.term, bold: true }, { text: ` – ${endMark(d.text || '', i === spec.definitions.length - 1)}` }])));
  }
  if (spec.abbreviations.length) {
    push(P(81));
    spec.abbreviations.forEach((d, i) => push(segs(82, [{ text: d.abbr, bold: true }, { text: ` – ${endMark(d.text || '', i === spec.abbreviations.length - 1)}` }])));
  }

  /* ---- 5. Prosesin girişi, çıxışı və addımları ---- */
  mark(); push(keepHeading(86));
  push(P(87), fillTable(doc, proto[88], spec.inputs));
  push(P(89), fillTable(doc, proto[90], spec.outputs));
  push(P(91));
  const nSec = spec.sections.length;
  const refFor = s => {
    if (!s.section || s.section < 1 || s.section > nSec) return '';
    const n = 3 + s.section;
    const nClauses = spec.sections[s.section - 1]?.clauses.length || 0;
    if (s.clause >= 1 && s.clause <= nClauses) return `Bu Prosesin 5.${n}.${s.clause}-${ordinalSuffix(s.clause)} yarımbəndi`;
    return `Bu Prosesin 5.${n}-${ordinalSuffix(n)} bəndi`;
  };
  push(fillTable(doc, proto[92], spec.steps.map(s => [s.step, s.executor, s.informed, refFor(s), s.document])));
  // the rest of a numbered item (its 2nd group of 5 sentences): same paragraph look, no number
  const contPara = text => {
    const p = P(94);
    const ppr = kidsOf(p, 'pPr')[0];
    if (ppr) kidsOf(ppr, 'numPr').forEach(n => ppr.removeChild(n));
    return setParaText(doc, p, text);
  };
  spec.sections.forEach(sec => {
    push(segs(93, [{ text: sec.title, bold: true }]));
    sec.clauses.forEach(c => {
      if (typeof c === 'string') {
        const parts = c.split('\n').filter(Boolean);
        push(para(94, parts[0] || ''));
        parts.slice(1).forEach(t => push(contPara(t)));
        return;
      }
      push(para(94, c.text));
      c.items.forEach((it, i) => push(para(L3, endMark(it, i === c.items.length - 1))));
    });
  });

  /* ---- 6. Monitorinq ---- */
  mark(); push(keepHeading(273));
  push(para(274, 'Prosesin monitorinq sahələri və ölçülmə meyarları bu Prosesin 1 saylı Əlavəsində əks edilmişdir.'));

  /* ---- 7. Sənədləşdirilmiş informasiya ---- */
  mark(); push(keepHeading(275));
  push(P(276), fillTable(doc, proto[277], spec.records));

  /* ---- 8. Əlavələr ---- */
  mark(); push(keepHeading(278));
  push(para(281, 'Əlavə 1. Prosesin monitorinq sahələri və ölçülmə meyarları'));

  /* ---- 9. İş axınları ---- */
  mark(); push(keepHeading(282));
  if (flows.length) flows.forEach((f, i) => push(para(283, `İş axını ${i + 1}. ${f.title || spec.title}`)));
  else push(para(283, 'Bu proses üçün iş axını əlavə edilməyib.'));

  /* ---- 10. Dəyişiklik tarixi ---- */
  mark(); push(keepHeading(285));
  push(P(286), fillTable(doc, proto[287], [['1', date, 'Sənədin ilkin versiyası hazırlanmışdır', '', '']]));

  /* ---- 11. Yekun müddəalar ---- */
  mark(); push(keepHeading(288));
  push(P(289));
  push(para(289, 'Bu Prosesin təkmilləşdirilməsi, ona dəyişikliklərin edilməsi, Prosesin qeydiyyatı və əməkdaşlara çatdırılması Cəmiyyətdaxili normativ sənədlərin tələblərinə əsasən həyata keçirilir.'));

  /* ---- end of the portrait section (423) → landscape annexes ---- */
  push(kids[423]);
  push(para(430, 'Əlavə 1. Prosesin monitorinq sahələri və ölçülmə meyarları'));
  push(fillTable(doc, proto[431], spec.monitoring));

  /* ---- İş axınları (pictures) ---- */
  const rels = await zip.file('word/_rels/document.xml.rels').async('string');
  let relAdd = '';
  flows.forEach((f, i) => {
    const n = i + 1;
    const rid = `rIdFlow${n}`;
    zip.file(`word/media/flow${n}.png`, f.bytes);
    relAdd += `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/flow${n}.png"/>`;

    const title = para(437, `İş axını ${n}. ${f.title || spec.title}`);
    const ppr = kidsOf(title, 'pPr')[0];
    if (ppr) ppr.insertBefore(el(doc, 'pageBreakBefore'), ppr.firstChild);
    push(title);

    const meta = sanitize(proto[438].cloneNode(true));
    const trs = kidsOf(meta, 'tr');
    const c0 = kidsOf(kidsOf(trs[0], 'tc')[2], 'p');
    if (c0[1]) setParaText(doc, c0[1], `${spec.code}-FC-${n}/1`);
    const c1 = kidsOf(kidsOf(trs[1], 'tc')[2], 'p');
    if (c1[0]) setParaText(doc, c1[0], `Hazırlanma tarixi: ${date}`);
    if (c1[1]) setParaText(doc, c1[1], 'Dəyişiklik tarixi: ___.___.___');
    if (c1[2]) setParaText(doc, c1[2], 'Dəyişiklik nömrəsi: 0');
    push(meta);

    const pic = P(439);
    const maxW = 8943975, maxH = 5000000;
    let cx = maxW, cy = Math.round(maxW * f.h / f.w);
    if (cy > maxH) { cy = maxH; cx = Math.round(maxH * f.w / f.h); }
    for (const e of Array.from(pic.getElementsByTagNameNS(WP, 'extent'))) { e.setAttribute('cx', cx); e.setAttribute('cy', cy); }
    for (const e of Array.from(pic.getElementsByTagNameNS(A, 'ext'))) if (e.hasAttribute('cx')) { e.setAttribute('cx', cx); e.setAttribute('cy', cy); }
    for (const b of Array.from(pic.getElementsByTagNameNS(A, 'blip'))) b.setAttributeNS(R, 'r:embed', rid);
    pic.getElementsByTagNameNS(WP, 'docPr')[0]?.setAttribute('id', String(3000 + n));
    pic.getElementsByTagNameNS(WP, 'docPr')[0]?.setAttribute('name', `Iş axını ${n}`);
    pic.getElementsByTagNameNS(PIC, 'cNvPr')[0]?.setAttribute('id', String(3000 + n));
    pic.getElementsByTagNameNS(PIC, 'cNvPr')[0]?.setAttribute('name', `flow${n}.png`);
    for (const e of Array.from(pic.getElementsByTagName('*'))) { e.removeAttribute('wp14:anchorId'); e.removeAttribute('wp14:editId'); }
    push(pic);
  });
  push(kids[443]);   // final section (landscape)

  /* ---- page numbers in the table of contents (estimate; Word refreshes them) ---- */
  {
    const weight = n => (isEl(n, 'tbl') ? 380 + kidsOf(n, 'tr').length * 140 + textLen(n) * 0.9 : textLen(n) + 110);
    let acc = 0; const pages = [];
    let hi = 0;
    out.forEach((n, i) => {
      if (hi < heads.length && i === heads[hi]) { pages.push(4 + Math.floor(acc / 2300)); hi++; }
      if (i >= heads[0]) acc += weight(n);
    });
    const sdt = out.find(n => n.localName === 'sdt');
    if (sdt) {
      const content = Array.from(sdt.getElementsByTagNameNS(WNS, 'sdtContent'))[0];
      const entries = kidsOf(content, 'p').filter(p => /PAGEREF/.test(p.textContent));
      entries.forEach((p, i) => {
        const ts = Array.from(p.getElementsByTagNameNS(WNS, 't'));
        if (ts.length && pages[i] != null) ts[ts.length - 1].textContent = String(pages[i]);
      });
    }
    void tocStart;
  }

  /* ---- write everything back ---- */
  while (body.firstChild) body.removeChild(body.firstChild);
  out.forEach(n => body.appendChild(n));
  zip.file('word/document.xml', new XMLSerializer().serializeToString(doc));
  zip.file('word/_rels/document.xml.rels', rels.replace('</Relationships>', `${relAdd}</Relationships>`));

  const hdrArgs = { title: spec.title, code: spec.code, date, rev: 1 };
  for (const h of ['word/header1.xml', 'word/header2.xml']) {
    const f = zip.file(h);
    if (f) zip.file(h, patchHeader(await f.async('string'), hdrArgs));
  }
  const st = zip.file('word/settings.xml');
  if (st) zip.file('word/settings.xml', patchSettings(await st.async('string')));
  const core = zip.file('docProps/core.xml');
  if (core) {
    const c = await core.async('string');
    zip.file('docProps/core.xml', c
      .replace(/<dc:title>[^<]*<\/dc:title>|<dc:title\/>/, `<dc:title>${spec.title.replace(/[<>&]/g, '')}</dc:title>`)
      .replace(/<dc:creator>[^<]*<\/dc:creator>/, '<dc:creator>Map Panel</dc:creator>')
      .replace(/<cp:lastModifiedBy>[^<]*<\/cp:lastModifiedBy>/, '<cp:lastModifiedBy>Map Panel</cp:lastModifiedBy>'));
  }

  say('Fayl yığılır…');
  const blob = await zip.generateAsync({ type: 'blob', mimeType: DOCX_MIME, compression: 'DEFLATE' });
  const base = (spec.fileName || spec.title).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
  return { blob, fileName: `${base || 'Proses'}.docx`, flows: flows.length, missing, spec };
}

export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
}

/**
 * All create_word_doc actions of one confirmation: build each, then hand them over —
 * one .docx as is, several as a single .zip (browsers block many downloads at once).
 */
export async function runWordActions(actions, { onStatus, flowLoader, onFile } = {}) {
  const lines = [];
  const files = [];
  for (let i = 0; i < actions.length; i++) {
    const a = actions[i];
    const tag = actions.length > 1 ? `(${i + 1}/${actions.length}) ` : '';
    try {
      const r = await buildProcessWord(a, { onStatus: t => onStatus?.(tag + t), flowLoader });
      files.push(r);
      try { await onFile?.(r); } catch { /* keeping a copy is optional, the download still happens */ }
    } catch (e) {
      lines.push(`Xəta: "${str(a.title) || 'sənəd'}" hazırlanmadı: ${e.message || e}`);
    }
  }
  if (!files.length) return lines;
  if (files.length === 1) {
    downloadBlob(files[0].blob, files[0].fileName);
    lines.unshift(`Word sənədi hazırdır və yükləndi: ${files[0].fileName}${files[0].flows ? ` (${files[0].flows} iş axını şəkli ilə)` : ''}`);
    if (files[0].missing?.length) lines.push(`Diqqət: ${files[0].missing.length} iş axınının şəkli yüklənmədi (#${files[0].missing.join(', #')}), mətni sənəddədir.`);
    return lines;
  }
  const zip = new JSZip();
  const used = new Set();
  for (const f of files) {
    let name = f.fileName; let k = 2;
    while (used.has(name)) name = f.fileName.replace(/\.docx$/, ` (${k++}).docx`);
    used.add(name);
    zip.file(name, f.blob);
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  const zipName = `Proses sənədləri (${files.length}).zip`;
  downloadBlob(blob, zipName);
  lines.unshift(`${files.length} Word sənədi hazırdır, bir arxivdə yükləndi: ${zipName}`);
  files.forEach(f => lines.push(`• ${f.fileName}${f.flows ? ` (${f.flows} iş axını)` : ''}`));
  return lines;
}
