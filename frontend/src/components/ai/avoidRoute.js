// avoidRoute.js: every arrow of a diagram routed by libavoid (1.9.5).
//
// libavoid is the orthogonal connector router of the Adaptagrams project (Michael Wybrow,
// Monash University), the router draw.io and JointJS use: it keeps arrows off the boxes,
// prefers few bends, keeps crossings down and nudges arrows that run side by side apart so they
// never lie on top of each other. Here it is libavoid-js 0.5.0 (WebAssembly, src/vendor/libavoid,
// LGPL-2.1). The boxes stay exactly where they are; only the arrows are drawn.
//
// Each box is a libavoid shape with a pin in the middle of each side; an arrow may use any of
// the four (libavoid picks the cheapest), and with "nudge segments connected to shapes" arrows
// sharing a side are spread along it. The route becomes the arrow's sides (s / e), its offsets
// along them (so / eo) and its bends (via), all tied to where the two boxes are (viaFor /
// offFor), so moving a box later hands the arrow back to the normal router.

let avoidPromise = null;
/** libavoid, loaded once (the WebAssembly file comes with the app). */
export function getAvoid() {
  if (globalThis.__mpAvoidLoad) return globalThis.__mpAvoidLoad();   // node tests
  if (!avoidPromise) {
    avoidPromise = Promise.all([
      import('../../vendor/libavoid/libavoid.js'),
      import('../../vendor/libavoid/libavoid.wasm?url')
    ]).then(async ([lib, wasm]) => {
      const { AvoidLib } = lib;
      if (!AvoidLib.avoidLib) await AvoidLib.load(wasm.default);
      return AvoidLib.getInstance();
    }).catch(e => { avoidPromise = null; throw e; });
  }
  return avoidPromise;
}

const sig = (n) => `${Math.round(n.x)},${Math.round(n.y)},${Math.round(n.w)},${Math.round(n.h)}`;

/** Which side of box b the point p is on, and its offset from the middle of that side. */
function sideOf(p, b) {
  const d = [
    ['left', Math.abs(p.x - b.x)],
    ['right', Math.abs(p.x - (b.x + b.w))],
    ['top', Math.abs(p.y - b.y)],
    ['bottom', Math.abs(p.y - (b.y + b.h))]
  ].sort((a, c) => a[1] - c[1])[0][0];
  const off = d === 'left' || d === 'right' ? p.y - (b.y + b.h / 2) : p.x - (b.x + b.w / 2);
  return { side: d, off: Math.round(off * 10) / 10 };
}

// straight runs only: drop points that do not bend the line
function clean(pts) {
  const out = [];
  for (const p of pts) {
    const q = { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 };
    const a = out[out.length - 1];
    if (a && Math.abs(a.x - q.x) < 0.2 && Math.abs(a.y - q.y) < 0.2) continue;
    out.push(q);
  }
  for (let i = out.length - 2; i >= 1; i--) {
    const a = out[i - 1], b = out[i], c = out[i + 1];
    if ((Math.abs(a.x - b.x) < 0.2 && Math.abs(b.x - c.x) < 0.2) || (Math.abs(a.y - b.y) < 0.2 && Math.abs(b.y - c.y) < 0.2)) out.splice(i, 1);
  }
  return out;
}

/**
 * Routes every arrow between two different boxes with libavoid. `only` (optional): a Set of
 * edge indexes to route; the others keep their own line. `keepSides`: each arrow leaves and
 * enters on its own `s` / `e` side; otherwise libavoid picks the sides. Returns the new edges.
 */
export async function avoidEdges(diagram, { only = null, keepSides = false } = {}) {
  const nodes = diagram.nodes || [];
  const edges = diagram.edges || [];
  if (!nodes.length || !edges.length) return edges;
  const Avoid = await getAvoid();
  const router = new Avoid.Router(Avoid.RouterFlag.OrthogonalRouting);
  try {
    const P = Avoid.RoutingParameter, O = Avoid.RoutingOption, D = Avoid.ConnDirFlag;
    router.setRoutingParameter(P.segmentPenalty, 40);          // a bend costs as much as 40px of line
    router.setRoutingParameter(P.crossingPenalty, 900);        // crossing another arrow: worth a long way round
    router.setRoutingParameter(P.reverseDirectionPenalty, 60); // going back against the flow
    router.setRoutingParameter(P.shapeBufferDistance, 22);     // room around every box
    router.setRoutingParameter(P.idealNudgingDistance, 14);    // arrows side by side: 14px apart
    router.setRoutingOption(O.nudgeOrthogonalSegmentsConnectedToShapes, true);
    router.setRoutingOption(O.nudgeSharedPathsWithCommonEndPoint, true);
    router.setRoutingOption(O.penaliseOrthogonalSharedPathsAtConnEnds, true);
    router.setRoutingOption(O.performUnifyingNudgingPreprocessingStep, true);
    router.setRoutingOption(O.nudgeOrthogonalTouchingColinearSegments, true);

    // pins: one class per side (an arrow told which side to use), and class ANY holding all
    // four (libavoid picks the cheapest side)
    const SIDE_PIN = { right: 1, left: 2, top: 3, bottom: 4 };
    const ANY = 5;
    const PINS = [
      ['right', 1, 0.5, D.ConnDirRight], ['left', 0, 0.5, D.ConnDirLeft],
      ['top', 0.5, 0, D.ConnDirUp], ['bottom', 0.5, 1, D.ConnDirDown]
    ];
    const shapes = new Map();
    for (const n of nodes) {
      const s = router.addShape({ x: n.x, y: n.y, width: Math.max(4, n.w), height: Math.max(4, n.h) });
      for (const [side, px, py, dir] of PINS) {
        // not exclusive: many arrows may use one side (libavoid spreads them along it)
        s.addPin({ classId: SIDE_PIN[side], x: px, y: py, directions: dir }).setExclusive(false);
        s.addPin({ classId: ANY, x: px, y: py, directions: dir }).setExclusive(false);
      }
      shapes.set(String(n.id), s);
    }
    const conns = new Map();
    edges.forEach((e, i) => {
      if (only && !only.has(i)) return;
      const a = shapes.get(String(e.from)), b = shapes.get(String(e.to));
      if (!a || !b || a === b) return;
      const pa = keepSides && SIDE_PIN[e.s] ? SIDE_PIN[e.s] : ANY;
      const pb = keepSides && SIDE_PIN[e.e] ? SIDE_PIN[e.e] : ANY;
      conns.set(i, router.addConnector({ shape: a, pin: pa }, { shape: b, pin: pb }));
    });
    router.processTransaction();

    const byId = new Map(nodes.map(n => [String(n.id), n]));
    return edges.map((e, i) => {
      const c = conns.get(i);
      if (!c) return e;
      const pts = clean(c.displayRoute());
      const a = byId.get(String(e.from)), b = byId.get(String(e.to));
      if (pts.length < 2) return e;
      const st = sideOf(pts[0], a), en = sideOf(pts[pts.length - 1], b);
      const via = pts.slice(1, -1);
      const out = { ...e, s: st.side, e: en.side, so: st.off, eo: en.off, offFor: `${sig(a)}|${sig(b)}|${st.side}|${en.side}` };
      if (via.length) { out.via = via; out.viaFor = `${sig(a)}|${sig(b)}|${st.side}|${en.side}`; }
      else { delete out.via; delete out.viaFor; }
      return out;
    });
  } finally {
    router.delete();
  }
}

/**
 * "Oxları səliqəyə sal": every arrow routed again by libavoid with the boxes left where they
 * are. Each arrow leaves and enters on the sides that face each other (portsFor: a box to the
 * right is reached right to left, one below bottom to top). Falls back to the old router.
 */
export async function tidyEdgesAvoid(process, { portsFor, fallback } = {}) {
  try {
    const by = new Map((process.nodes || []).map(n => [String(n.id), n]));
    const edges = (process.edges || []).map(e => {
      const a = by.get(String(e.from)), b = by.get(String(e.to));
      const out = { ...e };
      delete out.via; delete out.viaFor; delete out.so; delete out.eo; delete out.offFor;
      if (a && b && a !== b && portsFor) { const p = portsFor(a, b); out.s = p.s; out.e = p.t; }
      return out;
    });
    return await avoidEdges({ ...process, edges }, { keepSides: true });
  } catch (e) {
    console.warn('[avoid] tidy', e);
    return fallback ? fallback(process) : process.edges;
  }
}
