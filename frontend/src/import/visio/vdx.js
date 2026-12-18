// vdx.js: Visio 2003-2010 XML drawings (.vdx, .vtx templates, .vsx stencils). One XML file:
// <VisioDocument> → <Colors>, <Masters>, <Pages>. Cells are child elements here
// (<XForm><PinX>1.5</PinX>…) instead of <Cell N V/> as in .vsdx, so they are read into the
// same sheet objects the .vsdx reader makes.
import { parseXml, kids, kid, attr, num, textOf, local } from '../xml.js';

const CELL_GROUPS = ['XForm', 'XForm1D', 'Line', 'Fill', 'Misc', 'TextBlock', 'Protection', 'Group'];
const GEOM_ROWS = new Set(['MoveTo', 'LineTo', 'ArcTo', 'EllipticalArcTo', 'Ellipse', 'NURBSTo', 'PolylineTo',
  'SplineStart', 'SplineKnot', 'InfiniteLine', 'RelMoveTo', 'RelLineTo', 'RelCubBezTo', 'RelQuadBezTo', 'RelEllipticalArcTo']);

function colourTable(root) {
  const t = new Map();
  for (const c of kids(kid(root, 'Colors'), 'ColorEntry')) t.set(String(attr(c, 'IX')), attr(c, 'RGB'));
  return t;
}

function sheetFromVdx(el, colours) {
  const sh = {
    id: attr(el, 'ID'),
    type: attr(el, 'Type') || 'Shape',
    nameU: attr(el, 'NameU') || '',
    name: attr(el, 'Name') || '',
    master: attr(el, 'Master'),
    masterShape: attr(el, 'MasterShape'),
    styles: { line: attr(el, 'LineStyle'), fill: attr(el, 'FillStyle'), text: attr(el, 'TextStyle') },
    cells: {}, geoms: [], text: null, user: {}, props: [], children: [],
    del: attr(el, 'Del') === '1'
  };
  const colourCell = (v) => {
    if (v == null) return v;
    const s = String(v).trim();
    if (/^#/.test(s)) return s;
    if (/^\d+$/.test(s) && colours.has(s)) return colours.get(s);
    return s;
  };
  for (const c of kids(el)) {
    const n = local(c);
    if (CELL_GROUPS.includes(n)) {
      for (const cc of kids(c)) {
        const k = local(cc);
        const v = textOf(cc).trim();
        sh.cells[k] = /Color|Foregnd|Bkgnd/.test(k) ? colourCell(v) : v;
      }
    } else if (n === 'Geom') {
      const g = { ix: num(attr(c, 'IX')) ?? sh.geoms.length, del: attr(c, 'Del') === '1', cells: {}, rows: new Map() };
      for (const r of kids(c)) {
        const rn = local(r);
        if (rn === 'NoFill' || rn === 'NoLine' || rn === 'NoShow' || rn === 'NoSnap') { g.cells[rn] = textOf(r).trim(); continue; }
        if (!GEOM_ROWS.has(rn)) continue;
        const ix = num(attr(r, 'IX')) ?? g.rows.size + 1;
        const row = { t: rn, del: attr(r, 'Del') === '1', cells: {} };
        for (const rc of kids(r)) row.cells[local(rc)] = textOf(rc).trim();
        // PolylineTo keeps its points in the formula of A
        if (rn === 'PolylineTo') { const a = kid(r, 'A'); if (a && attr(a, 'F')) row.cells.A = attr(a, 'F'); }
        g.rows.set(ix, row);
      }
      sh.geoms.push(g);
    } else if (n === 'Text') {
      sh.text = textOf(c);
    } else if (n === 'User') {
      const v = kid(c, 'Value');
      sh.user[attr(c, 'NameU') || attr(c, 'Name') || ''] = v ? textOf(v).trim() : '';
    } else if (n === 'Prop') {
      if (attr(c, 'Del') === '1') continue;
      const label = textOf(kid(c, 'Label')).trim() || attr(c, 'NameU') || '';
      sh.props.push({ key: attr(c, 'NameU') || label, label, value: textOf(kid(c, 'Value')).trim() });
    } else if (n === 'Char') {
      if (String(attr(c, 'IX') || '0') === '0') {
        const col = kid(c, 'Color'); const size = kid(c, 'Size');
        if (col) sh.cells['Char.Color'] = colourCell(textOf(col).trim());
        if (size) sh.cells['Char.Size'] = textOf(size).trim();
      }
    } else if (n === 'Shapes') {
      for (const s of kids(c, 'Shape')) sh.children.push(sheetFromVdx(s, colours));
    }
  }
  return sh;
}

export function readVdx(text) {
  const root = parseXml(text);
  if (local(root) !== 'VisioDocument') throw new Error('Bu XML faylı Visio sənədi deyil.');
  const colours = colourTable(root);
  const masters = new Map();
  for (const m of kids(kid(root, 'Masters'), 'Master')) {
    const entry = { id: attr(m, 'ID'), nameU: attr(m, 'NameU') || '', name: attr(m, 'Name') || '', shapes: new Map(), top: null };
    const tops = kids(kid(m, 'Shapes'), 'Shape').map(s => sheetFromVdx(s, colours));
    entry.top = tops[0] || null;
    const index = (s) => { entry.shapes.set(s.id, s); s.children.forEach(index); };
    tops.forEach(index);
    masters.set(entry.id, entry);
  }
  const pages = [];
  for (const p of kids(kid(root, 'Pages'), 'Page')) {
    const props = kid(kid(p, 'PageSheet'), 'PageProps');
    const pv = (k) => num(textOf(kid(props, k)).trim());
    pages.push({
      id: attr(p, 'ID'),
      name: attr(p, 'NameU') || attr(p, 'Name') || `Səhifə ${pages.length + 1}`,
      nameLocal: attr(p, 'Name') || '',
      background: attr(p, 'Background') === '1',
      width: pv('PageWidth') || 8.5,
      height: pv('PageHeight') || 11,
      sheets: kids(kid(p, 'Shapes'), 'Shape').map(s => sheetFromVdx(s, colours)),
      connects: kids(kid(p, 'Connects'), 'Connect').map(cn => ({
        from: attr(cn, 'FromSheet'), fromCell: attr(cn, 'FromCell') || '',
        to: attr(cn, 'ToSheet'), toCell: attr(cn, 'ToCell') || ''
      }))
    });
  }
  return { format: 'vdx', pages, masters };
}
