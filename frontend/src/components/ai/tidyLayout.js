// tidyLayout.js: a whole process map put in order. Since 1.9.5 the layout is ELK's (the Eclipse
// Layout Kernel, ai/elkLayout.js): flow columns, boxes in their lanes and every arrow routed by
// ELK's layered algorithm. If ELK fails for any reason, the old column layout
// (import/laneLayout.js + chooseSides) is used, so a build never stops here.
// Used for Visio files and PDFs built in the chat, and for "səliqəyə sal" (relayout).
import { layoutLanes } from '../../import/laneLayout.js';
import { portsFor } from './aiBuild.js';
import { chooseSides } from './aiRoute.js';
import { elkLayout } from './elkLayout.js';

function oldTidy(diagram) {
  let d;
  try { d = layoutLanes(diagram); } catch (e) { console.warn('[tidy] layout', e); return diagram; }
  const by = new Map(d.nodes.map(n => [String(n.id), n]));
  d.edges = d.edges.map(e => {
    const a = by.get(String(e.from)), b = by.get(String(e.to));
    if (!a || !b) return e;
    const p = portsFor(a, b);
    const out = { ...e, s: p.s, e: p.t };
    delete out.so; delete out.eo; delete out.offFor;
    return out;
  });
  try { d.edges = chooseSides(d); } catch { /* keep the plain sides */ }
  return d;
}

export async function tidyDiagram(diagram) {
  if (!diagram?.nodes?.length || !diagram?.lanes?.length) return diagram;
  try {
    return await elkLayout(diagram);
  } catch (e) {
    console.warn('[tidy] ELK', e);
    return oldTidy(diagram);
  }
}

/**
 * What a create_diagram / generate_diagram action becomes: a diagram converted from a file is
 * already laid out (kept as it is); one Gemini wrote as steps, lanes and arrows is built and
 * then laid out by the same engines (ELK + libavoid) as files. Used for the preview too, so
 * the preview is the diagram that will be made.
 */
export async function laidOutForAction(a, buildFromSpec) {
  if (a?.diagram?.nodes?.length) {
    const d = a.diagram;
    if ((d.edges || []).some(e => e.offFor)) return { width: d.width, height: d.height, lanes: d.lanes || [], nodes: d.nodes, edges: d.edges || [] };
    return tidyDiagram({ width: d.width, height: d.height, lanes: d.lanes || [], nodes: d.nodes, edges: d.edges || [] });
  }
  const built = buildFromSpec(a);
  if (!built?.lanes?.length || !built?.nodes?.length) return built;
  const t = await tidyDiagram(built);
  return { width: t.width, height: t.height, lanes: t.lanes, nodes: t.nodes, edges: t.edges };
}
