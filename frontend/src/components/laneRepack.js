// laneRepack.js
// The single correct swim-lane repack used across the editor.
//
// It stacks lanes top-to-bottom, grows each lane to fit its nodes, AND shifts
// every node by the same amount its lane moved — so nodes never visually detach
// from their lane. (The older AdminPanel copy resized lanes but left nodes in
// place, which made shapes appear to "jump/shift columns" after an edit.)
//
// Returns { lanes, nodes }.
const LANE_PAD = 20;
const LANE_MIN_H = 160;
const LANE_HAND_MIN = 60;    // the smallest a lane can be made by hand

// The lane name is written vertically in the 56px rail: about 3 lines of
// 12px bold text fit side by side. A long name ("Səhmdar Cəmiyyətin
// Marketinq və kommunikasiya departamenti") needs a taller lane, otherwise
// the rail cuts it off.
export function laneLabelMinH(label) {
  const lines = String(label || '').split('\n');
  const longest = Math.max(...lines.map(l => l.length), 0);
  const explicit = lines.length;
  const perLine = explicit >= 3 ? longest : Math.ceil(String(label || '').length / 3);
  return Math.ceil(perLine * 7.6) + 36;
}

// 1.9.47: a new panel's id. Several panels added in the same moment (Gemini adds four at once)
// used to get the same "lane-<time>" id; a box in one of them then counted as being in all of
// them, and every panel above it stretched down to reach it.
let laneSeq = 0;
export function newLaneId(lanes = []) {
  const taken = new Set((lanes || []).map(l => String(l.id)));
  let id;
  do { id = `lane-${Date.now().toString(36)}-${(laneSeq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`; } while (taken.has(id));
  return id;
}

// 1.9.47: diagrams saved with that bug have panels sharing one id. Give each its own id and put
// every box in the panel it really sits in (by its middle), so the panels shrink back.
function splitSharedLaneIds(lanes, nodes) {
  const seen = new Map();
  let dup = false;
  for (const l of lanes) { const k = String(l.id); seen.set(k, (seen.get(k) || 0) + 1); if (seen.get(k) > 1) dup = true; }
  if (!dup) return { lanes, nodes };
  const used = new Set();
  const outLanes = lanes.map(l => {
    const k = String(l.id);
    if (seen.get(k) > 1 && used.has(k)) return { ...l, id: newLaneId(lanes), _was: k };
    used.add(k);
    return seen.get(k) > 1 ? { ...l, _was: k } : l;
  });
  const outNodes = (nodes || []).map(n => {
    const k = String(n.laneId);
    if (!(seen.get(k) > 1)) return n;
    const group = outLanes.filter(l => l._was === k);
    const cy = (n.y || 0) + (n.h || 100) / 2;
    const inside = group.find(l => cy >= l.y && cy < l.y + l.h);
    const near = inside || group.reduce((b, l) => (Math.abs(cy - (l.y + l.h / 2)) < Math.abs(cy - (b.y + b.h / 2)) ? l : b), group[0]);
    return { ...n, laneId: near.id };
  });
  return { lanes: outLanes.map(({ _was, ...l }) => l), nodes: outNodes };
}

export function repackLanes(lanes0, nodes0) {
  if (!lanes0 || lanes0.length === 0) return { lanes: lanes0 || [], nodes: nodes0 || [] };
  const { lanes, nodes } = splitSharedLaneIds(lanes0, nodes0);

  // 1. Ensure every node has a valid laneId (infer from current Y if missing).
  const tagged = (nodes || []).map(n => {
    if (n.laneId && lanes.some(l => l.id === n.laneId)) return n;
    const cy = (n.y || 0) + (n.h || 100) / 2;
    let best = lanes[0];
    let bestDist = Infinity;
    let contained = false;
    for (const lane of lanes) {
      if (cy >= lane.y && cy < lane.y + lane.h) { best = lane; contained = true; break; }
      const dist = Math.min(Math.abs(cy - lane.y), Math.abs(cy - (lane.y + lane.h)));
      if (!contained && dist < bestDist) { bestDist = dist; best = lane; }
    }
    return { ...n, laneId: best.id };
  });

  // 2. Stack lanes; compute each lane's required height + the shift for its nodes.
  let cursorY = 20;
  const shiftByLane = {};
  const newLanes = lanes.map(lane => {
    const laneNodes = tagged.filter(n => n.laneId === lane.id);
    // a height set by hand (dragging the lane's bottom edge, or "Min hündürlük")
    // is kept; the lane still never gets shorter than its boxes or its title
    const minH = lane.minH != null
      ? Math.max(LANE_HAND_MIN, Number(lane.minH) || 0, laneLabelMinH(lane.label))
      : Math.max(LANE_MIN_H, laneLabelMinH(lane.label));
    let height = minH;
    if (laneNodes.length > 0) {
      const maxBottomRel = Math.max(...laneNodes.map(n => (n.y || 0) + (n.h || 100) - lane.y));
      height = Math.max(minH, maxBottomRel + LANE_PAD);
    }
    const newY = cursorY;
    shiftByLane[lane.id] = newY - lane.y;
    cursorY += height;
    return { ...lane, y: newY, h: height };
  });

  // 3. Apply shifts so nodes ride along with their lane.
  const newNodes = tagged.map(n => ({
    ...n,
    y: Math.round((n.y || 0) + (shiftByLane[n.laneId] || 0))
  }));

  return { lanes: newLanes, nodes: newNodes };
}
