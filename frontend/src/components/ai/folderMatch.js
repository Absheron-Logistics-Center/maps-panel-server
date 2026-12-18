// folderMatch.js: find the folder a person named in plain words ("Təmir və texnikaya nəzarət
// şöbəsi qovluğuna əlavə et") among the folders that exist. Case, punctuation, extra spaces and
// Azerbaijani endings on the last word ("şöbəsinə", "qovluğuna") do not matter.

export function normName(s) {
  return String(s || '')
    .toLocaleLowerCase('az')
    .replace(/[«»"'“”„()[\]{}.,:;!?/\\|_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// typed without Azerbaijani letters ("qebulu", "sobesi") still matches "qəbulu", "şöbəsi"
const FOLD = { ə: 'e', ı: 'i', ö: 'o', ü: 'u', ç: 'c', ş: 's', ğ: 'g', i̇: 'i' };
const fold = (s) => s.replace(/[əıöüçşğ]/g, c => FOLD[c] || c).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const words = (s) => fold(normName(s)).split(' ').filter(Boolean);
// one word of a name = one word of the message, endings aside: "şöbəsinə" ~ "şöbəsi", "qovluğuna" ~ "qovluq"
const same = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a))
  || (a.length >= 5 && b.length >= 5 && a.slice(0, -2) === b.slice(0, -2)));

/**
 * The folder whose whole name appears in `text` (best = longest name), or null.
 * groups: [{ id, name }]
 */
export function folderNamedIn(text, groups) {
  const tw = words(text);
  if (!tw.length) return null;
  let best = null;
  for (const g of groups || []) {
    const gw = words(g.name);
    if (!gw.length) continue;
    // every word of the folder's name, in order and next to each other, somewhere in the message
    let hit = false;
    for (let i = 0; i + gw.length <= tw.length && !hit; i++) hit = gw.every((w, k) => same(w, tw[i + k]));
    if (hit && (!best || gw.length > best.len)) best = { g, len: gw.length };
  }
  return best ? best.g : null;
}

/** The folder called `name` (exact after normalising, else the closest by shared words), or null. */
export function folderByName(name, groups) {
  const n = words(name);
  if (!n.length) return null;
  const key = n.join(' ');
  const exact = (groups || []).find(g => words(g.name).join(' ') === key);
  if (exact) return exact;
  let best = null, second = 0;
  for (const g of groups || []) {
    const gw = words(g.name);
    if (!gw.length) continue;
    const shared = gw.filter(w => n.some(x => same(w, x))).length;
    const score = shared / Math.max(gw.length, n.length);
    // two folders with the very same name are one answer (the first one), not a tie
    if (best && score === best.score && gw.join(' ') === words(best.g.name).join(' ')) continue;
    if (!best || score > best.score) { second = best ? best.score : second; best = { g, score }; }
    else if (score > second) second = score;
  }
  // close enough, and clearly closer than the next folder
  return best && best.score >= 0.6 && best.score - second >= 0.2 ? best.g : null;
}

/**
 * The item whose title the person means: titles of process maps are long and alike ("… iş
 * axını"), so a short or partial name counts: every meaningful word the person gave should be in
 * the title, and the title that covers them best (and most tightly) wins. items: [{ id, name }]
 */
const FILLER = new Set(['iş', 'axını', 'axın', 'axışı', 'üzrə', 'dair', 'və', 'ilə', 'the', 'diaqram', 'diaqramı', 'prosesi']);
export function itemByTitle(name, items) {
  const all = words(name);
  const n = all.filter(w => !FILLER.has(w));
  const q = n.length ? n : all;
  if (!q.length) return null;
  const key = all.join(' ');
  const exact = (items || []).find(g => words(g.name).join(' ') === key);
  if (exact) return exact;
  const starts = (items || []).filter(g => words(g.name).join(' ').startsWith(key));
  if (starts.length === 1) return starts[0];
  let best = null, second = -1;
  for (const g of items || []) {
    const gw = words(g.name);
    if (!gw.length) continue;
    const hit = q.filter(x => gw.some(w => same(w, x))).length / q.length;
    // a tighter title wins a tie: "A" over "A, B və C"
    const score = hit + 0.1 * (q.length / Math.max(q.length, gw.filter(w => !FILLER.has(w)).length));
    if (!best || score > best.score) { second = best ? best.score : second; best = { g, score, hit }; }
    else if (score > second) second = score;
  }
  return best && best.hit >= 0.75 && best.score - second >= 0.05 ? best.g : null;
}

/**
 * The folder the person points at by the NUMBER they see on the list: "4 qrupa", "4-cü qovluğa",
 * "qrup 4", "4.2 qovluğuna", "folder 4". Users never see ids, only these numbers (groups[].no).
 */
export function folderNumberIn(text, groups) {
  const t = String(text || '').toLocaleLowerCase('az');
  const WORD = '(?:qrup|grup|group|qovluq|qovluğ|qovlug|folder|papka)';
  const pats = [
    new RegExp(`(?<![\\d.])(\\d{1,3}(?:\\.\\d{1,3}){0,3})\\s*[-‐]?\\s*(?:ci|cı|cu|cü|nci|ncı|ncu|ncü|ıncı|inci|uncu|üncü|nömrəli|nomreli)?\\s*${WORD}`, 'u'),
    new RegExp(`${WORD}\\S*\\s*(?:nömrə|nomre|№|#)?\\s*(\\d{1,3}(?:\\.\\d{1,3}){0,3})(?![\\d])`, 'u')
  ];
  for (const re of pats) {
    const m = t.match(re);
    if (!m) continue;
    const g = (groups || []).find(x => String(x.no ?? '') === m[1]);
    if (g) return g;
  }
  return null;
}
