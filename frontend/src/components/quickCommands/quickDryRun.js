// quickDryRun.js: what the Gemini panel would do with a sentence, without doing it (1.9.29).
// Shared by the developer window's "Sına", "Cümlələr" and "Yoxlama" views, so all three judge the same way
// as the panel itself (quick/quickCommands.js, quickActions.js, quickInfo.js).

import { api } from '../../api/client.js';
import { ACT } from '../ai/quick/quickWords.js';
import { matchQuick, matchPhrase, clean, split, isFiller, openWords, dist } from '../ai/quick/quickCommands.js';
import { matchAction, sectionModel } from '../ai/quick/quickActions.js';
import { matchInfo } from '../ai/quick/quickInfo.js';
import { describeAction } from '../ai/aiActions.js';
import { listSection } from '../ai/fileActions.js';

/** the real list of a page, as the panel sees it there: 'list' (İş Axışları) or a section */
export async function loadEnv(page) {
  if (page === 'list') {
    try {
      const d = await api.listProcesses();
      const m = sectionModel('list', { groups: d.groups || [], pdfs: (d.processes || []).filter(p => !p.archived) });
      const st = new Map((d.processes || []).map(p => [String(p.id), p.status || null]));
      return { ctx: { view: 'list', role: 'admin', groups: m.containers, processes: m.items.map(i => ({ ...i, groupNo: i.no.split('.').slice(0, -1).join('.'), status: st.get(String(i.id)) })) }, isAdmin: true };
    } catch { return { ctx: { view: 'list', role: 'admin', groups: [], processes: [] }, isAdmin: true }; }
  }
  try { return { ctx: null, section: page, sectionData: await listSection(page), isAdmin: true }; }
  catch { return { ctx: null, section: page, sectionData: { groups: [], pdfs: [] }, isAdmin: true }; }
}

// a screen button said alone ("redaktə et", "oxlar"): checked by its words here, the page decides if it is there.
// The button names are cleaned once (per word list) and compared word by word: the same word, the word with an
// ending, or one slip with the same first letter ("söhbəti" is not "növbəti").
let uiCache = { key: null, list: [] };
function uiList(extras) {
  if (uiCache.key === extras) return uiCache.list;
  const list = [];
  for (const u of ACT.ui.filter(x => x.scope !== 'dialog')) {
    for (const s of [...u.say, ...((extras.ui || {})[u.id] || [])]) {
      list.push({ u, ph: dropOpen(split(clean(s))) });
    }
  }
  uiCache = { key: extras, list };
  return list;
}
// both sides the same way: filler words out (unless nothing is left: "əvvəlki səhifə"), a last open word out
// ("həll olunanları göstər" = "həll olunanları")
const dropOpen = ws => (ws.length > 1 && openWords().includes(ws[ws.length - 1]) ? ws.slice(0, -1) : ws);
function norm(ws) {
  const kept = ws.filter(w => !isFiller(w));
  const base = kept.length ? kept : ws;
  return base.length > 1 && openWords().includes(base[base.length - 1]) ? base.slice(0, -1) : base;
}
const sameWord = (w, p) => w === p || (w.startsWith(p) && w.length - p.length <= 4) || (w[0] === p[0] && p.length > 3 && Math.abs(w.length - p.length) <= 1 && dist(w, p) <= 1);
export function uiWords(text, extras = {}) {
  // "oxlar aç", "tam ekran aç": the open word after a button's name is allowed, as in the panel
  // the text with filler words out, and as said (the button names stay whole: "geri get" is not "get")
  const raw = split(clean(text));
  const tries = [norm(raw), dropOpen(raw)];
  for (const words of tries) {
    if (!words.length || words.length > 5) continue;
    for (const { u, ph } of uiList(extras)) if (ph.length === words.length && ph.every((p, i) => sameWord(words[i], p))) return u;
  }
  return null;
}

/** a short key for what happens: 'page:pdfs', 'panel:newChat', 'ui:undo', 'info', 'create_group', 'ask', or null (Gemini) */
export function classify(text, env, extras = {}) {
  // the panel's own order (AiSidebar.quickRoute): buttons, answers, pages / panel, actions
  const t = matchPhrase(text) || text;
  const u = uiWords(t, extras);
  const q = matchQuick(t, {});
  // a page button ("Proseslər" tab) is pressed only where it is on screen; on the list the page name wins
  if (u && !(u.find && q?.kind === 'page')) return `ui:${u.id}`;
  if (matchInfo(t, { ...env, rawText: t })) return 'info';
  if (q) return q.kind === 'page' ? `page:${q.section}${q.hesabat ? '+h' : ''}` : `panel:${q.id}`;
  const a = matchAction(t, env);
  if (a?.ask) return 'ask';
  if (a?.actions?.length) return a.actions[0].type;
  if (a) return 'info';
  return null;
}

/** for the "Sına" box: { ok, layer, what, reply, how, via } */
export function dryRun(text, env, extras = {}) {
  const t0 = String(text || '').trim();
  if (!t0) return null;
  const ph = matchPhrase(t0);
  const t = ph || t0;
  const via = ph ? `öz cümləniz → "${ph}"` : null;
  const u = uiWords(t, extras);
  if (u) return { ok: true, layer: 'Ekran', what: u.find ? `${u.find[0]} düyməsi${u.scope === 'dialog' ? ' (açıq pəncərədə)' : ''}` : u.reply, how: 'dərhal', via };
  const inf = matchInfo(t, { ...env, rawText: t });
  if (inf) return { ok: true, layer: 'Dərhal cavab', what: inf.reply, how: 'dərhal', via };
  const q = matchQuick(t, {});
  if (q) return { ok: true, layer: 'Səhifə / panel', what: q.kind === 'page' ? `${q.label} açılır` : q.reply, how: 'dərhal', via };
  const a = matchAction(t, env);
  if (a) {
    const what = a.actions?.length
      ? a.actions.slice(0, 3).map(x => { try { const d = describeAction(x, env.ctx); return d.detail ? `${d.title}: ${d.detail}` : d.title; } catch { return x.type; } }).join(' · ') + (a.actions.length > 3 ? ` … +${a.actions.length - 3}` : '')
      : a.reply;
    return { ok: true, layer: 'Əməliyyat', what, reply: a.reply, how: a.ask ? 'soruşur' : a.confirm ? 'təsdiq kartı' : a.actions?.length ? 'dərhal' : 'cavab verir', via };
  }
  if (/\b(axtar|tap|search|find)/i.test(t)) return { ok: true, layer: 'Ekran', what: 'Səhifənin axtarış qutusu', how: 'dərhal', via };
  return { ok: false, via };
}
