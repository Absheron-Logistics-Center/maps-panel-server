// preview.js: the Visio page as it was drawn (shapes, lines, fills, arrows, text), as an SVG
// string. Shown next to the converted diagram in the import window, and sent to ALM-AI as a
// picture so it can compare the result with the original.
import { resolvePage, itemPath } from './resolve.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const isHex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c.trim());

export function pageSvg(doc, page, { maxPx = 1400 } = {}) {
  const R = resolvePage(doc, page);
  const W = R.width || 11, H = R.height || 8.5;
  const s = maxPx / Math.max(W, H);           // px per inch
  const X = (x) => (x * s).toFixed(1);
  const Y = (y) => ((H - y) * s).toFixed(1);
  const parts = [];
  const texts = [];
  let marker = false;

  for (const it of R.items) {
    if (it.type === 'Guide') continue;
    if (it.foreign) {
      parts.push(`<rect x="${X(it.box.x)}" y="${Y(it.box.y + it.box.h)}" width="${(it.box.w * s).toFixed(1)}" height="${(it.box.h * s).toFixed(1)}" fill="#eef2f5" stroke="#c4ced6" stroke-dasharray="4 3"/>`);
      continue;
    }
    const lw = Math.max(0.6, Math.min(4, (it.lineWeight || 0.01) * 72 * (s / 96)));
    const stroke = it.linePattern === 0 ? 'none' : (isHex(it.line) ? it.line : '#333');
    const dash = it.linePattern > 1 ? ' stroke-dasharray="5 4"' : '';
    for (const p of itemPath(it)) {
      // page inches → px, y flipped: rewrite the numbers of the path
      const d = p.d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, a, b) => `${X(Number(a))} ${Y(Number(b))}`);
      // theme colours are not stored as values: a neutral fill that keeps white text readable
      const lightText = isHex(it.charColor) && parseInt(it.charColor.slice(1, 3), 16) > 220 && parseInt(it.charColor.slice(5, 7), 16) > 220;
      const fill = p.noFill || it.fillPattern === 0 || it.is1D ? 'none' : (isHex(it.fill) ? it.fill : lightText ? '#5b7f99' : '#ffffff');
      const st = p.noLine ? 'none' : stroke;
      const arrow = it.is1D && it.endArrow > 0 ? ' marker-end="url(#ah)"' : '';
      const arrowB = it.is1D && it.beginArrow > 0 ? ' marker-start="url(#ah)"' : '';
      if (arrow || arrowB) marker = true;
      parts.push(`<path d="${d}" fill="${fill}"${it.fillTrans ? ` fill-opacity="${(1 - it.fillTrans).toFixed(2)}"` : ''} stroke="${st}" stroke-width="${lw.toFixed(1)}"${dash}${arrow}${arrowB} stroke-linejoin="round"/>`);
    }
    if (it.text && !it.hideText) {
      const size = Math.max(7, Math.min(28, (it.charSize || 0.1111) * s));
      const lines = it.text.split('\n').slice(0, 8);
      const col = isHex(it.charColor) ? it.charColor : '#1a1a1a';
      const cx = it.is1D && it.begin && it.end ? (it.begin[0] + it.end[0]) / 2 : it.cx;
      const cy = it.is1D && it.begin && it.end ? (it.begin[1] + it.end[1]) / 2 : it.cy;
      const top = Number(Y(cy)) - ((lines.length - 1) * size * 1.2) / 2;
      // vertical lane headers carry rotated text
      const rot = Math.abs(it.angle) > 0.5 ? ` transform="rotate(${(-it.angle * 180 / Math.PI).toFixed(0)} ${X(cx)} ${Y(cy)})"` : '';
      texts.push(`<text x="${X(cx)}" y="${top.toFixed(1)}" font-size="${size.toFixed(1)}" fill="${col}" text-anchor="middle" dominant-baseline="middle"${rot}>${lines.map((l, i) => `<tspan x="${X(cx)}" dy="${i ? (size * 1.2).toFixed(1) : 0}">${esc(l)}</tspan>`).join('')}</text>`);
    }
  }
  const defs = marker ? '<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#333"/></marker></defs>' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${(W * s).toFixed(0)} ${(H * s).toFixed(0)}" width="${(W * s).toFixed(0)}" height="${(H * s).toFixed(0)}" font-family="Segoe UI, Arial, sans-serif">${defs}<rect width="100%" height="100%" fill="#fff"/>${parts.join('')}${texts.join('')}</svg>`;
}
