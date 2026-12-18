// laneLayout.js: places the steps of a swimlane process map in clean columns (1.8.36).
//
// Same stages as maxGraph's hierarchical layout (MinimumCycleRemover -> longest-path ranking ->
// median crossing reduction -> coordinate assignment), but ranked over ALL lanes at once: a step's
// column is its place in the flow, its lane stays the lane it is in. maxGraph's own SwimlaneLayout
// ranks every lane separately, which piled a whole lane into one column on the team's diagrams.
//
//  1. loops (an arrow back to an earlier step) are found by a walk in the document's reading order
//     and only count backwards, so they do not push columns to the right
//  2. column = longest path from a start step; a data block (parallelogram / document hanging off a
//     step: one arrow in, none out) stays in its step's column, one row lower
//  3. inside a lane, a column holds one or more rows; rows are ordered by the median row of the
//     steps before them (crossing reduction), so a step sits level with the one it comes from
//  4. coordinates: column width = its widest box + a gap, lane height = its rows
// Arrows keep their from/to; their bends are dropped so the router draws them again.

const COL_GAP = 110;     // between columns (room for arrows to run side by side)
const ROW_GAP = 46;      // between rows inside a lane
const LANE_PAD = 34;     // top / bottom room inside a lane
const LEFT = 85;         // first column (right of the lane titles)
const MIN_LANE = 110;

const isData = (n) => /^(parallelogram|document|documents|database|storage|annotation)$/.test(n.type);

export function layoutLanes(diagram) {
  const lanes = [...(diagram.lanes || [])].sort((a, b) => a.y - b.y);
  const nodes = (diagram.nodes || []).map(n => ({ ...n }));
  const byId = new Map(nodes.map(n => [String(n.id), n]));
  const edges = (diagram.edges || []).filter(e => byId.has(String(e.from)) && byId.has(String(e.to)) && String(e.from) !== String(e.to));
  if (!nodes.length || !lanes.length) return diagram;
  const laneIdx = new Map(lanes.map((l, i) => [l.id, i]));
  const laneOf = (n) => laneIdx.get(n.laneId) ?? 0;

  const outs = new Map(), ins = new Map();
  for (const n of nodes) { outs.set(String(n.id), []); ins.set(String(n.id), []); }
  edges.forEach((e, i) => { outs.get(String(e.from)).push(i); ins.get(String(e.to)).push(i); });

  // data blocks hang off their step
  const hangOn = new Map();
  for (const n of nodes) {
    const k = String(n.id);
    if (isData(n) && ins.get(k).length === 1 && outs.get(k).length === 0) hangOn.set(k, String(edges[ins.get(k)[0]].from));
  }

  // 1. back edges: DFS in reading order (document position), starts first
  const order = [...nodes].sort((a, b) => (a.x - b.x) || (a.y - b.y));
  const state = new Map(), back = new Set();
  const visit = (k) => {
    state.set(k, 1);
    const next = outs.get(k).map(i => [i, String(edges[i].to)])
      .sort((p, q) => (byId.get(p[1]).x - byId.get(q[1]).x) || (byId.get(p[1]).y - byId.get(q[1]).y));
    for (const [i, t] of next) {
      if (state.get(t) === 1) back.add(i);
      else if (!state.get(t)) visit(t);
    }
    state.set(k, 2);
  };
  for (const n of order) if (!state.get(String(n.id)) && !ins.get(String(n.id)).length) visit(String(n.id));
  for (const n of order) if (!state.get(String(n.id))) visit(String(n.id));

  // 2. columns: longest path over forward edges (Kahn order)
  const col = new Map(nodes.map(n => [String(n.id), 0]));
  const indeg = new Map(nodes.map(n => [String(n.id), 0]));
  edges.forEach((e, i) => { if (!back.has(i) && !hangOn.has(String(e.to))) indeg.set(String(e.to), indeg.get(String(e.to)) + 1); });
  const queue = order.map(n => String(n.id)).filter(k => indeg.get(k) === 0 && !hangOn.has(k));
  const seen = new Set();
  while (queue.length) {
    const k = queue.shift();
    if (seen.has(k)) continue;
    seen.add(k);
    for (const i of outs.get(k)) {
      if (back.has(i)) continue;
      const t = String(edges[i].to);
      if (hangOn.has(t)) continue;
      col.set(t, Math.max(col.get(t), col.get(k) + 1));
      indeg.set(t, indeg.get(t) - 1);
      if (indeg.get(t) === 0) queue.push(t);
    }
  }
  for (const [k, p] of hangOn) col.set(k, col.get(p) ?? 0);
  // a step with nothing before it (a second start) moves up to just before the step it leads to
  for (const n of nodes) {
    const k = String(n.id);
    if (ins.get(k).length || hangOn.has(k)) continue;
    const nextCols = outs.get(k).filter(i => !back.has(i)).map(i => col.get(String(edges[i].to)));
    if (nextCols.length) col.set(k, Math.max(col.get(k), Math.min(...nextCols) - 1));
  }

  // 3. rows inside each lane: cells (lane, column) hold their steps in row order
  const cells = new Map();   // "lane:col" -> [ids]
  const cellKey = (k) => `${laneOf(byId.get(k))}:${col.get(k)}`;
  const nCols = Math.max(...col.values()) + 1;
  const row = new Map();
  for (let c = 0; c < nCols; c++) {
    const here = nodes.map(n => String(n.id)).filter(k => col.get(k) === c && !hangOn.has(k));
    // median row of the steps before (in the same lane), else document order
    const med = (k) => {
      const prev = ins.get(k).filter(i => !back.has(i)).map(i => String(edges[i].from))
        .filter(p => laneOf(byId.get(p)) === laneOf(byId.get(k)) && row.has(p)).map(p => row.get(p)).sort((a, b) => a - b);
      return prev.length ? prev[Math.floor((prev.length - 1) / 2)] : null;
    };
    const groups = new Map();
    for (const k of here) { const ck = cellKey(k); if (!groups.has(ck)) groups.set(ck, []); groups.get(ck).push(k); }
    for (const [ck, ids] of groups) {
      ids.sort((a, b) => ((med(a) ?? 1e9) - (med(b) ?? 1e9)) || (byId.get(a).y - byId.get(b).y));
      const taken = new Set();
      for (const k of ids) {
        let r = med(k) ?? 0;
        while (taken.has(r)) r++;
        taken.add(r); row.set(k, r);
      }
      cells.set(ck, ids);
    }
    // data blocks: the row under their step (or the next free one)
    for (const [k, p] of hangOn) {
      if (col.get(k) !== c) continue;
      const ck = cellKey(k);
      const used = new Set((cells.get(ck) || []).map(x => row.get(x)));
      let r = laneOf(byId.get(k)) === laneOf(byId.get(p)) ? (row.get(p) ?? 0) + 1 : 0;
      while (used.has(r)) r++;
      row.set(k, r);
      cells.set(ck, [...(cells.get(ck) || []), k]);
    }
  }

  // 4. coordinates
  const colW = Array.from({ length: nCols }, () => 0);
  for (const n of nodes) colW[col.get(String(n.id))] = Math.max(colW[col.get(String(n.id))], n.w);
  const colX = []; let x = LEFT;
  for (let c = 0; c < nCols; c++) { colX.push(x); x += (colW[c] || 0) + (colW[c] ? COL_GAP : 0); }
  const rowsOfLane = lanes.map((_, li) => {
    const hs = new Map();
    for (const n of nodes) if (laneOf(n) === li) { const r = row.get(String(n.id)) ?? 0; hs.set(r, Math.max(hs.get(r) || 0, n.h)); }
    return hs;
  });
  let y = lanes[0]?.y ?? 20;
  const outLanes = lanes.map((l, li) => {
    const hs = rowsOfLane[li];
    const maxRow = hs.size ? Math.max(...hs.keys()) : -1;
    const rowY = []; let ry = LANE_PAD;
    for (let r = 0; r <= maxRow; r++) { rowY.push(ry); ry += (hs.get(r) || 0) + ((hs.get(r) || 0) ? ROW_GAP : 0); }
    const h = Math.max(MIN_LANE, ry - ROW_GAP + LANE_PAD);
    const lane = { ...l, y, h, _rowY: rowY, _rowH: hs };
    y += h;
    return lane;
  });
  for (const n of nodes) {
    const k = String(n.id), li = laneOf(n), r = row.get(k) ?? 0, L = outLanes[li];
    const rh = L._rowH.get(r) || n.h;
    n.x = Math.round(colX[col.get(k)] + (colW[col.get(k)] - n.w) / 2);
    n.y = Math.round(L.y + L._rowY[r] + (rh - n.h) / 2);
  }
  const lanesOut = outLanes.map(({ _rowY, _rowH, ...l }) => l);
  const outEdges = (diagram.edges || []).map(({ via, viaHand, ...e }) => e);
  return {
    ...diagram,
    lanes: lanesOut,
    nodes,
    edges: outEdges,
    width: Math.max(1600, x + 200),
    height: Math.max(600, y + 60)
  };
}
