// roundedShape.js (2.2): the pointed shapes (triangles, diamond, parallelogram, document ...)
// get rounded corners like the plain box (10px), worked out in real pixels for the box's own
// size, so a corner is round and not stretched. Used by the editor (ShapeBg), print / PDF
// (printDiagramSvg) and the attach points of arrows (anchor), so an arrow still touches a
// rounded tip.
//
// Input paths are written in a 0..100 box with absolute M L H V C Z commands only.

export const SHAPE_R = 10;

/** "x,y x,y ..." (0..100) -> [[x,y], ...] in px */
export function polyPx(points, w, h) {
  return String(points).trim().split(/\s+/).map(p => p.split(',').map(Number)).map(([x, y]) => [x / 100 * w, y / 100 * h]);
}

const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const toward = (a, b, d) => { const L = dist(a, b) || 1; return [a[0] + (b[0] - a[0]) * d / L, a[1] + (b[1] - a[1]) * d / L]; };
const f = n => +n.toFixed(2);
const P = p => `${f(p[0])},${f(p[1])}`;

/** a corner's radius: the box radius, never more than 40% of either side next to it */
function cornerR(prev, v, next, r) {
  return Math.max(0, Math.min(r, dist(prev, v) * 0.4, dist(v, next) * 0.4));
}

/** closed polygon (px points) -> rounded path d */
export function roundedPolygonD(pts, r = SHAPE_R) {
  const n = pts.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n], v = pts[i], next = pts[(i + 1) % n];
    const rr = cornerR(prev, v, next, r);
    const a = toward(v, prev, rr), b = toward(v, next, rr);
    d += (i === 0 ? `M${P(a)}` : ` L${P(a)}`) + ` Q${P(v)} ${P(b)}`;
  }
  return d + ' Z';
}

/** the same rounded outline as points (each curve sampled), for where arrows touch the shape */
export function roundedPolygonPts(pts, r = SHAPE_R, steps = 4) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n], v = pts[i], next = pts[(i + 1) % n];
    const rr = cornerR(prev, v, next, r);
    const a = toward(v, prev, rr), b = toward(v, next, rr);
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, u = 1 - t;
      out.push([u * u * a[0] + 2 * u * t * v[0] + t * t * b[0], u * u * a[1] + 2 * u * t * v[1] + t * t * b[1]]);
    }
  }
  return out;
}

/* ---- paths with curves (document, the new Visio shapes) ---- */

/** parse an absolute M L H V C Z path (0..100) into sub-paths of segments, in px */
function parse(d, w, h) {
  const tok = String(d).match(/[MLHVCZ]|-?\d*\.?\d+/g) || [];
  const X = v => v / 100 * w, Y = v => v / 100 * h;
  const subs = []; let cur = null, pos = [0, 0], start = [0, 0], i = 0, cmd = '';
  const num = () => Number(tok[i++]);
  while (i < tok.length) {
    if (/[MLHVCZ]/.test(tok[i])) cmd = tok[i++];
    if (cmd === 'M') { pos = [X(num()), Y(num())]; start = pos; cur = { start: pos, segs: [], closed: false }; subs.push(cur); cmd = 'L'; continue; }
    if (cmd === 'Z') { if (cur) { if (dist(pos, start) > 0.01) cur.segs.push({ t: 'L', from: pos, to: start }); cur.closed = true; pos = start; } continue; }
    let to;
    if (cmd === 'L') to = [X(num()), Y(num())];
    else if (cmd === 'H') to = [X(num()), pos[1]];
    else if (cmd === 'V') to = [pos[0], Y(num())];
    else if (cmd === 'C') {
      const c1 = [X(num()), Y(num())], c2 = [X(num()), Y(num())]; to = [X(num()), Y(num())];
      cur.segs.push({ t: 'C', from: pos, c1, c2, to }); pos = to; continue;
    } else { i++; continue; }
    cur.segs.push({ t: 'L', from: pos, to }); pos = to;
  }
  return subs;
}

// the direction a segment leaves its start / arrives at its end
const outDir = s => (s.t === 'C' ? (dist(s.from, s.c1) > 0.01 ? s.c1 : s.c2) : s.to);
const inDir = s => (s.t === 'C' ? (dist(s.to, s.c2) > 0.01 ? s.c2 : s.c1) : s.from);

/** a path (0..100, M L H V C Z) -> the same path in px with its sharp corners rounded */
export function roundedPathD(d, w, h, r = SHAPE_R) {
  return parse(d, w, h).map(sub => {
    const segs = sub.segs.map(s => ({ ...s }));
    const n = segs.length;
    if (!n) return '';
    // a corner sits between two segments that meet at an angle (smooth joins are left alone)
    const cut = new Array(n).fill(null);   // cut[i]: { a, b, v } for the corner at the start of segs[i]
    for (let i = 0; i < n; i++) {
      if (!sub.closed && i === 0) continue;
      const prev = segs[(i - 1 + n) % n], s = segs[i], v = s.from;
      const pIn = inDir(prev), pOut = outDir(s);
      const a1 = Math.atan2(v[1] - pIn[1], v[0] - pIn[0]), a2 = Math.atan2(pOut[1] - v[1], pOut[0] - v[0]);
      let turn = Math.abs(a2 - a1); if (turn > Math.PI) turn = 2 * Math.PI - turn;
      if (turn < 0.35 || turn > 2.6) continue;   // nearly straight (no corner) or turning back on itself (the database rim)
      const lenIn = prev.t === 'L' ? dist(prev.from, prev.to) : dist(prev.to, prev.c2) * 1.5;
      const lenOut = s.t === 'L' ? dist(s.from, s.to) : dist(s.from, s.c1) * 1.5;
      const rr = Math.max(0, Math.min(r, lenIn * 0.4, lenOut * 0.4));
      if (rr < 0.5) continue;
      cut[i] = { v, a: toward(v, pIn, rr), b: toward(v, pOut, rr) };
    }
    // move segment ends to the cut points, then draw: segment, corner curve, segment ...
    for (let i = 0; i < n; i++) {
      if (cut[i]) { segs[i].from = cut[i].b; segs[(i - 1 + n) % n].to = cut[i].a; }
    }
    const first = cut[0] ? cut[0].b : segs[0].from;
    let out = `M${P(first)}`;
    for (let i = 0; i < n; i++) {
      const s = segs[i];
      out += s.t === 'C' ? ` C${P(s.c1)} ${P(s.c2)} ${P(s.to)}` : ` L${P(s.to)}`;
      const k = (i + 1) % n;
      if (cut[k] && (sub.closed || k !== 0)) out += ` Q${P(cut[k].v)} ${P(cut[k].b)}`;
    }
    return out + (sub.closed ? ' Z' : '');
  }).join(' ');
}
