// mergePages.js: one process drawn over several Visio pages becomes ONE diagram.
//
// Visio users split a long flow over pages and mark the cut with an empty off-page reference
// (the pentagon, "Başqa səhifəyə"): the flow runs INTO one at the end of a page and comes OUT
// of one at the start of the next. Such pages are joined: the next page is placed to the right
// of the previous one, lanes with the same name become one lane, and each pair of markers is
// replaced by a direct arrow, so the steps before the cut point straight at the steps after it.
// Pages without such markers stay separate diagrams.
import { repackLanes } from '../components/laneRepack.js';

const GAP_PAGES = 140;
const PAD = 30;   // room above the first and below the last step of a lane

/**
 * Empty bands go: in each lane the steps move up to PAD below the lane's top and the lane
 * ends PAD below its lowest step (Visio lanes are often drawn much taller than their steps).
 * The steps keep their order and the distances between them.
 */
export function compactLanes(diagram) {
  const d = { ...diagram, lanes: diagram.lanes.map(l => ({ ...l })), nodes: diagram.nodes.map(n => ({ ...n })) };
  let y = 20;
  for (const l of [...d.lanes].sort((a, b) => a.y - b.y)) {
    const mine = d.nodes.filter(n => same(n.laneId, l.id));
    const top = mine.length ? Math.min(...mine.map(n => n.y)) : l.y + PAD;
    const bottom = mine.length ? Math.max(...mine.map(n => n.y + n.h)) : top;
    for (const n of mine) n.y = Math.round(y + PAD + (n.y - top));
    l.y = y;
    l.h = Math.max(140, Math.round(bottom - top + 2 * PAD));
    y += l.h;
  }
  const packed = repackLanes(d.lanes, d.nodes);
  d.lanes = packed.lanes; d.nodes = packed.nodes;
  d.height = Math.max(600, Math.max(...d.lanes.map(l => l.y + l.h), 0) + 60);
  return d;
}
const laneKey = (s) => String(s || '').toLocaleLowerCase('az').replace(/\s+/g, ' ').trim();
const same = (a, b) => String(a) === String(b);

function markers(d) {
  const ins = new Map(), outs = new Map();
  for (const e of d.edges) {
    ins.set(String(e.to), (ins.get(String(e.to)) || 0) + 1);
    outs.set(String(e.from), (outs.get(String(e.from)) || 0) + 1);
  }
  // an empty marker, or one with the letter this panel's own export writes in it (A, B, … AA)
  const empty = (n) => n.type === 'offpage' && (!String(n.text || '').trim() || LETTER.test(String(n.text).trim()));
  const byY = (a, b) => a.y - b.y || a.x - b.x;
  return {
    ends: d.nodes.filter(n => empty(n) && ins.get(String(n.id)) && !outs.get(String(n.id))).sort(byY),
    starts: d.nodes.filter(n => empty(n) && outs.get(String(n.id)) && !ins.get(String(n.id))).sort(byY)
  };
}
const LETTER = /^[A-Z]{1,2}$/;
const PAGE_TAG = /^([\s\S]*?)\s*\(səhifə (\d+) \/ (\d+)\)\s*$/i;
const letterOf = (n) => { const t = String(n.text || '').trim(); return LETTER.test(t) ? t : ''; };

/** Runs of page indices that continue each other: [[0,1,2,3]] or [[0],[1,2]] … */
export function continuedRuns(pages) {
  const runs = [];
  let cur = [0];
  for (let i = 1; i < pages.length; i++) {
    const a = markers(pages[i - 1].diagram), b = markers(pages[i].diagram);
    // this panel's export writes "(səhifə 2 / 5)" under the title of every cut page: pages of one
    // diagram follow each other with the same title; another title is another diagram
    const ta = PAGE_TAG.exec(String(pages[i - 1].title || '')), tb = PAGE_TAG.exec(String(pages[i].title || ''));
    let go;
    if (ta || tb) go = !!(ta && tb && ta[1].trim() === tb[1].trim() && Number(tb[2]) === Number(ta[2]) + 1);
    else go = a.ends.filter(m => !letterOf(m)).length > 0 && b.starts.filter(m => !letterOf(m)).length > 0
      || a.ends.some(m => letterOf(m) && b.starts.some(q => letterOf(q) === letterOf(m)));
    if (go) cur.push(i);
    else { runs.push(cur); cur = [i]; }
  }
  runs.push(cur);
  return runs;
}

const isHelper = (n) => n.type === 'offpage' || !String(n.text || '').trim() || /^(start|end|intermediate)? ?event$/i.test(String(n.text || '').trim());

/** Join pages (already converted) into one page entry. */
export function mergePages(list) {
  if (list.length === 1) return list[0];
  const lanes = [];
  const laneByKey = new Map();
  // a lane met for the first time on a later page goes where that page has it: right under
  // the lane above it there (or above the first known lane below it), not at the very bottom
  let made = 0;
  for (const p of list) {
    const own = [...p.diagram.lanes].sort((a, b) => a.y - b.y);
    own.forEach((l, i) => {
      const k = laneKey(l.label);
      const have = laneByKey.get(k);
      if (have) { have.h = Math.max(have.h, l.h); return; }
      const nl = { ...l, id: `lane-m${++made}` };
      let at = lanes.length;
      const above = own.slice(0, i).reverse().map(x => laneByKey.get(laneKey(x.label))).find(Boolean);
      if (above) at = lanes.indexOf(above) + 1;
      else {
        const below = own.slice(i + 1).map(x => laneByKey.get(laneKey(x.label))).find(Boolean);
        if (below) at = lanes.indexOf(below);
      }
      lanes.splice(at, 0, nl); laneByKey.set(k, nl);
    });
  }
  let y = 20;
  for (const l of lanes) { l.y = y; y += l.h; }

  // markers to drop: the end markers of a page and the start markers of the next one
  const mk = list.map(p => markers(p.diagram));
  const drop = list.map(() => new Set());
  const pairs = [];   // [{ k: page of the end marker, end, k2: page of the start marker, start }]
  // markers with the same letter belong together, on whatever pages they are (an arrow back to an
  // earlier page, or over a page); empty markers pair up in order from one page to the next
  const taken = new Set();
  list.forEach((p, k) => mk[k].ends.forEach(m => {
    const L = letterOf(m);
    if (!L) return;
    for (let k2 = 0; k2 < list.length; k2++) {
      if (k2 === k) continue;
      const st = mk[k2].starts.find(q => letterOf(q) === L && !taken.has(`${k2}|${q.id}`));
      if (!st) continue;
      taken.add(`${k2}|${st.id}`); taken.add(`${k}|${m.id}`);
      pairs.push({ k, end: m.id, k2, start: st.id });
      drop[k].add(String(m.id)); drop[k2].add(String(st.id));
      return;
    }
  }));
  for (let k = 0; k < list.length - 1; k++) {
    const ends = mk[k].ends.filter(m => !taken.has(`${k}|${m.id}`));
    const starts = mk[k + 1].starts.filter(m => !taken.has(`${k + 1}|${m.id}`));
    const n = Math.min(ends.length, starts.length);
    for (let i = 0; i < n; i++) {
      pairs.push({ k, end: ends[i].id, k2: k + 1, start: starts[i].id });
      drop[k].add(String(ends[i].id)); drop[k + 1].add(String(starts[i].id));
    }
  }

  // ids: numbers written in the file keep theirs; numbers the converter made up, helper shapes
  // and clashes get the next free number after the written ones
  const used = new Set();
  const idMaps = list.map(() => new Map());
  const pending = [];
  list.forEach((p, k) => {
    const auto = new Set(p.autoIds || []);
    for (const n of p.diagram.nodes) {
      if (drop[k].has(String(n.id))) continue;
      if (!isHelper(n) && !auto.has(String(n.id)) && !used.has(String(n.id))) { used.add(String(n.id)); idMaps[k].set(String(n.id), n.id); }
      else pending.push([k, n]);
    }
  });
  let next = Math.max(0, ...[...used].filter(v => /^\d+$/.test(v)).map(Number)) + 1;
  for (const [k, n] of pending) {
    while (used.has(String(next))) next++;
    used.add(String(next)); idMaps[k].set(String(n.id), next++);
  }

  // place the pages one after the other, left to right
  const nodes = [];
  let offset = null;
  list.forEach((p, k) => {
    const keep = p.diagram.nodes.filter(n => !drop[k].has(String(n.id)));
    if (!keep.length) return;
    const minX = Math.min(...keep.map(n => n.x));
    const dx = offset === null ? 0 : offset - minX;
    // each page's steps of one lane start PAD below the merged lane's top
    const topOf = new Map();
    for (const n of keep) topOf.set(String(n.laneId), Math.min(topOf.get(String(n.laneId)) ?? Infinity, n.y));
    for (const n of keep) {
      const src = p.diagram.lanes.find(l => same(l.id, n.laneId));
      const dst = src ? laneByKey.get(laneKey(src.label)) : lanes[0];
      nodes.push({
        ...n,
        id: idMaps[k].get(String(n.id)),
        x: Math.round(n.x + dx),
        y: Math.round(dst.y + PAD + (n.y - topOf.get(String(n.laneId)))),
        laneId: dst.id
      });
    }
    offset = Math.max(...nodes.map(n => n.x + n.w)) + GAP_PAGES;
  });

  // arrows: each page's own, then one arrow over every cut (before the marker -> after it)
  const edges = [];
  list.forEach((p, k) => {
    for (const e of p.diagram.edges) {
      if (drop[k].has(String(e.from)) || drop[k].has(String(e.to))) continue;
      const from = idMaps[k].get(String(e.from)), to = idMaps[k].get(String(e.to));
      if (from === undefined || to === undefined) continue;
      edges.push({ ...e, from, to });
    }
  });
  for (const pr of pairs) {
    const into = list[pr.k].diagram.edges.filter(e => same(e.to, pr.end));
    const outOf = list[pr.k2].diagram.edges.filter(e => same(e.from, pr.start));
    for (const a of into) for (const b of outOf) {
      const from = idMaps[pr.k].get(String(a.from)), to = idMaps[pr.k2].get(String(b.to));
      if (from === undefined || to === undefined) continue;
      const label = a.label || b.label;
      edges.push({ from, to, s: a.s || 'right', e: b.e || 'left', ...(label ? { label } : {}), ...(a.dashed || b.dashed ? { dashed: true } : {}) });
    }
  }

  const first = list[0];
  const tight = compactLanes({ ...first.diagram, lanes, nodes, edges });
  const packed = { lanes: tight.lanes, nodes: tight.nodes };
  const diagram = {
    ...first.diagram,
    lanes: packed.lanes,
    nodes: packed.nodes,
    edges,
    width: Math.max(1600, Math.max(...packed.nodes.map(n => n.x + n.w)) + 200),
    height: Math.max(600, Math.max(...packed.lanes.map(l => l.y + l.h)) + 60)
  };
  return {
    ...first,
    // this panel's export marks its pages "(səhifə 1 / 5)" in the title: one diagram again
    title: String(first.title || '').replace(PAGE_TAG, '$1').trim(),
    key: list.map(p => p.key).join('+'),
    name: `${first.name} … ${list[list.length - 1].name}`,
    merged: list.length,
    originalPages: list.map(p => p.original).filter(Boolean),
    autoIds: [],
    diagram,
    stats: { ...first.stats, nodes: diagram.nodes.length, edges: diagram.edges.length, lanes: diagram.lanes.length },
    warnings: list.flatMap((p, i) => (p.warnings || []).map(w => `Səhifə ${i + 1}: ${w}`)),
    notes: [
      `${list.length} Visio səhifəsi bir diaqramda birləşdirildi (səhifə sonundakı "Başqa səhifəyə" nişanları birbaşa oxa çevrildi).`,
      ...list.flatMap(p => p.notes || [])
    ]
  };
}
