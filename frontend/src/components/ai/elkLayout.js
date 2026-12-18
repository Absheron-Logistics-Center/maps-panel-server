// elkLayout.js: a swimlane process map laid out with two real layout engines (1.9.5).
//
//  1. ELK (the Eclipse Layout Kernel, elkjs 0.12.2): the flow. Its layered (Sugiyama) algorithm
//     breaks loops in reading order along the arrows, puts every step in a flow column (network
//     simplex layering) and orders the steps inside each column so arrows cross as little as
//     possible. A one-to-one hand-off to another lane is given to ELK as one node, so both steps
//     share a column and the arrow goes straight down / up, as people draw it.
//  2. The lanes: every step stays in its own lane. Inside a lane all steps sit on ONE line
//     (same middle), column after column; a second line appears only where two steps of the
//     same lane fall in the same column (a branch), and a step stays on the line of the step it
//     comes from. Columns are as wide as their widest step; the gap after a column grows with the
//     number of arrows that have to turn in it.
//  3. libavoid (Adaptagrams, the router draw.io uses; ai/avoidRoute.js): the arrows. Each arrow
//     leaves and enters where a reader expects: a step later in the flow is reached from the
//     right side to the left side, a step in the same column from below / above, and a loop back
//     to an earlier step leaves and enters underneath (or over the top, toward a lane above).
//     libavoid routes around the boxes and spaces arrows that run side by side.

import { avoidEdges } from './avoidRoute.js';
import { nodeView } from '../nodeStyle.js';

const LEFT = 85;          // left of the first column (the lane titles are left of it)
const TOP = 20;
const LANE_PAD = 40;      // above / below the steps inside a lane
const ROW_GAP = 60;       // between two lines inside one lane (room for an arrow between)
const COL_GAP = 80;       // the smallest gap between two columns
const PER_TURN = 14;      // more gap for every arrow that turns in it
const LOOP_ROOM = 16;     // more room under a lane for every loop that runs under it

let elkPromise = null;
function getElk() {
  if (!elkPromise) {
    elkPromise = import('../../vendor/elk/index.js').then(m => new m.default())
      .catch(e => { elkPromise = null; throw e; });
  }
  return elkPromise;
}

/**
 * The steps in reading order along the arrows: a walk from the start steps (no arrow in), each
 * step's next steps in the order they stand on the page. ELK breaks loops by this order
 * (MODEL_ORDER), so only an arrow back to an earlier step counts as a loop, whatever order the
 * steps were saved in.
 */
function flowOrder(nodes, flow) {
  const pos = new Map(nodes.map((n, i) => [String(n.id), i]));
  const page = (a, b) => ((a.x || 0) - (b.x || 0)) || ((a.y || 0) - (b.y || 0)) || (pos.get(String(a.id)) - pos.get(String(b.id)));
  const by = new Map(nodes.map(n => [String(n.id), n]));
  const outs = new Map(nodes.map(n => [String(n.id), []]));
  const indeg0 = new Map(nodes.map(n => [String(n.id), 0]));
  for (const { e } of flow) { outs.get(String(e.from)).push(String(e.to)); indeg0.set(String(e.to), indeg0.get(String(e.to)) + 1); }
  // 1. the arrows that really close a loop: in a walk from the start steps (page order), an
  //    arrow to a step that is still open on the walk goes back to an earlier step
  const state = new Map(), back = new Set();
  const visit = (root) => {
    const stack = [[root, 0]];
    state.set(root, 1);
    while (stack.length) {
      const top = stack[stack.length - 1];
      const [k, i] = top;
      const next = outs.get(k).map(t => by.get(t)).sort(page).map(n => String(n.id));
      if (i >= next.length) { state.set(k, 2); stack.pop(); continue; }
      top[1]++;
      const t = next[i];
      if (state.get(t) === 1) back.add(`${k}>${t}`);
      else if (!state.get(t)) { state.set(t, 1); stack.push([t, 0]); }
    }
  };
  for (const n of [...nodes].sort(page)) if (!indeg0.get(String(n.id)) && !state.get(String(n.id))) visit(String(n.id));
  for (const n of [...nodes].sort(page)) if (!state.get(String(n.id))) visit(String(n.id));
  // 2. a step comes after every step that leads into it (loops aside), page order breaking ties
  const indeg = new Map(nodes.map(n => [String(n.id), 0]));
  for (const { e } of flow) if (!back.has(`${e.from}>${e.to}`)) indeg.set(String(e.to), indeg.get(String(e.to)) + 1);
  const ready = nodes.filter(n => !indeg.get(String(n.id)));
  const out = [];
  const done = new Set();
  while (ready.length) {
    ready.sort(page);
    const n = ready.shift();
    const k = String(n.id);
    if (done.has(k)) continue;
    done.add(k); out.push(n);
    for (const t of outs.get(k)) {
      if (back.has(`${k}>${t}`)) continue;
      indeg.set(t, indeg.get(t) - 1);
      if (!indeg.get(t)) ready.push(by.get(t));
    }
  }
  for (const n of nodes) if (!done.has(String(n.id))) out.push(n);
  return out;
}

const POINTY = /^(diamond|circle|offpage|triangledown|extract)$/;
const STACK = 3;          // at most this many steps of one lane under each other in a column

/**
 * Which steps share a column (the way the team draws its maps by hand):
 *  - steps one after another in ONE lane stand under each other, at most three, then the flow
 *    goes on in the next column, back on the lane's line;
 *  - a hand-off to a lane below goes straight down in the same column (and on down, never back
 *    up); a hand-off up only from a step with nothing above it in the column;
 *  - nothing is put under a step into a decision or an end: those begin a new column;
 *  - a decision's side way that ends at once (an end, or one step in another lane) stands right
 *    under / over the decision; its main way goes on to the right.
 * Steps of one column are joined into one node for ELK, so ELK lays them out as a unit.
 */
function columnGroups(nodes, flow, laneOf, ordered, shapeOf, forbid = new Set(), opts = {}) {
  const outs = new Map(nodes.map(n => [String(n.id), []]));
  const ins = new Map(nodes.map(n => [String(n.id), []]));
  for (const { e } of flow) { outs.get(String(e.from)).push(String(e.to)); ins.get(String(e.to)).push(String(e.from)); }
  const by = new Map(nodes.map(n => [String(n.id), n]));
  const rank = new Map(ordered.map((n, i) => [String(n.id), i]));
  const isDecision = (id) => POINTY.test(shapeOf(by.get(id)));
  const isEnd = (id) => shapeOf(by.get(id)) === 'pill';
  const group = new Map(nodes.map(n => [String(n.id), String(n.id)]));
  const members = new Map(nodes.map(n => [String(n.id), [String(n.id)]]));   // in chain order
  const dirOf = (ids) => { for (let k = 1; k < ids.length; k++) { const d = Math.sign(laneOf(by.get(ids[k])) - laneOf(by.get(ids[k - 1]))); if (d) return d; } return 0; };
  const inLane = (ids, l) => ids.filter(id => laneOf(by.get(id)) === l).length;
  const join = (ga, gb) => {
    const A = members.get(ga), B = members.get(gb);
    for (const id of B) group.set(id, ga);
    members.set(ga, A.concat(B));
    members.delete(gb);
  };
  // ahead: how far the flow goes on from a step (the main way of a decision goes on longest)
  const ahead = new Map();
  for (const n of [...ordered].reverse()) {
    const k = String(n.id);
    ahead.set(k, outs.get(k).filter(t => rank.get(t) > rank.get(k)).reduce((m, t) => Math.max(m, 1 + (ahead.get(t) || 0)), 0));
  }
  // 0. a decision's detour: one way leads (in the same lane, a few steps) to where the other way
  //    goes straight; the detour runs on the line under the main one, step after step
  const detour = new Set();
  for (const n of ordered) {
    const a = String(n.id);
    if (!isDecision(a)) continue;
    const fwd = outs.get(a).filter(b => rank.get(b) > rank.get(a) && laneOf(by.get(b)) === laneOf(n));
    for (const b1 of fwd) for (const b2 of fwd) {
      if (b1 === b2 || ins.get(b1).length !== 1) continue;
      const path = [];
      let cur = b1, ok = false;
      for (let k = 0; k < 6; k++) {
        if (laneOf(by.get(cur)) !== laneOf(n) || outs.get(cur).length !== 1) break;
        path.push(cur);
        cur = outs.get(cur)[0];
        if (cur === b2) { ok = true; break; }
      }
      if (ok) path.forEach(id => detour.add(id));
    }
  }
  // 1. a decision's short side way
  for (const n of ordered) {
    const a = String(n.id);
    if (!isDecision(a) || outs.get(a).length < 2) continue;
    const fwd = outs.get(a).filter(b => rank.get(b) > rank.get(a));
    if (fwd.length < 2) continue;
    const cand = fwd.filter(b => ins.get(b).length === 1 && !forbid.has(`${a}>${b}`) && !detour.has(b)
      && (outs.get(b).length === 0 || (outs.get(b).length === 1 && laneOf(by.get(b)) !== laneOf(n))));
    if (!cand.length) continue;
    const mainWay = fwd.slice().sort((p, q) => (ahead.get(q) || 0) - (ahead.get(p) || 0))[0];
    const pick = cand.filter(b => b !== mainWay).sort((p, q) => (outs.get(p).length - outs.get(q).length) || ((ahead.get(p) || 0) - (ahead.get(q) || 0)))[0];
    if (pick && group.get(pick) === pick && members.get(group.get(a)).length === 1) join(group.get(a), pick);
  }
  // 2. chains, in reading order
  const chain = flow.slice().sort((p, q) => (rank.get(String(p.e.from)) - rank.get(String(q.e.from))) || (rank.get(String(p.e.to)) - rank.get(String(q.e.to))));
  for (const { e } of chain) {
    const a = String(e.from), b = String(e.to);
    if (outs.get(a).length !== 1 || ins.get(b).length !== 1) continue;
    if (forbid.has(`${a}>${b}`) || rank.get(b) < rank.get(a)) continue;
    if (isDecision(a) || isDecision(b) || isEnd(b)) continue;
    const ga = group.get(a), gb = group.get(b);
    if (ga === gb) continue;
    const A = members.get(ga), B = members.get(gb);
    if (A[A.length - 1] !== a || B[0] !== b || B.length > 1) continue;      // end to start, one step at a time
    const la = laneOf(by.get(a)), lb = laneOf(by.get(b));
    if (la === lb) {
      if (inLane(A, la) >= STACK) continue;
      if (detour.has(a) || detour.has(b)) continue;                 // a detour runs along its line
      if (A.length === 1 && ins.get(a).length > 1) continue;        // a stack does not start where ways meet
    } else {
      // a hand-off goes straight DOWN in the column (a hand-off up goes on to the next column),
      // but not under a full stack, not right after the flow came up into this step, and not
      // when the flow goes straight back up after it
      if (lb < la) continue;
      if (opts.maxSpan && lb - la > opts.maxSpan) continue;   // a very long drop goes on to the next column
      if (inLane(A, lb)) continue;                        // one stack per lane per column
      if (inLane(A, la) >= STACK) continue;
      const p = ins.get(a).length === 1 ? by.get(ins.get(a)[0]) : null;
      const cameUp = p && laneOf(p) > la;
      if (cameUp && A.length === 1) continue;
      const nx = outs.get(b).length === 1 ? by.get(outs.get(b)[0]) : null;
      const backUp = nx && laneOf(nx) < lb;
      if (backUp && A.length === 1 && !(p && laneOf(p) < la)) continue;
    }
    join(ga, gb);
  }
  return { group, members, detour };
}

/**
 * ELK: the flow column of every step and its order inside the column. A hand-off kept in one
 * column whose straight arrow would have to pass another step of that column (in a lane between)
 * is given up and ELK lays the flow out again (at most a few rounds).
 */
async function flowColumns(nodes, flow, laneOf, shapeOf, opts) {
  const forbid = new Set();
  let res = null;
  for (let round = 0; round < 5; round++) {
    res = await flowColumnsOnce(nodes, flow, laneOf, shapeOf, forbid, opts);
    const by = new Map(nodes.map(n => [String(n.id), n]));
    let more = false;
    for (const ids of res.members.values()) {
      for (let k = 0; k + 1 < ids.length; k++) {
        const x = ids[k], y = ids[k + 1];
        const c = res.col.get(x), l1 = laneOf(by.get(x)), l2 = laneOf(by.get(y));
        const lo = Math.min(l1, l2), hi = Math.max(l1, l2);
        // any other step in that column, in the lanes the arrow runs through or the two lanes
        // it starts and ends in, would stand in its straight way down / up
        if (l1 === l2) continue;                           // under each other in one lane: nothing between
        const blocked = nodes.some(n => res.col.get(String(n.id)) === c && !ids.includes(String(n.id))
          && laneOf(n) >= lo && laneOf(n) <= hi);
        if (blocked && !forbid.has(`${x}>${y}`)) { forbid.add(`${x}>${y}`); more = true; }
      }
    }
    if (!more) break;
  }
  return res;
}

async function flowColumnsOnce(nodes, flow, laneOf, shapeOf, forbid, opts = {}) {
  const elk = await getElk();
  const ordered = flowOrder(nodes, flow);
  const { group, members, detour } = columnGroups(nodes, flow, laneOf, ordered, shapeOf, forbid, opts);
  const gIds = [];
  for (const n of ordered) { const g = group.get(String(n.id)); if (!gIds.includes(g)) gIds.push(g); }
  const gEdges = [];
  const seenE = new Set();
  for (const { e, i } of flow) {
    const a = group.get(String(e.from)), b = group.get(String(e.to));
    if (a === b) continue;
    const k = `${a}>${b}`;
    if (seenE.has(k)) continue;
    seenE.add(k);
    gEdges.push({ id: `e${i}`, sources: [a], targets: [b] });
  }
  const r = await elk.layout({
    id: 'flow',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.layered.layering.strategy': 'NETWORK_SIMPLEX',
      'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.layered.thoroughness': String(opts.thorough || 7),
      ...(opts.freeOrder ? { 'elk.layered.considerModelOrder.strategy': 'NONE' } : {})
    },
    // every node the same size, so a column is one plain x value; in reading order
    children: gIds.map(g => ({ id: g, width: 100, height: 40 })),
    edges: gEdges
  });
  const xs = [...new Set(r.children.map(c => Math.round(c.x)))].sort((a, b) => a - b);
  const gCol = new Map(r.children.map(c => [c.id, xs.indexOf(Math.round(c.x))]));
  // a chain that nothing leads into (a second start, a side chain like A.1 -> A.2 -> A.3) stands
  // right before the step it leads to, not in the first column with a long arrow over the map
  {
    const gOut = new Map(gIds.map(g => [g, []])), gIn = new Map(gIds.map(g => [g, []]));
    for (const e of gEdges) { gOut.get(e.sources[0]).push(e.targets[0]); gIn.get(e.targets[0]).push(e.sources[0]); }
    const feeder = new Map();     // a group whose only way in is from groups that only feed it
    const isFeeder = (g, seen = new Set()) => {
      if (feeder.has(g)) return feeder.get(g);
      if (seen.has(g)) return false;
      seen.add(g);
      const v = gOut.get(g).length === 1 && gIn.get(g).every(p => gOut.get(p).length === 1 && isFeeder(p, seen));
      feeder.set(g, v);
      return v;
    };
    // from the right: a feeder moves up to just before the group it feeds
    const order = [...gIds].sort((a, b) => gCol.get(b) - gCol.get(a));
    for (const g of order) {
      if (!isFeeder(g)) continue;
      const t = gOut.get(g)[0];
      const want = gCol.get(t) - 1;
      if (want > gCol.get(g)) gCol.set(g, want);
    }
    // separate flows (nothing leads from one to the other, like an offer process and the
    // operations process on one map) stand one AFTER the other, in reading order, never
    // interleaved: side by side their hand-offs cut through each other
    const comp = new Map();
    let nComp = 0;
    for (const g of gIds) {                    // gIds is in reading order
      if (comp.has(g)) continue;
      const stack = [g]; comp.set(g, nComp);
      while (stack.length) {
        const x = stack.pop();
        for (const y of gOut.get(x).concat(gIn.get(x))) if (!comp.has(y)) { comp.set(y, nComp); stack.push(y); }
      }
      nComp++;
    }
    let offset = 0;
    for (let k = 0; k < nComp; k++) {
      const mine = gIds.filter(g => comp.get(g) === k);
      const used = [...new Set(mine.map(g => gCol.get(g)))].sort((a, b) => a - b);
      for (const g of mine) gCol.set(g, offset + used.indexOf(gCol.get(g)));
      offset += used.length;
    }
    xs.length = offset;
  }
  const gY = new Map(r.children.map(c => [c.id, c.y]));
  const col = new Map(), order = new Map();
  for (const [g, ids] of members) for (const id of ids) { col.set(id, gCol.get(g)); order.set(id, gY.get(g)); }
  return { col, order, count: xs.length, members, detour };
}

async function layoutOnce(diagram, opts) {
  const lanes = [...(diagram.lanes || [])].sort((a, b) => (a.y || 0) - (b.y || 0));
  const nodes0 = diagram.nodes || [];
  if (!nodes0.length || !lanes.length) return diagram;

  const laneIdx = new Map(lanes.map((l, i) => [l.id, i]));
  const laneOf = (n) => laneIdx.get(n.laneId) ?? 0;
  const byId0 = new Map(nodes0.map(n => [String(n.id), n]));
  const flow = (diagram.edges || [])
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => byId0.has(String(e.from)) && byId0.has(String(e.to)) && String(e.from) !== String(e.to));

  const shapeOf = (n) => { let sh = n.type; try { sh = nodeView(n).shape || n.type; } catch { /* stored type */ } return sh || ''; };
  // ---- 1. ELK: flow columns and order ----
  const { col, order, count: C, members, detour } = await flowColumns(nodes0, flow, laneOf, shapeOf, opts);
  const chainPos = new Map(), groupOf = new Map();
  for (const [g, ids] of members) ids.forEach((id, k) => { chainPos.set(id, k); groupOf.set(id, g); });
  const colOf = (n) => col.get(String(n.id)) ?? 0;

  // ---- 2. lines inside each lane ----
  const ins = new Map(nodes0.map(n => [String(n.id), []]));
  for (const { e } of flow) ins.get(String(e.to)).push(String(e.from));
  // how far the flow goes on after a step (forward arrows only): where a decision splits, the
  // way that goes on longest is the main flow and keeps the line; a short side branch moves off
  const ahead = new Map();
  {
    // along the flow: to a later column, or further down the same stack
    const goesOn = (a, t) => colOf(t) > colOf(a) || (colOf(t) === colOf(a) && groupOf.get(String(t.id)) === groupOf.get(String(a.id))
      && (chainPos.get(String(t.id)) || 0) > (chainPos.get(String(a.id)) || 0));
    const fwd = new Map(nodes0.map(n => [String(n.id), []]));
    for (const { e } of flow) { const a = byId0.get(String(e.from)), t = byId0.get(String(e.to)); if (goesOn(a, t)) fwd.get(String(a.id)).push(String(t.id)); }
    const back = [...nodes0].sort((a, b) => (colOf(b) - colOf(a)) || ((chainPos.get(String(b.id)) || 0) - (chainPos.get(String(a.id)) || 0)));
    for (const n of back) {
      const k = String(n.id);
      ahead.set(k, fwd.get(k).reduce((m, t) => Math.max(m, 1 + (ahead.get(t) || 0)), 0));
    }
  }
  const row = new Map();
  const top = new Map();       // the line of the top step of a step's stack (the lane's line there)
  const byCol = Array.from({ length: C }, () => []);
  for (const n of nodes0) byCol[colOf(n)].push(n);
  for (let c = 0; c < C; c++) {
    for (let k = 0; k < lanes.length; k++) {
      const here = byCol[c].filter(n => laneOf(n) === k);
      if (!here.length) continue;
      // the steps of one column group in this lane form a stack, in chain order
      const blocks = new Map();
      for (const n of here) { const g = groupOf.get(String(n.id)); if (!blocks.has(g)) blocks.set(g, []); blocks.get(g).push(n); }
      for (const bl of blocks.values()) bl.sort((a, b) => (chainPos.get(String(a.id)) || 0) - (chainPos.get(String(b.id)) || 0));
      // a stack starts on the line the flow comes from: the lane's line of the step before it
      // (the top of that step's stack), so after a stack the flow goes back up to the line
      const want = (n) => {
        const prev = ins.get(String(n.id)).map(id => byId0.get(id))
          .filter(p => p && laneOf(p) === k && top.has(String(p.id)) && colOf(p) < c);
        if (!prev.length) return 0;
        // a detour: one line under the decision, then along that line
        if (detour.has(String(n.id))) return Math.max(...prev.map(p => detour.has(String(p.id)) ? row.get(String(p.id)) : row.get(String(p.id)) + 1));
        return Math.min(...prev.map(p => top.get(String(p.id))));
      };
      const list = [...blocks.values()].map(bl => ({ bl, key: want(bl[0]) }));
      list.sort((p, q) => (p.key - q.key)
        || ((ahead.get(String(q.bl[0].id)) || 0) - (ahead.get(String(p.bl[0].id)) || 0))
        || ((order.get(String(p.bl[0].id)) || 0) - (order.get(String(q.bl[0].id)) || 0)));
      const used = new Set();
      for (const { bl, key } of list) {
        let r = key;
        while (bl.some((_, j) => used.has(r + j))) r++;
        bl.forEach((n, j) => { used.add(r + j); row.set(String(n.id), r + j); top.set(String(n.id), r); });
      }
    }
  }

  // ---- arrow sides (decided before the gaps, which depend on them) ----
  const sideFor = new Map();
  const outsOf = new Map(nodes0.map(n => [String(n.id), []]));
  for (const f of flow) outsOf.get(String(f.e.from)).push(f);
  const pointy = (n) => { let s = n.type; try { s = nodeView(n).shape; } catch { /* stored type */ } return POINTY.test(s || ''); };
  const level = (n) => laneOf(n) * 1000 + (row.get(String(n.id)) || 0);
  for (const { e, i } of flow) {
    const a = byId0.get(String(e.from)), b = byId0.get(String(e.to));
    const ca = colOf(a), cb = colOf(b);
    let s, t;
    if (cb > ca) { s = 'right'; t = 'left'; }
    else if (cb === ca) { if (level(b) > level(a)) { s = 'bottom'; t = 'top'; } else { s = 'top'; t = 'bottom'; } }
    else if (laneOf(b) < laneOf(a)) { s = 'top'; t = 'bottom'; }      // back, toward a lane above
    else if (laneOf(b) > laneOf(a)) { s = 'bottom'; t = 'top'; }      // back, toward a lane below
    else { s = 'bottom'; t = 'bottom'; }                              // back inside the lane: under it
    sideFor.set(i, { s, t });
  }
  // a decision (pointed shape) with several ways forward: one leaves from the tip on the
  // right, the ones going to a lower / higher line leave from the bottom / top tip
  for (const n of nodes0) {
    if (!pointy(n)) continue;
    if (outsOf.get(String(n.id)).length > 1) {
      for (const f of outsOf.get(String(n.id))) {
        const sd = sideFor.get(f.i), b = byId0.get(String(f.e.to));
        if (sd.s === 'right' && level(b) > level(n) && laneOf(b) !== laneOf(n)) sideFor.set(f.i, { s: 'bottom', t: 'left' });
      }
    }
    const fw = outsOf.get(String(n.id)).filter(f => sideFor.get(f.i).s === 'right');
    if (fw.length < 2) continue;
    const lv = level(n);
    const dist = (f) => Math.abs(level(byId0.get(String(f.e.to))) - lv);
    const keep = fw.slice().sort((p, q) => dist(p) - dist(q))[0];
    for (const f of fw) {
      if (f === keep) continue;
      const below = level(byId0.get(String(f.e.to))) > lv;
      sideFor.set(f.i, { s: below ? 'bottom' : 'top', t: 'left' });
    }
  }

  // ---- coordinates ----
  const colW = Array.from({ length: C }, (_, c) => Math.max(60, ...byCol[c].map(n => n.w || 120)));
  const turns = Array(C).fill(0);        // arrows that may turn in the gap after column c
  const loopsUnder = Array(lanes.length).fill(0);
  for (const { e, i } of flow) {
    const a = byId0.get(String(e.from)), b = byId0.get(String(e.to));
    const ca = colOf(a), cb = colOf(b);
    const sd = sideFor.get(i);
    if (cb > ca && level(a) !== level(b)) turns[cb - 1] += 1;
    if (cb <= ca) { turns[Math.max(0, cb - 1)] += 1; turns[ca] += 1; }
    if (sd.s === 'bottom' && sd.t === 'bottom') loopsUnder[laneOf(a)]++;
  }
  const colX = [];
  let x = LEFT;
  for (let c = 0; c < C; c++) {
    colX.push(x);
    x += colW[c] + COL_GAP + PER_TURN * Math.min(10, turns[c]);
  }
  // lines and lanes
  const newLanes = [];
  const lineY = new Map();          // `${lane}|${row}` -> middle y
  let y = TOP;
  for (let k = 0; k < lanes.length; k++) {
    const inLane = nodes0.filter(n => laneOf(n) === k);
    const rows = inLane.length ? Math.max(...inLane.map(n => row.get(String(n.id)) || 0)) + 1 : 1;
    const rowH = Array.from({ length: rows }, (_, r) => Math.max(40, ...inLane.filter(n => (row.get(String(n.id)) || 0) === r).map(n => n.h || 50)));
    let yy = y + LANE_PAD;
    for (let r = 0; r < rows; r++) { lineY.set(`${k}|${r}`, yy + rowH[r] / 2); yy += rowH[r] + (r < rows - 1 ? ROW_GAP : 0); }
    const h = Math.max(110, yy - y + LANE_PAD + LOOP_ROOM * Math.min(8, loopsUnder[k]));
    newLanes.push({ ...lanes[k], y: Math.round(y), h: Math.round(h) });
    y += h;
  }
  const nodes = nodes0.map(n => {
    const c = colOf(n);
    const mid = lineY.get(`${laneOf(n)}|${row.get(String(n.id)) || 0}`);
    return { ...n, x: Math.round(colX[c] + (colW[c] - n.w) / 2), y: Math.round(mid - n.h / 2) };
  });

  // ---- 3. libavoid: the arrows, on the sides chosen above ----
  const laid = { ...diagram, lanes: newLanes, nodes };
  laid.edges = (diagram.edges || []).map((e, i) => {
    const sd = sideFor.get(i);
    const out = { ...e };
    delete out.via; delete out.viaFor; delete out.so; delete out.eo; delete out.offFor;
    if (sd) { out.s = sd.s; out.e = sd.t; }
    return out;
  });
  laid.edges = await avoidEdges(laid, { keepSides: true });

  const right = Math.max(...nodes.map(n => n.x + n.w));
  laid.width = Math.round(right + 80);
  laid.height = Math.round(y + 20);
  return laid;
}

// ---- choosing the drawing ----
// How people draw a hand-off differs from map to map (straight down in one column, or on to
// the next column; a chain that went down into a lane stacked under itself or laid across).
// Each way is laid out in full (ELK + libavoid) and the drawing that reads best is kept:
// fewest crossing arrows, then fewest bends, then the shortest arrows.
const VARIANTS = [{}];

function routePoints(d) {
  const by = new Map(d.nodes.map(n => [String(n.id), n]));
  const at = (n, side, o) => side === 'left' ? { x: n.x, y: n.y + n.h / 2 + o } : side === 'right' ? { x: n.x + n.w, y: n.y + n.h / 2 + o }
    : side === 'top' ? { x: n.x + n.w / 2 + o, y: n.y } : { x: n.x + n.w / 2 + o, y: n.y + n.h };
  return d.edges.map(e => {
    const a = by.get(String(e.from)), b = by.get(String(e.to));
    if (!a || !b || a === b) return null;
    return [at(a, e.s, e.so || 0), ...(e.via || []), at(b, e.e, e.eo || 0)];
  }).filter(Boolean);
}
function crosses(p, q) {
  const o = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  for (let i = 0; i + 1 < p.length; i++) for (let j = 0; j + 1 < q.length; j++) {
    const a = p[i], b = p[i + 1], c = q[j], d = q[j + 1];
    const o1 = o(a, b, c), o2 = o(a, b, d), o3 = o(c, d, a), o4 = o(c, d, b);
    if (o1 && o2 && o3 && o4 && o1 !== o2 && o3 !== o4) return true;
  }
  return false;
}
// an arrow that runs a long way close beside boxes that are not its own (squeezed down the
// side of a stack of steps) reads badly: every such run is counted
function hugs(d) {
  const by = new Map(d.nodes.map(n => [String(n.id), n]));
  let count = 0;
  const P = routePoints(d);
  d.edges.filter(e => by.has(String(e.from)) && by.has(String(e.to)) && String(e.from) !== String(e.to)).forEach((e, i) => {
    const pts = P[i];
    if (!pts) return;
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1];
      const vert = Math.abs(a.x - b.x) < 0.5;
      const lo = vert ? Math.min(a.y, b.y) : Math.min(a.x, b.x), hi = vert ? Math.max(a.y, b.y) : Math.max(a.x, b.x);
      if (hi - lo < 120) continue;
      let along = 0;
      for (const n of d.nodes) {
        if (String(n.id) === String(e.from) || String(n.id) === String(e.to)) continue;
        if (vert) {
          const gap = Math.min(Math.abs(a.x - n.x), Math.abs(a.x - (n.x + n.w)));
          if (gap < 34 && n.y < hi && n.y + n.h > lo) along += Math.min(hi, n.y + n.h) - Math.max(lo, n.y);
        } else {
          const gap = Math.min(Math.abs(a.y - n.y), Math.abs(a.y - (n.y + n.h)));
          if (gap < 26 && n.x < hi && n.x + n.w > lo) along += Math.min(hi, n.x + n.w) - Math.max(lo, n.x);
        }
      }
      if (along > 100) count++;
    }
  });
  return count;
}

export function layoutScore(d) {
  const P = routePoints(d);
  let cross = 0, bends = 0, len = 0;
  for (let i = 0; i < P.length; i++) {
    bends += Math.max(0, P[i].length - 2);
    for (let k = 0; k + 1 < P[i].length; k++) len += Math.abs(P[i][k + 1].x - P[i][k].x) + Math.abs(P[i][k + 1].y - P[i][k].y);
    for (let j = i + 1; j < P.length; j++) if (crosses(P[i], P[j])) cross++;
  }
  const hug = hugs(d);
  const width = Math.max(...d.nodes.map(n => n.x + n.w));
  return { cross, bends, len, hug, width, score: cross * 100000 + hug * 30000 + bends * 400 + len + width * 2 };
}

export async function elkLayout(diagram) {
  let best = null;
  for (const v of VARIANTS) {
    let d;
    try { d = await layoutOnce(diagram, v); } catch (e) { if (!best) throw e; continue; }
    if (d === diagram) return diagram;
    const sc = layoutScore(d).score;
    if (!best || sc < best.sc) best = { d, sc };
  }
  return best.d;
}

/** One way of drawing, without choosing (for comparing the ways side by side). */
export function elkLayoutWith(diagram, opts) { return layoutOnce(diagram, opts); }
