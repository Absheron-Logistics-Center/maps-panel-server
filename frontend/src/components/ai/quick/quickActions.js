// quickActions.js: commands that change things, understood in the browser without Gemini (1.9.25).
//
// "Anbar adlı qrup yarat", "3 nömrəli qrupun içində Gömrük qrupu yarat", "3-cü qrupun adını Logistika et",
// "3-ü 4-dən sonra qoy", "3-ü yuxarı qaldır", "4.1-i 3-cü qrupa at", "4.2-ni sil", "3.1-i təsdiqlənmiş et",
// "hüquq dep aç", "3 qrupunu pdf yüklə", "gömrük axtar", "3-cü addımı sil", "1-dən 2-yə ox çək",
// "Sürücü panelini əlavə et", "excelə çıxar" … in loose grammar, with typos, endings, Latin letters, English.
//
// The sentence becomes the SAME steps Gemini would send (aiSchema.js), with the numbers and names on screen,
// and they run through the panel's normal path: at once (create, rename, move, open, status, search, download)
// or with the confirm card (delete, archive, merge, log out). What is missing is asked ("Adı nə olsun?",
// "Hansı? 4.1 … · 5.1 …"), and the next answer completes it.
// The words are in quickWords.js (ACT); the developer adds more on the developer page.

import { ACT, LABEL } from './quickWords.js';
import { plain, fold, clean, split, wordIs, dist, isFiller, bestName, quickExtras, openWords } from './quickCommands.js';

/* ---------- words ---------- */
const AZ_END = /^(lar|ler)?(i|u|a|e|ni|nu|ya|ye|na|ne|da|de|ta|te|dan|den|tan|ten|in|un|nin|nun|si|su|ini|unu|ina|una|ine|une|inda|unda|inde|unde|indan|undan|inin|unun|im|um|imi|umu|ya|ye)?$/;
function isW(w, stem, how = 'word') {
  if (!w || !stem) return false;
  if (w === stem) return true;
  if (/\d/.test(w) || /\d/.test(stem)) return false;
  if (stem.length <= 3 || how === 'strict') return w.startsWith(stem) && AZ_END.test(w.slice(stem.length));
  // verbs: a slip, and a verb ending of up to 4 letters ("köçürün", "yaratsın"); "daşımalar" is not "daşı"
  // verbs under 7 letters take no slips ("addımı" is not "adını", "açıver" is not "archive"); longer ones may have one
  if (how === 'verb' && stem.length < 7) return w.startsWith(stem) && w.length - stem.length <= 4;
  // longer verbs: one slip at most, never in the first letter, and a verb ending ("yerləşdirin" is not "birləşdir",
  // "şöbəsini" is not "соедини")
  if (how === 'verb') {
    if (w[0] !== stem[0]) return false;
    for (const cut of [stem.length, stem.length - 1, stem.length + 1]) if (cut <= w.length && w.length - cut <= 4 && dist(w.slice(0, cut), stem) <= 1) return true;
    return false;
  }
  return wordIs(w, stem);
}
// formats exactly ("visit" is not "visio"); statuses like verbs ("dön" is not "done")
const HOW = { verb: 'verb', mark: 'strict', order: 'strict', helper: 'strict', close: 'verb', format: 'strict' };
let cache = { key: null };
function lists() {
  const ex = quickExtras();
  if (cache.key === ex) return cache;
  const more = path => { const v = path.split('.').reduce((o, k) => (o && o[k]) || null, ex); return Array.isArray(v) ? v : []; };
  const prep = (arr, path) => [...new Set([...arr, ...more(path)].map(clean))].filter(Boolean).map(split);
  const obj = (o, base) => Object.fromEntries(Object.entries(o).map(([k, arr]) => [k, prep(arr, `${base}.${k}`)]));
  const numWords = [];
  for (const [n, arr] of Object.entries(ACT.numbers)) for (const x of arr) numWords.push({ n: Number(n), ph: split(clean(x)), ord: /(inci|ıncı|üncü|uncu|first|second|third|th)$/.test(x) });
  cache = {
    key: ex,
    verbs: obj(ACT.verbs, 'verbs'),
    nouns: obj(ACT.nouns, 'nouns'),
    formats: obj(ACT.formats, 'formats'),
    marks: obj(ACT.marks, 'marks'),
    statuses: Object.fromEntries(Object.entries(ACT.statuses).map(([set, o]) => [set, obj(o, `statuses.${set}`)])),
    helpers: prep(ACT.helpers, 'helpers'),
    numWords,
    numEnds: new Set(ACT.numberEnds.map(clean)),
    order: obj(ORDER, 'order'),
    close: prep(['bağla', 'yığ', 'gizlət', 'close', 'collapse', 'fold'], 'verbs.close')
  };
  return cache;
}
// places in a list: "4-dən sonra", "yuxarı", "başa" …
export const ORDER = {
  after: ['sonra', 'sonrasına', 'arxasına', 'ardınca', 'after', 'below', 'после'],
  before: ['əvvəl', 'əvvələ', 'qabaq', 'qabağa', 'öncə', 'before', 'above', 'перед'],
  up: ['yuxarı', 'yuxarıya', 'üstə', 'yuxarı qaldır', 'qaldır', 'up', 'move up', 'вверх', 'yuxari'],
  down: ['aşağı', 'aşağıya', 'altına sal', 'aşağı sal', 'sal', 'down', 'move down', 'вниз', 'asagi'],
  first: ['başa', 'başına', 'birinci yerə', 'ən başa', 'ən yuxarı', 'əvvəlinə', 'first', 'to the top', 'в начало'],
  last: ['sona', 'axıra', 'ən sona', 'ən aşağı', 'sonuna', 'last', 'to the bottom', 'в конец']
};

/* ---------- tokens ---------- */
function tokenize(text) {
  const out = [];
  const src = String(text || '').replace(/[“”«»„]/g, '"');
  const re = /"([^"]+)"|(\S+)/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[1] != null) { out.push({ w: '"', orig: m[1].trim(), quoted: true, roles: [] }); continue; }
    const raw = m[2].replace(/(\d)[.,](?=\d)/g, '$1PT');
    for (const part of raw.split(/[-–'’]/)) {
      const orig = part.replace(/PT/g, '.').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      for (const w0 of split(plain(part))) {
        const nm = w0.match(/^(\d+(?:pt\d+)*)([a-z]*)$/);
        if (nm) {
          out.push({ w: nm[1].replace(/pt/g, '.'), orig: nm[1].replace(/pt/g, '.'), num: nm[1].replace(/pt/g, '.'), roles: [] });
          if (nm[2]) out.push({ w: fold(nm[2]), orig: nm[2], roles: [], end: true });
        } else out.push({ w: fold(w0), orig, roles: [] });
      }
    }
  }
  return out;
}
function caseOf(rest) {
  if (!rest) return 'nom';
  if (/(daki|deki|taki|teki)$/.test(rest)) return 'loc';         // "qovluqdakı" = in the folder
  if (/(dan|den|tan|ten)$/.test(rest)) return 'abl';
  if (/(da|de|ta|te)$/.test(rest)) return 'loc';
  if (/(nin|nun|in|un)$/.test(rest)) return 'gen';
  if (/(ya|ye|na|ne|a|e)$/.test(rest)) return 'dat';
  if (/(ni|nu|si|su|i|u)$/.test(rest)) return 'acc';
  return 'nom';
}
function phraseAt(toks, i, ph, how = 'word') {
  if (i + ph.length > toks.length) return false;
  for (let k = 0; k < ph.length; k++) { const t = toks[i + k]; if (t.quoted || t.num || !isW(t.w, ph[k], how)) return false; }
  return true;
}
// words that look like a number word with an ending but are not: "üçün" (for), "birlikdə" (together)
const NOT_NUMBER = new Set(['ucun', 'birlikde', 'birge', 'birden', 'onun', 'ona', 'onu', 'onlar', 'ondan', 'onda', 'beslik']);
function annotate(toks, L) {
  // number words next to a noun / "nömrəli" / "nöqtə" ("üçüncü qrup", "dörd nöqtə iki")
  const nounish = t => t && !t.num && ['group', 'diagram', 'file', 'node', 'lane'].some(k => L.nouns[k].some(ph => ph.length === 1 && isW(t.w, ph[0])));
  const markish = (t, key) => t && !t.num && L.marks[key].some(ph => ph.length === 1 && isW(t.w, ph[0]));
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.num || t.quoted || NOT_NUMBER.has(t.w)) continue;
    for (const nw of L.numWords) {
      if (!phraseAt(toks, i, nw.ph, 'strict')) continue;
      const next = toks[i + nw.ph.length];
      if (nw.ord || nounish(next) || markish(next, 'number') || markish(next, 'point') || markish(toks[i - 1], 'point')) {
        t.num = String(nw.n); t.w = t.num; t.orig = t.num;
        for (let k = 1; k < nw.ph.length; k++) toks[i + k].skip = true;
        const rest = t.w; void rest;
        break;
      }
    }
  }
  let list = toks.filter(t => !t.skip);
  // "4 nöqtə 2" -> 4.2
  for (let i = 0; i + 2 < list.length; i++) {
    if (list[i].num && markish(list[i + 1], 'point') && list[i + 2].num) {
      list[i].num = `${list[i].num}.${list[i + 2].num}`; list[i].w = list[i].orig = list[i].num;
      list[i + 1].skip = list[i + 2].skip = true; i += 2;
    }
  }
  list = list.filter(t => !t.skip);
  // "3-cü", "4.2-ni": the ending tells the case
  for (let i = 1; i < list.length; i++) {
    const t = list[i];
    if (list[i - 1].num && !t.num && (t.end || L.numEnds.has(t.w))) { list[i - 1].case = caseOf(t.w); t.consumed = true; }
  }
  // roles: longest phrases first
  const cats = [];
  for (const [k, phs] of Object.entries(L.verbs)) cats.push(['verb', k, phs]);
  for (const [k, phs] of Object.entries(L.nouns)) cats.push(['noun', k, phs]);
  for (const [k, phs] of Object.entries(L.formats)) cats.push(['format', k, phs]);
  for (const [k, phs] of Object.entries(L.marks)) cats.push(['mark', k, phs]);
  for (const [k, phs] of Object.entries(L.order)) cats.push(['order', k, phs]);
  cats.push(['helper', 'helper', L.helpers]);
  cats.push(['close', 'close', L.close]);
  for (const [set, o] of Object.entries(L.statuses)) for (const [k, phs] of Object.entries(o)) cats.push([`status:${set}`, k, phs]);
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (t.num || t.quoted || t.consumed) continue;
    for (const [cat, key, phs] of cats) {
      for (const ph of phs) {
        // "arxiv" only as itself ("açıver" is not "arxiv")
        if (!phraseAt(list, i, ph, cat === 'noun' && key === 'archiveView' ? 'strict' : cat.startsWith('status:') ? 'verb' : HOW[cat] || 'word')) continue;
        for (let k = 0; k < ph.length; k++) {
          const tk = list[i + k];
          const stem = ph[k];
          const rest = tk.w.length > stem.length ? tk.w.slice(stem.length) : '';
          tk.roles.push({ cat, key, start: i, len: ph.length, case: caseOf(rest) });
        }
      }
    }
  }
  return list;
}
const role = (t, cat, key) => t?.roles.find(r => r.cat === cat && (key == null || r.key === key));
const anyRole = (toks, cat, key) => toks.findIndex(t => role(t, cat, key));
const statusSet = view => (view === 'list' ? 'process' : view);
// the status said: the longest phrase wins ("mövcud deyil" over "mövcud")
const longestStatus = (toks, set) => toks.flatMap(t => t.roles.filter(r => r.cat === `status:${set}`)).sort((a, b) => b.len - a.len)[0] || null;

/* ---------- what the sentence points at ---------- */
const STRUCT = new Set(['verb', 'mark', 'helper', 'format', 'order', 'close']);
const structural = t => t.num || t.consumed || t.roles.some(r => STRUCT.has(r.cat) || r.cat.startsWith('status:'));
const OBJ_ALL = ['group', 'diagram', 'file', 'node', 'lane'];
let OBJ = OBJ_ALL;                 // on a list only folders / diagrams / files are things ("əlaqələr" in a folder name is not an arrow)
// a word that is also a verb is the verb ("açın" is not "axın")
const objNoun = t => !t.num && !t.roles.some(r => r.cat === 'verb') && t.roles.find(r => r.cat === 'noun' && OBJ.includes(r.key));
function numberRefs(toks, L) {
  const refs = [];
  toks.forEach((t, i) => {
    if (!t.num) return;
    const ref = { no: t.num, i, idxs: [i], case: t.case || 'nom', kind: null };
    let j = i + 1;
    while (toks[j] && (toks[j].consumed || role(toks[j], 'mark', 'number'))) { ref.idxs.push(j); j++; }
    const n = toks[j] && objNoun(toks[j]);
    if (n) { ref.kind = n.key; ref.case = n.case; ref.idxs.push(j); j++; }
    else if (toks[i - 1] && objNoun(toks[i - 1]) && !toks[i - 1].used) { ref.kind = objNoun(toks[i - 1]).key; ref.idxs.push(i - 1); toks[i - 1].used = true; }
    // "2-nin içinə": the place word after a number names that number; English "into 2" names the number after it
    if (toks[j] && role(toks[j], 'mark', 'inside') && !/^(into|in|inside|within|under)$/.test(toks[j].w)) { ref.inside = true; ref.idxs.push(j); }
    if (toks[j] && role(toks[j], 'order', 'after')) ref.after = true;
    if (toks[j] && role(toks[j], 'order', 'before')) ref.before = true;
    // "into 5", "in folder 2" (not "2-nin içinə 3-ü")
    const pm = i > 0 && role(toks[i - 1], 'mark', 'inside') ? i - 1 : (i > 1 && objNoun(toks[i - 1]) && role(toks[i - 2], 'mark', 'inside') ? i - 2 : -1);
    if (pm >= 0 && !toks[pm].used) { ref.inside = true; ref.idxs.push(pm); }
    ref.idxs.forEach(x => { toks[x].used = true; });
    refs.push(ref);
  });
  return refs;
}
// the words of a name right before token k (stops at numbers, verbs, marks, other nouns)
function nameBefore(toks, k, stopNouns = true) {
  if (toks[k - 1]?.quoted) return [k - 1];
  const got = [];
  for (let j = k - 1; j >= 0; j--) {
    const t = toks[j];
    if (t.inName) { got.unshift(j); continue; }
    // "və" / "and" inside a name ("Təmir və bərpa", said as "Təmir və qovluğu")
    if (t.roles.length && t.roles.every(r => r.cat === 'mark' && r.key === 'to') && !t.used) { got.unshift(j); continue; }
    if (t.used || structural(t) || t.quoted || (stopNouns && objNoun(t))) break;
    got.unshift(j);
  }
  while (got.length && isFiller(toks[got[0]].w)) got.shift();
  return got;
}
function nameAfter(toks, k, stopNouns = true) {
  const got = [];
  for (let j = k + 1; j < toks.length; j++) {
    const t = toks[j];
    if (t.used || structural(t) || t.quoted || (stopNouns && objNoun(t))) break;
    got.push(j);
  }
  while (got.length && isFiller(toks[got[got.length - 1]].w)) got.pop();
  return got;
}
const origOf = (toks, idxs) => {
  const out = [];
  idxs.forEach(i => { const o = toks[i].orig; if (o && out[out.length - 1] !== o) out.push(o); });
  return out.join(' ').trim();
};
const wordsOf = (toks, idxs) => idxs.flatMap(i => (toks[i].quoted ? split(clean(toks[i].orig)) : [toks[i].w])).filter(w => !isFiller(w));
const quotedOf = toks => toks.find(t => t.quoted)?.orig || '';

/* ---------- the model of a list page: folders + items with their screen numbers ---------- */
function listModel(ctx) {
  return {
    kind: 'list', itemKind: 'diagram',
    containers: (ctx.groups || []).map(g => ({ id: g.id, no: String(g.no), name: g.name, parentId: g.parentId ?? null })),
    items: (ctx.processes || []).filter(p => p.no).map(p => ({ id: p.id, no: String(p.no), title: p.title, groupId: p.groupId }))
  };
}
/** /api/pdfs|templates|jobs answer -> the same numbers the page shows (PdfList.jsx groupNumber / itemNo) */
export function sectionModel(sec, data) {
  const groups = data?.groups || [];
  const pid = g => (g.parentId == null || g.parentId === '' ? null : Number(g.parentId));
  const kids = p => groups.filter(g => pid(g) === p);
  const noOf = g => { const parts = []; let cur = g; const seen = new Set(); while (cur && !seen.has(cur.id)) { seen.add(cur.id); const p = pid(cur); parts.unshift(kids(p).findIndex(s => s.id === cur.id) + 1); cur = p != null ? groups.find(x => Number(x.id) === p) : null; } return parts.join('.'); };
  const containers = groups.map(g => ({ id: g.id, no: noOf(g), name: g.name, parentId: pid(g) }));
  const items = [];
  for (const c of containers) {
    (data?.pdfs || []).filter(p => Number(p.groupId) === Number(c.id) && p.status !== 'cancelled')
      .forEach((p, i) => items.push({ id: p.id, no: `${c.no}.${i + 1}`, title: p.title, groupId: p.groupId }));
  }
  return { kind: 'section', sec, itemKind: 'file', containers, items };
}
const nameOf = x => x.name || x.title || '';
const show = x => `${x.no} ${nameOf(x)}`;

/* ---------- the answer ---------- */
const now = (actions, reply) => ({ actions, reply, confirm: false });
const ask = (reply, kind, extra = {}) => ({ reply, ask: { kind, ...extra } });
const confirmIt = (actions, reply) => ({ actions, reply: `${reply} Təsdiq edirsiniz? ("bəli" / "xeyr")`, confirm: true });
const info = reply => ({ reply });

/**
 * text -> null (not a command here: Gemini or another quick layer) or
 *   { actions, reply, confirm } | { reply, ask: { kind, before, after } } | { reply }
 * env: { ctx: the page's AI context, section: 'pdfs'|'templates'|'jobs'|null, sectionData, isAdmin, attachments }
 */
export function matchAction(text, env = {}) {
  const L = lists();
  const toks = annotate(tokenize(text), L);
  if (!toks.length || toks.length > 22) return null;
  // the section pages give the panel no context of their own ('other'): their folders come from env.sectionData
  const view = ['list', 'diagram', 'hesabat'].includes(env.ctx?.view) ? env.ctx.view : (env.section ? 'section' : null);
  const has = (cat, key) => anyRole(toks, cat, key) >= 0;
  const view0 = ['list', 'diagram', 'hesabat'].includes(env.ctx?.view) ? env.ctx.view : null;
  const V = new Set(toks.flatMap(t => t.roles.filter(r => r.cat === 'verb').map(r => r.key)));
  // the page words for "open / go" ("keç", "gedək", "зайти") open a folder or diagram too, when no other verb was said
  if ((!V.size || [...V].every(k => k === 'restore')) && toks.some(t => !t.num && !t.quoted && openWords().some(w => w.length > 1 && (t.w === w || (w.length > 3 && wordIs(t.w, w)))))) V.add('open');
  if (!V.size && !toks.some(t => t.roles.some(r => r.cat.startsWith('status:') || r.cat === 'order')) && !has('noun', 'text') && !(view0 === 'hesabat' && toks.some(t => /^(statusuz|temizle)/.test(t.w)))) return null;

  // 2.2.26: a question ("... dublikat varmı? Arxivdə olanları nəzərə alma") or a "don't" never runs a
  // change: Gemini answers it. ("Arxivdə" read as "arxivə" made it offer to archive a diagram.)
  if ((V.has('create') || V.has('delete') || V.has('rename') || V.has('move') || V.has('archive') || V.has('merge')) &&
      (QUESTION.test(` ${clean(text)} `) || DONT.test(` ${clean(text)} `))) return null;

  // log out (anywhere a page runs actions)
  if (V.has('logout') && toks.every(t => role(t, 'verb', 'logout') || isFiller(t.w) || role(t, 'helper'))) {
    if (!['list', 'diagram', 'hesabat'].includes(view)) return null;
    return confirmIt([{ type: 'logout' }], 'Hesabdan çıxılsın?');
  }
  if (!env.isAdmin && (V.has('create') || V.has('delete') || V.has('rename') || V.has('move') || V.has('archive') || V.has('merge'))) {
    if (['list', 'diagram', 'hesabat', 'section'].includes(view)) return info('Bu əməliyyat üçün icazəniz yoxdur (yalnız admin).');
  }
  // "pdf" is a file only on the section pages; on İş Axışları it is a download format
  OBJ = view === 'diagram' ? OBJ_ALL : view === 'list' ? ['group', 'diagram'] : ['group', 'file'];
  if (view === 'diagram') return diagramIntent(toks, L, env.ctx, V, has, text);
  if (view === 'hesabat') return hesabatIntent(toks, L, V, has, env.ctx, text);
  if (view === 'list') return collectionIntent(toks, L, listModel(env.ctx), V, has, text, env);
  if (view === 'section' && env.sectionData) return collectionIntent(toks, L, sectionModel(env.section, env.sectionData), V, has, text, env);
  return null;
}

/* ---------- İş Axışları list and the three section pages ---------- */
function collectionIntent(toks, L, M, V, has, text, env) {
  const isList = M.kind === 'list';
  const sec = M.sec;
  let refs = numberRefs(toks, L);
  // "Arxiv 2025 adlı qrup yarat": a number right before "adlı" belongs to the new name
  const namedAt = anyRole(toks, 'mark', 'named');
  if (namedAt > 0 && V.has('create')) {
    const inName = new Set();
    for (let j = namedAt - 1; j >= 0; j--) {
      const t = toks[j];
      if (t.roles.some(r => (r.cat === 'verb' && r.key === 'create') || (r.cat === 'mark' && r.key !== 'named')) || (objNoun(t) && objNoun(t).case !== 'nom')) break;
      if (refs.some(r => r.i === j && (r.inside || ['gen', 'loc', 'dat'].includes(r.case)))) break;
      inName.add(j);
    }
    refs = refs.filter(r => !inName.has(r.i));
    inName.forEach(j => { toks[j].used = false; toks[j].inName = true; delete toks[j].case; });
  }
  // "Arxiv 2025 folderini aç": a big number that is no folder / diagram number on the page is part of a name (a year)
  refs = refs.filter(r => {
    if (!/^\d{3,}$/.test(r.no) || M.containers.some(c => c.no === r.no) || M.items.some(i => i.no === r.no)) return true;
    r.idxs.forEach(j => { toks[j].used = false; });
    toks[r.i].inName = true;
    return false;
  });
  // 1.9.28: diagrams / files are numbered inside their folder: "birinci qovluqdakı 4-cü iş axışı" = 1.4, and
  // "4-cü iş axışını aç" right after "1-ci qovluğu aç" = 1.4 (env.lastGroup)
  {
    const itemKind = r => r.kind === 'diagram' || r.kind === 'file';
    const inner = refs.filter(r => itemKind(r) && !/\./.test(r.no));
    if (inner.length) {
      const holder = refs.find(r => !itemKind(r) && r.kind === 'group' && (['gen', 'loc', 'abl'].includes(r.case) || r.inside))
        || refs.find(r => !itemKind(r) && !r.kind && /\./.test(r.no) === false && refs.indexOf(r) < refs.indexOf(inner[0]) && ['gen', 'loc'].includes(r.case));
      const base = holder ? holder.no : env.lastGroup || null;
      if (base) {
        inner.forEach(r => { r.no = `${base}.${r.no}`; });
        if (holder) refs = refs.filter(r => r !== holder);
      } else {
        // no folder known: ask which ("Hansı qovluqdakı?"), the answer completes the sentence
        return ask(`Hansı qovluqdakı ${inner[0].no}-${inner[0].kind === 'file' ? 'fayl' : 'diaqram'}? Qovluğun nömrəsini deyin.`, 'pick', { before: '', after: `qovluğundakı ${text}` });
      }
    }
  }
  const C = M.containers, I = M.items;
  const itemWord = isList ? 'diaqram' : 'fayl';

  // a number -> folder or item (the noun said decides; else whichever exists)
  const resolve = (r) => {
    const c = C.find(x => x.no === r.no), it = I.find(x => x.no === r.no);
    if (r.kind === 'group') return c ? { c } : { err: `${r.no} nömrəli qovluq yoxdur.` };
    if (r.kind === 'diagram' || r.kind === 'file') return it ? { it } : { err: `${r.no} nömrəli ${itemWord} yoxdur.` };
    if (c && it) return { both: true, c, it };
    if (c) return { c };
    if (it) return { it };
    return { err: `${r.no} nömrəsi tapılmadı.` };
  };
  // a name -> folder / item: "Hüquq departamentini", "anbar qəbulu diaqramını"
  const byName = (idxs, kind, nounAt = -1) => {
    const words = wordsOf(toks, idxs);
    if (!words.length) return null;
    const pool = kind === 'group' ? C : kind ? I : [...C, ...I];
    let hit = bestName(words, pool, nameOf);
    // two fit: the noun said may be part of the name ("Hüquq şöbəsini" → "Hüquq şöbəsi", not "Hüquq departamenti")
    if (hit?.many && nounAt >= 0) { const again = bestName([...words, toks[nounAt].w], hit.many, nameOf); if (again && !again.many) hit = again; }
    if (!hit) return { err: `"${origOf(toks, idxs)}" tapılmadı.` };
    if (hit.many) return { many: hit.many, idxs };
    return C.includes(hit.item) ? { c: hit.item } : { it: hit.item };
  };
  const pickAsk = (many, idxs) => {
    const a = idxs[0], b = idxs[idxs.length - 1] + 1;
    return ask(`Hansı? ${many.map(show).join(' · ')}`, 'pick', { before: origOf(toks, toks.map((_, i) => i).filter(i => i < a)), after: origOf(toks, toks.map((_, i) => i).filter(i => i >= b)) });
  };
  const bothAsk = r => info(`${r.no} həm qovluq, həm ${itemWord}dır: "${r.no} qovluğunu …" və ya "${r.no} ${itemWord}ını …" deyin.`);

  // the targets: number refs first, then names before nouns
  // a status word inside a name before its noun ("Manevra və planlama ofisi qovluğunu aç") is part of the name
  if (!refs.length) {
    const sAt = toks.findIndex(tk => tk.roles.some(r => r.cat.startsWith('status:')));
    const nAt = toks.findIndex((tk, k) => k > sAt && objNoun(tk));
    if (sAt >= 0 && nAt > sAt && toks.slice(sAt, nAt).every(tk => !tk.num && !tk.roles.some(r => r.cat === 'verb' || r.cat === 'helper')))
      toks.slice(sAt, nAt).forEach(tk => { tk.roles = tk.roles.filter(r => !r.cat.startsWith('status:')); });
  }
  const nounRefs = [];
  toks.forEach((t, k) => {
    const n = objNoun(t);
    if (!n || t.used) return;
    const idxs = nameBefore(toks, k);
    nounRefs.push({ k, kind: n.key, case: n.case, idxs, inside: !!(toks[k + 1] && role(toks[k + 1], 'mark', 'inside')) });
  });
  const ord = key => anyRole(toks, 'order', key) >= 0;
  const statusHit = longestStatus(toks, isList ? 'process' : sec === 'jobs' ? 'jobs' : 'doc');
  const named = anyRole(toks, 'mark', 'named');
  const quoted = quotedOf(toks);
  // "X adlı … yarat" / "yarat "X"": making something new wins over words inside the name ("Arxiv 2025")
  const createFirst = V.has('create') && (named >= 0 || !!quoted);

  // the first thing pointed at (number or name), and a destination (dative / locative / "içinə")
  const firstTarget = (exclude = new Set()) => {
    for (const r of refs) { if (exclude.has(r)) continue; return { r }; }
    for (const n of nounRefs) { if (exclude.has(n) || !n.idxs.length) continue; return { n }; }
    return null;
  };
  const resolveT = (t) => {
    if (!t) return null;
    if (t.r) return resolve(t.r);
    return byName(t.n.idxs, t.n.kind === 'group' ? 'group' : (t.n.kind === 'diagram' || t.n.kind === 'file') ? 'item' : null, t.n.k ?? -1);
  };
  const bad = x => (x?.err ? info(x.err) : x?.many ? pickAsk(x.many, x.idxs) : x?.both ? null : null);

  /* 1. status: "3.1-i təsdiqlənmiş et", "3.2 müzakirədədir", "4.1 mövcud deyil" */
  if (statusHit && !V.has('rename') && !V.has('create') && !createFirst) {
    const t = firstTarget();
    const x = resolveT(t);
    if (!x) return ask('Hansı ' + itemWord + 'ın statusu? Nömrəsini deyin.', 'pick', { before: '', after: text });
    if (x.err || x.many) return bad(x);
    const st = statusHit.key;
    // a folder: every diagram / file in it (and its subfolders) gets the status
    if (x.c && !x.it) {
      const ids = new Set([String(x.c.id)]);
      for (let grew = true; grew;) { grew = false; for (const g of C) if (ids.has(String(g.parentId)) && !ids.has(String(g.id))) { ids.add(String(g.id)); grew = true; } }
      const its = I.filter(i => ids.has(String(i.groupId)));
      if (!its.length) return info(`${show(x.c)} qovluğunda ${itemWord} yoxdur.`);
      const acts = its.map(i => (isList ? { type: 'set_status', processId: i.id, processNo: i.no, status: st } : { type: 'file_status', section: sec, id: i.id, status: st }));
      const nm = isList ? { progress: 'Planlaşdırılır', prep: 'Hazırlıq prosesindədir', notdone: 'Müzakirədədir', done: 'Təsdiqlənmiş', cancelled: 'Ləğv edilmiş' }[st] || st : st;
      const say = `${show(x.c)}: ${its.length} ${itemWord}ın statusu → ${nm}.`;
      return its.length > 3 ? confirmIt(acts, say) : now(acts, say);
    }
    const it = x.it || (x.both ? x.it : null);
    if (!it) return info('Status yalnız ' + itemWord + 'lar üçündür.');
    const label = isList ? { progress: 'Planlaşdırılır', prep: 'Hazırlıq prosesindədir', notdone: 'Müzakirədədir', done: 'Təsdiqlənmiş', cancelled: 'Ləğv edilmiş' }[st] : st;
    return now([isList ? { type: 'set_status', processId: it.id, processNo: it.no, status: st } : { type: 'file_status', section: sec, id: it.id, status: st }],
      `${it.no} ${it.title}: statusu ${isList ? label : 'dəyişir'}.`);
  }

  /* 2. rename: "3-cü qrupun adını Logistika et", "3-ü Logistika adlandır", "rename 3 to Logistics" */
  if (V.has('rename') && named < 0 && !createFirst) {
    const r = anyRole(toks, 'verb', 'rename');
    let t = firstTarget();
    // "hüquq departamentinin adını …": the words before "adını" name it
    if (!t && r > 0) { const idxs = toks.map((_, i) => i).filter(i => i < r && !structural(toks[i]) && !isFiller(toks[i].w)); if (idxs.length) t = { n: { idxs, kind: null, k: -1 } }; }
    const x = resolveT(t);
    if (!x) return ask('Nəyin adını dəyişim? Nömrəsini deyin.', 'pick', { before: '', after: text });
    if (x.err || x.many) return bad(x);
    if (x.both) return bothAsk(t.r);
    let name = quoted;
    if (!name) {
      const toIdx = toks.findIndex((tk, i) => i > r && tk.w === 'to');
      let idxs = [];
      if (toIdx >= 0) idxs = toks.map((_, i) => i).filter(i => i > toIdx);
      else if (toks.slice(r + 1).some(tk => !tk.used && !role(tk, 'helper') && !isFiller(tk.w))) idxs = toks.map((_, i) => i).filter(i => i > r && !toks[i].used && !role(toks[i], 'verb', 'rename'));
      else idxs = toks.map((_, i) => i).filter(i => i < r && !toks[i].used && !(t.n && (t.n.idxs.includes(i) || i === t.n.k)));
      while (idxs.length && (role(toks[idxs[idxs.length - 1]], 'helper') || isFiller(toks[idxs[idxs.length - 1]].w))) idxs.pop();
      while (idxs.length && (role(toks[idxs[0]], 'helper') || isFiller(toks[idxs[0]].w) || role(toks[idxs[0]], 'noun', 'title'))) idxs.shift();
      name = origOf(toks, idxs);
    }
    if (!name) return ask('Yeni ad nə olsun?', 'name', { before: text, after: '' });
    if (x.c) return now([isList ? { type: 'rename_group', groupId: x.c.id, name } : { type: 'folder_rename', section: sec, groupId: x.c.id, oldName: x.c.name, name }], `${x.c.no} ${x.c.name} → "${name}".`);
    return now([isList ? { type: 'rename_diagram', processId: x.it.id, title: name } : { type: 'file_rename', section: sec, id: x.it.id, title: name }], `${x.it.no} ${x.it.title} → "${name}".`);
  }

  /* 3. merge (İş Axışları): "4.1 və 4.2-ni birləşdir" */
  if (V.has('merge') && isList && refs.length >= 2 && !createFirst) {
    const its = refs.map(r => I.find(x => x.no === r.no)).filter(Boolean);
    if (its.length < 2) return info('Birləşdirmək üçün iki diaqramın nömrəsini deyin.');
    return confirmIt([{ type: 'merge_diagrams', processIds: its.map(x => x.id), title: its.map(x => x.title).join(' + ') }], `${its.map(show).join(' və ')} yeni diaqramda birləşsin?`);
  }

  /* 4a. download first ("endir" is not "aşağı") */
  const fmtEarly = toks.map(t => t.roles.find(r => r.cat === 'format')).find(Boolean)?.key;
  if (isList && fmtEarly && V.has('export')) return exportIt(fmtEarly);

  /* 4. move / reorder: "4.1-i 3-cü qrupa at", "3-ü 5-in içinə köçür", "3-ü 4-dən sonra qoy", "3-ü yuxarı qaldır", "3-ü başa" */
  // "yuxarı / aşağı / başa" move something only when a number was said ("… open up" is opening)
  const orderWord = refs.length ? ['first', 'last', 'up', 'down', 'after', 'before'].find(ord) : null;
  // "götür at", "aradan qaldır": a delete word with no place to go is deleting, not moving
  const hasPlace = refs.some(r => r.inside || ['dat', 'loc', 'abl'].includes(r.case)) || nounRefs.some(n => n.inside || ['dat', 'loc'].includes(n.case)) || anyRole(toks, 'mark', 'top') >= 0;
  const deleting = (V.has('delete') || V.has('archive')) && !hasPlace;
  if ((V.has('move') || orderWord) && !createFirst && !deleting) {
    const all = [...refs.map(r => ({ r })), ...nounRefs.filter(n => n.idxs.length).map(n => ({ n }))];
    if (!all.length) return ask('Nəyi köçürüm? Nömrəsini deyin.', 'pick', { before: '', after: text });
    const isDest = t => (t.r ? (t.r.inside || ['dat', 'loc'].includes(t.r.case)) && !t.r.after && !t.r.before : (t.n.inside || ['dat', 'loc'].includes(t.n.case)));
    const isPlace = t => t.r && (t.r.after || t.r.before || t.r.case === 'abl');
    let src = all.find(t => !isDest(t) && !isPlace(t)) || all[0];
    const place = all.find(t => t !== src && isPlace(t));
    const dest = all.find(t => t !== src && t !== place && isDest(t)) || (!place ? all.find(t => t !== src) : null);
    const xs = resolveT(src);
    if (xs?.err || xs?.many) return bad(xs);
    if (xs?.both) return bothAsk(src.r);
    const top = anyRole(toks, 'mark', 'top') >= 0;
    // a folder moved in its own level (sırası)
    if (xs?.c && (orderWord || place) && !dest && !top) {
      const siblings = C.filter(g => String(g.parentId ?? '') === String(xs.c.parentId ?? ''));
      const at = siblings.indexOf(xs.c);
      let a;
      if (place) {
        const xp = resolveT(place);
        if (!xp?.c) return info('Sıra üçün qovluğun nömrəsini deyin ("3-ü 4-dən sonra qoy").');
        const before = place.r.before || orderWord === 'before';
        a = before ? { beforeGroupId: xp.c.id } : { afterGroupId: xp.c.id };
        if (!isList) return info('Bu bölmədə sıranı sürükləyib dəyişin: sürətli əmr hələ yalnız İş Axışlarında sıra dəyişir.');
        return now([{ type: 'move_group', groupId: xs.c.id, ...a }], `${show(xs.c)} → ${before ? `${xp.c.no}-dən əvvələ` : `${xp.c.no}-dən sonraya`}.`);
      }
      if (!isList) return info('Bu bölmədə sıranı sürükləyib dəyişin: sürətli əmr hələ yalnız İş Axışlarında sıra dəyişir.');
      if (orderWord === 'up') { if (at <= 0) return info(`${show(xs.c)} artıq ən yuxarıdadır.`); a = { beforeGroupId: siblings[at - 1].id }; }
      else if (orderWord === 'down') { if (at >= siblings.length - 1) return info(`${show(xs.c)} artıq ən aşağıdadır.`); a = { afterGroupId: siblings[at + 1].id }; }
      else if (orderWord === 'first') a = { position: 'first' };
      else if (orderWord === 'last') a = { afterGroupId: siblings[siblings.length - 1].id };
      if (a) return now([{ type: 'move_group', groupId: xs.c.id, ...a }], `${show(xs.c)}: yeri dəyişir.`);
    }
    // into a folder / to the top level
    let xd = null;
    if (!top) {
      if (!dest) return ask(`${xs?.c ? show(xs.c) : xs?.it ? show(xs.it) : ''} hara köçsün? Qovluğun nömrəsini deyin.`, 'pick', { before: text, after: 'qovluğuna' });
      xd = resolveT(dest.r ? { r: { ...dest.r, kind: dest.r.kind || 'group' } } : dest);
      if (xd?.err || xd?.many) return bad(xd);
      if (!xd?.c) return info('Hara köçəcəyini qovluğun nömrəsi və ya adı ilə deyin.');
    }
    if (xs?.c) {
      if (!top && xd.c.id === xs.c.id) return info('Qovluğu öz içinə köçürmək olmaz.');
      return now([isList ? { type: 'move_group', groupId: xs.c.id, parentId: top ? null : xd.c.id } : { type: 'folder_move', section: sec, groupId: xs.c.id, oldName: xs.c.name, parentId: top ? null : xd.c.id, parentName: xd?.c.name }],
        `${show(xs.c)} → ${top ? 'ən üst səviyyə' : `${show(xd.c)} içinə`}.`);
    }
    if (xs?.it) {
      if (top) return info(`${itemWord[0].toUpperCase() + itemWord.slice(1)} qovluqsuz ola bilməz: qovluğun nömrəsini deyin.`);
      return now([isList ? { type: 'move_diagram', processId: xs.it.id, groupId: xd.c.id } : { type: 'file_move', section: sec, id: xs.it.id, groupId: xd.c.id, folder: xd.c.name }], `${show(xs.it)} → ${show(xd.c)}.`);
    }
    return null;
  }

  /* 5. delete / archive: "4.2-ni sil", "3 nömrəli qrupu sil", "Anbar qovluğunu sil", "3.1-i arxivə göndər" */
  if ((V.has('delete') || V.has('archive')) && !createFirst) {
    if (has('noun', 'archiveView') && V.has('open') && !nounRefs.some(n => n.kind === 'group') && !refs.length) return isList ? now([{ type: 'open_archive' }], 'Arxiv açılır.') : null;
    const t = firstTarget();
    const x = resolveT(t);
    if (!x) return ask('Nəyi silim? Nömrəsini deyin.', 'pick', { before: '', after: text });
    if (x.err || x.many) return bad(x);
    if (x.both) return bothAsk(t.r);
    if (x.c) return confirmIt([isList ? { type: 'delete_group', groupId: x.c.id } : { type: 'folder_delete', section: sec, groupId: x.c.id, oldName: x.c.name }], `${show(x.c)} qovluğu silinsin? İçindəki ${itemWord}lar arxivə köçəcək.`);
    return confirmIt([isList ? { type: 'delete_diagram', processId: x.it.id } : { type: 'file_archive', section: sec, id: x.it.id }], `${show(x.it)} arxivə köçsün?`);
  }

  /* 6. download (İş Axışları): "3 qrupunu pdf yüklə", "4.2-ni visio kimi endir", "3-cü qovluğu word yüklə" */
  const fmt = toks.map(t => t.roles.find(r => r.cat === 'format')).find(Boolean)?.key;
  if (isList && (V.has('export') || (fmt && !V.has('create'))) && fmt) return exportIt(fmt);
  function exportIt(fmt) {
    const t = firstTarget();
    const x = resolveT(t);
    if (!x) return ask(`Nəyi ${fmt.toUpperCase()} yükləyim? Qovluğun və ya diaqramın nömrəsini deyin.`, 'pick', { before: '', after: text });
    if (x.err || x.many) return bad(x);
    if (x.both) return bothAsk(t.r);
    if (x.c) return now([{ type: 'export_folder', groupNo: x.c.no, format: fmt }], `${show(x.c)}: ${fmt.toUpperCase()} yüklənir.`);
    if (!['pdf', 'visio', 'json'].includes(fmt)) return info('Bir diaqram PDF, Visio və ya JSON yüklənir.');
    return now([{ type: 'export_diagram', processNo: x.it.no, format: fmt }], `${show(x.it)}: ${fmt.toUpperCase()} yüklənir.`);
  }
  void exportIt;

  /* 7. create: "Anbar adlı qrup yarat", "yeni qovluq Gömrük", "3 nömrəli qrupun içində Gömrük qrupu yarat",
        "3-cü qovluğun içində 5 qovluq yarat", "3 qrupunda Mal qəbulu adlı diaqram yarat" */
  if (V.has('create')) {
    // what is made: the last object noun in the base form (qrup, qovluğu, diaqram) that is not a place
    const made = [...nounRefs].reverse().find(n => ['nom', 'acc'].includes(n.case) && !n.inside && ['group', 'diagram', 'file'].includes(n.kind));
    const makeKind = made?.kind || (refs.find(r => r.kind && ['nom', 'acc'].includes(r.case) && !r.inside)?.kind) || 'group';
    // where: a number or a name in the genitive / locative / dative, or followed by "içində"
    const placeRef = refs.find(r => (r.inside || ['gen', 'loc', 'dat'].includes(r.case)) && (r.kind || 'group') === 'group');
    const placeNoun = nounRefs.find(n => n !== made && n.kind === 'group' && (n.inside || ['gen', 'loc', 'dat'].includes(n.case)) && n.idxs.length);
    let parent = null;
    if (placeRef) { parent = C.find(x => x.no === placeRef.no); if (!parent) return info(`${placeRef.no} nömrəli qovluq yoxdur.`); }
    else if (placeNoun) { const x = byName(placeNoun.idxs, 'group'); if (x?.err || x?.many) return bad(x); parent = x.c; placeNoun.idxs.forEach(i => { toks[i].used = true; }); }
    // how many: "5 qovluq yarat"
    const countRef = refs.find(r => r !== placeRef && ['nom', 'acc'].includes(r.case) && r.kind === makeKind && !/\./.test(r.no) && !toks[r.i + 1]?.roles.some(x => x.cat === 'mark' && x.key === 'number'));
    // the name
    let name = quoted;
    if (!name && named >= 0) name = origOf(toks, nameBefore(toks, named, false));
    if (!name) {
      const skip = new Set([...(made ? [made.k] : []), ...(placeNoun ? [placeNoun.k] : [])]);
      const idxs = toks.map((_, i) => i).filter(i => !skip.has(i) && !toks[i].used && !structural(toks[i]) && !toks[i].quoted);
      while (idxs.length && isFiller(toks[idxs[0]].w)) idxs.shift();
      while (idxs.length && isFiller(toks[idxs[idxs.length - 1]].w)) idxs.pop();
      name = origOf(toks, idxs);
    }
    if (makeKind === 'diagram' && isList) {
      const g = parent || null;
      // only a plainly named, empty diagram is made here; "anbar qəbulu üçün diaqram yarat" needs content: Gemini
      if (!quoted && named < 0) return null;
      if (!name) return ask('Diaqramın adı nə olsun?', 'name', { before: text, after: '' });
      if (!g) return ask(`"${name}" diaqramı hansı qovluqda olsun? Nömrəsini deyin.`, 'pick', { before: text, after: 'qovluğunda' });
      return now([{ type: 'create_diagram', title: name, subtitle: '', groupId: g.id, lanes: [{ label: 'Panel 1' }], nodes: [], edges: [] }], `"${name}" diaqramı ${show(g)} içində yaradılır.`);
    }
    if (makeKind === 'file' && !isList) return info('Faylı panelə sürükləyin, sonra "bu faylı 3-cü qovluğa əlavə et" yazın: fayl olmadan sürətli əmr onu yarada bilməz.');
    if (countRef && !name) {
      const n = Math.min(50, Number(countRef.no));
      const names = Array.from({ length: n }, (_, i) => `Yeni qovluq ${i + 1}`);
      if (!isList) return now(names.map(nm => ({ type: 'folder_add', section: sec, name: nm, parentId: parent?.id ?? null, parentName: parent?.name })), `${n} qovluq yaradılır${parent ? `, ${show(parent)} içində` : ''}.`);
      return now([{ type: 'create_groups', names, parentId: parent?.id ?? null }], `${n} qovluq yaradılır${parent ? `, ${show(parent)} içində` : ''}.`);
    }
    if (!name) return ask('Qovluğun adı nə olsun?', 'name', { before: text, after: '' });
    if (!isList) return now([{ type: 'folder_add', section: sec, name, parentId: parent?.id ?? null, parentName: parent?.name }], `"${name}" qovluğu yaradılır${parent ? `, ${show(parent)} içində` : ''}.`);
    return now([{ type: 'create_group', name, parentId: parent?.id ?? null }], `"${name}" qovluğu yaradılır${parent ? `, ${show(parent)} içində` : ''}.`);
  }

  /* 8. open / close: "4.2-ni aç", "hüquq dep qovluğunu aç", "Anbar qəbulu diaqramını aç", "3-ü bağla", "arxivi aç" */
  if (V.has('open') || has('close')) {
    // "arxivi aç" (not a folder that has "Arxiv" in its name: "Arxiv 2025 folderini aç")
    if (has('noun', 'archiveView') && !nounRefs.some(n => n.kind === 'group') && !refs.length) return isList ? now([{ type: 'open_archive' }], 'Arxiv açılır.') : null;
    const closing = has('close') && !V.has('open');
    let t = firstTarget();
    // no noun: the words around the verb are the name ("hüquq dep aç")
    if (!t) {
      const isOpen = w => openWords().includes(w);
      const idxs = toks.map((_, i) => i).filter(i => !structural(toks[i]) && !isFiller(toks[i].w) && !toks[i].quoted && !isOpen(toks[i].w));
      if (!idxs.length) return null;
      t = { n: { idxs, kind: null } };
    }
    const x = resolveT(t);
    if (!x) return null;
    if (x.err) return t.n && !t.n.kind ? null : info(x.err);          // not a folder / item: maybe a button (quickUi)
    if (x.many) return bad(x);
    if (x.both) return bothAsk(t.r);
    if (x.c) {
      if (!isList) return null;                                           // section folders: quickUi clicks the row
      return now([{ type: closing ? 'close_group' : 'open_group', groupId: x.c.id }], `${show(x.c)}: ${closing ? 'bağlanır' : 'açılır'}.`);
    }
    if (x.it && isList && !closing) return now([{ type: 'open_diagram', processId: x.it.id }], `${show(x.it)} açılır.`);
    return null;
  }

  /* 9. search (İş Axışları): "gömrük axtar", "axtar 3.2", "axtarışı təmizlə" */
  if (V.has('search') && isList) {
    const idxs = toks.map((_, i) => i).filter(i => !role(toks[i], 'verb', 'search') && (toks[i].quoted || (!isFiller(toks[i].w) && !role(toks[i], 'helper'))));
    const clearIt = idxs.length && idxs.every(i => /^(temizle|sil|bosalt|clear|reset|axtarisi|axtaris)/.test(toks[i].w));
    if (clearIt) return now([{ type: 'filter', query: '' }], 'Axtarış təmizləndi.');
    if (!idxs.length) return ask('Nə axtarım?', 'search');
    const q = quoted || toks.filter((_, i) => idxs.includes(i)).map(t => t.num || t.orig).join(' ');
    return now([{ type: 'filter', query: q }], `Axtarılır: "${q}".`);
  }
  return null;
}

// 2.2.26: questions and "don't / without" (folded text: ı->i, ə->e ...)
const QUESTION = /\?| (var|yox)(mi|mu|dir|dur)? ?m[iu] | (nedir|nedi|hansi|hansilar|hansinda|nece|necedir|niye|neche|harada|neler|kimdir|ne qeder) | m[iu] /;
const DONT = / (alma|almayin|nezere alma|etme|etmeyin|silme|silmeyin|toxunma|deyisme|not|dont|don t|without|olmadan|lazim deyil) /;

/* ---------- the open diagram ---------- */
// 2.2.18: "not / don't / without / istifadə etmə / olmadan / -sız" in the message: not a quick command
const NEGATED = / (not|dont|don t|without|no|never|etme|etmeyin|istifade etme|olmadan|siz|suz|lazim deyil|yox) /;
function diagramIntent(toks, L, ctx, V, has, text) {
  const d = ctx?.diagram;
  if (!d) return null;
  const nums = toks.filter(t => t.num).map(t => ({ no: t.num, t }));
  const node = no => (d.nodes || []).find(n => String(n.id) === String(no));
  const lanes = d.lanes || [];
  const fmt = toks.map(t => t.roles.find(r => r.cat === 'format')).find(Boolean)?.key;
  const quoted = quotedOf(toks);
  const onlyVerb = key => toks.every(t => role(t, 'verb', key) || isFiller(t.w) || role(t, 'helper') || role(t, 'noun', 'diagram'));

  if (V.has('save') && onlyVerb('save')) return now([{ type: 'save' }], 'Yadda saxlanılır.');
  if (V.has('export') && fmt) {
    if (!['pdf', 'visio', 'json'].includes(fmt)) return info('Diaqram PDF, Visio və ya JSON yüklənir.');
    return now([{ type: 'export_diagram', format: fmt }], `${fmt.toUpperCase()} yüklənir.`);
  }
  if (V.has('relayout') && !nums.length && !has('noun', 'lane') && !has('noun', 'node')) {
    return has('noun', 'edge') ? now([{ type: 'tidy_edges' }], 'Oxlar səliqəyə salınır.') : now([{ type: 'relayout' }], 'Diaqram səliqəyə salınır.');
  }
  // arrows: "1-dən 2-yə ox çək", "3 ilə 5-i bağla", "1 ilə 2 arasındakı oxu sil"
  // 2.2.18: exactly two step numbers that are on this diagram; anything else ("5/6 panel, 30 addımlı diaqram
  // qur, ox istifadə etmə") is a request for Gemini, not a quick arrow command
  if (nums.length >= 2 && (V.has('connect') || has('noun', 'edge') || V.has('merge'))) {
    if (nums.length !== 2 || NEGATED.test(` ${clean(text)} `)) return null;
    const [a, b] = nums;
    if (!node(a.no) || !node(b.no)) return null;
    if (V.has('delete')) return confirmIt([{ type: 'delete_edge', from: node(a.no).id, to: node(b.no).id }], `${a.no} → ${b.no} oxu silinsin?`);
    // "2-yə 1-dən": the ablative one is where it starts
    const from = b.t.case === 'abl' && a.t.case !== 'abl' ? b : a, to = from === a ? b : a;
    return now([{ type: 'add_edge', from: node(from.no).id, to: node(to.no).id, dashed: false }], `${from.no} → ${to.no} ox çəkilir.`);
  }
  // panels: "Sürücü panelini əlavə et", "yeni panel Anbar", "Sürücü panelini sil"
  const laneAt = anyRole(toks, 'noun', 'lane');
  const nodeAt0 = anyRole(toks, 'noun', 'node');
  if (laneAt >= 0 && nodeAt0 < 0 && (V.has('create') || V.has('delete')) && !nums.length) {
    const namedAt = anyRole(toks, 'mark', 'named');
    const idxs = namedAt > 0 ? nameBefore(toks, namedAt, false) : nameBefore(toks, laneAt);
    const after = idxs.length ? [] : nameAfter(toks, laneAt);
    const label = quoted || origOf(toks, idxs.length ? idxs : after);
    if (V.has('delete')) {
      const hit = label ? bestName(split(clean(label)), lanes, l => l.label) : null;
      if (!hit) return ask('Hansı paneli silim?', 'name', { before: text, after: '' });
      if (hit.many) return info(`Hansı? ${hit.many.map(l => l.label).join(' · ')}`);
      return confirmIt([{ type: 'delete_lane', laneId: hit.item.id }], `"${hit.item.label}" paneli silinsin?`);
    }
    if (!label) return ask('Panelin adı nə olsun?', 'name', { before: text, after: '' });
    return now([{ type: 'add_lane', label }], `"${label}" paneli əlavə edilir.`);
  }
  // a step's text: "3-cü addımın mətnini Sənədi yoxla et", "3-ün adını … et"
  if (nums.length === 1 && (has('noun', 'text') || V.has('rename')) && node(nums[0].no)) {
    const at = Math.max(anyRole(toks, 'noun', 'text'), anyRole(toks, 'verb', 'rename'));
    let idxs = toks.map((_, i) => i).filter(i => i > at && !toks[i].num && !toks[i].consumed);
    while (idxs.length && (role(toks[idxs[idxs.length - 1]], 'helper') || isFiller(toks[idxs[idxs.length - 1]].w))) idxs.pop();
    const textNew = quoted || origOf(toks, idxs);
    if (!textNew) return ask(`${nums[0].no}-ün yeni mətni nə olsun?`, 'name', { before: text, after: '' });
    return now([{ type: 'update_node', nodeId: node(nums[0].no).id, text: textNew }], `${nums[0].no}: "${textNew}".`);
  }
  // a new step: "Sürücü panelinə Sənədi yoxla addımı əlavə et", "3-dən sonra Yoxla addımı əlavə et"
  const nodeAt = anyRole(toks, 'noun', 'node');
  if (nodeAt >= 0 && V.has('create')) {
    const afterNum = nums.find(n => n.t.case === 'abl' || role(toks[toks.indexOf(n.t) + 1], 'order', 'after'));
    let lane = null;
    if (laneAt >= 0) { const li = nameBefore(toks, laneAt); const hit = li.length ? bestName(wordsOf(toks, li), lanes, l => l.label) : null; if (hit?.item) { lane = hit.item; li.forEach(i => { toks[i].used = true; }); } }
    if (!lane && afterNum && node(afterNum.no)) lane = lanes.find(l => l.id === node(afterNum.no).laneId) || null;
    // the step's text: between the panel and "addımı" ("Sürücü panelinə Yükü qəbul et addımı əlavə et"), or right before it
    let idxs = laneAt >= 0 && laneAt < nodeAt ? toks.map((_, i) => i).filter(i => i > laneAt && i < nodeAt && !toks[i].num && !toks[i].consumed) : nameBefore(toks, nodeAt);
    idxs = idxs.filter(i => !role(toks[i], 'order'));
    const label = quoted || origOf(toks, idxs.length ? idxs : nameAfter(toks, nodeAt));
    if (!label) return ask('Addımın mətni nə olsun?', 'name', { before: text, after: '' });
    if (!lane) return ask(`"${label}" hansı paneldə olsun? (${lanes.map(l => l.label).join(' · ')})`, 'name', { before: `${text} `, after: ' panelinə' });
    return now([{ type: 'add_node', lane: lane.label, shape: 'rect', style: 'solid', text: label, ...(afterNum && node(afterNum.no) ? { after: node(afterNum.no).id } : {}) }], `"${label}" addımı ${lane.label} panelinə əlavə edilir.`);
  }
  // delete steps: "3-cü addımı sil", "3 və 5-i sil"
  if (nums.length && V.has('delete') && !has('noun', 'edge')) {
    const ns = nums.map(n => node(n.no)).filter(Boolean);
    if (!ns.length) return null;   // 2.2.18: no such step: Gemini answers (it may be a different request)
    return confirmIt(ns.map(n => ({ type: 'delete_node', nodeId: n.id })), `${ns.map(n => `${n.id} "${String(n.text || '').slice(0, 40)}"`).join(', ')} silinsin?`);
  }
  // the diagram's own name: "adını Mal qəbulu et"
  if (V.has('rename') && !nums.length) {
    const r = anyRole(toks, 'verb', 'rename');
    let idxs = toks.map((_, i) => i).filter(i => i > r && !role(toks[i], 'noun', 'diagram'));
    while (idxs.length && (role(toks[idxs[idxs.length - 1]], 'helper') || isFiller(toks[idxs[idxs.length - 1]].w))) idxs.pop();
    const title = quoted || origOf(toks, idxs);
    if (!title) return ask('Diaqramın yeni adı nə olsun?', 'name', { before: text, after: '' });
    return now([{ type: 'rename_diagram', title }], `Diaqramın adı: "${title}".`);
  }
  if ((V.has('archive') || V.has('delete')) && !nums.length && (has('noun', 'diagram') || toks.some(t => t.w === 'bu'))) return confirmIt([{ type: 'archive_diagram' }], 'Bu diaqram arxivə köçsün?');
  if (V.has('move') && !nums.length) {
    const g = toks.findIndex(t => role(t, 'noun', 'group'));
    const name = g >= 0 ? origOf(toks, nameBefore(toks, g)) : '';
    if (!name) return ask('Hansı qovluğa köçürüm? Adını deyin.', 'name', { before: text, after: ' qovluğuna' });
    return now([{ type: 'move_diagram', groupName: name }], `Diaqram "${name}" qovluğuna köçürülür.`);
  }
  return null;
}

/* ---------- a section's report (hesabat) ---------- */
function hesabatIntent(toks, L, V, has, ctx = {}, text = '') {
  const fmt = toks.map(t => t.roles.find(r => r.cat === 'format')).find(Boolean)?.key;
  const rows = ctx.rows || [];
  const nums = toks.filter(t => t.num).map(t => t.num);
  const set = ctx.kind === 'jobs' ? 'jobs' : ctx.kind === 'diagrams' ? 'process' : 'doc';
  const statusHit = longestStatus(toks, set);
  const all = toks.some(t => /^(hamisi|hamisini|butun|hepsi|all|vse|vsyo)/.test(t.w));
  const statusless = toks.some(t => /^(statusuz|statusu yox|bos)/.test(t.w));
  const label = k => (ctx.statuses || []).find(x => x.key === k)?.label || k;
  if ((V.has('export') && (!fmt || fmt === 'excel')) || (fmt === 'excel' && !V.has('create'))) return now([{ type: 'export_excel' }], 'Excel-ə çıxarılır.');
  if (has('noun', 'archiveView') && !nums.length && (V.has('open') || toks.length <= 2)) return now([{ type: 'open_archive' }], 'Arxiv açılır.');
  // rows by their number (№): "3-cü sətri mövcuddur et", "3 və 5-i arxivə göndər", "7-ci sətri sil"
  if (nums.length) {
    const hit = nums.map(n => rows.find(r => String(r.order) === String(n))).filter(Boolean);
    if (!hit.length) return info(`Sətir tapılmadı: ${nums.join(', ')}.`);
    const ids = hit.map(r => r.id);
    const what = hit.map(r => `${r.order} ${String(r.title || '').slice(0, 40)}`).join(', ');
    if (statusHit) return now([{ type: 'update_rows', rowIds: ids, status: statusHit.key }], `${what}: ${label(statusHit.key)}.`);
    if (statusless && (V.has('rename') || toks.some(t => role(t, 'helper')))) return now([{ type: 'update_rows', rowIds: ids, status: null }], `${what}: statussuz.`);
    if (V.has('archive')) return confirmIt([{ type: 'archive_rows', rowIds: ids }], `${what} arxivə köçsün?`);
    if (V.has('delete')) return confirmIt([{ type: 'delete_rows', rowIds: ids }], `${what} silinsin?`);
    return null;
  }
  // the whole table: "hamısını təmizlə", "hamısını arxivə göndər"
  if (all && (V.has('delete') || toks.some(t => /^temizle/.test(t.w)))) return confirmIt([{ type: 'delete_all' }], 'Bütün cədvəl silinsin (data saxlanılır)?');
  if (all && V.has('archive')) return confirmIt([{ type: 'archive_all' }], 'Bütün cədvəl arxivə köçsün?');
  // the status chips: "mövcud deyil olanları göstər", "statussuzları göstər", "hamısını göstər"
  if (statusHit && !nums.length) return now([{ type: 'filter', query: ctx.currentFilter?.query || '', status: statusHit.key, link: null }], `Yalnız "${label(statusHit.key)}" göstərilir.`);
  if (statusless) return now([{ type: 'filter', query: ctx.currentFilter?.query || '', status: 'none', link: null }], 'Statussuz sətirlər göstərilir.');
  if (all && (V.has('open') || toks.some(t => /^(goster|gostr|show)/.test(t.w)))) return now([{ type: 'filter', query: '', status: null, link: null }], 'Hamısı göstərilir.');
  // a new row with a name: "Baş mütəxəssis adlı yeni sətir əlavə et"
  if (V.has('create') && has('noun', 'row')) {
    const named = anyRole(toks, 'mark', 'named');
    const title = quotedOf(toks) || (named > 0 ? origOf(toks, nameBefore(toks, named, false)) : '');
    if (!title) return null;                                // no name: the "Yeni sətir" button (quickUi)
    return now([{ type: 'create_row', title }], `"${title}" sətri əlavə edilir.`);
  }
  if (V.has('search')) {
    const idxs = toks.map((_, i) => i).filter(i => !role(toks[i], 'verb', 'search') && (toks[i].quoted || !isFiller(toks[i].w)));
    if (!idxs.length) return ask('Nə axtarım?', 'search');
    if (idxs.every(i => /^(temizle|sil|clear|reset|axtarisi|filtri)/.test(toks[i].w))) return now([{ type: 'filter', query: '', status: null, link: null }], 'Filtr təmizləndi.');
    const q = idxs.filter(i => !/^(cedvel|table|siyahi)/.test(toks[i].w)).map(i => toks[i].num || toks[i].orig).join(' ');
    return now([{ type: 'filter', query: q }], `Axtarılır: "${q}".`);
  }
  void text;
  return null;
}

/** an answer to a question the quick layer asked -> the full sentence to understand again */
export function answerAsk(askState, answer) {
  const a = String(answer || '').trim();
  if (!askState || !a) return null;
  if (askState.kind === 'search') return `axtar "${a.replace(/"/g, '')}"`;
  if (askState.kind === 'name') return askState.after ? `${askState.before || ''} ${a} ${askState.after}`.replace(/\s+/g, ' ').trim() : `${askState.before || ''} "${a.replace(/"/g, '')}"`.trim();
  if (askState.kind === 'pick') return `${askState.before || ''} ${a} ${askState.after || ''}`.replace(/\s+/g, ' ').trim();
  return null;
}
export { LABEL };
