// aiFeatures.js: the developer's on/off switches for Gemini's features (1.9.20).
//
// Stored in data/system/ai-features.json (with the panel's other data, so it is kept on updates).
// Two switches per feature:
//   on    "İşləyir": off = hidden for admins AND refused by the server (routes/ai.js)
//   show  "Görünür": off = admins do not see its button, but it keeps working in the background
//         (Canlı / Dərin then always on, the model stays Avtomatik, Hey Gemini still listens …)
// The switches apply to everyone, the developer too (1.9.22); the developer page stays open to switch back.

import { getFile, putFile } from './store.js';
import { dataDir } from './paths.js';

export const FEATURES = [
  'gemini',                                   // all of Gemini
  'attach', 'snapshot', 'live', 'deep', 'model',        // input box
  'voice', 'wake', 'speak',                              // voice
  'actions', 'word', 'readAll', 'quick', 'voiceQuick',   // what Gemini may do (quick = 1.9.24; voiceQuick = voice does only quick commands, 1.9.25)
  'history', 'learn', 'usage',                           // the panel's sections
  // 1.9.21: per section, what Gemini may read (…Read) and change (…Write)
  'diagramsRead', 'pdfsRead', 'pdfsWrite', 'templatesRead', 'templatesWrite',
  'jobsRead', 'jobsWrite', 'hesabatRead', 'hesabatWrite', 'commentsRead'
];
const DEFAULTS = Object.fromEntries(FEATURES.map(k => [k, true]));
const file = () => `${dataDir()}/system/ai-features.json`;

// features that have no button of their own: only "İşləyir"
export const NO_BUTTON = ['actions', 'word', 'readAll', 'quick', 'voiceQuick'];

let cache = null, cacheAt = 0;

/** { gemini: true, …, show: { gemini: true, … } } */
export async function readFeatures() {
  if (cache && Date.now() - cacheAt < 15000) return cache;
  let saved = {};
  try { const f = await getFile(file()); saved = (f && f.content) || {}; } catch { /* defaults */ }
  const next = { ...DEFAULTS, show: { ...DEFAULTS } };
  for (const k of FEATURES) {
    if (typeof saved[k] === 'boolean') next[k] = saved[k];
    if (typeof saved.show?.[k] === 'boolean') next.show[k] = saved.show[k];
  }
  // 1.9.20 had one "read everything" switch: switched off, it still closes the sections it covered
  if (saved.readAll === false) for (const k of ['pdfsRead', 'templatesRead', 'jobsRead', 'hesabatRead', 'commentsRead']) if (typeof saved[k] !== 'boolean') next[k] = false;
  // nothing is changed in a section Gemini may not read
  if (!next.diagramsRead) next.actions = false;
  for (const k of ['pdfs', 'templates', 'jobs', 'hesabat']) if (!next[`${k}Read`]) next[`${k}Write`] = false;
  cache = next; cacheAt = Date.now();
  return cache;
}

export async function saveFeatures(patch = {}) {
  const cur = await readFeatures();
  const next = { ...cur, show: { ...cur.show } };
  for (const k of FEATURES) {
    if (typeof patch[k] === 'boolean') next[k] = patch[k];
    if (typeof patch.show?.[k] === 'boolean') next.show[k] = patch.show[k];
  }
  await putFile(file(), next);
  cache = next; cacheAt = Date.now();
  return next;
}

/** what this user gets: the saved switches. Since 1.9.22 they apply to the developer too (switching
 *  "Hey Gemini" off must free the developer's microphone as well); the developer page always stays
 *  open, so anything can be switched back on there. */
export async function featuresFor(user) {
  const f = await readFeatures();
  return { ...f, show: { ...f.show }, ...(user?.dev ? { dev: true } : {}) };
}

/* ---------- which actions each switch covers (1.9.21) ---------- */
// opening / showing / exporting / reading: never blocked by a "changes" switch
const NEUTRAL = new Set(['read_diagram', 'read_data', 'create_word_doc', 'open_diagram', 'open_archive', 'open_sheets', 'open_page',
  'present', 'export_diagram', 'export_excel', 'export_folder', 'filter', 'logout', 'save']);
export const HESABAT_WRITE = new Set(['create_row', 'update_row', 'update_rows', 'delete_rows', 'archive_rows', 'restore_rows',
  'link_row', 'unlink_rows', 'unlink_all', 'delete_archived_rows']);
export const FILE_ACTIONS = new Set(['file_add', 'file_move', 'file_rename', 'file_status', 'file_archive']);
const SECTION_NAME = { pdfs: 'Normativ Sənədlər', templates: 'Şablonlar', jobs: 'Vəzifə Təlimatları' };

/** may Gemini read this part? kind: diagrams | pdfs | templates | jobs | hesabat | comments */
export const canRead = (f, kind) => !f || (f[`${kind}Read`] !== false && !(f.readAll === false && kind !== 'diagrams' && f[`${kind}Read`] === undefined));

/** the actions this user's switches allow; the rest are dropped (with the reason, for the answer) */
export function allowedActions(actions, f) {
  const kept = [], dropped = [];
  for (const a of actions || []) {
    const t = a?.type;
    let ok = true;
    if (t === 'create_word_doc') ok = f.word !== false;
    else if (t === 'read_data') ok = true;                       // read_data is checked per section when it runs
    else if (t === 'read_diagram') ok = f.diagramsRead !== false;
    else if (NEUTRAL.has(t)) ok = true;
    else if (FILE_ACTIONS.has(t)) ok = SECTION_NAME[a.section] ? f[`${a.section}Write`] !== false : false;
    else if (HESABAT_WRITE.has(t)) ok = f.hesabatWrite !== false;
    else ok = f.actions !== false;                               // everything that changes İş Axışları
    (ok ? kept : dropped).push(a);
  }
  return { kept, dropped };
}

/** a short note for Gemini's instructions about what the admin cannot use */
export function offNote(f) {
  const off = [];
  if (f.diagramsRead === false) off.push('İş Axışlarını oxumaq və dəyişmək');
  else if (!f.actions) off.push('İş Axışlarında diaqram yaratmaq, dəyişmək, silmək, köçürmək');
  if (!f.word) off.push('Word sənədi yazmaq (create_word_doc)');
  for (const [k, name] of Object.entries(SECTION_NAME)) {
    if (f[`${k}Read`] === false) off.push(`${name} bölməsini oxumaq və dəyişmək`);
    else if (f[`${k}Write`] === false) off.push(`${name} bölməsində fayl əlavə etmək, köçürmək, ad / status dəyişmək, arxivləmək`);
  }
  if (f.hesabatRead === false) off.push('hesabat cədvəllərini oxumaq və dəyişmək');
  else if (f.hesabatWrite === false) off.push('hesabat cədvəllərində sətir əlavə etmək, dəyişmək, silmək');
  if (f.commentsRead === false) off.push('şərhləri oxumaq');
  return off.length ? `=== SÖNDÜRÜLMÜŞ FUNKSİYALAR (developer söndürüb) ===\nBunları ETMƏ, istənərsə developerin söndürdüyünü və icazə olmadığını qısa de: ${off.join('; ')}.` : '';
}
