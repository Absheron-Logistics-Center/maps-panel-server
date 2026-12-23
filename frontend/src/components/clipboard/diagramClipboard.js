// diagramClipboard.js (1.9.47): Ctrl+C, Ctrl+X and Ctrl+V for boxes in the diagram editor.
// The copied boxes (and the arrows between them) are kept in this browser (localStorage), so they
// can be pasted into the same diagram, another diagram, or another tab. On paste:
//   the pointer is over the drawing  -> the boxes land there (their top-left corner at the pointer)
//   otherwise                        -> a little below and right of where they were
// Each pasted box goes into the panel it lands on; boxes get new step numbers (the first free ones).
const KEY = 'mp-diagram-clip';

export function copyBoxes(process, ids) {
  const want = new Set((ids || []).map(String));
  const nodes = (process?.nodes || []).filter(n => want.has(String(n.id)));
  if (!nodes.length) return 0;
  const minX = Math.min(...nodes.map(n => n.x || 0)), minY = Math.min(...nodes.map(n => n.y || 0));
  const laneOf = id => (process.lanes || []).find(l => l.id === id)?.label || null;
  const clip = {
    at: Date.now(),
    nodes: nodes.map(n => ({ ...n, dx: (n.x || 0) - minX, dy: (n.y || 0) - minY, laneLabel: laneOf(n.laneId), ox: n.x, oy: n.y })),
    edges: (process.edges || []).filter(e => want.has(String(e.from)) && want.has(String(e.to))).map(e => ({ ...e }))
  };
  try { localStorage.setItem(KEY, JSON.stringify(clip)); } catch { return 0; }
  return nodes.length;
}

export function hasClip() {
  try { return !!JSON.parse(localStorage.getItem(KEY) || 'null')?.nodes?.length; } catch { return false; }
}

/**
 * The new boxes and arrows for a paste (the caller adds them and refits the panels).
 * at: { x, y } in drawing units, or null.
 */
export function pasteBoxes(process, at) {
  let clip = null;
  try { clip = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { clip = null; }
  if (!clip?.nodes?.length || !(process?.lanes || []).length) return null;
  const used = new Set((process.nodes || []).map(n => String(n.id)));
  const nextId = () => { let n = 1; while (used.has(String(n))) n++; used.add(String(n)); return n; };
  const lanes = process.lanes;
  const laneAt = y => lanes.find(l => y >= l.y && y < l.y + l.h)
    || (y < lanes[0].y ? lanes[0] : lanes[lanes.length - 1]);
  const map = new Map();
  const minOX = Math.min(...clip.nodes.map(n => n.ox ?? 0)), minOY = Math.min(...clip.nodes.map(n => n.oy ?? 0));
  const base = at ? { x: Math.max(60, at.x), y: at.y } : { x: minOX + 30, y: minOY + 30 };
  const nodes = clip.nodes.map(n => {
    const id = nextId();
    map.set(String(n.id), id);
    const x = Math.round(base.x + n.dx), y = Math.round(base.y + n.dy);
    // the panel it lands on; with no pointer, the panel of the same name if there is one
    let lane = laneAt(y + (n.h || 60) / 2);
    if (!at && n.laneLabel) lane = lanes.find(l => l.label === n.laneLabel) || lane;
    const { dx, dy, laneLabel, ox, oy, ...box } = n;
    return { ...box, id, x, y: Math.max(lane.y + 4, y), laneId: lane.id };
  });
  const edges = (clip.edges || []).map(e => ({ ...e, from: map.get(String(e.from)), to: map.get(String(e.to)) }))
    .filter(e => e.from != null && e.to != null)
    .map(({ points, waypoints, path, ...e }) => e);   // the arrow is routed again for the new place
  return { nodes, edges, ids: nodes.map(n => n.id) };
}
