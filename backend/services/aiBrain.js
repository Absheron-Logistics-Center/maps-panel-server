// aiBrain.js
// ALM-AI's own folder on the own server (never on Vercel, never in an update zip,
// never pushed to GitHub): <project>/ai-brain/ (or AI_BRAIN_DIR). It may grow as
// big as it needs. It runs 24/7:
//
//   * every saved diagram / folder change is learned at once (store.onWrite), and
//     changes made elsewhere (Vercel, another server, Mongo) are picked up by a
//     poll every 45 s (store.listChangedSince);
//   * each diagram is read in full (aiLearn.flowOf) and kept here, so a request
//     never has to read and understand it again;
//   * once a diagram has been quiet for a while, the model writes its Word section
//     (5.N.1 / 5.N.2, 5 + 5 sentences each) and its own notes about it in the
//     background; a Word request then only assembles what is ready;
//   * the folder structure (1, 1.1, 1.1.2 … as Home shows it) is kept as a map;
//   * notes the AI wants to remember from chats are kept too, without a limit.
//
// Files (all plain JSON / Markdown, readable by a person):
//   README.md                     what this folder is
//   folders.json / folders.md     the folder tree with numbers and diagrams
//   diagrams/diagram-<id>.json    reading, fingerprint, ready section, notes
//   diagrams/diagram-<id>.md      the same for people
//   notes/notes.json / notes.md   notes from chats
//   frames/frame-<key>.json       articles 1-3 written for a document (title + diagram versions)
//   state.json                    counters (AI calls today, pause after a quota error)
//   log.txt                       what it did and when
//
// Settings (env): AI_BRAIN_DIR, AI_BRAIN_PREWRITE=0 (do not write sections in the
// background), AI_BRAIN_QUIET_MIN (minutes a diagram must stay unchanged first,
// default 3), AI_BRAIN_GAP_SEC (pause between background AI calls, default 20),
// AI_BRAIN_DAILY (most background AI calls a day, default 400).

import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { getFile, onWrite, listChangedSince } from './store.js';
import { dataDir, homePath, homeArchivePath, diagramPath } from './paths.js';
import { flowOf, diagramHash } from './aiLearn.js';
import { writeFlowSection, writeFrame, frameKey } from './aiWordWriter.js';
import { askLLM } from './aiProvider.js';
import { recordUsage } from './aiStore.js';
// 1.9.43: Gemini's shared memory never holds the developer's test folders
import { homeWithoutHidden } from './devOnly.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isVercel = !!(process.env.VERCEL || process.env.VERCEL_ENV || process.env.NOW_REGION);
const ROOT = path.resolve(__dirname, '../..', process.env.AI_BRAIN_DIR || 'ai-brain');
const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d);
const PREWRITE = process.env.AI_BRAIN_PREWRITE !== '0';
const QUIET_MS = num(process.env.AI_BRAIN_QUIET_MIN, 3) * 60 * 1000;
const GAP_MS = num(process.env.AI_BRAIN_GAP_SEC, 20) * 1000;
const DAILY = num(process.env.AI_BRAIN_DAILY, 400);

const F = {
  readme: () => path.join(ROOT, 'README.md'),
  foldersJson: () => path.join(ROOT, 'folders.json'),
  foldersMd: () => path.join(ROOT, 'folders.md'),
  diagram: id => path.join(ROOT, 'diagrams', `diagram-${String(id).replace(/[^\w.-]/g, '_')}.json`),
  diagramMd: id => path.join(ROOT, 'diagrams', `diagram-${String(id).replace(/[^\w.-]/g, '_')}.md`),
  notesJson: () => path.join(ROOT, 'notes', 'notes.json'),
  notesMd: () => path.join(ROOT, 'notes', 'notes.md'),
  state: () => path.join(ROOT, 'state.json'),
  log: () => path.join(ROOT, 'log.txt')
};

let started = false;
const index = new Map();          // id -> record (see learnDiagram)
let folders = { tree: [], byDiagram: {}, at: null };
let notes = [];
let state = { day: '', calls: 0, backoffUntil: 0, lastPoll: 0 };
const queue = new Map();          // id -> due time for background writing
let working = null;               // id being written now
let lastCallAt = 0;
let lastActivity = null;
let sizeCache = { at: 0, bytes: 0 };

export const brainEnabled = () => started;

/* ------------------------------------------------------------------ */
/* disk helpers                                                        */
/* ------------------------------------------------------------------ */
async function readJ(f, fallback) { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch { return fallback; } }
async function writeJ(f, v) {
  await fs.mkdir(path.dirname(f), { recursive: true });
  const tmp = f + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(v, null, 2));
  await fs.rename(tmp, f);
}
async function writeT(f, t) { await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, t); }
function log(msg) {
  lastActivity = { at: Date.now(), message: msg };
  const line = `${new Date().toISOString()} ${msg}\n`;
  fs.appendFile(F.log(), line).then(async () => {
    const st = await fs.stat(F.log()).catch(() => null);
    if (st && st.size > 20 * 1024 * 1024) await fs.rename(F.log(), F.log() + '.1').catch(() => {});
  }).catch(() => {});
}
const saveState = () => writeJ(F.state(), state).catch(() => {});

const README = `# ALM-AI qovluğu (ai-brain)

Bu qovluq ALM-AI-nin öz yaddaşıdır. Server 24/7 işləyəndə:
- hər diaqram dəyişən kimi onu yenidən oxuyur və burada saxlayır (diagrams/);
- diaqram bir müddət dəyişməyəndə onun Word izahını (5.N.1, 5.N.2) və öz qeydlərini əvvəlcədən yazır;
- qovluq quruluşunu (1, 1.1, 1.1.2 ...) folders.md faylında saxlayır;
- söhbətlərdən yadda saxlamaq istədiyi qeydləri notes/ qovluğunda saxlayır.

Bu qovluq yeniləmə paketinə və GitHub-a getmir. Silsəniz, AI hər şeyi yenidən oxuyub yazacaq.
`;

/* ------------------------------------------------------------------ */
/* folder structure (numbers exactly as Home shows them)               */
/* ------------------------------------------------------------------ */
const pidOf = g => (g?.parentId == null || g.parentId === '' ? null : Number(g.parentId));

async function learnStructure() {
  const home = homeWithoutHidden((await getFile(homePath('diagrams')).catch(() => null))?.content || { groups: [], processes: [] });
  const groups = Array.isArray(home.groups) ? home.groups : [];
  const procs = (Array.isArray(home.processes) ? home.processes : []).filter(p => p && p.status !== 'cancelled');
  // archived / deleted diagrams leave the memory; one taken back out of the archive is read again
  const liveIds = new Set((Array.isArray(home.processes) ? home.processes : []).filter(Boolean).map(p => String(p.id)));
  for (const rec of index.values()) {
    if (!liveIds.has(String(rec.id)) && !rec.removed) { rec.removed = true; await saveRecord(rec); log(`#${rec.id} arxivdədir / silinib: yaddaşdan çıxdı`); }
    else if (liveIds.has(String(rec.id)) && rec.removed) { pendingIds.add(String(rec.id)); schedule(); }
  }
  const kids = pid => groups.filter(g => pidOf(g) === pid);
  const byDiagram = {};
  const walk = (pid, prefix, trail) => kids(pid).map((g, i) => {
    const no = prefix ? `${prefix}.${i + 1}` : String(i + 1);
    const pathNames = [...trail, `${no} ${g.name}`];
    const diagrams = procs.filter(p => Number(p.groupId) === Number(g.id)).map((p, k) => ({ id: p.id, no: `${no}.${k + 1}`, title: p.title || '' }));
    diagrams.forEach(d => { byDiagram[String(d.id)] = { no, itemNo: d.no, name: g.name, groupId: g.id, path: pathNames.join(' / '), top: pathNames[0] }; });
    return { id: g.id, no, name: g.name, diagrams, children: walk(g.id, no, pathNames) };
  });
  const tree = walk(null, '', []);
  const loose = procs.filter(p => !byDiagram[String(p.id)]).map(p => ({ id: p.id, title: p.title || '' }));
  folders = { tree, byDiagram, loose, at: Date.now() };
  const lines = ['# Qovluq quruluşu (İş axışları)', '', `Yenilənib: ${new Date().toISOString()}`, ''];
  const md = (nodes, depth) => nodes.forEach(n => {
    lines.push(`${'  '.repeat(depth)}- **${n.no} ${n.name}** (${n.diagrams.length} diaqram)`);
    n.diagrams.forEach(d => lines.push(`${'  '.repeat(depth + 1)}- ${d.no} ${d.title} (id ${d.id})`));
    md(n.children, depth + 1);
  });
  md(tree, 0);
  if (loose.length) { lines.push('', '## Qovluqsuz'); loose.forEach(d => lines.push(`- #${d.id} ${d.title}`)); }
  await writeJ(F.foldersJson(), folders);
  await writeT(F.foldersMd(), lines.join('\n') + '\n');
  // diagrams that are new to the brain, or whose folder changed
  for (const p of procs) {
    const rec = index.get(String(p.id));
    if (!rec) await learnDiagram(p.id, 'yeni diaqram');
    else if (JSON.stringify(rec.folder || null) !== JSON.stringify(byDiagram[String(p.id)] || null)) {
      rec.folder = byDiagram[String(p.id)] || null;
      await saveRecord(rec);
    }
  }
  return folders;
}

/** The folder map as short text for the prompt. */
export function foldersText(maxLines = 400) {
  if (!started || !folders.tree.length) return '';
  const lines = [];
  const walk = (nodes, depth) => nodes.forEach(n => {
    if (lines.length >= maxLines) return;
    lines.push(`${'  '.repeat(depth)}${n.no} ${n.name}${n.diagrams.length ? `: ${n.diagrams.map(d => `${d.no} ${d.title} [id ${d.id}]`).join('; ')}` : ''}`);
    walk(n.children, depth + 1);
  });
  walk(folders.tree, 0);
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* diagrams                                                            */
/* ------------------------------------------------------------------ */
async function saveRecord(rec) {
  await writeJ(F.diagram(rec.id), rec);
  const md = [
    `# ${rec.folder?.itemNo ? `${rec.folder.itemNo} ` : ''}${rec.title} (id ${rec.id})`, '',
    `Qovluq: ${rec.folder?.path || '-'}`,
    `Oxunub: ${rec.readAt ? new Date(rec.readAt).toISOString() : '-'} · versiya ${rec.hash}`,
    `Word izahı: ${rec.section ? (rec.section.hash === rec.hash ? 'hazırdır' : 'köhnədir, yenidən yazılacaq') : 'hələ yazılmayıb'}`, ''
  ];
  if (rec.notes?.length) md.push('## AI qeydləri', ...rec.notes.map(n => `- ${n}`), '');
  if (rec.section) {
    md.push(`## ${rec.section.title}`);
    rec.section.clauses.forEach((c, i) => md.push('', `**${i + 1}.** ${String(c).replace(/\n/g, '\n\n')}`));
    md.push('');
  }
  md.push('## Diaqramın oxunuşu', '```', rec.flow?.text || '', '```');
  await writeT(F.diagramMd(rec.id), md.join('\n') + '\n');
}

async function learnDiagram(id, why = 'dəyişiklik') {
  const key = String(id);
  // a diagram that is not on the list (archived / deleted) is gone for Gemini, even though its
  // file is kept for the Arxiv page
  const home = homeWithoutHidden((await getFile(homePath('diagrams')).catch(() => null))?.content || {});
  const isLive = (home.processes || []).some(p => String(p.id) === key);
  const raw = isLive ? (await getFile(diagramPath(id)).catch(() => null))?.content || null : null;
  const rec = index.get(key);
  if (!raw) {
    if (rec && !rec.removed) { rec.removed = true; await saveRecord(rec); log(`#${id} silinib/arxivdədir`); }
    queue.delete(key);
    return null;
  }
  const hash = diagramHash(raw);
  if (rec && rec.hash === hash && rec.flow && !rec.removed) return rec;   // nothing new to learn
  const flow = flowOf(id, raw);
  const next = {
    id: raw.id ?? id, title: flow.title, hash, readAt: Date.now(), changedAt: Date.now(),
    folder: folders.byDiagram[key] || rec?.folder || null,
    flow,
    section: rec?.section || null,          // kept: used again if the diagram goes back to this version
    notes: rec?.notes || [],             // replaced when the section is written again
    removed: false
  };
  index.set(key, next);
  await saveRecord(next);
  log(`#${id} oxundu (${why}): ${flow.steps} addım`);
  if (PREWRITE && next.section?.hash !== hash) queue.set(key, Date.now() + (why === 'ilk oxunuş' ? 0 : QUIET_MS));
  return next;
}

/** A ready section for exactly this version of the diagram, or null. */
export function cachedSection(id, hash) {
  const rec = index.get(String(id));
  return rec?.section && rec.section.hash === hash && rec.section.clauses?.length ? rec.section : null;
}

/** Keep a section written during a request, so the next request has it ready. */
export function storeSection(id, hash, sec) {
  if (!started) return;
  const rec = index.get(String(id));
  if (!rec || rec.hash !== hash || !sec?.clauses?.length || sec.fallback) return;
  rec.section = { hash, title: sec.title, clauses: sec.clauses, steps: sec.steps || [], at: Date.now(), model: sec.model || null };
  if (sec.notes?.length) rec.notes = sec.notes;
  queue.delete(String(id));
  saveRecord(rec).catch(() => {});
}

/* articles 1-3 of a document, keyed by its title + the versions of its diagrams */
const frameFile = key => path.join(ROOT, 'frames', `frame-${crypto.createHash('sha1').update(key).digest('hex').slice(0, 20)}.json`);
const frameMem = new Map();
export function cachedFrame(key) {
  if (!started) return null;
  if (frameMem.has(key)) return frameMem.get(key);
  return null;
}
export function storeFrame(key, frame) {
  if (!started || !frame) return;
  frameMem.set(key, frame);
  writeJ(frameFile(key), { key, at: Date.now(), frame }).catch(() => {});
}
async function loadFrames() {
  for (const f of await fs.readdir(path.join(ROOT, 'frames')).catch(() => [])) {
    const r = await readJ(path.join(ROOT, 'frames', f), null);
    if (r?.key && r.frame) frameMem.set(r.key, r.frame);
  }
}

/** Home number of a diagram ("2.1"), or ''. */
export function numberOf(id) {
  return started ? (folders.byDiagram?.[String(id)]?.itemNo || '') : '';
}

/** The AI's own notes for these diagrams (for the prompt). */
export function notesFor(ids) {
  if (!started) return '';
  return (ids || []).map(id => {
    const rec = index.get(String(id));
    return rec?.notes?.length ? `#${id} "${rec.title}":\n${rec.notes.map(n => `- ${n}`).join('\n')}` : '';
  }).filter(Boolean).join('\n\n');
}

/* ------------------------------------------------------------------ */
/* notes from chats                                                    */
/* ------------------------------------------------------------------ */
export async function addNotes(list, { user, chatId } = {}) {
  if (!started) return 0;
  const items = (Array.isArray(list) ? list : [list]).map(t => String(t || '').replace(/\s+/g, ' ').trim()).filter(t => t.length >= 6);
  if (!items.length) return 0;
  const seen = new Set(notes.map(n => n.text.toLocaleLowerCase('az')));
  const fresh = items.filter(t => !seen.has(t.toLocaleLowerCase('az'))).map(text => ({ text, at: Date.now(), by: user || null, chatId: chatId || null }));
  if (!fresh.length) return 0;
  notes.push(...fresh);
  await writeJ(F.notesJson(), notes);
  await fs.appendFile(F.notesMd(), fresh.map(n => `- ${new Date(n.at).toISOString().slice(0, 16)} ${n.text}${n.by ? ` (${n.by})` : ''}`).join('\n') + '\n').catch(() => {});
  log(`${fresh.length} yeni qeyd yazıldı`);
  return fresh.length;
}

/** Text for the system prompt: the folder map + the newest notes. */
export function promptText({ notesMax = 80 } = {}) {
  if (!started) return '';
  const parts = [];
  const tree = foldersText();
  if (tree) parts.push('=== QOVLUQ QURULUŞU (İş axışları, Home-dakı nömrələrlə) ===\n' + tree);
  if (notes.length) parts.push('=== SƏNİN ÖZ QEYDLƏRİN (ai-brain/notes) ===\n' + notes.slice(-notesMax).map(n => `- ${n.text}`).join('\n'));
  return parts.join('\n\n');
}

/* ------------------------------------------------------------------ */
/* background writing                                                  */
/* one background AI call: counted, recorded as "ALM-AI (fon)", never longer than 3 minutes */
async function brainAsk(system, messages, { timeoutMs = 180000 } = {}) {
  lastCallAt = Date.now();
  state.calls++; saveState();
  const out = await askLLM({ system, messages, thinking: 'low', signal: AbortSignal.timeout(Math.min(timeoutMs, 180000)) });
  recordUsage({ user: 'Gemini (fon)', ok: true, provider: out.provider, model: out.model, tokensIn: out.tokensIn, tokensOut: out.tokensOut, attempts: out.attempts || [] }).catch(() => {});
  return out;
}
/* ------------------------------------------------------------------ */
const today = () => new Date().toISOString().slice(0, 10);

function groupMapFor(rec) {
  const top = rec.folder?.top;
  if (!top) return '';
  const same = [...index.values()].filter(r => !r.removed && r.folder?.top === top)
    .sort((a, b) => String(a.folder.no).localeCompare(String(b.folder.no), undefined, { numeric: true }));
  if (same.length < 2) return '';
  return same.slice(0, 40).map((r, k) => `${k + 1}. ${r.flow?.summary || r.title}`).join('\n') + `\n(Yazacağın: "${rec.title}")`;
}

/* Folders as Word documents (top-level first): which diagrams each one holds, sub-folders included. */
function folderDocs() {
  const all = [];
  const walk = (nodes, depth) => nodes.forEach(n => { all.push({ n, depth }); walk(n.children || [], depth + 1); });
  walk(folders.tree || [], 0);
  const deep = n => [...(n.diagrams || []).map(d => String(d.id)), ...(n.children || []).flatMap(deep)];
  return all.sort((a, b) => a.depth - b.depth).map(({ n }) => ({ n, ids: deep(n) })).filter(d => d.ids.length);
}
const frameFailed = new Map();   // key -> time of a failed try (wait 30 min)

/** Articles 1-3 for the next folder that has none yet for the current versions of its diagrams. */
async function nextFrame(ask) {
  for (const { n, ids } of folderDocs()) {
    const recs = ids.map(id => index.get(id));
    if (recs.some(r => !r || r.removed || !r.flow) || ids.some(id => queue.has(id))) continue;   // wait until its diagrams are settled
    const key = frameKey(recs.map(r => r.flow));
    if (frameMem.has(key) || Date.now() - (frameFailed.get(key) || 0) < 30 * 60 * 1000) continue;
    working = `qovluq ${n.no} ${n.name}`;
    try {
      const fr = await writeFrame({ title: `${n.name} prosesi` }, recs.map(r => r.flow), { ask });
      if (fr?.purpose && fr?.responsibility) { storeFrame(key, fr); log(`qovluq ${n.no} ${n.name}: 1-3-cü maddələr hazırdır`); }
      else { frameFailed.set(key, Date.now()); log(`qovluq ${n.no} ${n.name}: 1-3-cü maddələr tam yazılmadı`); }
    } catch (e) {
      frameFailed.set(key, Date.now());
      throw e;
    }
    return true;
  }
  return false;
}

async function tick() {
  if (!PREWRITE || working) return;
  const now = Date.now();
  if (now < state.backoffUntil || now - lastCallAt < GAP_MS) return;
  if (state.day !== today()) { state.day = today(); state.calls = 0; }
  if (state.calls >= DAILY) return;
  const due = [...queue.entries()].filter(([, t]) => t <= now).sort((a, b) => a[1] - b[1]);
  if (!due.length) {
    // all diagrams written: prepare the folders' articles 1-3
    working = 'frame';
    try { await nextFrame(brainAsk); }
    catch (e) {
      const msg = String(e?.message || e);
      if (/quota|rate|429|exhaust|limit/i.test(msg) || e?.status === 429) { state.backoffUntil = Date.now() + 15 * 60 * 1000; saveState(); log(`AI limiti: 15 dəqiqə fasilə (${msg.slice(0, 120)})`); }
      else log(`1-3-cü maddələr yazılmadı: ${msg.slice(0, 160)}`);
    } finally { working = null; }
    return;
  }
  const [key] = due[0];
  const rec = index.get(key);
  if (!rec || rec.removed || rec.section?.hash === rec.hash) { queue.delete(key); return; }
  working = key;
  const hash = rec.hash;
  try {
    const sec = await writeFlowSection(rec.flow, { ask: brainAsk, docTitle: rec.folder?.path || rec.title, group: groupMapFor(rec) });
    const cur = index.get(key);
    if (cur && cur.hash === hash) {   // still the same version: keep it
      cur.section = { hash, title: sec.title, clauses: sec.clauses, steps: sec.steps || [], at: Date.now(), model: sec.model || null };
      if (sec.notes?.length) cur.notes = sec.notes;
      await saveRecord(cur);
      queue.delete(key);
      log(`#${key} Word izahı və qeydlər hazırdır (${sec.count} cümlə)`);
    }
  } catch (e) {
    const msg = String(e?.message || e);
    if (/quota|rate|429|exhaust|limit/i.test(msg) || e?.status === 429) {
      state.backoffUntil = Date.now() + 15 * 60 * 1000; saveState();
      log(`AI limiti: 15 dəqiqə fasilə (${msg.slice(0, 120)})`);
    } else {
      queue.set(key, Date.now() + 10 * 60 * 1000);
      log(`#${key} yazılmadı, 10 dəqiqədən sonra yenə: ${msg.slice(0, 160)}`);
    }
  } finally {
    working = null;
  }
}

/* ------------------------------------------------------------------ */
/* watching                                                            */
/* ------------------------------------------------------------------ */
const pendingIds = new Set();
let pendingStructure = false;
let flushTimer = null;
const itemRe = () => new RegExp(`^${dataDir()}/diagrams/items/diagram-(.+)\\.json$`);

function schedule() {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, 1500);
  flushTimer.unref?.();
}
let flushing = Promise.resolve();
function flush() {
  flushing = flushing.catch(() => {}).then(async () => {
    const ids = [...pendingIds]; pendingIds.clear();
    const structure = pendingStructure; pendingStructure = false;
    if (structure) await learnStructure().catch(e => log(`quruluş oxunmadı: ${e.message}`));
    for (const id of ids) await learnDiagram(id).catch(e => log(`#${id} oxunmadı: ${e.message}`));
  });
  return flushing;
}

function onStoreWrite(p) {
  const m = String(p).match(itemRe());
  if (m) { pendingIds.add(m[1]); schedule(); return; }
  if (p === homePath('diagrams') || p === homeArchivePath('diagrams')) { pendingStructure = true; schedule(); }
}

async function poll() {
  const since = new Date(state.lastPoll || 0);
  const nowAt = Date.now();
  try {
    const changed = await listChangedSince(`${dataDir()}/diagrams/`, since);
    for (const p of changed) onStoreWrite(p);
    state.lastPoll = nowAt - 5000; saveState();
  } catch { /* storage hiccup: next time */ }
}

/** Start once on the own server (app.js). */
export async function startBrain() {
  if (started || isVercel) return;
  try {
    await fs.mkdir(path.join(ROOT, 'diagrams'), { recursive: true });
    await fs.mkdir(path.join(ROOT, 'notes'), { recursive: true });
  } catch (e) { console.warn('[ai-brain] folder not available:', e.message); return; }
  started = true;
  await writeT(F.readme(), README).catch(() => {});
  state = { ...state, ...(await readJ(F.state(), {})) };
  notes = await readJ(F.notesJson(), []);
  await loadFrames();
  for (const f of await fs.readdir(path.join(ROOT, 'diagrams')).catch(() => [])) {
    if (!f.endsWith('.json')) continue;
    const rec = await readJ(path.join(ROOT, 'diagrams', f), null);
    if (rec?.id != null) {
      index.set(String(rec.id), rec);
      if (PREWRITE && !rec.removed && rec.section?.hash !== rec.hash) queue.set(String(rec.id), Date.now());
    }
  }
  onWrite(onStoreWrite);
  log(`başladı: ${index.size} diaqram yaddaşda, qovluq ${ROOT}`);
  // full check shortly after start: every diagram, the folder map
  setTimeout(async () => {
    try {
      await learnStructure();
      const home = homeWithoutHidden((await getFile(homePath('diagrams')).catch(() => null))?.content || {});
      for (const p of home.processes || []) await learnDiagram(p.id, index.has(String(p.id)) ? 'başlanğıc yoxlaması' : 'ilk oxunuş');
      state.lastPoll = Date.now(); saveState();
      log(`ilk yoxlama bitdi: ${index.size} diaqram`);
    } catch (e) { log(`ilk yoxlama alınmadı: ${e.message}`); }
  }, 8000).unref?.();
  setInterval(poll, 45 * 1000).unref?.();
  setInterval(() => { tick().catch(() => {}); }, 5 * 1000).unref?.();
  console.log(`[ai-brain] ${ROOT} (öncədən yazma: ${PREWRITE ? 'açıq' : 'bağlı'})`);
}

/** Learn everything again now (the "İndi öyrən" button). */
export async function rescan() {
  if (!started) return null;
  await learnStructure();
  const home = homeWithoutHidden((await getFile(homePath('diagrams')).catch(() => null))?.content || {});
  for (const p of home.processes || []) await learnDiagram(p.id, 'əl ilə');
  return status();
}

async function dirSize(dir) {
  let total = 0;
  for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) total += await dirSize(f);
    else total += (await fs.stat(f).catch(() => ({ size: 0 }))).size;
  }
  return total;
}

export async function status() {
  if (!started) return { enabled: false };
  if (Date.now() - sizeCache.at > 60 * 1000) sizeCache = { at: Date.now(), bytes: await dirSize(ROOT) };
  const live = [...index.values()].filter(r => !r.removed);
  return {
    enabled: true,
    dir: ROOT,
    prewrite: PREWRITE,
    diagrams: live.length,
    ready: live.filter(r => r.section?.hash === r.hash).length,
    queue: queue.size,
    working: working && working !== 'frame' ? (index.get(working)?.title || working) : null,
    notes: notes.length + live.reduce((s, r) => s + (r.notes?.length || 0), 0),
    folders: folders.tree.length,
    framesReady: (() => { try { return folderDocs().filter(({ ids }) => { const r = ids.map(id => index.get(id)); return !r.some(x => !x?.flow) && frameMem.has(frameKey(r.map(x => x.flow))); }).length; } catch { return 0; } })(),
    framesTotal: (() => { try { return folderDocs().length; } catch { return 0; } })(),
    bytes: sizeCache.bytes,
    callsToday: state.day === today() ? state.calls : 0,
    dailyLimit: DAILY,
    pausedUntil: state.backoffUntil > Date.now() ? state.backoffUntil : null,
    last: lastActivity
  };
}
