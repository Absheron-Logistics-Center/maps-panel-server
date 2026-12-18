// g2Math.js: Figma's smooth corner ("corner smoothing", G2) as an SVG path.
//
// A Figma corner with radius R and smoothing s starts (1 + s)·R from the corner: a cubic
// Bézier that leaves the straight edge with zero curvature, a circular arc of radius R in the
// middle (90°·(1 - s) of it), and a mirrored Bézier back onto the next edge. Curvature is
// continuous everywhere (G2), so the edge flows into the corner with no visible join.
// When the box is too small for the full curve, the smoothing is reduced first, then the
// radius, exactly like Figma (a pill / circle ends up as plain round ends).
//
// Used by the page engine (g2Engine.js) and by Çap et / Word / PDF pictures, so every rounded
// shape in the app is the same curve.

export const G2_SMOOTHING = 0.6;   // Figma "corner smoothing 60%" (the iOS look)

const rad = d => (d * Math.PI) / 180;

/** one corner's numbers (null: no rounding) */
function corner(R, s, budget) {
  if (!(R > 0) || !(budget > 0)) return null;
  if (R > budget) R = budget;
  s = Math.max(0, Math.min(s, budget / R - 1));
  const p = Math.min((1 + s) * R, budget);
  const arcMeasure = 90 * (1 - s);
  const arc = Math.sin(rad(arcMeasure / 2)) * R * Math.SQRT2;
  const alpha = (90 - arcMeasure) / 2;
  const p3p4 = R * Math.tan(rad(alpha / 2));
  const beta = 45 * s;
  const c = p3p4 * Math.cos(rad(beta));
  const d = c * Math.tan(rad(beta));
  const b = (p - arc - c - d) / 3;
  const a = 2 * b;
  return { R, p, a, b, c, d, arc };
}

const n = v => Math.round(v * 100) / 100;

/**
 * The outline of a w × h box at (x, y) with G2 corners.
 * radii: one number, or [topLeft, topRight, bottomRight, bottomLeft].
 * Radii that do not fit are scaled down first, like CSS border-radius does.
 */
export function g2Path(x, y, w, h, radii, smoothing = G2_SMOOTHING) {
  if (!(w > 0) || !(h > 0)) return '';
  let [tl, tr, br, bl] = Array.isArray(radii) ? radii.map(r => Math.max(0, +r || 0)) : [radii, radii, radii, radii].map(r => Math.max(0, +r || 0));
  // CSS: when two corners on one side need more than the side, all radii shrink together
  const f = Math.min(1, w / ((tl + tr) || 1), w / ((bl + br) || 1), h / ((tl + bl) || 1), h / ((tr + br) || 1));
  [tl, tr, br, bl] = [tl, tr, br, bl].map(r => r * f);
  // each corner may use its share of the two sides it sits on
  const share = (r, side, other) => (r + other > 0 ? side * r / (r + other) : side / 2);
  const bTL = Math.min(share(tl, w, tr), share(tl, h, bl));
  const bTR = Math.min(share(tr, w, tl), share(tr, h, br));
  const bBR = Math.min(share(br, w, bl), share(br, h, tr));
  const bBL = Math.min(share(bl, w, br), share(bl, h, tl));
  const TL = corner(tl, smoothing, bTL), TR = corner(tr, smoothing, bTR);
  const BR = corner(br, smoothing, bBR), BL = corner(bl, smoothing, bBL);
  const X2 = x + w, Y2 = y + h;
  let d = `M ${n(x + (TL ? TL.p : 0))} ${n(y)} L ${n(X2 - (TR ? TR.p : 0))} ${n(y)}`;
  if (TR) {
    const { a, b, c, d: dd, arc, R } = TR;
    d += ` c ${n(a)} 0 ${n(a + b)} 0 ${n(a + b + c)} ${n(dd)} a ${n(R)} ${n(R)} 0 0 1 ${n(arc)} ${n(arc)} c ${n(dd)} ${n(c)} ${n(dd)} ${n(b + c)} ${n(dd)} ${n(a + b + c)}`;
  }
  d += ` L ${n(X2)} ${n(Y2 - (BR ? BR.p : 0))}`;
  if (BR) {
    const { a, b, c, d: dd, arc, R } = BR;
    d += ` c 0 ${n(a)} 0 ${n(a + b)} ${n(-dd)} ${n(a + b + c)} a ${n(R)} ${n(R)} 0 0 1 ${n(-arc)} ${n(arc)} c ${n(-c)} ${n(dd)} ${n(-(b + c))} ${n(dd)} ${n(-(a + b + c))} ${n(dd)}`;
  }
  d += ` L ${n(x + (BL ? BL.p : 0))} ${n(Y2)}`;
  if (BL) {
    const { a, b, c, d: dd, arc, R } = BL;
    d += ` c ${n(-a)} 0 ${n(-(a + b))} 0 ${n(-(a + b + c))} ${n(-dd)} a ${n(R)} ${n(R)} 0 0 1 ${n(-arc)} ${n(-arc)} c ${n(-dd)} ${n(-c)} ${n(-dd)} ${n(-(b + c))} ${n(-dd)} ${n(-(a + b + c))}`;
  }
  d += ` L ${n(x)} ${n(y + (TL ? TL.p : 0))}`;
  if (TL) {
    const { a, b, c, d: dd, arc, R } = TL;
    d += ` c 0 ${n(-a)} 0 ${n(-(a + b))} ${n(dd)} ${n(-(a + b + c))} a ${n(R)} ${n(R)} 0 0 1 ${n(arc)} ${n(-arc)} c ${n(c)} ${n(-dd)} ${n(b + c)} ${n(-dd)} ${n(a + b + c)} ${n(-dd)}`;
  }
  return `${d} Z`;
}
