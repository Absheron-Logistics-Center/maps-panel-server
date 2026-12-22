// quickInfo.js: questions answered at once from what the page already has, without Gemini (1.9.27).
//
//   "neçə diaqram var", "neçə qovluq var", "3-cü qovluqda neçə diaqram var", "hüquq qovluğunda neçə diaqram var",
//   "neçə təsdiqlənmiş diaqram var", "normativ sənədlərdə neçə fayl var" (on that page), "saat neçədir",
//   "bu gün nə tarixdir", "salam", "sağ ol", "nə edə bilərsən", "sən kimsən".
// A question that needs reading or thinking ("normativ sənədlərdə nə var", "bu diaqram nə edir") still goes to Gemini.

import { ACT } from './quickWords.js';
import { plain, fold, clean, split, wordIs, isFiller, bestName, quickExtras } from './quickCommands.js';
import { sectionModel } from './quickActions.js';

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const DAYS = ['bazar', 'bazar ertəsi', 'çərşənbə axşamı', 'çərşənbə', 'cümə axşamı', 'cümə', 'şənbə'];
const NOUN = {
  group: ['qovluq', 'qrup', 'papka', 'folder', 'group', 'şöbə', 'departament', 'bölmə'],
  item: ['diaqram', 'proses', 'iş axışı', 'axış', 'sxem', 'fayl', 'sənəd', 'şablon', 'təlimat', 'diagram', 'file', 'document', 'process', 'item', 'element']
};
const STATUS_WORDS = ACT.statuses;
const STATUS_NAME = {
  process: { progress: 'planlaşdırılır', prep: 'hazırlıq prosesindədir', notdone: 'müzakirədədir', done: 'təsdiqlənmiş', cancelled: 'ləğv edilmiş' },
  doc: { progress: 'planlaşdırılır', prep: 'hazırlıq prosesində', notdone: 'müzakirədədir', sign: 'imza prosesindədir', done: 'təsdiq edildi', cancelled: 'ləğv edildi', renew: 'yeniləcək' },
  jobs: { exists: 'mövcuddur', missing: 'mövcud deyil' }
};
const OK_WORDS = new Set(['var', 'vardir', 'movcuddur', 'bu', 'burada', 'burda', 'sehifede', 'umumi', 'cemi', 'hamisi', 'butun', 'icinde', 'icerisinde', 'olan', 'eded', 'dene', 'there', 'are', 'is', 'in', 'total', 'all', 'est', 'v', 'mi', 'mu', 'dir', 'dur']);

let cache = { key: null };
function lists() {
  const ex = quickExtras();
  if (cache.key === ex) return cache;
  const more = k => (Array.isArray(ex?.info?.[k]) ? ex.info[k] : []);
  const prep = arr => [...new Set(arr.map(clean))].filter(Boolean).map(split);
  cache = { key: ex, info: Object.fromEntries(Object.entries(ACT.info).map(([k, v]) => [k, prep([...v, ...more(k)])])) };
  return cache;
}
const words = t => split(fold(plain(t)));
// the whole message is this phrase (+ filler / "?")
function whole(ws, phs) {
  const rest = ws.filter(w => !isFiller(w));
  const same = (list, ph) => ph.length === list.length && ph.every((p, i) => list[i] === p || (p.length > 3 && wordIs(list[i], p)));   // "history" is not "hi
  // "salam", "bilərsən" are also filler words: the whole message is tried too
  return phs.some(ph => same(rest, ph) || same(ws, ph));
}
const has = (ws, phs) => phs.some(ph => ws.some((w, i) => ph.every((p, k) => ws[i + k] && (ws[i + k] === p || (p.length > 3 && wordIs(ws[i + k], p))))));
const isNoun = (w, list) => list.some(n => { const c = clean(n); return !c.includes(' ') && (w === c || (w.startsWith(c) && w.length - c.length <= 6) || (c.length > 4 && wordIs(w, c))); });

/** null, or { reply } */
export function matchInfo(text, env = {}) {
  const L = lists();
  const ws = words(text);
  if (!ws.length || ws.length > 14) return null;
  const now = new Date();
  if (whole(ws, L.info.time)) return { reply: `Saat ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}.` };
  if (whole(ws, L.info.date)) return { reply: `Bu gün ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}, ${DAYS[now.getDay()]}.` };
  if (whole(ws, L.info.greet)) return { reply: 'Salam! Nə edim? Məsələn: "normativ sənədləri aç", "hüquq qovluğunu aç", "3.2-ni təsdiqlənmiş et" və ya istənilən sual.' };
  if (whole(ws, L.info.thanks)) return { reply: 'Buyurun!' };
  if (whole(ws, L.info.who)) return { reply: 'Mən Gemini-yəm, bu panelin köməkçisi. Sadə əmrləri dərhal özüm edirəm, qalanında Gemini düşünüb cavab verir.' };
  if (whole(ws, L.info.help)) {
    return { reply: 'Dərhal etdiklərim (AI-sız): səhifə açmaq ("şablonlara keç"), qovluq yaratmaq / adlandırmaq / köçürmək / silmək ("Anbar adlı qrup yarat", "3-ü 4-dən sonra qoy"), '
      + 'diaqram açmaq və statusu ("4.1-i aç", "3.2-ni təsdiqlənmiş et"), yükləmə ("3 qrupunu pdf yüklə"), axtarış ("gömrük axtar"), açıq diaqramda panel, addım və ox ("1-dən 2-yə ox çək"), '
      + 'düymələr ("redaktə et", "geri al", "böyüt", "təqdimat"), saylar ("neçə diaqram var"). Başqa hər şeyi soruşun, Gemini cavab verəcək.' };
  }
  // counts
  if (!has(ws, L.info.count)) return null;
  return countAnswer(ws, env);
}

function countAnswer(ws, env) {
  const view = env.ctx?.view === 'list' ? 'list' : env.section && env.sectionData ? 'section' : null;
  if (!view) return null;
  const M = view === 'list'
    ? { containers: (env.ctx.groups || []).map(g => ({ ...g, no: String(g.no) })), items: (env.ctx.processes || []).filter(p => p.no).map(p => ({ ...p, no: String(p.no) })), set: 'process', itemWord: 'diaqram' }
    : (() => { const m = sectionModel(env.section, env.sectionData); const st = new Map((env.sectionData.pdfs || []).map(p => [String(p.id), p.status])); return { ...m, items: m.items.map(i => ({ ...i, status: st.get(String(i.id)) })), set: env.section === 'jobs' ? 'jobs' : 'doc', itemWord: env.section === 'pdfs' ? 'sənəd' : env.section === 'templates' ? 'şablon' : 'təlimat' }; })();
  const askGroups = ws.some(w => isNoun(w, NOUN.group)) && !ws.some(w => isNoun(w, NOUN.item));
  // which status ("təsdiqlənmiş", "müzakirədə")
  let status = null;
  for (const [k, list] of Object.entries(STATUS_WORDS[M.set] || {})) {
    // a status word as itself or with an ending; a slip only in long ones ("dənə" is not "done")
    const isSt = (w, p) => w === p || (p.length >= 4 && w.startsWith(p) && w.length - p.length <= 6) || (p.length > 5 && w[0] === p[0] && wordIs(w, p));
    if (list.some(x => { const ph = split(clean(x)); if (ph.length === 1 && ['var', 'yox', 'yoxdur'].includes(ph[0])) return false; return ws.some((w, i) => ph.every((p, j) => ws[i + j] && isSt(ws[i + j], p))); })) { status = k; break; }
  }
  // which folder: "3-cü qovluqda", "3 nömrəli qovluqda", "hüquq qovluğunda"
  let folder = null;
  const num = String(ws.join(' ')).match(/\b(\d+(?:\s\d+)*)\b/);
  const rawNo = num ? (String(env.rawText || '').match(/\d+(?:[.,]\d+)*/)?.[0] || num[1]).replace(',', '.') : null;
  if (rawNo) { folder = M.containers.find(c => c.no === rawNo); if (!folder) return { reply: `${rawNo} nömrəli qovluq yoxdur.` }; }
  else {
    const gi = ws.findIndex(w => isNoun(w, NOUN.group) && /(da|de|nda|nde|un|in|nun|nin)$/.test(w));
    if (gi > 0) {
      const name = ws.slice(0, gi).filter(w => !isFiller(w) && !OK_WORDS.has(w) && !has([w], lists().info.count));
      if (name.length) {
        const hit = bestName(name, M.containers, x => x.name);
        if (hit?.many) return { reply: `Hansı qovluq? ${hit.many.map(x => `${x.no} ${x.name}`).join(' · ')}` };
        if (hit?.item) folder = hit.item;
      }
    }
  }
  const deep = c => { const ids = new Set([String(c.id)]); let grew = true; while (grew) { grew = false; for (const g of M.containers) if (ids.has(String(g.parentId)) && !ids.has(String(g.id))) { ids.add(String(g.id)); grew = true; } } return ids; };
  if (askGroups) {
    if (folder) { const subs = M.containers.filter(g => String(g.parentId) === String(folder.id)); return { reply: `${folder.no} ${folder.name}: ${subs.length} alt qovluq.` }; }
    const top = M.containers.filter(g => g.parentId == null).length;
    return { reply: `${M.containers.length} qovluq var${top !== M.containers.length ? ` (${top} əsas, ${M.containers.length - top} alt qovluq)` : ''}.` };
  }
  let items = M.items;
  if (folder) { const ids = deep(folder); items = items.filter(i => ids.has(String(i.groupId))); }
  if (status) {
    if (view === 'list' && !items.some(i => i.status !== undefined)) return null;     // no statuses in the page data: Gemini
    items = items.filter(i => i.status === status);
  }
  const where = folder ? `${folder.no} ${folder.name}: ` : '';
  const st = status ? ` (${STATUS_NAME[M.set][status]})` : '';
  return { reply: `${where}${items.length} ${M.itemWord}${st}.` };
}
