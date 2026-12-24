// annotationSides.js (2.2.8): Qeyd mötərizəsi (the note bracket) only takes arrows on its open
// bracket side, the left: arrows start and end there, whatever side an arrow was saved with.
import { nodeView } from '../nodeStyle.js';

export const onlyLeft = (node) => !!node && nodeView(node).shape === 'annotation';

/** the diagram with every arrow end on a note bracket moved to its left side (same object if none) */
export function withAnnotationSides(process) {
  if (!process?.nodes || !process?.edges) return process;
  const notes = new Set(process.nodes.filter(onlyLeft).map(n => String(n.id)));
  if (!notes.size) return process;
  let changed = false;
  const edges = process.edges.map(e => {
    const s = notes.has(String(e.from)) && (e.s || 'right') !== 'left';
    const t = notes.has(String(e.to)) && (e.e || 'left') !== 'left';
    if (!s && !t) return e;
    changed = true;
    return { ...e, ...(s ? { s: 'left' } : {}), ...(t ? { e: 'left' } : {}) };
  });
  return changed ? { ...process, edges } : process;
}
