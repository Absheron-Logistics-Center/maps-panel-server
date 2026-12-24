// diagramExport.js
// Self-contained exporters for a diagram — no extra npm dependencies.
//   - exportDiagramToJson(process)        -> downloads the diagram as .json
//   - importDiagramFromJson(file)         -> parses a .json back into diagram data
//   - buildDiagramSvg(process, opts)      -> a standalone <svg> string of the whole diagram
//   - exportDiagramToPdf(process, opts)   -> opens a print window (Save as PDF), portrait/landscape
//
// The SVG mirrors DiagramCanvas: same shapes, same edge routing (edgeGeometry
// is imported so arrows are identical), colours resolved to concrete hex so the
// print window needs no CSS variables.
import { inkMarkup } from './ink/inkSvg.js';
import { withAnnotationSides } from './annotationSides/annotationSides.js';
import { nodeView, SVG_SHAPES } from './nodeStyle.js';
import { NEW_SHAPES, newShapeMarkup } from './shapes/newShapes.js';
import { polyPx, roundedPolygonD, roundedPathD } from './shapes/roundedShape.js';
import { edgeGeometry, endpointOffsets, effectiveVia, stalePaths } from './DiagramCanvas.jsx';
import { asColorString, contrastTextColor } from './colorUtils.js';
import { buildPrintPages } from './printDiagramSvg.js';
import { g2Path } from '../g2/g2Math.js';
import { fontFaceCss } from '../fonts/fontFaces.js';

/* ---- palette (mirrors the :root tokens in styles.css) ---- */
const PRIMARY = '#3a7894';
const PRIMARY_DARKER = '#1f4456';
const STROKE_BORDER = '#4a85a0';
const STROKE_BG = '#ffffff';
const TEXT_PRIMARY = '#243f4f';
const LANE_BG = '#f0f4f8';
const LANE_TEXT = '#1a2a3a';
const RAIL_W = 56;
// the editor's font, for the Çap et windows (same link as index.html)
const FONT_LINK = '<link rel="preconnect" href="https://fonts.googleapis.com" /><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />';

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function safeName(s) {
  return (s || 'diaqram').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60);
}
function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/* ============================ JSON ============================ */
export function exportDiagramToJson(process) {
  const clean = {
    id: process.id,
    title: process.title || '',
    subtitle: process.subtitle || '',
    width: process.width || 1200,
    height: process.height || 600,
    theme: process.theme || undefined,
    lanes: process.lanes || [],
    nodes: process.nodes || [],
    edges: process.edges || []
  };
  const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
  download(blob, `${safeName(process.title)}.json`);
}

export function importDiagramFromJson(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!data || typeof data !== 'object') throw new Error('Boş və ya yanlış JSON.');
        resolve({
          title: data.title || file.name.replace(/\.json$/i, '') || 'Yeni diaqram',
          subtitle: data.subtitle || '',
          width: data.width || 2200,
          height: data.height || 900,
          theme: data.theme,
          lanes: Array.isArray(data.lanes) ? data.lanes : [],
          nodes: Array.isArray(data.nodes) ? data.nodes : [],
          edges: Array.isArray(data.edges) ? data.edges : []
        });
      } catch (e) {
        reject(new Error('JSON oxuna bilmədi: ' + e.message));
      }
    };
    reader.onerror = () => reject(new Error('Fayl oxuna bilmədi.'));
    reader.readAsText(file);
  });
}

/* ============================ SVG snapshot ============================ */
// Resolve a node's fill / border / text colours from its style + theme.
function nodeColors(node, theme) {
  const { style } = nodeView(node);
  const accent = asColorString(node.color) || asColorString(theme?.node) || PRIMARY;
  if (style === 'solid') {
    return { fill: accent, stroke: 'none', strokeWidth: 0, dash: null, text: contrastTextColor(accent) };
  }
  return {
    fill: STROKE_BG, stroke: accent || STROKE_BORDER, strokeWidth: 2,
    dash: style === 'dashed' ? '7 5' : null, text: TEXT_PRIMARY
  };
}

const POLY = {
  diamond: '50,2 98,50 50,98 2,50',
  parallelogram: '20,5 98,5 80,95 2,95',
  preparation: '25,2 75,2 98,50 75,98 25,98 2,50',
  manualinput: '2,22 98,2 98,98 2,98',
  trapezoid: '22,4 78,4 98,96 2,96',
  triangledown: '3,6 97,6 50,97',
};

function shapeMarkup(node, c) {
  const { shape } = nodeView(node);
  const { x, y, w, h } = node;
  const sx = v => x + (v / 100) * w;
  const sy = v => y + (v / 100) * h;
  const common = `fill="${c.fill}" stroke="${c.stroke}" stroke-width="${c.strokeWidth}"` +
    (c.dash ? ` stroke-dasharray="${c.dash}"` : '') + ` stroke-linejoin="round"`;

  if (NEW_SHAPES[shape]) return newShapeMarkup(shape, c, x, y, w, h, nodeView(node).style === 'solid');
  if (POLY[shape]) {
    // 2.2: rounded corners like the editor (shapes/roundedShape.js)
    return `<path transform="translate(${+x.toFixed(2)},${+y.toFixed(2)})" d="${roundedPolygonD(polyPx(POLY[shape], w, h))}" ${common} />`;
  }
  if (shape === 'document') {
    return `<path transform="translate(${+x.toFixed(2)},${+y.toFixed(2)})" d="${roundedPathD('M0,0 H100 V86 C78,99 64,99 50,88 C36,77 22,77 0,86 Z', w, h)}" ${common} />`;
  }
  if (shape === 'delay') {
    const r = h / 2;
    const d = `M ${x} ${y} L ${x + w - r} ${y} A ${r} ${r} 0 0 1 ${x + w - r} ${y + h} L ${x} ${y + h} Z`;
    return `<path d="${d}" ${common} />`;
  }
  if (shape === 'pill') {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" ry="${h / 2}" ${common} />`;
  }
  if (shape === 'subprocess') {
    // 2.2.8: full-height lines like Daxili yaddaş's
    const lc = c.strokeWidth ? c.stroke : 'rgba(255,255,255,0.85)', lw = c.strokeWidth ? 2 : 1.6;
    const bars = `<path d="M${x + 12.8} ${y} V${y + h} M${x + w - 12.8} ${y} V${y + h}" stroke="${lc}" stroke-width="${lw}" fill="none"${c.dash ? ` stroke-dasharray="${c.dash}"` : ''} />`;
    return `<path d="${g2Path(x, y, w, h, 8)}" ${common} />${bars}`;
  }
  // rect (default)
  return `<path d="${g2Path(x, y, w, h, 8)}" ${common} />`;
}

// Very small word-wrapper so labels fit the shape width.
function wrapLines(text, maxChars) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? cur + ' ' + word : word;
    if (test.length > maxChars && cur) { lines.push(cur); cur = word; }
    else cur = test;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

function nodeTextMarkup(node, c) {
  const { shape } = nodeView(node);
  const { x, y, w, h } = node;
  const inset = shape === 'diamond' ? 0.5 : (SVG_SHAPES.includes(shape) ? 0.75 : 1);
  const usableW = Math.max(40, w * inset - 28);
  const maxChars = Math.max(6, Math.floor(usableW / 6.3));
  const lines = wrapLines(node.text, maxChars);
  const fs = 12.5, lh = 16;
  const cx = x + w / 2;
  const totalH = lines.length * lh;
  let ty = y + h / 2 - totalH / 2 + lh - 4;
  const weight = shape === 'pill' ? 600 : 500;
  const tspans = lines.map((ln, i) =>
    `<text x="${cx}" y="${ty + i * lh}" font-size="${fs}" font-weight="${weight}" ` +
    `fill="${c.text}" text-anchor="middle" font-family="'Segoe UI',system-ui,sans-serif">${esc(ln)}</text>`
  ).join('');
  const idBadge = node.hideNum ? '' : `<text x="${x + 10}" y="${y + 16}" font-size="11" font-weight="800" ` +
    `fill="${c.text}" opacity="0.85" font-family="'Segoe UI',system-ui,sans-serif">${esc(node.id)}</text>`;
  return idBadge + tspans;
}

/**
 * Build a standalone <svg> string of the whole diagram.
 * Returns { svg, width, height }.
 */
export function buildDiagramSvg(process, { padding = 24 } = {}) {
  process = withAnnotationSides(process);   // 2.2.8: note brackets take arrows on the left only
  const nodes = process.nodes || [];
  const lanes = process.lanes || [];
  const theme = process.theme || {};
  const laneAccent = asColorString(theme.lane) || PRIMARY;
  const edgeColor = asColorString(theme.edge) || PRIMARY;

  const contentRight = nodes.length ? Math.max(...nodes.map(n => (n.x || 0) + (n.w || 0))) : 400;
  const contentBottom = lanes.length ? Math.max(...lanes.map(l => (l.y || 0) + (l.h || 0)))
    : (nodes.length ? Math.max(...nodes.map(n => (n.y || 0) + (n.h || 0))) : 300);
  const W = Math.ceil(contentRight + padding);
  const H = Math.ceil(contentBottom + padding);

  // lanes (rail + row background)
  let laneSvg = '';
  lanes.forEach(l => {
    laneSvg += `<rect x="0" y="${l.y}" width="${W}" height="${l.h}" fill="none" stroke="#e3e9ee" stroke-width="1" />`;
    laneSvg += `<rect x="0" y="${l.y}" width="${RAIL_W}" height="${l.h}" fill="${LANE_BG}" stroke="${laneAccent}" stroke-width="1" />`;
    const label = String(l.label || '').split('\n');
    const midY = l.y + l.h / 2 - (label.length - 1) * 7;
    laneSvg += `<g transform="translate(${RAIL_W / 2}, ${midY}) rotate(-90)">` +
      label.map((ln, i) =>
        `<text x="0" y="${i * 14}" font-size="12" font-weight="700" fill="${LANE_TEXT}" ` +
        `text-anchor="middle" font-family="'Segoe UI',system-ui,sans-serif">${esc(ln)}</text>`
      ).join('') + `</g>`;
  });

  // edges (reuse the live router)
  const nodeMap = Object.fromEntries(nodes.map(n => [String(n.id), n]));
  const edgeOffsets = endpointOffsets(process);
  const rerouted = stalePaths(process);

  let edgeSvg = '';
  (process.edges || []).forEach((e, i) => {
    const from = nodeMap[String(e.from)], to = nodeMap[String(e.to)];
    if (!from || !to) return;
    const obstacles = nodes.filter(n => String(n.id) !== String(from.id) && String(n.id) !== String(to.id));
    const sSide = e.s || 'right', eSide = e.e || 'left';
    const eo = edgeOffsets[i] || { fromOff: 0, toOff: 0 };
    const { d, mid } = edgeGeometry(from, to, sSide, eSide, effectiveVia(e, from, to) || rerouted[i] || null, obstacles, eo.fromOff, eo.toOff);
    const col = asColorString(e.color) || edgeColor;
    const arrow = e.arrow || 'end';
    const ms = (arrow === 'start' || arrow === 'both') ? ` marker-start="url(#ax-${esc(col).replace(/[^a-z0-9]/gi, '')})"` : '';
    const me = (arrow === 'end' || arrow === 'both') ? ` marker-end="url(#ax-${esc(col).replace(/[^a-z0-9]/gi, '')})"` : '';
    const dash = e.dashed ? ` stroke-dasharray="5 5"` : '';
    edgeSvg += `<path d="${d}" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${dash}${ms}${me} />`;
    if (e.label && String(e.label).trim()) {
      const lw = Math.max(22, String(e.label).length * 7 + 16);
      edgeSvg += `<path d="${g2Path(mid.x - lw / 2, mid.y - 11, lw, 22, 6)}" fill="#fff" stroke="${col}" />` +
        `<text x="${mid.x}" y="${mid.y}" font-size="11.5" fill="${TEXT_PRIMARY}" text-anchor="middle" ` +
        `dominant-baseline="central" font-family="'Segoe UI',system-ui,sans-serif">${esc(e.label)}</text>`;
    }
  });

  // one arrow marker per distinct edge colour
  const edgeCols = new Set();
  (process.edges || []).forEach(e => edgeCols.add(asColorString(e.color) || edgeColor));
  let markers = '';
  edgeCols.forEach(col => {
    const id = 'ax-' + esc(col).replace(/[^a-z0-9]/gi, '');
    markers += `<marker id="${id}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0.5 1 L 9 5 L 0.5 9 Z" fill="${col}" /></marker>`;
  });

  // nodes
  let nodeSvg = '';
  nodes.forEach(n => {
    const c = nodeColors(n, theme);
    nodeSvg += `<g>${shapeMarkup(n, c)}${nodeTextMarkup(n, c)}</g>`;
  });

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    `<defs>${markers}</defs>` +
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff" />` +
    laneSvg + edgeSvg + nodeSvg + inkMarkup(process) +   // 2.2.29: Çək drawings on top
    `</svg>`;
  return { svg, width: W, height: H };
}

/* ============================ PDF (print) ============================ */
// Çap et goes straight to the browser's print dialog (Save as PDF there): the page is built in a
// hidden frame, so no extra tab with buttons opens.
let printFrame = null;
function printHtml(html, title) {
  // a frame left over from the last print (its dialog may still have been open) goes first
  if (printFrame) { try { printFrame.remove(); } catch { /* ignore */ } printFrame = null; }
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('tabindex', '-1');
  // a real page size, just off screen: a 0 × 0 frame can print blank in Chrome
  Object.assign(frame.style, { position: 'fixed', left: '-12000px', top: '0', width: '1200px', height: '850px', border: '0' });
  document.body.appendChild(frame);
  printFrame = frame;
  const doc = frame.contentDocument;
  doc.open(); doc.write(html); doc.close();
  const win = frame.contentWindow;
  const oldTitle = document.title;
  let done = false, cleaned = false;
  // Chrome's print preview of a frame does NOT wait: the frame must stay until the dialog closes
  const cleanup = () => {
    if (cleaned) return; cleaned = true;
    document.title = oldTitle;
    setTimeout(() => { if (printFrame === frame) printFrame = null; try { frame.remove(); } catch { /* ignore */ } }, 500);
  };
  win.addEventListener('afterprint', cleanup);
  const go = () => {
    if (done) return; done = true;
    document.title = title || oldTitle;            // the PDF's file name in the print dialog
    try { win.focus(); win.print(); } catch { cleanup(); }
    // the title comes back when the dialog closes; just in case no afterprint comes
    setTimeout(() => { document.title = oldTitle; }, 120000);
  };
  // wait until the page and the editor's font are loaded (at most 2.5 s), then print
  const loaded = new Promise(r => { if (doc.readyState === 'complete') r(); else win.addEventListener('load', () => r(), { once: true }); })
    .then(() => win.document.fonts?.ready);
  Promise.race([loaded, new Promise(r => setTimeout(r, 2500))]).then(() => setTimeout(go, 100));
}

function printPageHtml({ title, sections, orientation }) {
  // the app's SF fonts: the print page must lay out with the same fonts as the editor
  return `<!doctype html><html lang="az"><head><meta charset="utf-8"><title>${esc(title)}</title>` + FONT_LINK + `<style>${fontFaceCss()}</style>` +
    `<style>` +
    `@page { size: A4 ${orientation}; margin: 12mm; }` +
    `@page ls { size: A4 landscape; margin: 12mm; } @page pt { size: A4 portrait; margin: 12mm; }` +
    `* { box-sizing: border-box; }` +
    `body { margin: 0; font-family: 'MP SF Text', Inter, 'Segoe UI', system-ui, sans-serif; color: #243f4f; }` +
    `.pg { page-break-after: always; break-after: page; }` +
    `.pg:last-child { page-break-after: auto; break-after: auto; }` +
    `.pg.ls { page: ls; } .pg.pt { page: pt; }` +
    `.hd { display:flex; align-items:baseline; gap:8px; margin:0 0 10px; }` +
    `.hd h1 { font-size: 16px; margin:0; }` +
    `.hd .sub { font-size: 12px; color:#5b7280; }` +
    `.hd .pno { margin-left:auto; font-size: 12px; color:#5b7280; white-space:nowrap; }` +
    `.wrap svg { width:100%; height:auto; display:block; }` +
    `.pg.ls .wrap svg { max-height: 165mm; } .pg.pt .wrap svg { max-height: 250mm; }` +
    `</style></head><body>${sections}</body></html>`;
}

// One diagram's sections: "Bütöv" (split: false) = the whole diagram on one sheet,
// "Səhifələrə böl" (split: true) = cut into A4 pages when it is too big to read on one.
function diagramSections(process, { orientation, split }) {
  const { pages, orientation: o } = buildPrintPages(process, { padding: 24, orientation, split });
  const sub = process.subtitle ? `<span class="sub">· ${esc(process.subtitle)}</span>` : '';
  return pages.map((svg, k) =>
    `<section class="pg ${o === 'portrait' ? 'pt' : 'ls'}"><div class="hd"><h1>${esc(process.title || 'Diaqram')}</h1>${sub}` +
    (pages.length > 1 ? `<span class="pno">Səhifə ${k + 1} / ${pages.length}</span>` : '') +
    `</div><div class="wrap">${svg}</div></section>`).join('');
}

/**
 * Çap et: straight to the print dialog. orientation: 'landscape' | 'portrait';
 * split: false = whole diagram on one sheet ("Bütöv"), true = cut into pages ("Səhifələrə böl").
 */
export function exportDiagramToPdf(process, { orientation = 'landscape', split = false } = {}) {
  const title = process.title || 'Diaqram';
  printHtml(buildPrintHtml(process, { orientation, split }), safeName(title));
}

/** The Çap et page as HTML, without printing (also used by the self-check). */
export function buildPrintHtml(process, { orientation = 'landscape', split = false } = {}) {
  return printPageHtml({ title: process.title || 'Diaqram', orientation, sections: diagramSections(process, { orientation, split }) });
}
/* ============================ several diagrams ============================ */
/** One JSON file holding several diagrams (e.g. a whole folder). */
export function exportDiagramsToJson(processes, { name = 'diaqramlar', group = '' } = {}) {
  const data = {
    group: group || undefined,
    exportedAt: new Date().toISOString(),
    count: processes.length,
    diagrams: processes.map((p) => ({
      id: p.id,
      title: p.title || '',
      subtitle: p.subtitle || '',
      status: p.status || undefined,
      width: p.width || 1200,
      height: p.height || 600,
      theme: p.theme || undefined,
      lanes: p.lanes || [],
      nodes: p.nodes || [],
      edges: p.edges || []
    }))
  };
  download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `${safeName(name)}.json`);
}

/** Several diagrams in one print dialog ("Save as PDF"), each like exportDiagramToPdf. */
export function exportDiagramsToPdf(processes, { orientation = 'landscape', name = 'Diaqramlar', split = false } = {}) {
  const sections = processes.map(p => diagramSections(p, { orientation, split })).join('');
  printHtml(printPageHtml({ title: name, orientation, sections }), safeName(name));
}
