// aiAssist.js: ALM-AI's check of a converted diagram, in the background of the import window.
// The draft (and a picture of the original Visio page) goes to /api/ai/import-check; the fixes
// that come back are applied here, one by one, and listed so the admin sees and can undo them.
import { aiApi } from '../api/aiClient.js';
import { repackLanes } from '../components/laneRepack.js';
import { nodeDefaults } from '../components/nodeStyle.js';
import { autoNodeHeight } from '../components/nodeMeasure.js';
import { resolveOverlaps } from './overlaps.js';

/** The SVG of the original page as a PNG (base64), at most `max` px wide. */
export async function svgToPngBase64(svg, max = 1400) {
  if (!svg) return null;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; img.src = url; });
    const k = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
    const c = document.createElement('canvas');
    c.width = Math.round((img.width || 1000) * k); c.height = Math.round((img.height || 700) * k);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png').split(',')[1];
  } catch { return null; }
  finally { URL.revokeObjectURL(url); }
}

export function draftOf(page, fileName) {
  const d = page.diagram;
  return {
    fileName,
    title: page.title,
    lanes: d.lanes.map(l => ({ id: l.id, label: l.label })),
    nodes: d.nodes.map(n => ({ id: n.id, type: n.type, text: String(n.text || '').slice(0, 300), lane: n.laneId, x: n.x, y: n.y })),
    edges: d.edges.map(e => ({ from: e.from, to: e.to, ...(e.label ? { label: e.label } : {}) })),
    notes: (page.notes || []).slice(0, 30),
    warnings: page.warnings || []
  };
}

export async function askAiCheck(page, fileName, { signal } = {}) {
  const image = page.original ? await svgToPngBase64(page.original) : null;
  const r = await aiApi.importCheck(draftOf(page, fileName), image, { signal });
  return r;   // { patch, model }
}

const same = (a, b) => String(a) === String(b);

/** Apply ALM-AI's fixes to a diagram. → { diagram, changes: [text] } (the input is not touched). */
export function applyAiPatch(diagram, patch) {
  const d = JSON.parse(JSON.stringify(diagram));
  const changes = [];
  const node = (id) => d.nodes.find(n => same(n.id, id));

  for (const p of patch.nodes || []) {
    const n = node(p.id);
    if (!n) continue;
    // page markers (Başqa səhifəyə / Dairə) say where the flow goes on: they keep their shape
    if (p.type && p.type !== n.type && !['offpage', 'circle'].includes(n.type)) {
      changes.push(`${n.id}-ci addımın forması: ${p.type}`);
      n.type = p.type;
      const def = nodeDefaults(p.type);
      if (p.type === 'diamond') { n.w = Math.max(def.w, Math.min(220, n.w)); n.h = Math.max(def.h, n.h); }
      n.h = Math.max(n.h, def.h);
    }
    if (p.text && p.text !== n.text) { changes.push(`${n.id}-ci addımın mətni düzəldildi`); n.text = p.text; }
  }
  for (const l of patch.lanes || []) {
    const lane = d.lanes.find(x => same(x.id, l.id));
    if (lane && lane.label !== l.label) { changes.push(`Panel adı: "${l.label}"`); lane.label = l.label; }
  }
  // new lanes + moving steps into them
  if ((patch.newLanes || []).length || (patch.assign || []).length) {
    const keyToId = new Map();
    for (const nl of patch.newLanes || []) {
      const id = `lane-ai-${nl.key}`.replace(/[^A-Za-z0-9_-]/g, '');
      keyToId.set(nl.key, id);
      d.lanes.push({ id, label: nl.label, y: 0, h: 160 });
      changes.push(`Yeni panel: "${nl.label}"`);
    }
    let moved = 0;
    for (const a of patch.assign || []) {
      const n = node(a.id);
      const lid = keyToId.get(a.lane) || a.lane;
      if (!n || !d.lanes.some(l => l.id === lid) || n.laneId === lid) continue;
      n.laneId = lid; n._moved = true; moved++;
    }
    if (moved) changes.push(`${moved} addım panellərə paylandı`);
    // lanes nobody uses any more (the empty one a file without swimlanes came with) go away
    d.lanes = d.lanes.filter(l => d.nodes.some(n => n.laneId === l.id) || (l.label && !/^lane-ai-/.test(l.id)));
    // stack the lanes, moved steps start at the top of their new lane, nothing overlaps
    let y = 20;
    for (const l of d.lanes) { l.y = y; l.h = l.h || 160; y += l.h; }
    for (const n of d.nodes) {
      if (!n._moved) continue;
      const l = d.lanes.find(x => x.id === n.laneId);
      n.y = l.y + 30;
      delete n._moved;
    }
    for (const l of d.lanes) {
      // boxes that stood in one column keep the flow's order (their step numbers) in the row
      const num = (n) => parseFloat(String(n.id)) || 0;
      const row = d.nodes.filter(n => n.laneId === l.id).sort((a, b) => (Math.abs(a.x - b.x) > 60 ? a.x - b.x : num(a) - num(b)));
      for (let i = 0; i < row.length; i++) for (let j = 0; j < i; j++) {
        const a = row[j], b = row[i];
        if (a.y < b.y + b.h + 8 && b.y < a.y + a.h + 8 && b.x < a.x + a.w + 30) b.x = a.x + a.w + 30;
      }
    }
  }
  for (const e of patch.edgesAdd || []) {
    if (d.edges.some(x => same(x.from, e.from) && same(x.to, e.to))) continue;
    const A = node(e.from), B = node(e.to);
    if (!A || !B) continue;
    const dx = (B.x + B.w / 2) - (A.x + A.w / 2), dy = (B.y + B.h / 2) - (A.y + A.h / 2);
    const horiz = Math.abs(dx) >= Math.abs(dy);
    d.edges.push({ from: A.id, to: B.id, s: horiz ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top'), e: horiz ? (dx > 0 ? 'left' : 'right') : (dy > 0 ? 'top' : 'bottom'), ...(e.label ? { label: e.label } : {}) });
    changes.push(`Ox əlavə edildi: ${A.id} → ${B.id}${e.label ? ` (${e.label})` : ''}`);
  }
  for (const e of patch.edgesLabel || []) {
    const x = d.edges.find(k => same(k.from, e.from) && same(k.to, e.to));
    if (x && x.label !== e.label) { x.label = e.label; changes.push(`Ox etiketi: ${x.from} → ${x.to} "${e.label}"`); }
  }
  for (const nn of patch.nodeNotes || []) {
    const n = node(nn.id);
    if (!n) continue;
    const g = (n.info?.general || []).filter(Boolean);
    if (g.includes(nn.note)) continue;
    n.info = { ...(n.info || {}), general: [...g, nn.note] };
    changes.push(`${n.id}-ci addıma qeyd əlavə edildi`);
  }
  // a step that grew (new shape, longer text) or changed lane must not stand on another one
  for (const n of d.nodes) {
    try { n.h = Math.max(n.h, autoNodeHeight(n, n.text)); } catch { /* no page to measure on */ }
  }
  resolveOverlaps(d.nodes);
  const packed = repackLanes(d.lanes, d.nodes);
  d.lanes = packed.lanes; d.nodes = packed.nodes;
  d.width = Math.max(d.width || 1600, Math.max(...d.nodes.map(n => n.x + n.w), 0) + 200);
  d.height = Math.max(600, Math.max(...d.lanes.map(l => l.y + l.h), 0) + 60);
  return { diagram: d, changes };
}
