// printDiagramSvg.js
// The picture in the Çap et (print / Save as PDF) window ONLY. It is drawn like the editor:
// boxes are laid out by the browser with the editor's own CSS (.node / .num / .text), so the
// number sits on the left beside the text and the text wraps exactly as on the canvas; lane titles
// are the editor's solid coloured rails; arrows use the editor's small arrowhead.
// Word pictures, PDF files, AI previews etc. keep using buildDiagramSvg in diagramExport.js.
import { nodeView, SVG_SHAPES } from './nodeStyle.js';
import { edgeGeometry, endpointOffsets, effectiveVia, stalePaths } from './DiagramCanvas.jsx';
import { asColorString, contrastTextColor } from './colorUtils.js';

/* ---- palette (mirrors the :root tokens in styles.css) ---- */
const PRIMARY = '#3a7894';
const STROKE_BORDER = '#4a85a0';
const STROKE_BG = '#ffffff';
const TEXT_PRIMARY = '#243f4f';
const RAIL_W = 56;

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* ============================ print picture ============================ */
// The picture must look like the editor (Çap et, PDF files, Word pictures, AI previews). So every
// box is laid out by the browser with the editor's own CSS (.node / .num / .text from styles.css):
// the number sits on the LEFT beside the text exactly like on the canvas, the text wraps exactly
// like on the canvas, and the positions are read back and written as SVG. Lane titles are the
// editor's solid coloured rails, arrows use the editor's arrowhead. Without a page (no document)
// a simple estimate is used instead.
const FONT = "Inter, 'Segoe UI', system-ui, -apple-system, sans-serif";
const BORDER_LINE = '#e3e9ee';
// on paper the text is a little larger than on screen (editor: 12.5 / 13 px) and the arrows a little lighter
const PRINT_TEXT_PX = 14;
const PRINT_NUM_PX = 14;
const EDGE_W = 1.6;

// Resolve a node's fill / border / text colours the way the editor's CSS variables do.
function nodeColors(node, theme) {
  const { style } = nodeView(node);
  const custom = asColorString(node.color) || asColorString(theme?.node);
  const accent = custom || PRIMARY;
  if (style === 'solid') {
    return { fill: accent, stroke: 'none', strokeWidth: 0, dash: null, text: custom ? contrastTextColor(accent) : '#ffffff', num: custom ? contrastTextColor(accent) : '#ffffff' };
  }
  const border = custom || STROKE_BORDER;
  return { fill: STROKE_BG, stroke: border, strokeWidth: 2, dash: style === 'dashed' ? '7 5' : null, text: TEXT_PRIMARY, num: border };
}

const POLY = {
  diamond: '50,2 98,50 50,98 2,50',
  parallelogram: '20,5 98,5 80,95 2,95',
  preparation: '25,2 75,2 98,50 75,98 25,98 2,50',
  manualinput: '2,22 98,2 98,98 2,98',
  trapezoid: '22,4 78,4 98,96 2,96',
  triangledown: '3,6 97,6 50,97',
};

// CSS border-radius of each box shape (styles.css), as [tl, tr, br, bl] corners of {x, y} radii.
function boxRadii(shape, w, h) {
  const c = r => ({ x: r, y: r });
  if (shape === 'pill') return [c(999), c(999), c(999), c(999)];
  if (shape === 'subprocess') return [c(8), c(8), c(8), c(8)];
  if (shape === 'delay') return [c(8), { x: 999, y: h / 2 }, { x: 999, y: h / 2 }, c(8)];
  if (shape === 'roundright') return [c(40), c(100), c(100), c(40)];
  return [c(10), c(10), c(10), c(10)];            // rect: --r-md
}
// A rounded box path following the CSS rule: when two radii on one side don't fit, all are scaled down.
function roundBoxPath(x, y, w, h, radii, inset = 0) {
  let [tl, tr, br, bl] = radii.map(r => ({ ...r }));
  const f = Math.min(1,
    w / ((tl.x + tr.x) || 1), w / ((bl.x + br.x) || 1),
    h / ((tl.y + bl.y) || 1), h / ((tr.y + br.y) || 1));
  [tl, tr, br, bl] = [tl, tr, br, bl].map(r => ({ x: Math.max(0, r.x * f - inset), y: Math.max(0, r.y * f - inset) }));
  const X = x + inset, Y = y + inset, W = w - inset * 2, H = h - inset * 2;
  const n = v => +v.toFixed(2);
  return `M ${n(X + tl.x)} ${n(Y)} L ${n(X + W - tr.x)} ${n(Y)} ` +
    (tr.x || tr.y ? `A ${n(tr.x)} ${n(tr.y)} 0 0 1 ${n(X + W)} ${n(Y + tr.y)} ` : '') +
    `L ${n(X + W)} ${n(Y + H - br.y)} ` +
    (br.x || br.y ? `A ${n(br.x)} ${n(br.y)} 0 0 1 ${n(X + W - br.x)} ${n(Y + H)} ` : '') +
    `L ${n(X + bl.x)} ${n(Y + H)} ` +
    (bl.x || bl.y ? `A ${n(bl.x)} ${n(bl.y)} 0 0 1 ${n(X)} ${n(Y + H - bl.y)} ` : '') +
    `L ${n(X)} ${n(Y + tl.y)} ` +
    (tl.x || tl.y ? `A ${n(tl.x)} ${n(tl.y)} 0 0 1 ${n(X + tl.x)} ${n(Y)} ` : '') + 'Z';
}

function shapeMarkup(node, c, x, y, w, h) {
  const { shape } = nodeView(node);
  const common = `fill="${c.fill}" stroke="${c.stroke}" stroke-width="${c.strokeWidth}"` +
    (c.dash ? ` stroke-dasharray="${c.dash}"` : '') + ` stroke-linejoin="round"`;
  const sx = v => +(x + (v / 100) * w).toFixed(2);
  const sy = v => +(y + (v / 100) * h).toFixed(2);
  if (POLY[shape]) {
    const pts = POLY[shape].split(' ').map(pt => { const [px, py] = pt.split(',').map(Number); return `${sx(px)},${sy(py)}`; }).join(' ');
    return `<polygon points="${pts}" ${common} />`;
  }
  if (shape === 'document') {
    const d = `M ${sx(0)} ${sy(0)} L ${sx(100)} ${sy(0)} L ${sx(100)} ${sy(86)} ` +
      `C ${sx(78)} ${sy(99)} ${sx(64)} ${sy(99)} ${sx(50)} ${sy(88)} ` +
      `C ${sx(36)} ${sy(77)} ${sx(22)} ${sy(77)} ${sx(0)} ${sy(86)} Z`;
    return `<path d="${d}" ${common} />`;
  }
  // box shapes: a 2px CSS border lies INSIDE the box, so its centre line is 1px in
  const inset = c.strokeWidth ? c.strokeWidth / 2 : 0;
  let out = `<path d="${roundBoxPath(x, y, w, h, boxRadii(shape, w, h), inset)}" ${common} />`;
  if (shape === 'subprocess') {
    out += `<rect x="${x + 8}" y="${y + 7}" width="3" height="${Math.max(0, h - 14)}" rx="1.5" fill="${c.text}" opacity="0.5" />` +
      `<rect x="${x + w - 11}" y="${y + 7}" width="3" height="${Math.max(0, h - 14)}" rx="1.5" fill="${c.text}" opacity="0.5" />`;
  }
  return out;
}

/* ---- layout with the editor's CSS ---- */
let host = null;
function layoutHost() {
  if (typeof document === 'undefined' || !document.body) return null;
  if (host && document.body.contains(host)) return host;
  host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  // inside .diagram-canvas-like context: only the .node / .lane-rail rules matter here
  Object.assign(host.style, { position: 'fixed', left: '-20000px', top: '0', width: '4000px', height: '10px', visibility: 'hidden', pointerEvents: 'none', contain: 'layout style' });
  document.body.appendChild(host);
  return host;
}

// Every visible line of a text node with its left edge, width and baseline (relative to `origin`).
function readLines(textNode, origin, baselineGap) {
  const lines = [];
  const str = textNode.textContent || '';
  const range = document.createRange();
  for (let k = 0; k < str.length; k++) {
    range.setStart(textNode, k); range.setEnd(textNode, k + 1);
    const r = range.getClientRects()[0];
    if (!r) continue;
    const top = Math.round(r.top - origin.top);
    let line = lines.find(l => Math.abs(l.top - top) < 3);
    if (!line) { line = { top, chars: [] }; lines.push(line); }
    line.chars.push({ ch: str[k], left: r.left - origin.left, right: r.right - origin.left });
  }
  return lines.sort((a, b) => a.top - b.top).map(l => {
    const vis = l.chars.filter(cc => cc.ch.trim());
    if (!vis.length) return null;
    // keep the inner spaces, drop the ones where the line broke
    const a = l.chars.indexOf(vis[0]), b = l.chars.indexOf(vis[vis.length - 1]);
    const text = l.chars.slice(a, b + 1).map(cc => cc.ch).join('').replace(/\s+/g, ' ');   // spaces fold as in HTML
    return { text, x: vis[0].left, w: vis[vis.length - 1].right - vis[0].left, base: l.top + baselineGap };
  }).filter(Boolean);
}

// Lay one node out exactly as the editor does. Returns { h, num, lines } in node-local px, or null.
function measureNode(node) {
  const h0 = layoutHost();
  if (!h0) return null;
  const { shape, style } = nodeView(node);
  const isSvg = SVG_SHAPES.includes(shape);
  const el = document.createElement('div');
  el.className = ['node', shape, `s-${style}`, isSvg ? 'svg-shape' : 'box-shape'].join(' ');
  Object.assign(el.style, { left: '0px', top: '0px', width: `${node.w}px`, minHeight: `${node.h}px`, transition: 'none', transform: 'none' });
  if (shape === 'diamond') el.style.padding = `${Math.round((node.h || 150) * 0.2)}px ${Math.round((node.w || 150) * 0.24)}px`;
  const num = document.createElement('div'); num.className = 'num';
  const numProbe = document.createElement('span'); Object.assign(numProbe.style, { display: 'inline-block', width: '0', height: '0', verticalAlign: 'baseline' });
  num.appendChild(numProbe); num.appendChild(document.createTextNode(String(node.id ?? '')));
  const text = document.createElement('div'); text.className = 'text';
  const probe = numProbe.cloneNode();
  text.appendChild(probe); text.appendChild(document.createTextNode(String(node.text ?? '')));
  text.style.fontSize = `${PRINT_TEXT_PX}px`;
  num.style.fontSize = `${shape === 'diamond' ? PRINT_NUM_PX - 1 : PRINT_NUM_PX}px`;
  el.appendChild(num); el.appendChild(text);
  h0.appendChild(el);
  try {
    const box = el.getBoundingClientRect();
    const origin = { left: box.left, top: box.top };
    const lineTop = (tn) => { const r = document.createRange(); r.setStart(tn, 0); r.setEnd(tn, Math.min(1, tn.length)); return r.getClientRects()[0]; };
    const tTn = text.lastChild, nTn = num.lastChild;
    const t0 = tTn.length ? lineTop(tTn) : null, n0 = nTn.length ? lineTop(nTn) : null;
    const tGap = t0 ? probe.getBoundingClientRect().top - t0.top : 0;
    const nGap = n0 ? numProbe.getBoundingClientRect().top - n0.top : 0;
    const cs = getComputedStyle(text), ns = getComputedStyle(num);
    const lines = tTn.length ? readLines(tTn, origin, tGap) : [];
    const numLine = nTn.length ? readLines(nTn, origin, nGap)[0] : null;
    return {
      h: Math.max(node.h || 0, box.height),
      lines, font: { size: parseFloat(cs.fontSize) || 12.5, weight: cs.fontWeight || '500' },
      num: numLine && { ...numLine, size: parseFloat(ns.fontSize) || 13, weight: ns.fontWeight || '800' }
    };
  } catch { return null; } finally { el.remove(); }
}

// No page available: the editor's layout, estimated (number left, text beside it).
function wrapLines(text, maxChars) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = []; let cur = '';
  for (const word of words) {
    const test = cur ? cur + ' ' + word : word;
    if (test.length > maxChars && cur) { lines.push(cur); cur = word; } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}
function estimateNode(node) {
  const { shape } = nodeView(node);
  const isSvg = SVG_SHAPES.includes(shape);
  const px = shape === 'pill' ? 22 : (isSvg ? 10 : 16);
  const numW = String(node.id ?? '').length * 8 + 4;
  const textW = Math.max(30, node.w - px * 2 - Math.max(16, numW) - 12) * (isSvg ? 0.75 : 1);
  const ls = wrapLines(node.text, Math.max(6, Math.floor(textW / (PRINT_TEXT_PX * 0.53))));
  const lh = PRINT_TEXT_PX * 1.38, top = node.h / 2 - (ls.length * lh) / 2;
  const tx = isSvg ? node.w / 2 - textW / 2 : px + Math.max(16, numW) + 12;
  return {
    h: node.h,
    lines: ls.map((t, i) => ({ text: t, x: tx, w: 0, base: top + i * lh + 13 })),
    font: { size: PRINT_TEXT_PX, weight: shape === 'pill' ? '600' : '500' },
    num: { text: String(node.id ?? ''), x: isSvg ? tx - numW - 12 : px, w: 0, base: node.h / 2 + 4.5, size: PRINT_NUM_PX, weight: '800' }
  };
}

function nodeMarkup(node, theme, m) {
  const c = nodeColors(node, theme);
  const x = node.x || 0, y = (node.y || 0) - Math.max(0, m.h - (node.h || 0)) / 2, w = node.w || 0, h = m.h;
  const n = v => +(+v).toFixed(2);
  let out = shapeMarkup(node, c, x, y, w, h);
  if (m.num && String(m.num.text).trim()) {
    out += `<text x="${n(x + m.num.x)}" y="${n(y + m.num.base)}" font-size="${m.num.size}" font-weight="${m.num.weight}" fill="${c.num}" opacity="0.85" font-family="${FONT}">${esc(m.num.text)}</text>`;
  }
  out += m.lines.map(l =>
    `<text x="${n(x + l.x)}" y="${n(y + l.base)}" font-size="${m.font.size}" font-weight="${m.font.weight}" fill="${c.text}" font-family="${FONT}"` +
    // the line keeps the editor's width even if the viewer lacks the Inter font
    (l.w > 4 ? ` textLength="${n(l.w)}" lengthAdjust="spacingAndGlyphs"` : '') + ` xml:space="preserve">${esc(l.text)}</text>`
  ).join('');
  return { svg: `<g>${out}</g>`, h };
}

// Lane title on the rail, laid out like the editor's .lane-label (vertical, shrinks to 8px to fit).
function laneLabelLines(label, laneH) {
  const text = String(label || '');
  const h0 = layoutHost();
  if (h0) {
    const rail = document.createElement('div'); rail.className = 'lane-rail';
    Object.assign(rail.style, { top: '0px', left: '0px', height: `${laneH}px`, width: `${RAIL_W}px` });
    const lab = document.createElement('div'); lab.className = 'lane-label';
    lab.appendChild(document.createTextNode(text.replace(/\n/g, ' ')));
    rail.appendChild(lab); h0.appendChild(rail);
    try {
      let size = 12;
      for (let k = 0; k < 10; k++) {   // the same steps as LaneLabel in DiagramCanvas
        lab.style.fontSize = `${size}px`;
        const tooBig = lab.scrollWidth > rail.clientWidth - 4 || lab.scrollHeight > lab.clientHeight + 1;
        if (!tooBig || size <= 8) break;
        size = Math.max(8, +(size - 0.5).toFixed(1));
      }
      const rb = rail.getBoundingClientRect();
      const tn = lab.firstChild; const range = document.createRange();
      const cols = [];
      for (let k = 0; k < (tn?.length || 0); k++) {
        range.setStart(tn, k); range.setEnd(tn, k + 1);
        const r = range.getClientRects()[0];
        if (!r) continue;
        const cx = Math.round((r.left + r.right) / 2 - rb.left);
        let col = cols.find(cc => Math.abs(cc.cx - cx) < 3);
        if (!col) { col = { cx, chars: [] }; cols.push(col); }
        col.chars.push({ ch: tn.data[k], top: r.top - rb.top, bottom: r.bottom - rb.top });
      }
      // vertical-rl turned 180°: the first column is on the left, read bottom to top
      const lines = cols.sort((a, b) => a.cx - b.cx).map(col => {
        const vis = col.chars.filter(cc => cc.ch.trim());
        if (!vis.length) return null;
        const a = col.chars.indexOf(vis[0]), b = col.chars.indexOf(vis[vis.length - 1]);
        const top = Math.min(...vis.map(v => v.top)), bottom = Math.max(...vis.map(v => v.bottom));
        return { text: col.chars.slice(a, b + 1).map(cc => cc.ch).join('').replace(/\s+/g, ' '), cx: col.cx, cy: (top + bottom) / 2, len: bottom - top };
      }).filter(Boolean);
      return { size, lines };
    } catch { /* fall through */ } finally { rail.remove(); }
  }
  const ls = text.split('\n');
  return { size: 12, lines: ls.map((t, i) => ({ text: t, cx: RAIL_W / 2 + (i - (ls.length - 1) / 2) * 15.6, cy: laneH / 2, len: 0 })) };
}

// Everything the picture is made of, kept apart so a wide diagram can be cut into pages.
function printParts(process, padding) {
  const nodes = process.nodes || [];
  const lanes = process.lanes || [];
  const theme = process.theme || {};
  const laneAccent = asColorString(theme.lane) || PRIMARY;
  const edgeColor = asColorString(theme.edge) || PRIMARY;

  // nodes first: a box can be taller than its stored height when its text needs it (as on the canvas)
  // the larger print text can need a taller box: it grows evenly up and down from its middle,
  // and the arrows are routed to that box (so no arrowhead hides under it)
  const sized = nodes.map(nd => {
    const m = measureNode(nd) || estimateNode(nd);
    const grow = Math.max(0, m.h - (nd.h || 0));
    return { nd, m, box: grow ? { ...nd, y: (nd.y || 0) - grow / 2, h: m.h } : nd };
  });
  const drawn = sized.map(({ nd, m }) => ({ nd, ...nodeMarkup(nd, theme, m) }));
  const boxes = sized.map(z => z.box);

  const contentRight = nodes.length ? Math.max(...nodes.map(nd => (nd.x || 0) + (nd.w || 0))) : 400;
  const contentBottom = Math.max(
    lanes.length ? Math.max(...lanes.map(l => (l.y || 0) + (l.h || 0))) : 0,
    boxes.length ? Math.max(...boxes.map(b => (b.y || 0) + (b.h || 0))) : 300);
  const W = Math.ceil(contentRight + padding);
  const H = Math.ceil(contentBottom + padding);

  // lanes: row lines like .lane-row, solid coloured rails with white titles like .lane-rail
  let lineSvg = '', laneSvg = '';
  lanes.forEach((l, i) => {
    if (i < lanes.length - 1) lineSvg += `<line x1="${RAIL_W}" y1="${l.y + l.h - 0.5}" x2="${W}" y2="${l.y + l.h - 0.5}" stroke="${BORDER_LINE}" stroke-width="1" />`;
  });
  lanes.forEach(l => {
    laneSvg += `<rect x="1" y="${l.y + 1}" width="${RAIL_W - 2}" height="${Math.max(0, l.h - 2)}" rx="7" ry="7" fill="${laneAccent}" stroke="#ffffff" stroke-width="2" />`;
    const { size, lines } = laneLabelLines(l.label, l.h);
    lines.forEach(ln => {
      const cx = +ln.cx.toFixed(2), cy = +(l.y + ln.cy).toFixed(2);
      laneSvg += `<text transform="translate(${cx} ${cy}) rotate(-90)" x="0" y="0" font-size="${size}" font-weight="700" letter-spacing="${(size * 0.03).toFixed(2)}" ` +
        `fill="#ffffff" text-anchor="middle" dominant-baseline="central" font-family="${FONT}"` +
        (ln.len > 4 ? ` textLength="${ln.len.toFixed(2)}" lengthAdjust="spacingAndGlyphs"` : '') + `>${esc(ln.text)}</text>`;
    });
  });

  // edges (the live router, the editor's line width and arrowhead)
  const sizedProcess = { ...process, nodes: boxes };
  const nodeMap = Object.fromEntries(boxes.map(nd => [String(nd.id), nd]));
  const edgeOffsets = endpointOffsets(sizedProcess);
  const rerouted = stalePaths(sizedProcess);
  const markerId = col => 'ax-' + esc(col).replace(/[^a-z0-9]/gi, '');
  let edgeSvg = '', labelSvg = '';
  (process.edges || []).forEach((e, i) => {
    const from = nodeMap[String(e.from)], to = nodeMap[String(e.to)];
    if (!from || !to) return;
    const obstacles = boxes.filter(nd => String(nd.id) !== String(from.id) && String(nd.id) !== String(to.id));
    const sSide = e.s || 'right', eSide = e.e || 'left';
    const eo = edgeOffsets[i] || { fromOff: 0, toOff: 0 };
    const { d, mid } = edgeGeometry(from, to, sSide, eSide, effectiveVia(e, from, to) || rerouted[i] || null, obstacles, eo.fromOff, eo.toOff);
    const col = asColorString(e.color) || edgeColor;
    const arrow = e.arrow || 'end';
    const ms = (arrow === 'start' || arrow === 'both') ? ` marker-start="url(#${markerId(col)})"` : '';
    const me = (arrow === 'end' || arrow === 'both') ? ` marker-end="url(#${markerId(col)})"` : '';
    const dash = e.dashed ? ` stroke-dasharray="5 5"` : '';
    edgeSvg += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${EDGE_W}" stroke-linecap="round" stroke-linejoin="round"${dash}${ms}${me} />`;
    if (e.label && String(e.label).trim()) {
      const lw = Math.max(22, String(e.label).length * 7 + 16);
      labelSvg += `<rect x="${mid.x - lw / 2}" y="${mid.y - 11}" width="${lw}" height="22" rx="6" fill="#ffffff" fill-opacity="0.96" stroke="${col}" stroke-width="1" />` +
        `<text x="${mid.x}" y="${mid.y}" font-size="12" font-weight="600" fill="${TEXT_PRIMARY}" text-anchor="middle" ` +
        `dominant-baseline="central" font-family="${FONT}">${esc(e.label)}</text>`;
    }
  });

  // one arrowhead per edge colour, the same small head as the editor (#arrow in DiagramCanvas)
  const edgeCols = new Set();
  (process.edges || []).forEach(e => edgeCols.add(asColorString(e.color) || edgeColor));
  let markers = '';
  edgeCols.forEach(col => {
    markers += `<marker id="${markerId(col)}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">` +
      `<path d="M 1.6 1.9 L 8.3 5 L 1.6 8.1 Z" fill="${col}" stroke="${col}" stroke-width="1.5" stroke-linejoin="round" /></marker>`;
  });

  return {
    W, H, markers, rails: laneSvg,
    body: lineSvg + edgeSvg + drawn.map(d => d.svg).join('') + labelSvg,
    spans: boxes.map(b => [b.x || 0, (b.x || 0) + (b.w || 0)]),
    rects: boxes.map(b => ({ x: b.x || 0, y: b.y || 0, w: b.w || 0, h: b.h || 0 }))
  };
}

/**
 * Build the Çap et picture: a standalone <svg> of the whole diagram, drawn like the editor.
 * Returns { svg, width, height }.
 */
export function buildPrintSvg(process, { padding = 24 } = {}) {
  const { W, H, markers, rails, body } = printParts(process, padding);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    `<defs>${markers}</defs>` +
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff" />` +
    rails + body +
    `</svg>`;
  return { svg, width: W, height: H };
}

/* ---- a wide diagram on several pages ---- */
// The picture area of one A4 page in CSS px (96 per inch): 12 mm margins, the title line above.
const PAGE_PX = { landscape: { w: 1032, h: 624 }, portrait: { w: 703, h: 945 } };
// Below this zoom the text gets too small to read on paper, so the diagram goes on more pages.
const MIN_ZOOM = 0.55;
// Lanes go on separate pages only when the diagram is really tall (below this zoom when whole);
// a bit too tall is solved by a slightly smaller zoom instead, never by a page with one leftover lane.
const ROW_SPLIT_ZOOM = 0.4;
let clipSeq = 0;

// Where to cut near `target`: in a gap between boxes (never through a box), else at the target.
function cutNear(target, spans, lo, hi) {
  const busy = spans.map(([a, b]) => [a - 10, b + 10]).sort((p, q) => p[0] - q[0]);
  const free = [];
  let x = lo;
  for (const [a, b] of busy) {
    if (b < lo || a > hi) continue;
    if (a > x) free.push([x, Math.min(a, hi)]);
    x = Math.max(x, b);
  }
  if (x < hi) free.push([x, hi]);
  let best = null;
  for (const [a, b] of free) {
    const pt = Math.min(b, Math.max(a, target));
    if (!best || Math.abs(pt - target) < Math.abs(best - target)) best = pt;
  }
  return best == null ? target : best;
}

/**
 * The Çap et pages of one diagram. One page when it fits readably. Otherwise:
 *  - a WIDE diagram (wider than tall) is cut only from left to right, in the gaps between boxes, on
 *    LANDSCAPE pages, and every page shows ALL the lanes (the lanes are never separated);
 *  - a TALL diagram (taller than wide) may also go on to the next page between two lanes, but only
 *    when it is really tall, in even groups of whole lanes.
 * Only the first page carries the lane titles on its left. A part with no box in it is skipped.
 * Returns { pages: [svg, ...], orientation }.
 */
export function buildPrintPages(process, { padding = 24, orientation = 'landscape', split = true } = {}) {
  const { W, H, markers, rails, body, spans, rects } = printParts(process, padding);
  const chosen = PAGE_PX[orientation] ? orientation : 'landscape';
  // "Bütöv": the whole diagram on one sheet, never cut
  if (!split || Math.min(PAGE_PX[chosen].w / W, PAGE_PX[chosen].h / H) >= MIN_ZOOM) {
    return { pages: [buildPrintSvg(process, { padding }).svg], orientation: chosen };
  }
  const wide = W >= H;
  const orient = wide ? 'landscape' : chosen;
  const page = PAGE_PX[orient];

  const rows = [];
  const lanes = [...(process.lanes || [])].sort((a, b) => (a.y || 0) - (b.y || 0));
  if (wide || page.h / H >= ROW_SPLIT_ZOOM || lanes.length < 2) rows.push([0, H]);
  else {
    const r = Math.ceil(H / (page.h / MIN_ZOOM));
    const bounds = lanes.slice(1).map(l => l.y || 0);         // where one lane meets the next
    let top = 0;
    for (let k = 1; k < r; k++) {
      const target = (H * k) / r;
      const pick = bounds.filter(b => b > top + 40).reduce((best, b) => (best == null || Math.abs(b - target) < Math.abs(best - target) ? b : best), null);
      if (pick == null || pick >= H - 40) break;
      rows.push([top, pick]); top = pick;
    }
    rows.push([top, H]);
  }
  // columns: at MIN_ZOOM, or smaller if one lane alone is taller than a page
  const zoom = Math.min(MIN_ZOOM, ...rows.map(([a, b]) => page.h / (b - a)));
  const x0 = RAIL_W, contentW = W - RAIL_W;
  const n = Math.max(1, Math.ceil(contentW / (page.w / zoom - RAIL_W)));
  const cuts = [x0];
  for (let k = 1; k < n; k++) {
    const target = x0 + (contentW * k) / n, slack = contentW / n / 4;
    cuts.push(Math.round(cutNear(target, spans, Math.max(cuts[k - 1] + 40, target - slack), target + slack)));
  }
  cuts.push(W);

  const out = [];
  for (let k = 0; k < n; k++) {
    for (const [y0, y1] of rows) {
      // the lane titles only on the first (leftmost) page; the next pages show just the diagram
      const withRails = k === 0, left = withRails ? RAIL_W : 0;
      const a = cuts[k], b = cuts[k + 1], vw = left + (b - a), vh = y1 - y0;
      // a part of the diagram with no box in it is not printed as an empty page
      if (n * rows.length > 1 && !rects.some(q => q.x < b && q.x + q.w > a && q.y < y1 && q.y + q.h > y0)) continue;
      const id = `pc${++clipSeq}`;
      out.push(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${y0} ${vw} ${vh}" width="${vw}" height="${vh}">` +
        `<defs>${markers}<clipPath id="${id}"><rect x="${left}" y="${y0}" width="${b - a}" height="${vh}" /></clipPath></defs>` +
        `<rect x="0" y="${y0}" width="${vw}" height="${vh}" fill="#ffffff" />` +
        `<g clip-path="url(#${id})"><g transform="translate(${left - a} 0)">${body}</g></g>` +
        (withRails ? rails : '') + `</svg>`);
    }
  }
  return { pages: out.length ? out : [buildPrintSvg(process, { padding }).svg], orientation: orient };
}
