// overlaps.js: after a conversion step changed sizes or lanes (Gemini's fixes make a step a
// bigger diamond, put a step in another lane, ...), nothing may stand on top of anything:
// inside each lane, a box that touches one on its left moves right, and everything right of it
// in that lane moves along, so the gaps between steps stay as they were.

const GAP = 64;   // room for an arrow between two boxes (14px clearance either side + a track)

export function resolveOverlaps(nodes) {
  const lanes = new Map();
  for (const n of nodes) {
    const k = String(n.laneId ?? '');
    if (!lanes.has(k)) lanes.set(k, []);
    lanes.get(k).push(n);
  }
  for (const row of lanes.values()) {
    row.sort((a, b) => a.x - b.x || a.y - b.y);
    for (let i = 0; i < row.length; i++) {
      for (let j = 0; j < i; j++) {
        const a = row[j], b = row[i];
        const hitY = a.y < b.y + b.h + 8 && b.y < a.y + a.h + 8;
        if (!hitY || b.x >= a.x + a.w + GAP) continue;
        const shift = a.x + a.w + GAP - b.x;
        // move this box and every box to the right of where it stood
        const from = b.x;
        for (const c of row) if (c !== a && c.x >= from) c.x += shift;
      }
    }
  }
  return nodes;
}
