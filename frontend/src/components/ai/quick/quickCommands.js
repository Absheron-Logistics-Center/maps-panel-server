// quickCommands.js: simple commands understood in the browser, without Gemini (1.9.24).
//
// Like the old Siri: "normativ sənədləri aç", "noramtiv senedlere kec", "şablonları göstər",
// "vəzifə təlimatlarının hesabatını aç", "əsas səhifəyə qayıt", "yeni söhbət", "canlını bağla",
// "open templates", "открой шаблоны" … in any spelling: Azerbaijani letters or plain Latin,
// wrong endings, typos (wrong / missing / extra / swapped / doubled letters), English, Russian.
// The words live in quickWords.js (add new ways of saying things there). A message that is not
// clearly one of these (a question, a request to build / change something, a long sentence)
// goes to Gemini as before.

import { SECTIONS, LABEL, PAGE, OPEN, REPORT, FILLER, NOT_QUICK, PANEL } from './quickWords.js';

/* ---------- 1. plain: small letters, Latin only, no punctuation ---------- */
const CYR = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n',
  о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'c', ш: 's', щ: 's', ъ: '', ы: 'i', ь: '',
  э: 'e', ю: 'yu', я: 'ya',
  ә: 'e', ғ: 'g', ҹ: 'c', ј: 'y', һ: 'h', ө: 'o', ү: 'u', ҝ: 'g', ҙ: 'z', і: 'i'
};
const LAT = { ə: 'e', ä: 'e', ı: 'i', ö: 'o', ü: 'u', ş: 's', ç: 'c', ğ: 'g', â: 'a', î: 'i', û: 'u', é: 'e', è: 'e' };
export const plain = s => String(s || '').toLocaleLowerCase('az')
  .normalize('NFD').replace(/\u0307/g, '').normalize('NFC')
  .replace(/[\u0400-\u04ff]/g, ch => CYR[ch] ?? ch)
  .replace(/[əäıöüşçğâîûéè]/g, ch => LAT[ch] || ch)
  .replace(/['’`"“”«»]/g, '')
  .replace(/[^a-z0-9\s-]/g, ' ').replace(/-/g, ' ')
  .replace(/\s+/g, ' ').trim();

/* ---------- 2. fold: spellings that sound the same are written the same ---------- */
// sh/ch/gh/kh (typed for ş ç ğ x), w/v, q/g (Q and G are mixed up), doubled letters
export const fold = p => p.replace(/sh/g, 's').replace(/ch/g, 'c').replace(/gh/g, 'g').replace(/kh/g, 'x')
  .replace(/w/g, 'v').replace(/q/g, 'g').replace(/([a-z])\1+/g, '$1');
const clean = s => fold(plain(s));

/* ---------- 3. how close two words are (a swapped pair of letters counts as one slip) ---------- */
function dist(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return m || n;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[m][n];
}
// how far the typed word is from this word, allowing any ending (right or wrong) and a slip or two;
// Infinity = not this word. An ending costs a little, so the exact word wins ("roles" is not "rules").
function wordDist(w, stem) {
  if (!w || !stem) return Infinity;
  if (w === stem) return 0;
  if (stem.length <= 3) return w.startsWith(stem) && w.length - stem.length <= 5 ? 0.1 : Infinity;   // short words: no slips
  const tol = stem.length >= 7 ? 2 : 1;
  if (w.length < stem.length) { if (w.length < 3) return Infinity; const d = dist(w, stem); return d <= 1 ? d : Infinity; }  // a letter left out
  let best = Infinity;
  for (const cut of [stem.length, stem.length - 1, stem.length + 1]) {
    if (cut < 3 || cut > w.length || w.length - cut > 8) continue;
    const d = dist(w.slice(0, cut), stem);
    // short words (4-5 letters): a slip OR an ending, not both ("kömək" is not "home")
    if (d > 0 && stem.length <= 5 && w.length > cut) continue;
    if (d <= tol) best = Math.min(best, d + (w.length > cut ? 0.1 : 0));
  }
  return best;
}
const wordIs = (w, stem) => wordDist(w, stem) < Infinity;
// a short word with one slip ("ca" / "sc" for "ac", "si" / "us" for "iş"): only next to a section name
const shortClose = (w, list) => w.length >= 2 && w.length <= 3 && list.some(s => s.length <= 3 && dist(w, s) <= 1);
const anyIs = (w, stems) => stems.some(s => wordIs(w, s));
const split = s => s.split(' ').filter(Boolean);

// the word lists in the same clean form as what is typed
const uniq = a => [...new Set(a)];
const SECTION_PH = Object.fromEntries(Object.entries(SECTIONS).map(([k, list]) => [k, uniq(list.map(clean)).filter(Boolean).map(split)]));
const OPEN_W = uniq(OPEN.map(clean)).filter(Boolean);
const REPORT_W = uniq(REPORT.map(clean)).filter(Boolean);
const FILLER_W = new Set(FILLER.flatMap(f => split(clean(f))));
const FILLER_LONG = [...FILLER_W].filter(f => f.length >= 5);
const PANEL_PH = PANEL.map(c => ({ ...c, phrases: uniq(c.say.map(clean)).map(split) }));
// filler: the exact word, or a long filler word with an ending / slip ("zehmet", "olmasa" …)
const isFiller = w => w.length <= 1 || FILLER_W.has(w) || FILLER_LONG.some(f => wordIs(w, f));

// does the phrase occur in the words? -> { used: the indexes it took, cost } or null
function findPhrase(words, phrase) {
  let best = null;
  const take = (used, cost) => { if (!best || cost < best.cost) best = { used, cost }; };
  for (let i = 0; i + phrase.length <= words.length; i++) {
    let cost = 0; const used = [];
    for (let k = 0; k < phrase.length; k++) { const d = wordDist(words[i + k], phrase[k]); if (d === Infinity) break; cost += d; used.push(i + k); }
    if (used.length === phrase.length) take(used, cost);
  }
  if (phrase.length === 2 && !best) {
    // written together ("isaxislari", "vezifetelimatlari")
    const joined = phrase.join('');
    words.forEach((w, i) => { const d = wordDist(w, joined); if (d < Infinity) take([i], d); });
    // the other way round or one word between ("təlimatları vəzifə", "normativ bütün sənədlər")
    if (!best) {
      const a = words.findIndex(w => wordIs(w, phrase[0]));
      const b = words.findIndex((w, j) => j !== a && wordIs(w, phrase[1]));
      if (a >= 0 && b >= 0 && Math.abs(a - b) <= 2) take([a, b], wordDist(words[a], phrase[0]) + wordDist(words[b], phrase[1]) + 0.5);
    }
  }
  return best;
}

/**
 * -> null (send it to Gemini) or { kind: 'page', section, page, hesabat, label } | { kind: 'panel', id, reply }
 * here: the section open now ('diagrams' | 'pdfs' | 'templates' | 'jobs' | 'home'), for "hesabatı aç" alone
 */
export function matchQuick(text, { here = null } = {}) {
  const p = plain(text);
  if (!p || p.length > 100 || String(text).includes('?')) return null;
  if (NOT_QUICK.test(p)) return null;
  const words = split(fold(p));
  if (words.length > 9) return null;

  // the Gemini panel's own commands: the whole message is the command (+ filler)
  let panel = null;
  for (const c of PANEL_PH) {
    for (const ph of c.phrases) {
      const f = findPhrase(words, ph);
      if (f && words.every((w, i) => f.used.includes(i) || isFiller(w)) && (!panel || f.cost < panel.cost)) panel = { c, cost: f.cost };
    }
  }

  // which section: the most words, then the closest spelling, then the longest name
  let best = null;
  for (const [kind, phrases] of Object.entries(SECTION_PH)) {
    for (const ph of phrases) {
      const f = findPhrase(words, ph);
      if (!f) continue;
      const len = ph.join('').length;
      if (!best || f.used.length > best.used.length || (f.used.length === best.used.length && (f.cost < best.cost || (f.cost === best.cost && len > best.len)))) {
        best = { kind, used: f.used, cost: f.cost, len, ph };
      }
    }
  }
  const page = best ? pageCommand(words, best, here) : null;
  if (panel && (!page || panel.cost <= page.cost)) return { kind: 'panel', id: panel.c.id, reply: panel.c.reply };
  if (page) return page.result;
  // "hesabatı aç" with no section named: the report of the page you are on
  return pageCommand(words, null, here)?.result || null;
}

function pageCommand(words, best, here) {
  const taken = new Set(best?.used || []);
  // more words naming the same section ("normative documents", "iş axışları diaqramları")
  if (best) words.forEach((w, i) => { if (!taken.has(i) && SECTION_PH[best.kind].some(ph => ph.length === 1 && wordIs(w, ph[0]))) taken.add(i); });
  const verbs = [];
  words.forEach((w, i) => { if (!taken.has(i) && anyIs(w, OPEN_W)) { verbs.push(i); taken.add(i); } });
  const rep = words.findIndex((w, i) => !taken.has(i) && anyIs(w, REPORT_W));
  if (rep >= 0) taken.add(rep);
  for (let i = 0; i < words.length; i++) {
    if (taken.has(i) || isFiller(words[i])) continue;
    // next to a section name, a short word with one slip is the verb ("ca") or the section's short word ("si" for "iş")
    if (best && shortClose(words[i], OPEN_W)) { verbs.push(i); continue; }
    if (best && shortClose(words[i], SECTION_PH[best.kind].map(ph => ph[0]))) continue;
    return null;   // a word that means something more: Gemini answers it
  }
  let kind = best?.kind || null;
  if (!kind && rep >= 0 && verbs.length) kind = here && here !== 'home' ? here : 'diagrams';
  if (!kind) return null;
  const hesabat = rep >= 0 && kind !== 'home';
  // a section's name alone ("normativ sənədlər", "templates") opens it too, like a menu click
  return { cost: best?.cost || 0, result: { kind: 'page', section: kind, page: PAGE[kind], hesabat, label: hesabat ? `${LABEL[kind]}: hesabat` : LABEL[kind] } };
}
