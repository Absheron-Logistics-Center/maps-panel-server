// boxPath.js (2.2.10): the outline of the CSS-drawn boxes (Başlıq, Əsas Proses, Alt Proses,
// Gecikmə) as a path, with the editor's G2 corners. Used for printing and for the dashed (Kəsik)
// outline on the diagram, so every shape gets the same dashes (a CSS dashed border has its own,
// smaller dashes).
import { g2Path } from '../../g2/g2Math.js';

/** CSS border-radius of each box shape (styles.css), as [tl, tr, br, bl] corners of {x, y} radii */
export function boxRadii(shape, w, h) {
  const c = r => ({ x: r, y: r });
  if (shape === 'pill') return [c(999), c(999), c(999), c(999)];
  if (shape === 'subprocess') return [c(8), c(8), c(8), c(8)];
  if (shape === 'delay') return [c(8), { x: 999, y: h / 2 }, { x: 999, y: h / 2 }, c(8)];
  return [c(10), c(10), c(10), c(10)];            // rect: --r-md
}
/** a rounded box path; radii that don't fit are scaled down like CSS does */
export function roundBoxPath(x, y, w, h, radii, inset = 0) {
  const r = radii.map(c => Math.max(0, Math.min(c.x, c.y) - inset));
  return g2Path(x + inset, y + inset, w - inset * 2, h - inset * 2, r);
}
