// quickWords.js: the developer's own words for Gemini's quick commands (1.9.25).
//
// The built-in word lists live in the browser (frontend/src/components/ai/quick/quickWords.js). Here only
// what the developer adds on the developer page ("Sürətli əmrlər") is kept, in data/system/quick-words.json
// (with the panel's other data, so it stays on updates):
//   { sections: { pdfs: ["qanunlar"] }, open: ["aç görüm"], verbs: { delete: ["yığışdır"] }, nouns: { group: ["şöbə"] },
//     aliases: { "hr": "insan resursları" }, phrases: [ { say: "qanunlar", run: "normativ sənədləri aç" } ] }
import { getFile, putFile } from './store.js';
import { dataDir } from './paths.js';

const file = () => `${dataDir()}/system/quick-words.json`;
let cache = null, cacheAt = 0;

const str = v => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
const words = a => (Array.isArray(a) ? [...new Set(a.map(str).filter(Boolean))].slice(0, 500) : []);
const groupOf = o => {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
  const out = {};
  for (const [k, v] of Object.entries(o).slice(0, 80)) { if (/^[A-Za-z][\w]{0,30}$/.test(k)) { const w = words(v); if (w.length) out[k] = w; } }
  return out;
};
/** only lists of short texts are kept: nothing here is ever run as code */
export function cleanWords(x = {}) {
  const out = {};
  for (const k of ['open', 'report', 'filler', 'helpers', 'write', 'send', 'clear']) { const w = words(x[k]); if (w.length) out[k] = w; }
  for (const k of ['sections', 'panel', 'verbs', 'nouns', 'formats', 'marks', 'order', 'ui']) { const g = groupOf(x[k]); if (Object.keys(g).length) out[k] = g; }
  if (x.statuses && typeof x.statuses === 'object') {
    const st = {};
    for (const set of ['process', 'doc', 'jobs']) { const g = groupOf(x.statuses[set]); if (Object.keys(g).length) st[set] = g; }
    if (Object.keys(st).length) out.statuses = st;
  }
  if (x.aliases && typeof x.aliases === 'object') {
    const al = {};
    for (const [k, v] of Object.entries(x.aliases).slice(0, 500)) { const kk = str(k), vv = str(v); if (kk && vv) al[kk] = vv; }
    if (Object.keys(al).length) out.aliases = al;
  }
  if (Array.isArray(x.phrases)) {
    const ph = x.phrases.map(p => ({ say: str(p?.say), run: str(p?.run) })).filter(p => p.say && p.run).slice(0, 1000);
    if (ph.length) out.phrases = ph;
  }
  return out;
}
export async function readQuickWords() {
  if (cache && Date.now() - cacheAt < 15000) return cache;
  let saved = {};
  try { const f = await getFile(file()); saved = (f && f.content) || {}; } catch { /* none yet */ }
  cache = cleanWords(saved); cacheAt = Date.now();
  return cache;
}
export async function saveQuickWords(x) {
  const next = cleanWords(x || {});
  await putFile(file(), next);
  cache = next; cacheAt = Date.now();
  return next;
}
