// vsdx.js: Visio 2013+ files (.vsdx drawing, .vsdm with macros, .vstx/.vstm templates,
// .vssx/.vssm stencils). They are ZIP packages of XML parts (Open Packaging Conventions):
// document.xml → pages.xml → pageN.xml, and masters.xml → masterN.xml.
// Macros are never run or even read; only the drawing parts are.
import JSZip from 'jszip';
import { parseXml, kids, kid, attr, num, textOf } from '../xml.js';

const dirOf = (p) => p.replace(/[^/]*$/, '');
function joinPath(base, target) {
  if (!target) return null;
  if (target.startsWith('/')) return target.slice(1);
  const parts = (dirOf(base) + target).split('/');
  const out = [];
  for (const s of parts) { if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); }
  return out.join('/');
}
const relsPathOf = (part) => `${dirOf(part)}_rels/${part.split('/').pop()}.rels`;

async function readRels(zip, part) {
  const f = zip.file(relsPathOf(part));
  const map = new Map();
  if (!f) return map;
  const root = parseXml(await f.async('string'));
  for (const r of kids(root, 'Relationship')) {
    map.set(attr(r, 'Id'), { type: attr(r, 'Type') || '', target: joinPath(part, attr(r, 'Target')) });
  }
  return map;
}

/** One <Shape> element (and its sub-shapes) as a plain sheet object. */
export function sheetFromXml(el) {
  const sh = {
    id: attr(el, 'ID'),
    type: attr(el, 'Type') || 'Shape',
    nameU: attr(el, 'NameU') || '',
    name: attr(el, 'Name') || '',
    master: attr(el, 'Master'),
    masterShape: attr(el, 'MasterShape'),
    styles: { line: attr(el, 'LineStyle'), fill: attr(el, 'FillStyle'), text: attr(el, 'TextStyle') },
    cells: {},
    geoms: [],
    text: null,
    user: {},
    props: [],
    children: [],
    del: attr(el, 'Del') === '1'
  };
  for (const c of kids(el)) {
    const n = c.localName || c.nodeName;
    if (n === 'Cell') {
      const key = attr(c, 'N');
      if (key) sh.cells[key] = attr(c, 'V');
    } else if (n === 'Section') {
      const sn = attr(c, 'N');
      if (sn === 'Geometry') {
        const g = { ix: num(attr(c, 'IX')) ?? sh.geoms.length, del: attr(c, 'Del') === '1', cells: {}, rows: new Map() };
        for (const gc of kids(c, 'Cell')) g.cells[attr(gc, 'N')] = attr(gc, 'V');
        for (const r of kids(c, 'Row')) {
          const ix = num(attr(r, 'IX')) ?? g.rows.size + 1;
          const row = { t: attr(r, 'T'), del: attr(r, 'Del') === '1', cells: {} };
          for (const rc of kids(r, 'Cell')) row.cells[attr(rc, 'N')] = attr(rc, 'V');
          g.rows.set(ix, row);
        }
        sh.geoms.push(g);
      } else if (sn === 'User') {
        for (const r of kids(c, 'Row')) {
          const v = kids(r, 'Cell').find(x => attr(x, 'N') === 'Value');
          if (attr(r, 'N')) sh.user[attr(r, 'N')] = v ? attr(v, 'V') : '';
        }
      } else if (sn === 'Property') {
        for (const r of kids(c, 'Row')) {
          const cell = (k) => { const x = kids(r, 'Cell').find(y => attr(y, 'N') === k); return x ? attr(x, 'V') : null; };
          const label = cell('Label') || attr(r, 'N') || '';
          const value = cell('Value');
          if (attr(r, 'Del') !== '1') sh.props.push({ key: attr(r, 'N') || label, label, value: value == null ? '' : String(value) });
        }
      } else if (sn === 'Character') {
        // first run's colour/size are enough for a preview
        const r = kids(c, 'Row')[0];
        if (r) for (const rc of kids(r, 'Cell')) { const k = attr(rc, 'N'); if (k === 'Color' || k === 'Size') sh.cells['Char.' + k] = attr(rc, 'V'); }
      }
    } else if (n === 'Text') {
      sh.text = textOf(c);
    } else if (n === 'Shapes') {
      for (const s of kids(c, 'Shape')) sh.children.push(sheetFromXml(s));
    }
  }
  return sh;
}

/**
 * Read a .vsdx-family file (ArrayBuffer or Uint8Array).
 * Returns { format, pages:[{ id, name, background, width, height, sheets, connects }], masters: Map }
 */
export async function readVsdx(data) {
  const zip = await JSZip.loadAsync(data);
  // _rels/.rels sits at the package root
  const rootRelFile = zip.file('_rels/.rels');
  let docPart = 'visio/document.xml';
  if (rootRelFile) {
    const root = parseXml(await rootRelFile.async('string'));
    const rel = kids(root, 'Relationship').find(r => /\/document$/.test(attr(r, 'Type') || ''));
    if (rel) docPart = joinPath('', attr(rel, 'Target'));
  }
  if (!zip.file(docPart)) throw new Error('Bu ZIP faylı Visio sənədi deyil.');
  const docRels = await readRels(zip, docPart);
  const relOfType = (rels, re) => [...rels.values()].find(r => re.test(r.type));

  // ---- masters ----
  const masters = new Map();
  const mRel = relOfType(docRels, /\/masters$/);
  if (mRel && zip.file(mRel.target)) {
    const mRoot = parseXml(await zip.file(mRel.target).async('string'));
    const mRels = await readRels(zip, mRel.target);
    for (const m of kids(mRoot, 'Master')) {
      const rid = attr(kid(m, 'Rel'), 'r:id');
      const target = mRels.get(rid)?.target;
      const entry = { id: attr(m, 'ID'), nameU: attr(m, 'NameU') || '', name: attr(m, 'Name') || '', shapes: new Map(), top: null };
      if (target && zip.file(target)) {
        const c = parseXml(await zip.file(target).async('string'));
        const tops = kids(kid(c, 'Shapes'), 'Shape').map(sheetFromXml);
        entry.top = tops[0] || null;
        const index = (s) => { entry.shapes.set(s.id, s); s.children.forEach(index); };
        tops.forEach(index);
      }
      masters.set(entry.id, entry);
    }
  }

  // ---- comments (Visio 2013+ "Comments" pane) ----
  const comments = new Map(); // "pageId:shapeId" -> [text]
  const cRel = relOfType(docRels, /\/comments$/);
  if (cRel && zip.file(cRel.target)) {
    try {
      const cRoot = parseXml(await zip.file(cRel.target).async('string'));
      for (const e of cRoot.getElementsByTagName('*')) {
        if ((e.localName || e.nodeName) !== 'CommentEntry') continue;
        const k = `${attr(e, 'PageID')}:${attr(e, 'ShapeID')}`;
        const t = textOf(e).trim();
        if (t) comments.set(k, [...(comments.get(k) || []), t]);
      }
    } catch { /* comments are extra; a broken part never stops the import */ }
  }

  // ---- pages ----
  const pages = [];
  const pRel = relOfType(docRels, /\/pages$/);
  if (pRel && zip.file(pRel.target)) {
    const pRoot = parseXml(await zip.file(pRel.target).async('string'));
    const pRels = await readRels(zip, pRel.target);
    for (const p of kids(pRoot, 'Page')) {
      const ps = kid(p, 'PageSheet');
      const cell = (k) => { const x = kids(ps, 'Cell').find(y => attr(y, 'N') === k); return x ? num(attr(x, 'V')) : null; };
      const rid = attr(kid(p, 'Rel'), 'r:id');
      const target = pRels.get(rid)?.target;
      const page = {
        id: attr(p, 'ID'),
        name: attr(p, 'NameU') || attr(p, 'Name') || `Səhifə ${pages.length + 1}`,
        nameLocal: attr(p, 'Name') || '',
        background: attr(p, 'Background') === '1',
        width: cell('PageWidth') || 8.5,
        height: cell('PageHeight') || 11,
        sheets: [],
        connects: []
      };
      if (target && zip.file(target)) {
        const c = parseXml(await zip.file(target).async('string'));
        page.sheets = kids(kid(c, 'Shapes'), 'Shape').map(sheetFromXml);
        for (const cn of kids(kid(c, 'Connects'), 'Connect')) {
          page.connects.push({
            from: attr(cn, 'FromSheet'), fromCell: attr(cn, 'FromCell') || '',
            to: attr(cn, 'ToSheet'), toCell: attr(cn, 'ToCell') || ''
          });
        }
      }
      // comments go into the shape's data
      if (comments.size) {
        const put = (s) => {
          const list = comments.get(`${page.id}:${s.id}`);
          if (list) list.forEach(t => s.props.push({ key: 'comment', label: 'Şərh', value: t }));
          s.children.forEach(put);
        };
        page.sheets.forEach(put);
      }
      pages.push(page);
    }
  }
  return { format: 'vsdx', pages, masters };
}
