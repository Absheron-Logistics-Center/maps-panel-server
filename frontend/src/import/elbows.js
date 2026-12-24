// elbows.js (2.2.27): fewer bends and crossings for arrows that come from a Visio file.
// Visio's connectors usually leave a box on its right and enter the next on its left. Between two
// boxes in different lanes that gives a Z (two bends, a long vertical run in the gap) and many
// of those Zs cross each other. A person draws an L instead: out of the right side, then down or
// up into the top or bottom of the next box (or down out of the bottom, then right into its left).
// The L is taken only when its two straight runs touch no other box; otherwise the arrow stays.
// Several arrows may share one side of a box (the router spreads them).

const PAD = 6;
const hitsBox = (n, x1, y1, x2, y2) => {
  const lx = Math.min(x1, x2), hx = Math.max(x1, x2), ly = Math.min(y1, y2), hy = Math.max(y1, y2);
  return n.x - PAD < hx && n.x + n.w + PAD > lx && n.y - PAD < hy && n.y + n.h + PAD > ly;
};
const clear = (nodes, skip, segs) => !nodes.some(n => !skip.has(n) && segs.some(s => hitsBox(n, ...s)));

/** nodes: placed boxes (x, y, w, h, id); edges: { from, to, s, e } — sides changed in place */
export function preferElbows(nodes, edges) {
  const byId = new Map(nodes.map(n => [String(n.id), n]));
  let changed = 0;
  for (const e of edges) {
    const A = byId.get(String(e.from)), B = byId.get(String(e.to));
    if (!A || !B || e.via) continue;
    const horiz = (e.s === 'right' && e.e === 'left') || (e.s === 'left' && e.e === 'right');
    if (!horiz) continue;
    const vOverlap = A.y < B.y + B.h && B.y < A.y + A.h;
    if (vOverlap) continue;                                    // same row: a straight line already
    const toRight = e.s === 'right';
    const ahead = toRight ? B.x >= A.x + A.w + 20 : B.x + B.w <= A.x - 20;
    if (!ahead) continue;
    const down = B.y > A.y;
    const skip = new Set([A, B]);
    const acx = A.x + A.w / 2, acy = A.y + A.h / 2, bcx = B.x + B.w / 2, bcy = B.y + B.h / 2;
    const ax = toRight ? A.x + A.w : A.x;
    const bx = toRight ? B.x : B.x + B.w;
    // 1) out of the side, then down/up into the top/bottom: ─┐ / ─┘
    const by = down ? B.y : B.y + B.h;
    if (clear(nodes, skip, [[ax, acy, bcx, acy], [bcx, acy, bcx, by]])) { e.e = down ? 'top' : 'bottom'; changed++; continue; }
    // 2) out of the bottom/top, then across into the side: └─ / ┌─
    const ay = down ? A.y + A.h : A.y;
    if (clear(nodes, skip, [[acx, ay, acx, bcy], [acx, bcy, bx, bcy]])) { e.s = down ? 'bottom' : 'top'; changed++; }
  }
  return changed;
}
