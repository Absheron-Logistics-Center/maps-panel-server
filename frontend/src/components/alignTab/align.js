// align.js (2.2.10): lining up the selected boxes (Hizala tab). Pure: takes the diagram's nodes and
// the selected ids, returns the moved nodes. The rules:
//   left / right / top / bottom: every box goes to the edge of the box that is furthest that way
//     (Yuxarı: all line up with the highest one, so only the lower ones move up)
//   centerX / centerY: every box's middle goes to the middle of the whole selection
//   distX / distY: the first and last stay; the boxes between get equal gaps (3 or more)
//   size: every box gets the largest width and height, each keeping its own middle
// Positions are rounded to whole pixels. Boxes that are not selected are never touched.
export const ALIGN_OPS = ['left', 'centerX', 'right', 'top', 'centerY', 'bottom', 'distX', 'distY', 'size'];
/** how many boxes an action needs */
export const needs = (op) => (op === 'distX' || op === 'distY' ? 3 : 2);

export function alignNodes(nodes, ids, op) {
  const sel = new Set((ids || []).map(String));
  const boxes = nodes.filter(n => sel.has(String(n.id)));
  if (boxes.length < needs(op)) return nodes;
  const W = n => n.w || 200, H = n => n.h || 80;
  const minX = Math.min(...boxes.map(n => n.x || 0));
  const maxX = Math.max(...boxes.map(n => (n.x || 0) + W(n)));
  const minY = Math.min(...boxes.map(n => n.y || 0));
  const maxY = Math.max(...boxes.map(n => (n.y || 0) + H(n)));
  const r = Math.round;
  const place = new Map();   // id -> { x?, y?, w?, h? }
  if (op === 'distX' || op === 'distY') {
    const horiz = op === 'distX';
    const P = n => (horiz ? n.x || 0 : n.y || 0), S = n => (horiz ? W(n) : H(n));
    const order = [...boxes].sort((a, b) => (P(a) + S(a) / 2) - (P(b) + S(b) / 2));
    const first = order[0], last = order[order.length - 1];
    const span = (P(last) + S(last)) - P(first);
    const total = order.reduce((s, n) => s + S(n), 0);
    const gap = (span - total) / (order.length - 1);
    let at = P(first) + S(first) + gap;
    for (let i = 1; i < order.length - 1; i++) {
      const n = order[i];
      place.set(String(n.id), horiz ? { x: r(at) } : { y: r(at) });
      at += S(n) + gap;
    }
  } else if (op === 'size') {
    const w = Math.max(...boxes.map(W)), h = Math.max(...boxes.map(H));
    for (const n of boxes) {
      place.set(String(n.id), { x: r((n.x || 0) + W(n) / 2 - w / 2), y: r((n.y || 0) + H(n) / 2 - h / 2), w, h });
    }
  } else {
    for (const n of boxes) {
      const p = {};
      if (op === 'left') p.x = minX;
      if (op === 'right') p.x = maxX - W(n);
      if (op === 'centerX') p.x = (minX + maxX) / 2 - W(n) / 2;
      if (op === 'top') p.y = minY;
      if (op === 'bottom') p.y = maxY - H(n);
      if (op === 'centerY') p.y = (minY + maxY) / 2 - H(n) / 2;
      for (const k of Object.keys(p)) p[k] = r(p[k]);
      place.set(String(n.id), p);
    }
  }
  let changed = false;
  const out = nodes.map(n => {
    const p = place.get(String(n.id));
    if (!p) return n;
    const moved = Object.keys(p).some(k => p[k] !== n[k]);
    if (!moved) return n;
    changed = true;
    return { ...n, ...p };
  });
  return changed ? out : nodes;
}
