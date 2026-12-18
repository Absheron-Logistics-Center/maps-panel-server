// vsdxWriter.js: diagrams -> a Visio file (.vsdx) (1.8.38, real Visio shapes since 1.8.41).
//
// Every box is an instance of a Visio master (vsdxMasters.js: Process, Decision, Data, Document,
// Terminator, Off-page reference ...) with formula geometry and connection points, and every arrow
// is a "Dynamic connector" glued to its two shapes: in Visio you move a box and its arrows follow.
// The routes are the same lines the canvas and the PDF draw (edgeGeometry points), so the file
// opens looking like the app. Lanes are the app's solid coloured rails with the white titles.
// Long diagrams can be split into pages like Çap et; an arrow to another page meets an off-page
// reference with the same letter on both pages.
// Units: Visio uses inches with y going UP; the app uses px with y going DOWN (96 px = 1 in).
import JSZip from 'jszip';
import { nodeView } from '../nodeStyle.js';
import { edgeGeometry, endpointOffsets, effectiveVia, stalePaths } from '../DiagramCanvas.jsx';
import { asColorString, contrastTextColor } from '../colorUtils.js';
import { laneLabelLayout } from '../laneLabelLayout.js';
import { MASTERS, masterFor, evalF } from './vsdxMasters.js';

const PX = 96;
const PRIMARY = '#3a7894';
const TEXT = '#243f4f';
const STROKE_BG = '#ffffff';
const LANE_LINE = '#e3e9ee';
const RAIL_W = 56;
const HEAD = 56;           // room above the diagram for its title
const PAD = 24;

const xml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r4 = (v) => Math.round(v * 10000) / 10000;
const inch = (px) => r4(px / PX);
const cell = (n, v, extra = '') => `<Cell N="${n}" V="${typeof v === 'number' ? r4(v) : xml(v)}"${extra}/>`;
const cellF = (n, v, f) => cell(n, v, ` F="${xml(f)}"`);

// master ids in the file: the shape masters, then the connector
const REAL = MASTERS.filter(m => !m.alias);
const MASTER_ID = new Map(REAL.map((m, i) => [m.key, i + 2]));
const CONNECTOR_ID = REAL.length + 2;

// room the text keeps from the box edge (share of width / height): slanted and pointed shapes
// have less room at their sides than their bounding box
const TEXT_INSET = {
  diamond: [0.2, 0.2], parallelogram: [0.17, 0.04], trapezoid: [0.18, 0.04], preparation: [0.14, 0.04],
  manualinput: [0.04, 0.2], triangledown: [0.24, 0.28], extract: [0.24, 0.3], offpage: [0.06, 0.24],
  circle: [0.16, 0.16], display: [0.14, 0.04], looplimit: [0.06, 0.2], database: [0.04, 0.2],
  document: [0.04, 0.1], documents: [0.06, 0.16], subprocess: [0.08, 0.03], storage: [0.12, 0.18], pill: [0.1, 0.03]
};

/* ---------- pieces of a shape ---------- */
function geometryXml(master, W, H) {
  return master.sections.map((sec, ix) => {
    const rows = sec.rows.map((r, i) => {
      const X = cellF('X', evalF(r.x, W, H), r.x), Y = cellF('Y', evalF(r.y, W, H), r.y);
      if (r.t === 'E') {
        return `<Row T="Ellipse" IX="${i + 1}">${X}${Y}${cellF('A', evalF(r.a, W, H), r.a)}${cellF('B', evalF(r.b, W, H), r.b)}${cellF('C', evalF(r.c, W, H), r.c)}${cellF('D', evalF(r.d, W, H), r.d)}</Row>`;
      }
      if (r.t === 'A') return `<Row T="ArcTo" IX="${i + 1}">${X}${Y}${cellF('A', evalF(r.a, W, H), r.a)}</Row>`;
      return `<Row T="${r.t === 'M' ? 'MoveTo' : 'LineTo'}" IX="${i + 1}">${X}${Y}</Row>`;
    }).join('');
    return `<Section N="Geometry" IX="${ix}">${cell('NoFill', sec.noFill ? 1 : 0)}${cell('NoLine', 0)}${cell('NoShow', 0)}${cell('NoSnap', 0)}${rows}</Section>`;
  }).join('');
}

// a glue point in the middle of each side
function connectionsXml(W, H) {
  const pts = [['Width*0.5', 'Height'], ['Width', 'Height*0.5'], ['Width*0.5', '0'], ['0', 'Height*0.5']];
  return `<Section N="Connection">${pts.map(([x, y], i) => `<Row T="Connection" IX="${i}">${cellF('X', evalF(x, W, H), x)}${cellF('Y', evalF(y, W, H), y)}${cell('DirX', 0)}${cell('DirY', 0)}${cell('Type', 0)}</Row>`).join('')}</Section>`;
}

function textCells({ W, H, inset, size, color, bold, align }) {
  return cell('VerticalAlign', 1)
    + cell('LeftMargin', inset ? Math.max(0.05, W * inset[0]) : 0.05) + cell('RightMargin', inset ? Math.max(0.05, W * inset[0]) : 0.05)
    + cell('TopMargin', inset ? Math.max(0.03, H * inset[1]) : 0.03) + cell('BottomMargin', inset ? Math.max(0.03, H * inset[1]) : 0.03)
    + `<Section N="Character"><Row IX="0">${cell('Font', 'Calibri')}${cell('Color', color)}${cell('Size', r4(size / 72))}${cell('Style', bold ? 1 : 0)}</Row></Section>`
    + `<Section N="Paragraph"><Row IX="0">${cell('HorzAlign', align)}</Row></Section>`;
}

/** A box: an instance of its master, at its place, in its colours. */
function boxXml(id, n, { pageH, dx, dy, theme }) {
  const { shape, style } = nodeView(n);
  const m = masterFor(shape);
  const accent = asColorString(n.color) || asColorString(theme.node) || PRIMARY;
  const solid = style === 'solid' && shape !== 'annotation';
  const W = Math.max(inch(n.w), 0.05), H = Math.max(inch(n.h), 0.05);
  const num = n.hideNum ? '' : String(n.id ?? '');
  const text = [num, String(n.text || '').trim()].filter(Boolean).join('   ');
  return `<Shape ID="${id}" NameU="${xml(m.nameU)}.${id}" Name="${xml(m.nameU)}.${id}" Type="Shape" Master="${MASTER_ID.get(m.key)}">`
    + cell('PinX', inch(n.x + dx + n.w / 2)) + cell('PinY', inch(pageH - (n.y + dy + n.h / 2))) + cell('Width', W) + cell('Height', H)
    + cellF('LocPinX', W / 2, 'Width*0.5') + cellF('LocPinY', H / 2, 'Height*0.5') + cell('Angle', 0)
    + cell('FillForegnd', shape === 'annotation' ? '#ffffff' : (solid ? accent : STROKE_BG)) + cell('FillPattern', shape === 'annotation' ? 0 : 1)
    + cell('LineColor', accent) + cell('LineWeight', r4((solid ? 0.75 : 1.5) / 72)) + cell('LinePattern', style === 'dashed' ? 2 : 1)
    + textCells({ W, H, inset: TEXT_INSET[shape] || null, size: 8, color: solid ? contrastTextColor(accent) : TEXT, bold: false, align: shape === 'annotation' ? 0 : 1 })
    + geometryXml(m, W, H) + connectionsXml(W, H)
    + (text ? `<Text>${xml(text)}</Text>` : '')
    + '</Shape>';
}

/** A plain shape (title, lane row, lane rail): its own rectangle, no master. */
function plainXml(id, { x, y, w, h, pageH, fill, line, lineW = 1, text = '', textColor = TEXT, size = 8, bold = false, align = 1, rounding = 0, textAngle = 0, name }) {
  const W = Math.max(inch(w), 0.01), H = Math.max(inch(h), 0.01);
  const txt = textAngle
    ? cellF('TxtPinX', W / 2, 'Width*0.5') + cellF('TxtPinY', H / 2, 'Height*0.5') + cell('TxtWidth', H) + cell('TxtHeight', W)
      + cell('TxtLocPinX', H / 2) + cell('TxtLocPinY', W / 2) + cell('TxtAngle', textAngle)
    : '';
  return `<Shape ID="${id}" NameU="${xml(name)}" Name="${xml(name)}" Type="Shape" LineStyle="0" FillStyle="0" TextStyle="0">`
    + cell('PinX', inch(x + w / 2)) + cell('PinY', inch(pageH - (y + h / 2))) + cell('Width', W) + cell('Height', H)
    + cellF('LocPinX', W / 2, 'Width*0.5') + cellF('LocPinY', H / 2, 'Height*0.5') + cell('Angle', 0)
    + cell('FillForegnd', fill || '#ffffff') + cell('FillPattern', fill ? 1 : 0)
    + cell('LineColor', line || '#000000') + cell('LineWeight', r4(lineW / 72)) + cell('LinePattern', line ? 1 : 0)
    + (rounding ? cell('Rounding', inch(rounding)) : '') + txt
    + textCells({ W, H, inset: null, size, color: textColor, bold, align })
    + (fill || line ? geometryXml({ sections: [{ rows: [
      { t: 'M', x: '0', y: '0' }, { t: 'L', x: 'Width', y: '0' }, { t: 'L', x: 'Width', y: 'Height' }, { t: 'L', x: '0', y: 'Height' }, { t: 'L', x: '0', y: '0' }
    ] }] }, W, H) : '')
    + (text ? `<Text>${xml(text)}</Text>` : '')
    + '</Shape>';
}

/**
 * An arrow: a Dynamic connector glued to its two shapes (fromId / toId), drawn along the app's
 * route. Returns { xml, connects }.
 */
function connectorXml(id, pts, pageH, { fromId, toId, color, dash, startArrow, endArrow, label, labelPt }) {
  const P = pts.map(p => ({ x: inch(p.x), y: inch(pageH - p.y) }));
  const b = P[0], e = P[P.length - 1];
  const ang = Math.atan2(e.y - b.y, e.x - b.x);
  const len = Math.max(0.01, Math.hypot(e.x - b.x, e.y - b.y));
  const cos = Math.cos(ang), sin = Math.sin(ang);
  const local = (q) => ({ x: (q.x - b.x) * cos + (q.y - b.y) * sin, y: -(q.x - b.x) * sin + (q.y - b.y) * cos });
  const rows = P.map((q, i) => { const l = local(q); return `<Row T="${i ? 'LineTo' : 'MoveTo'}" IX="${i + 1}">${cell('X', l.x)}${cell('Y', l.y)}</Row>`; }).join('');
  const glueB = fromId != null, glueE = toId != null;
  let txt = '';
  if (label) {
    const lp = local({ x: inch(labelPt.x), y: inch(pageH - labelPt.y) });
    const tw = Math.max(0.3, label.length * 0.065 + 0.12);
    txt = cell('TxtPinX', lp.x) + cell('TxtPinY', lp.y) + cell('TxtWidth', tw) + cell('TxtHeight', 0.19) + cell('TxtLocPinX', tw / 2) + cell('TxtLocPinY', 0.095) + cell('TxtAngle', -ang);
  }
  const xmlStr = `<Shape ID="${id}" NameU="Dynamic connector.${id}" Name="Dynamic connector.${id}" Type="Shape" Master="${CONNECTOR_ID}">`
    + cellF('PinX', (b.x + e.x) / 2, 'GUARD((BeginX+EndX)/2)') + cellF('PinY', (b.y + e.y) / 2, 'GUARD((BeginY+EndY)/2)')
    + cellF('Width', len, 'GUARD(SQRT((EndX-BeginX)^2+(EndY-BeginY)^2))') + cell('Height', 0)
    + cellF('LocPinX', len / 2, 'GUARD(Width*0.5)') + cellF('LocPinY', 0, 'GUARD(Height*0.5)')
    + cellF('Angle', ang, 'GUARD(ATAN2(EndY-BeginY,EndX-BeginX))')
    + (glueB ? cellF('BeginX', b.x, '_WALKGLUE(BegTrigger,EndTrigger,WalkPreference)') + cellF('BeginY', b.y, '_WALKGLUE(BegTrigger,EndTrigger,WalkPreference)') : cell('BeginX', b.x) + cell('BeginY', b.y))
    + (glueE ? cellF('EndX', e.x, '_WALKGLUE(EndTrigger,BegTrigger,WalkPreference)') + cellF('EndY', e.y, '_WALKGLUE(EndTrigger,BegTrigger,WalkPreference)') : cell('EndX', e.x) + cell('EndY', e.y))
    + (glueB ? cellF('BegTrigger', 2, `_XFTRIGGER(Sheet.${fromId}!EventXFMod)`) : '')
    + (glueE ? cellF('EndTrigger', 2, `_XFTRIGGER(Sheet.${toId}!EventXFMod)`) : '')
    + cell('ObjType', 2) + cell('ShapeRouteStyle', 1) + cell('ConLineRouteExt', 1)
    + cell('LineColor', color) + cell('LineWeight', r4(1.5 / 72)) + cell('LinePattern', dash ? 2 : 1)
    + cell('BeginArrow', startArrow ? 4 : 0) + cell('EndArrow', endArrow ? 4 : 0) + cell('BeginArrowSize', 1) + cell('EndArrowSize', 1)
    + cell('Rounding', 0.0625) + cell('TextBkgnd', '#ffffff') + txt
    + (label ? `<Section N="Character"><Row IX="0">${cell('Font', 'Calibri')}${cell('Color', TEXT)}${cell('Size', r4(7 / 72))}</Row></Section>` : '')
    + `<Section N="Geometry" IX="0">${cell('NoFill', 1)}${cell('NoLine', 0)}${cell('NoShow', 0)}${rows}</Section>`
    + (label ? `<Text>${xml(label)}</Text>` : '')
    + '</Shape>';
  const connects = [];
  if (glueB) connects.push(`<Connect FromSheet="${id}" FromCell="BeginX" FromPart="9" ToSheet="${fromId}" ToCell="PinX" ToPart="3"/>`);
  if (glueE) connects.push(`<Connect FromSheet="${id}" FromCell="EndX" FromPart="12" ToSheet="${toId}" ToCell="PinX" ToPart="3"/>`);
  return { xml: xmlStr, connects };
}

/* ---------- pages ---------- */
// Visio page width for one printed sheet: the print picture's sheet (1032 px landscape) at its
// smallest zoom (0.55), the same cut as Çap et; the lane titles come again on every page
const SHEET_W = Math.round(1032 / 0.55);

/** Where a long diagram is cut: near even steps, in a gap between boxes (like Çap et). */
function cutsFor(nodes, W, split) {
  const x0 = RAIL_W, contentW = W - RAIL_W;
  const n = split ? Math.max(1, Math.ceil(contentW / (SHEET_W - RAIL_W))) : 1;
  const cuts = [x0];
  const inside = (x) => nodes.some(nd => x > nd.x - 14 && x < nd.x + nd.w + 14);
  for (let k = 1; k < n; k++) {
    const target = x0 + (contentW * k) / n, slack = contentW / n / 3;
    let best = target;
    for (let d = 0; d <= slack; d += 6) {
      if (!inside(target + d)) { best = target + d; break; }
      if (!inside(target - d)) { best = target - d; break; }
    }
    cuts.push(Math.round(Math.max(cuts[k - 1] + 120, best)));
  }
  cuts.push(W);
  return cuts;
}

/** One diagram -> one or more Visio pages: [{ suffix, width, height, xml }] */
function diagramPages(process, { split = false } = {}) {
  const nodes = process.nodes || [];
  const lanes = [...(process.lanes || [])].sort((a, b) => (a.y || 0) - (b.y || 0));
  const theme = process.theme || {};
  const laneAccent = asColorString(theme.lane) || PRIMARY;
  const edgeColor = asColorString(theme.edge) || PRIMARY;
  const right = nodes.length ? Math.max(...nodes.map(n => (n.x || 0) + (n.w || 0))) : 400;
  const bottom = lanes.length ? Math.max(...lanes.map(l => (l.y || 0) + (l.h || 0))) : (nodes.length ? Math.max(...nodes.map(n => (n.y || 0) + (n.h || 0))) : 300);
  const W = Math.ceil(right + PAD);
  const cuts = cutsFor(nodes, W, split);
  const nPages = cuts.length - 1;
  const pageOf = (n) => { const c = n.x + n.w / 2; for (let k = 0; k < nPages; k++) if (c < cuts[k + 1]) return k; return nPages - 1; };
  const byId = Object.fromEntries(nodes.map(n => [String(n.id), n]));

  // routes once, for the whole diagram (the same lines as the canvas / PDF)
  let offsets = [], rerouted = {};
  try { offsets = endpointOffsets(process); } catch { /* plain ends */ }
  try { rerouted = stalePaths(process) || {}; } catch { /* plain routes */ }
  const routes = (process.edges || []).map((e, i) => {
    const from = byId[String(e.from)], to = byId[String(e.to)];
    if (!from || !to) return null;
    try {
      const eo = offsets[i] || { fromOff: 0, toOff: 0 };
      const g = edgeGeometry(from, to, e.s || 'right', e.e || 'left', effectiveVia(e, from, to) || rerouted[i] || null, nodes.filter(n => n !== from && n !== to), eo.fromOff, eo.toOff);
      return { e, from, to, pts: g.points || [], mid: g.mid };
    } catch { return null; }
  });

  // arrows that go on to another page meet an off-page reference on each side, with the same letter
  const letter = (k) => (k < 26 ? String.fromCharCode(65 + k) : `${String.fromCharCode(65 + Math.floor(k / 26) - 1)}${String.fromCharCode(65 + (k % 26))}`);
  let nLetter = 0;
  const cross = new Map();
  routes.forEach((r, i) => { if (r && pageOf(r.from) !== pageOf(r.to)) cross.set(i, letter(nLetter++)); });

  const pages = [];
  for (let k = 0; k < nPages; k++) {
    const a = cuts[k], b = cuts[k + 1];
    const dx = RAIL_W - a;                    // diagram x -> page x (the rail comes first on every page)
    const pw = RAIL_W + (b - a) + (nPages > 1 ? 70 : 0);
    const H = Math.ceil(bottom + PAD + HEAD);
    const dy = HEAD;
    const shapes = [], connects = [];
    let id = 1;
    const title = [process.title, process.subtitle].filter(Boolean).join('\n') + (nPages > 1 ? `\n(səhifə ${k + 1} / ${nPages})` : '');
    shapes.push(plainXml(id++, { x: 0, y: 6, w: Math.min(pw, 1400), h: 46, pageH: H, fill: null, line: null, text: title, size: 12, bold: true, align: 0, name: 'Başlıq' }));

    // lanes: the row line, then the solid coloured rail with the white title (as in the editor)
    for (const l of lanes) {
      shapes.push(plainXml(id++, { x: 0, y: l.y + dy, w: pw, h: l.h, pageH: H, fill: null, line: LANE_LINE, lineW: 0.75, name: `Panel: ${l.label || ''}` }));
      let size = 11, lines = [String(l.label || '')];
      try { const lay = laneLabelLayout(String(l.label || ''), l.h); size = lay.size; lines = lay.lines; } catch { /* plain label */ }
      shapes.push(plainXml(id++, {
        x: 1, y: l.y + dy + 1, w: RAIL_W - 2, h: Math.max(4, l.h - 2), pageH: H, rounding: 6,
        fill: laneAccent, line: '#ffffff', lineW: 1.5, text: lines.join('\n'), size: size * 0.75, bold: true,
        textColor: contrastTextColor(laneAccent), textAngle: Math.PI / 2, name: `Panel adı: ${l.label || ''}`
      }));
    }

    // boxes first (their sheet ids are needed for gluing); drawn above the connectors by order below
    const boxIds = new Map();
    const boxes = [];
    for (const n of nodes) {
      if (pageOf(n) !== k) continue;
      boxIds.set(String(n.id), null);
      boxes.push(n);
    }
    const reserved = id;                       // connectors and markers get ids after the boxes
    boxes.forEach((n, i) => boxIds.set(String(n.id), reserved + i));
    id = reserved + boxes.length;
    const boxXmls = boxes.map((n, i) => boxXml(reserved + i, n, { pageH: H, dx, dy, theme }));

    const used = [];
    const markerAt = (x, y) => {
      let yy = y;
      while (used.some(u => Math.abs(u.x - x) < 40 && Math.abs(u.y - yy) < 38)) yy += 38;
      used.push({ x, y: yy });
      return yy;
    };
    const markers = [];
    const marker = (x, y, text) => {
      const mid = id++;
      markers.push(boxXml(mid, { id: text, text: '', hideNum: false, type: 'offpage', style: 'stroke', x: x - 15 - dx, y: y - 17 - dy, w: 30, h: 34 }, { pageH: H, dx, dy, theme: { node: edgeColor } }));
      return mid;
    };
    const lines = [];

    routes.forEach((r, i) => {
      if (!r || r.pts.length < 2) return;
      const pf = pageOf(r.from), pt = pageOf(r.to);
      if (pf !== k && pt !== k) return;
      const col = asColorString(r.e.color) || edgeColor;
      const arrow = r.e.arrow || 'end';
      const P = (p) => ({ x: p.x + dx, y: p.y + dy });
      const label = r.e.label && String(r.e.label).trim() ? String(r.e.label) : '';
      if (pf === pt) {
        const c = connectorXml(id++, r.pts.map(P), H, {
          fromId: boxIds.get(String(r.from.id)), toId: boxIds.get(String(r.to.id)), color: col, dash: !!r.e.dashed,
          startArrow: arrow === 'start' || arrow === 'both', endArrow: arrow === 'end' || arrow === 'both',
          label, labelPt: r.mid ? P(r.mid) : null
        });
        lines.push(c.xml); connects.push(...c.connects);
        return;
      }
      const L = cross.get(i);
      const forward = pt > pf;
      if (pf === k) {
        const s0 = P(r.pts[0]);
        const mx = forward ? pw - 32 : RAIL_W + 26;
        const side = r.e.s || 'right';
        const lift = side === 'top' ? -24 : side === 'bottom' ? 24 : 0;
        const my = markerAt(mx, s0.y + lift);
        const path = side === 'top' || side === 'bottom'
          ? [s0, { x: s0.x, y: my }, { x: mx + (forward ? -15 : 15), y: my }]
          : [s0, { x: (s0.x + mx) / 2, y: s0.y }, { x: (s0.x + mx) / 2, y: my }, { x: mx + (forward ? -15 : 15), y: my }];
        const mid = marker(mx, my, L);
        const c = connectorXml(id++, path, H, { fromId: boxIds.get(String(r.from.id)), toId: mid, color: col, dash: !!r.e.dashed, endArrow: true, label, labelPt: { x: (s0.x + mx) / 2, y: my - 14 } });
        lines.push(c.xml); connects.push(...c.connects);
      } else {
        const e0 = P(r.pts[r.pts.length - 1]);
        const mx = forward ? RAIL_W + 26 : pw - 32;
        const side = r.e.e || 'left';
        const lift = side === 'top' ? -30 : side === 'bottom' ? 30 : 0;
        const my = markerAt(mx, e0.y + lift);
        const startX = mx + (forward ? 15 : -15);
        const path = side === 'top' || side === 'bottom'
          ? [{ x: startX, y: my }, { x: e0.x, y: my }, e0]
          : [{ x: startX, y: my }, { x: (startX + e0.x) / 2, y: my }, { x: (startX + e0.x) / 2, y: e0.y }, e0];
        const mid = marker(mx, my, L);
        const c = connectorXml(id++, path, H, { fromId: mid, toId: boxIds.get(String(r.to.id)), color: col, dash: !!r.e.dashed, endArrow: arrow === 'end' || arrow === 'both' });
        lines.push(c.xml); connects.push(...c.connects);
      }
    });

    pages.push({
      suffix: nPages > 1 ? ` (${k + 1})` : '',
      width: inch(pw), height: inch(H),
      xml: `<?xml version="1.0" encoding="utf-8"?><PageContents xmlns="http://schemas.microsoft.com/office/visio/2012/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xml:space="preserve">`
        + `<Shapes>${shapes.join('')}${lines.join('')}${boxXmls.join('')}${markers.join('')}</Shapes>`
        + (connects.length ? `<Connects>${connects.join('')}</Connects>` : '')
        + `</PageContents>`
    });
  }
  return pages;
}

/* ---------- masters (the document stencil) ---------- */
const guid = (n) => `{${(0x1000 + n).toString(16).toUpperCase().padStart(8, '0')}-4D50-4150-8000-${String(n).padStart(12, '0')}}`;
function masterContents(m) {
  const W = 1, H = 0.5;
  return `<?xml version="1.0" encoding="utf-8"?><MasterContents xmlns="http://schemas.microsoft.com/office/visio/2012/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xml:space="preserve"><Shapes>`
    + `<Shape ID="5" NameU="${xml(m.nameU)}" Name="${xml(m.nameU)}" Type="Shape" LineStyle="0" FillStyle="0" TextStyle="0">`
    + cell('PinX', W / 2) + cell('PinY', H / 2) + cell('Width', W) + cell('Height', H)
    + cellF('LocPinX', W / 2, 'Width*0.5') + cellF('LocPinY', H / 2, 'Height*0.5') + cell('Angle', 0)
    + cell('FillForegnd', PRIMARY) + cell('FillPattern', 1) + cell('LineColor', PRIMARY) + cell('LineWeight', r4(0.75 / 72)) + cell('LinePattern', 1)
    + textCells({ W, H, inset: TEXT_INSET[m.key] || null, size: 8, color: '#ffffff', bold: false, align: m.key === 'annotation' ? 0 : 1 })
    + geometryXml(m, W, H) + connectionsXml(W, H)
    + '</Shape></Shapes></MasterContents>';
}
function connectorMasterContents() {
  return `<?xml version="1.0" encoding="utf-8"?><MasterContents xmlns="http://schemas.microsoft.com/office/visio/2012/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xml:space="preserve"><Shapes>`
    + `<Shape ID="5" NameU="Dynamic connector" Name="Dynamic connector" Type="Shape" LineStyle="0" FillStyle="0" TextStyle="0">`
    + cellF('PinX', 0.5, 'GUARD((BeginX+EndX)/2)') + cellF('PinY', 0, 'GUARD((BeginY+EndY)/2)')
    + cellF('Width', 1, 'GUARD(SQRT((EndX-BeginX)^2+(EndY-BeginY)^2))') + cell('Height', 0)
    + cellF('LocPinX', 0.5, 'GUARD(Width*0.5)') + cellF('LocPinY', 0, 'GUARD(Height*0.5)') + cellF('Angle', 0, 'GUARD(ATAN2(EndY-BeginY,EndX-BeginX))')
    + cell('BeginX', 0) + cell('BeginY', 0) + cell('EndX', 1) + cell('EndY', 0)
    + cell('ObjType', 2) + cell('ShapeRouteStyle', 1) + cell('ConLineRouteExt', 1)
    + cell('LineColor', PRIMARY) + cell('LineWeight', r4(1.5 / 72)) + cell('LinePattern', 1) + cell('EndArrow', 4) + cell('EndArrowSize', 1)
    + cell('TextBkgnd', '#ffffff')
    + `<Section N="Geometry" IX="0">${cell('NoFill', 1)}${cell('NoLine', 0)}${cell('NoShow', 0)}<Row T="MoveTo" IX="1">${cell('X', 0)}${cell('Y', 0)}</Row><Row T="LineTo" IX="2">${cellF('X', 1, 'Width')}${cell('Y', 0)}</Row></Section>`
    + '</Shape></Shapes></MasterContents>';
}
function mastersParts() {
  const list = [...REAL.map(m => ({ id: MASTER_ID.get(m.key), nameU: m.nameU, contents: masterContents(m) })), { id: CONNECTOR_ID, nameU: 'Dynamic connector', contents: connectorMasterContents() }];
  const index = `<?xml version="1.0" encoding="utf-8"?><Masters xmlns="http://schemas.microsoft.com/office/visio/2012/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xml:space="preserve">`
    + list.map((m, i) => `<Master ID="${m.id}" NameU="${xml(m.nameU)}" Name="${xml(m.nameU)}" Prompt="" IconSize="1" AlignName="2" MatchByName="0" IconUpdate="1" UniqueID="${guid(m.id)}" BaseID="${guid(m.id + 500)}" PatternFlags="0" Hidden="0" MasterType="2">`
      + `<PageSheet LineStyle="0" FillStyle="0" TextStyle="0">${cell('PageWidth', 1)}${cell('PageHeight', 1)}${cell('PageScale', 1, ' U="IN_F"')}${cell('DrawingScale', 1, ' U="IN_F"')}</PageSheet><Rel r:id="rId${i + 1}"/></Master>`).join('')
    + '</Masters>';
  const rels = `<?xml version="1.0" encoding="utf-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + list.map((m, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.microsoft.com/visio/2010/relationships/master" Target="master${i + 1}.xml"/>`).join('')
    + '</Relationships>';
  return { list, index, rels };
}

/* ---------- the package ---------- */
const DOC_XML = `<?xml version="1.0" encoding="utf-8"?>
<VisioDocument xmlns="http://schemas.microsoft.com/office/visio/2012/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xml:space="preserve">
<DocumentSettings TopPage="0" DefaultTextStyle="0" DefaultLineStyle="0" DefaultFillStyle="0" DefaultGuideStyle="0"><GlueSettings>9</GlueSettings><SnapSettings>65847</SnapSettings><SnapExtensions>34</SnapExtensions><SnapAngles/><DynamicGridEnabled>1</DynamicGridEnabled><ProtectStyles>0</ProtectStyles><ProtectShapes>0</ProtectShapes><ProtectMasters>0</ProtectMasters><ProtectBkgnds>0</ProtectBkgnds></DocumentSettings>
<Colors><ColorEntry IX="0" RGB="#000000"/><ColorEntry IX="1" RGB="#FFFFFF"/></Colors>
<FaceNames><FaceName NameU="Calibri" UnicodeRanges="-536859905 -1073732485 9 0" CharSets="536871423 0" Panos="2 15 5 2 2 2 4 3 2 4" Flags="325"/></FaceNames>
<StyleSheets><StyleSheet ID="0" NameU="No Style" Name="No Style">
<Cell N="EnableLineProps" V="1"/><Cell N="EnableFillProps" V="1"/><Cell N="EnableTextProps" V="1"/><Cell N="HideForApply" V="0"/>
<Cell N="LineWeight" V="0.01041666666666667"/><Cell N="LineColor" V="0"/><Cell N="LinePattern" V="1"/><Cell N="Rounding" V="0"/><Cell N="EndArrowSize" V="2"/><Cell N="BeginArrow" V="0"/><Cell N="EndArrow" V="0"/><Cell N="LineCap" V="0"/><Cell N="BeginArrowSize" V="2"/><Cell N="LineColorTrans" V="0"/><Cell N="CompoundType" V="0"/>
<Cell N="FillForegnd" V="1"/><Cell N="FillBkgnd" V="0"/><Cell N="FillPattern" V="1"/><Cell N="ShdwForegnd" V="0"/><Cell N="ShdwPattern" V="0"/><Cell N="FillForegndTrans" V="0"/><Cell N="FillBkgndTrans" V="0"/><Cell N="ShdwForegndTrans" V="0"/><Cell N="ShapeShdwType" V="0"/>
<Cell N="LeftMargin" V="0"/><Cell N="RightMargin" V="0"/><Cell N="TopMargin" V="0"/><Cell N="BottomMargin" V="0"/><Cell N="VerticalAlign" V="1"/><Cell N="TextBkgnd" V="0"/><Cell N="DefaultTabStop" V="0.5"/><Cell N="TextDirection" V="0"/><Cell N="TextBkgndTrans" V="0"/>
<Section N="Character"><Row IX="0"><Cell N="Font" V="Calibri"/><Cell N="Color" V="0"/><Cell N="Style" V="0"/><Cell N="Case" V="0"/><Cell N="Pos" V="0"/><Cell N="FontScale" V="1"/><Cell N="Size" V="0.1666666666666667"/><Cell N="DblUnderline" V="0"/><Cell N="Overline" V="0"/><Cell N="Strikethru" V="0"/><Cell N="Letterspace" V="0"/><Cell N="ColorTrans" V="0"/><Cell N="LangID" V="en-US"/></Row></Section>
<Section N="Paragraph"><Row IX="0"><Cell N="IndFirst" V="0"/><Cell N="IndLeft" V="0"/><Cell N="IndRight" V="0"/><Cell N="SpLine" V="-1.2"/><Cell N="SpBefore" V="0"/><Cell N="SpAfter" V="0"/><Cell N="HorzAlign" V="1"/><Cell N="Bullet" V="0"/><Cell N="BulletStr" V=""/></Row></Section>
</StyleSheet></StyleSheets>
</VisioDocument>`;

function uniqueNames(list) {
  const used = new Map();
  return list.map((p, i) => {
    let base = String(p.title || `Diaqram ${i + 1}`).replace(/[\r\n\t]+/g, ' ').trim().slice(0, 60) || `Diaqram ${i + 1}`;
    const n = (used.get(base) || 0) + 1;
    used.set(base, n);
    return n > 1 ? `${base} (${n})` : base;
  });
}

/** Several diagrams -> one .vsdx Blob, a page each, in the given order. */
export async function diagramsToVsdx(list, { onProgress, type = 'blob', split = false } = {}) {
  const zip = new JSZip();
  const titles = uniqueNames(list);
  // split: a long diagram goes on several pages like Çap et; arrows to another page meet an
  // off-page marker with the same letter on both pages
  const pages = [], names = [];
  list.forEach((p, i) => {
    for (const pg of diagramPages(p, { split })) { pages.push(pg); names.push(`${titles[i]}${pg.suffix}`.slice(0, 64)); }
    onProgress?.();
  });
  const ms = mastersParts();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="utf-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
    + `<Override PartName="/visio/document.xml" ContentType="application/vnd.ms-visio.drawing.main+xml"/>`
    + `<Override PartName="/visio/masters/masters.xml" ContentType="application/vnd.ms-visio.masters+xml"/>`
    + ms.list.map((_, i) => `<Override PartName="/visio/masters/master${i + 1}.xml" ContentType="application/vnd.ms-visio.master+xml"/>`).join('')
    + `<Override PartName="/visio/pages/pages.xml" ContentType="application/vnd.ms-visio.pages+xml"/>`
    + pages.map((_, i) => `<Override PartName="/visio/pages/page${i + 1}.xml" ContentType="application/vnd.ms-visio.page+xml"/>`).join('')
    + `<Override PartName="/visio/windows.xml" ContentType="application/vnd.ms-visio.windows+xml"/>`
    + `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>`
    + `<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="utf-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + `<Relationship Id="rId1" Type="http://schemas.microsoft.com/visio/2010/relationships/document" Target="visio/document.xml"/>`
    + `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>`
    + `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`);
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  zip.file('docProps/core.xml', `<?xml version="1.0" encoding="utf-8"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">`
    + `<dc:title>${xml(names[0] || 'Diaqramlar')}</dc:title><dc:creator>Map-Panel</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  zip.file('docProps/app.xml', `<?xml version="1.0" encoding="utf-8"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Map-Panel</Application><Template></Template></Properties>`);
  zip.file('visio/document.xml', DOC_XML);
  zip.file('visio/_rels/document.xml.rels', `<?xml version="1.0" encoding="utf-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + `<Relationship Id="rId1" Type="http://schemas.microsoft.com/visio/2010/relationships/pages" Target="pages/pages.xml"/>`
    + `<Relationship Id="rId2" Type="http://schemas.microsoft.com/visio/2010/relationships/windows" Target="windows.xml"/>`
    + `<Relationship Id="rId3" Type="http://schemas.microsoft.com/visio/2010/relationships/masters" Target="masters/masters.xml"/></Relationships>`);
  zip.file('visio/masters/masters.xml', ms.index);
  zip.file('visio/masters/_rels/masters.xml.rels', ms.rels);
  ms.list.forEach((m, i) => zip.file(`visio/masters/master${i + 1}.xml`, m.contents));
  zip.file('visio/windows.xml', `<?xml version="1.0" encoding="utf-8"?><Windows xmlns="http://schemas.microsoft.com/office/visio/2012/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ClientWidth="1600" ClientHeight="900" xml:space="preserve">`
    + `<Window ID="0" WindowType="Drawing" WindowState="1073741824" ClientWidth="1600" ClientHeight="900" ContainerType="Page" Page="0" ViewScale="-1" ViewCenterX="${pages[0]?.width / 2 || 5}" ViewCenterY="${pages[0]?.height / 2 || 4}"><ShowRulers>1</ShowRulers><ShowGrid>0</ShowGrid><ShowPageBreaks>0</ShowPageBreaks><ShowGuides>1</ShowGuides><ShowConnectionPoints>1</ShowConnectionPoints><GlueSettings>9</GlueSettings><SnapSettings>65847</SnapSettings><SnapExtensions>34</SnapExtensions><SnapAngles/><DynamicGridEnabled>1</DynamicGridEnabled><TabSplitterPos>0.5</TabSplitterPos></Window></Windows>`);
  zip.file('visio/pages/pages.xml', `<?xml version="1.0" encoding="utf-8"?><Pages xmlns="http://schemas.microsoft.com/office/visio/2012/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xml:space="preserve">`
    + pages.map((pg, i) => `<Page ID="${i}" NameU="${xml(names[i])}" Name="${xml(names[i])}" ViewScale="-1" ViewCenterX="${r4(pg.width / 2)}" ViewCenterY="${r4(pg.height / 2)}"><PageSheet LineStyle="0" FillStyle="0" TextStyle="0">`
      + `${cell('PageWidth', pg.width)}${cell('PageHeight', pg.height)}${cell('ShdwOffsetX', 0.125)}${cell('ShdwOffsetY', -0.125)}${cell('PageScale', 1, ' U="IN_F"')}${cell('DrawingScale', 1, ' U="IN_F"')}${cell('DrawingSizeType', 0)}${cell('DrawingScaleType', 0)}${cell('InhibitSnap', 0)}${cell('PageLockReplace', 0, ' U="BOOL"')}${cell('PageLockDuplicate', 0, ' U="BOOL"')}${cell('UIVisibility', 0)}${cell('ShdwType', 0)}${cell('ShdwObliqueAngle', 0)}${cell('ShdwScaleFactor', 1)}${cell('DrawingResizeType', 1)}${cell('PrintPageOrientation', pg.width >= pg.height ? 2 : 1)}`
      + `</PageSheet><Rel r:id="rId${i + 1}"/></Page>`).join('')
    + `</Pages>`);
  zip.file('visio/pages/_rels/pages.xml.rels', `<?xml version="1.0" encoding="utf-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + pages.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.microsoft.com/visio/2010/relationships/page" Target="page${i + 1}.xml"/>`).join('')
    + `</Relationships>`);
  pages.forEach((pg, i) => {
    zip.file(`visio/pages/page${i + 1}.xml`, pg.xml);
    zip.file(`visio/pages/_rels/page${i + 1}.xml.rels`, `<?xml version="1.0" encoding="utf-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + ms.list.map((m, j) => `<Relationship Id="rId${j + 1}" Type="http://schemas.microsoft.com/visio/2010/relationships/master" Target="../masters/master${j + 1}.xml"/>`).join('')
      + `</Relationships>`);
  });
  return zip.generateAsync({ type, ...(type === 'blob' ? { mimeType: 'application/vnd.ms-visio.drawing' } : {}), compression: 'DEFLATE' });
}

/** One diagram -> .vsdx Blob. */
export function diagramToVsdx(process, opts = {}) { return diagramsToVsdx([process], opts); }
