import { roundedPathD } from './roundedShape.js';
// newShapes.js: the nine shapes added from Visio's flowchart stencils (design "Proseslər: Tam,
// Stroke, Kəsik + 9 yeni forma"), drawn the same way everywhere: the editor canvas (ShapeBg),
// print / PDF (printDiagramSvg) and the SVG export (diagramExport).
//
// Each shape is one or more layers in a 0..100 box that is stretched to the node:
//   fill     the body (fill + border like every other shape)
//   back     a body behind the front one (stack of documents); solid style: a white edge
//   rim      a body drawn over the front (the top of the cylinder); solid style: a white edge
//   line     a line only (internal storage's guides): white on solid, border colour otherwise
//   bracket  a line only, always an outline (the note bracket)

export const NEW_SHAPES = {
  circle: [{ kind: 'fill', d: 'M50,2 C76.5,2 98,23.5 98,50 C98,76.5 76.5,98 50,98 C23.5,98 2,76.5 2,50 C2,23.5 23.5,2 50,2 Z' }],
  offpage: [{ kind: 'fill', d: 'M4,2 H96 V62 L50,98 L4,62 Z' }],
  database: [
    { kind: 'fill', d: 'M2,14 V86 C2,103 98,103 98,86 V14 C98,31 2,31 2,14 Z' },
    { kind: 'rim', d: 'M2,14 C2,-3 98,-3 98,14 C98,31 2,31 2,14 Z' }
  ],
  documents: [
    { kind: 'back', d: 'M14,0 H100 V70 H14 Z' },
    { kind: 'back', d: 'M7,7 H93 V77 H7 Z' },
    { kind: 'fill', d: 'M0,14 H86 V86 C68,99 54,99 42,90 C30,81 17,81 0,88 Z' }
  ],
  display: [{ kind: 'fill', d: 'M20,2 H80 C93,2 98,28 98,50 C98,72 93,98 80,98 H20 L2,50 Z' }],
  looplimit: [{ kind: 'fill', d: 'M18,2 H82 L98,22 V98 H2 V22 Z' }],
  annotation: [{ kind: 'bracket', d: 'M24,3 H5 V97 H24' }],
  extract: [{ kind: 'fill', d: 'M50,3 L97,95 H3 Z' }],
  // 2.2.2: "roundright" is Visio's Stored data (Saxlanılan məlumat): a half round on the left like
  // Gecikmə's round end, hollow on the right. Its outline depends on the box size: storedDataD().
  roundright: [{ kind: 'fill', fn: 'storedData' }],
  // 2.2.9: Visio workflow shapes (corners rounded like the others by roundedPathD)
  card: [{ kind: 'fill', d: 'M20,2 H98 V98 H2 V24 Z' }],
  papertape: [{ kind: 'fill', d: 'M2,12 C30,-4 70,28 98,10 V88 C70,104 30,72 2,90 Z' }],
  directdata: [
    { kind: 'fill', d: 'M12,2 H88 C93.5,2 98,23.5 98,50 C98,76.5 93.5,98 88,98 H12 C6.5,98 2,76.5 2,50 C2,23.5 6.5,2 12,2 Z' },
    { kind: 'line', d: 'M88,2 C82.5,2 78,23.5 78,50 C78,76.5 82.5,98 88,98', dashWith: true }   // the rim is outline: dashed with Kəsik
  ],
  processes: [
    { kind: 'back', d: 'M14,2 H98 V82 H14 Z' },
    { kind: 'back', d: 'M8,9 H92 V90 H8 Z' },
    { kind: 'fill', d: 'M2,16 H86 V98 H2 Z' }
  ],
  msgto: [{ kind: 'fill', d: 'M22,2 H98 V98 H22 L2,50 Z' }],
  msgfrom: [{ kind: 'fill', d: 'M2,2 H98 V98 H2 L18,50 Z' }],
  storage: [
    { kind: 'fill', d: 'M2,2 H98 V98 H2 Z' },
    { kind: 'line', fn: 'storageLines', dashWith: true }   // 2.2.8: the side line 12.8 px in, like Alt Proses's (layerD)
  ]
};

export const NEW_SHAPE_KEYS = Object.keys(NEW_SHAPES);

/** 2.2.9: room kept free inside the new shapes, in px from the box size (editor and print alike) */
export function shapePadding(shape, w = 200, h = 80) {
  const r = Math.round;
  switch (shape) {
    case 'papertape': return { paddingTop: r(h * 0.12) + 4, paddingBottom: r(h * 0.12) + 4 };
    case 'directdata': return { paddingLeft: r(w * 0.1) + 6, paddingRight: r(w * 0.2) + 10 };
    case 'processes': return { paddingTop: r(h * 0.16) + 4, paddingBottom: 6, paddingLeft: 12, paddingRight: r(w * 0.14) + 10 };
    case 'msgto': return { paddingLeft: r(w * 0.22) + 4 };
    case 'msgfrom': return { paddingLeft: r(w * 0.18) + 8 };
    default: return null;
  }
}

// Where an arrow touches the shape (0..100 outline), like SHAPE_POLY in DiagramCanvas.
const ring = (n) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return [50 + 48 * Math.cos(a), 50 + 48 * Math.sin(a)];
});
export const NEW_SHAPE_POLY = {
  circle: ring(24),
  offpage: [[4, 2], [96, 2], [96, 62], [50, 98], [4, 62]],
  display: [[20, 2], [80, 2], [94, 22], [98, 50], [94, 78], [80, 98], [20, 98], [2, 50]],
  looplimit: [[18, 2], [82, 2], [98, 22], [98, 98], [2, 98], [2, 22]],
  extract: [[50, 3], [97, 95], [3, 95]],
  // 2.2.8: these are drawn 2% in from the box: arrows stop on the drawn edge, not 4 px before it
  storage: [[2, 2], [98, 2], [98, 98], [2, 98]],
  database: [[2, 14], [8, 6], [22, 1.5], [50, 0.2], [78, 1.5], [92, 6], [98, 14], [98, 86], [92, 94], [78, 98.5], [50, 99.8], [22, 98.5], [8, 94], [2, 86]],
  annotation: [[5, 3], [100, 3], [100, 97], [5, 97]],
  // 2.2.9
  card: [[20, 2], [98, 2], [98, 98], [2, 98], [2, 24]],
  papertape: [[2.0, 12.0], [13.0, 8.1], [24.9, 7.5], [37.3, 9.1], [50.0, 11.8], [62.7, 14.3], [75.1, 15.7], [87.0, 14.6], [98.0, 10.0], [98.0, 88.0], [87.0, 91.9], [75.1, 92.5], [62.7, 90.9], [50.0, 88.2], [37.3, 85.7], [24.9, 84.3], [13.0, 85.4], [2.0, 90.0]],
  directdata: [[88.0, 2.0], [91.8, 5.7], [95.1, 16.1], [97.2, 31.6], [98.0, 50.0], [97.2, 68.4], [95.1, 83.9], [91.8, 94.3], [88.0, 98.0], [12.0, 98.0], [8.2, 94.3], [4.9, 83.9], [2.8, 68.4], [2.0, 50.0], [2.8, 31.6], [4.9, 16.1], [8.2, 5.7], [12.0, 2.0]],
  processes: [[2, 16], [8, 16], [8, 9], [14, 9], [14, 2], [98, 2], [98, 82], [92, 82], [92, 90], [86, 90], [86, 98], [2, 98]],
  msgto: [[22, 2], [98, 2], [98, 98], [22, 98], [2, 50]],
  msgfrom: [[2, 2], [98, 2], [98, 98], [2, 98], [18, 50]],
  // the whole stack (front sheet plus the two behind it), so arrows stop on the outermost edge
  documents: [[0, 14], [7, 14], [7, 7], [14, 7], [14, 0], [100, 0], [100, 70], [93, 70], [93, 77], [86, 77], [86, 86], [0, 88]]
};

// 2.2.2: Stored data in the 0..100 box for a w x h node: the left end is a true half circle
// (radius h/2, like Gecikmə's round end); the right side is a shallow hollow (h * 0.2 deep), drawn
// as short lines so only its two tips get the corner radius.
const K = 0.5523;
export function storedDataD(w, h) {
  const rx = Math.min(45, (h / 2) / Math.max(1, w) * 100);
  const dep = Math.min(20, (h * 0.2) / Math.max(1, w) * 100);
  const f = (v) => +v.toFixed(2);
  let d = `M${f(rx)},0 H100`;
  for (let i = 1; i <= 12; i++) d += ` L${f(100 - dep * Math.sin(Math.PI * i / 12))},${f(100 * i / 12)}`;
  d += ` H${f(rx)} C${f(rx - K * rx)},100 0,${f(50 + K * 50)} 0,50 C0,${f(50 - K * 50)} ${f(rx - K * rx)},0 ${f(rx)},0 Z`;
  return d;
}
/** Where arrows touch Stored data (0..100 points), the same outline as storedDataD. */
export function storedDataPoly(w, h) {
  const rx = Math.min(45, (h / 2) / Math.max(1, w) * 100);
  const dep = Math.min(20, (h * 0.2) / Math.max(1, w) * 100);
  const pts = [];
  for (let i = 0; i <= 12; i++) pts.push([100 - dep * Math.sin(Math.PI * i / 12), 100 * i / 12]);
  for (let i = 0; i <= 12; i++) { const a = Math.PI / 2 + Math.PI * i / 12; pts.push([rx + rx * Math.cos(a), 50 + 50 * Math.sin(a)]); }
  return pts;
}
/** A layer's outline in the 0..100 box (most are fixed; Stored data follows the box size). */
export function layerD(l, w, h) {
  if (l.fn === 'storageLines') {
    // the same distance from the drawn edge (2% in) as Alt Proses's lines from its edge
    const x = +(2 + 14 / Math.max(1, w) * 100).toFixed(2);
    return `M${x},2 V98 M2,20 H98`;
  }
  return l.fn === 'storedData' ? storedDataD(w, h) : l.d;
}

/** A layer's path in page units: the 0..100 box stretched to x, y, w, h. */
export function scalePath(d, x, y, w, h) {
  const tok = String(d).match(/[A-Za-z]|-?\d*\.?\d+/g) || [];
  let cmd = '', i = 0, out = '';
  const X = (v) => +(x + (v / 100) * w).toFixed(2);
  const Y = (v) => +(y + (v / 100) * h).toFixed(2);
  while (i < tok.length) {
    const t = tok[i];
    if (/[A-Za-z]/.test(t)) { cmd = t; out += ` ${t}`; i++; continue; }
    if (cmd === 'H') { out += ` ${X(+t)}`; i++; }
    else if (cmd === 'V') { out += ` ${Y(+t)}`; i++; }
    else { out += ` ${X(+t)} ${Y(+tok[i + 1])}`; i += 2; }
  }
  return out.trim();
}

/**
 * SVG markup of a new shape for print / export.
 * c: { fill, stroke, strokeWidth, dash }, solid: the node's style is "solid".
 */
export function newShapeMarkup(shape, c, x, y, w, h, solid) {
  const layers = NEW_SHAPES[shape];
  if (!layers) return '';
  const dash = c.dash ? ` stroke-dasharray="${c.dash}"` : '';
  return layers.map(l => {
    const ld = layerD(l, w, h);
    const d = scalePath(ld, x, y, w, h);
    // 2.2: outlines get rounded corners like the editor (roundedShape.js); the guide lines stay straight
    const at = `transform="translate(${+x.toFixed(2)},${+y.toFixed(2)})" d="${roundedPathD(ld, w, h)}"`;
    if (l.kind === 'line') {
      return `<path d="${d}" fill="none" stroke="${solid ? 'rgba(255,255,255,0.85)' : c.stroke}" stroke-width="${solid ? 1.6 : 2}"${l.dashWith ? dash : ''} />`;
    }
    if (l.kind === 'bracket') {
      return `<path ${at} fill="none" stroke="${solid ? c.fill : c.stroke}" stroke-width="2.5" stroke-linejoin="round"${dash} />`;
    }
    const edge = solid && (l.kind === 'back' || l.kind === 'rim' || ((shape === 'documents' || shape === 'processes') && l.kind === 'fill'))   // 2.2.3: front sheet of the stack too
      ? ` stroke="#ffffff" stroke-width="1.6"`
      : ` stroke="${c.stroke}" stroke-width="${c.strokeWidth}"${dash}`;
    return `<path ${at} fill="${c.fill}"${edge} stroke-linejoin="round" />`;
  }).join('');
}

// The side panel's shape tiles (design "Yan panel: təklif"): flat drawings in a 64 x 40 box.
// d2 is drawn first (behind), d over it; line = an outline in every style; rim = a line over the shape.
export const SHAPE_TILES = {
  pill: { d: 'M14 8h36a12 12 0 0 1 0 24H14a12 12 0 0 1 0-24z' },
  rect: { d: 'M9 8h46a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3z' },
  diamond: { d: 'M32 3l22 17-22 17-22-17z' },
  parallelogram: { d: 'M17 8h43l-13 24H4z' },
  // 2.2.8: rounded like the box on the diagram; the side lines run top to bottom, as close to the edge as Daxili yaddaş's
  subprocess: { d: 'M9 8h46a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3z M11 8v24 M53 8v24' },
  manualinput: { d: 'M6 15l52-7v24H6z' },
  document: { d: 'M6 8h52v20c-14 8-30-6-52 3z' },
  preparation: { d: 'M17 8h30l12 12-12 12H17L5 20z' },
  delay: { d: 'M6 8h34a12 12 0 0 1 0 24H6z' },
  trapezoid: { d: 'M17 8h30l11 24H6z' },
  triangledown: { d: 'M12 7h40L32 35z' },
  circle: { d: 'M32 4a16 16 0 1 1 0 32a16 16 0 1 1 0-32z' },
  offpage: { d: 'M15 4h34v20L32 37 15 24z' },
  database: { d2: 'M11 10v20c0 4 9 6 21 6s21-2 21-6V10c0 4-9 6-21 6s-21-2-21-6z', d: 'M11 10c0-4 9-6 21-6s21 2 21 6-9 6-21 6-21-2-21-6z' },
  documents: { d2: 'M15 3h43v17H15z M11 7h43v17H11z', d: 'M7 11h43v16c-12 7-27-5-43 2z' },
  display: { d: 'M17 6h31c9 0 11 10 11 14s-2 14-11 14H17L5 20z' },
  looplimit: { d: 'M15 7h34l8 8v18H7V15z' },
  annotation: { d: 'M20 6H11v28h9 M27 14h26 M27 20h21 M27 26h23', line: true },
  extract: { d: 'M32 5l21 30H11z' },
  storage: { d: 'M11 6h42a3 3 0 0 1 3 3v22a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z M13 6v28 M8 13h48' },
  roundright: { d: 'M18 8h39c-3.5 6-3.5 18 0 24H18a12 12 0 0 1 0-24z' },
  // 2.2.9
  card: { d: 'M17 8h38a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V18z' },
  papertape: { d: 'M7 10.9C21.6 7 42.4 14.7 57 10.4V29.1C42.4 33 21.6 25.3 7 29.6Z' },   // the diagram's wave, scaled
  directdata: { d: 'M14 8h36c5 0 8 5 8 12s-3 12-8 12H14c-5 0-8-5-8-12S9 8 14 8z', rim: 'M50 8c-5 0-8 5-8 12s3 12 8 12' },   // rim: a line only
  processes: { d2: 'M15 3h43v19H15z M11 7h43v19H11z', d: 'M7 11h43v19H7z' },
  msgto: { d: 'M18 8h40v24H18L6 20z' },
  msgfrom: { d: 'M6 8h52v24H6l9-12z' }
};
