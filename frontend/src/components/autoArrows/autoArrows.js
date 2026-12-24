// autoArrows.js (2.2.21): which arrows "Avtomatik oxlar" adds (Oxlar panel, design B).
// Modes:
//   auto   – numbers AND letters, as two chains: 1 → 2 → 3 → 3.1 → 4 ... and A → A.1 → B → B.1 ...
//   number – only the numbered steps:   1 → 2 → 3 → 3.1 → 3.2 → 4
//   letter – only the lettered steps:   A → B → B.1 → C
// keep = true: the arrows already there stay, only the missing ones are added (a pair that is
// already joined either way gets no second arrow). keep = false: the arrows between the shapes
// in play are taken away first and the chain is drawn fresh. Notes (annotation) never get one.
import { nodeView } from '../nodeStyle.js';

const SKIP = new Set(['annotation']);

// "3.1" -> [3, 1], "B.1" -> ['B', 1], "A" -> ['A']; null when it is neither
function parts(id) {
  const s = String(id ?? '').trim().replace(/\.$/, '');
  if (!/^[0-9A-Za-z]+(\.[0-9A-Za-z]+)*$/.test(s)) return null;
  return s.split('.').map(p => (/^\d+$/.test(p) ? Number(p) : p.toUpperCase()));
}
function cmpParts(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === undefined) return -1;          // 3 before 3.1
    if (b[i] === undefined) return 1;
    const na = typeof a[i] === 'number', nb = typeof b[i] === 'number';
    if (na && nb && a[i] !== b[i]) return a[i] - b[i];
    if (na !== nb) return na ? -1 : 1;          // numbers before letters at the same level
    if (!na && a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}
const isNumber = p => p && typeof p[0] === 'number';
const isLetter = p => p && typeof p[0] === 'string' && /^[A-Z]+$/.test(p[0]);

function byNumber(nodes, test) {
  return nodes.map(n => ({ n, p: parts(n.id) })).filter(x => test(x.p)).sort((a, b) => cmpParts(a.p, b.p)).map(x => x.n);
}
/** the chains for a mode: arrays of nodes, each joined in order */
export function chainsFor(nodes, mode) {
  const list = nodes.filter(n => !SKIP.has(nodeView(n).shape));
  if (mode === 'number') return [byNumber(list, isNumber)];
  if (mode === 'letter') return [byNumber(list, isLetter)];
  return [byNumber(list, isNumber), byNumber(list, isLetter)];
}

/** what a run would do: { add: [[fromId, toId]], drop: edge indexes } */
export function planArrows(process, { mode = 'auto', keep = true, ids = null } = {}) {
  const inScope = ids && ids.length ? new Set(ids.map(String)) : null;
  const nodes = (process?.nodes || []).filter(n => !inScope || inScope.has(String(n.id)));
  const chains = chainsFor(nodes, mode).filter(c => c.length > 1);
  const used = new Set(chains.flat().map(n => String(n.id)));
  const edges = process?.edges || [];
  const drop = keep ? [] : edges.map((e, i) => (used.has(String(e.from)) && used.has(String(e.to)) ? i : -1)).filter(i => i >= 0);
  const dropped = new Set(drop);
  const joined = new Set(edges.filter((_, i) => !dropped.has(i)).flatMap(e => [`${e.from}>${e.to}`, `${e.to}>${e.from}`]));
  const add = [];
  for (const c of chains) {
    for (let i = 1; i < c.length; i++) {
      const a = String(c[i - 1].id), b = String(c[i].id);
      if (joined.has(`${a}>${b}`)) continue;
      joined.add(`${a}>${b}`); joined.add(`${b}>${a}`);
      add.push([c[i - 1].id, c[i].id]);
    }
  }
  return { add, drop };
}
