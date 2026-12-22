// quickSentences.js: every sentence form the quick commands are built to understand, numbered (1.9.29).
//
// Nothing is stored: sentence #n is made from its number (each template is a grid of word lists: verbs ×
// nouns × endings × the page's own numbers and names …, and n picks one cell). So millions of sentences
// can be paged, searched and checked in the browser. Each sentence carries what it should do (expect),
// and the developer window checks it with the real matcher (quickDryRun.classify).

import { SECTIONS, OPEN, ACT, PANEL, LABEL } from '../ai/quick/quickWords.js';
import { quickExtras } from '../ai/quick/quickCommands.js';

const one = list => [...new Set(list)].filter(x => x && !/\s{2}/.test(x));
const ORD = n => [`${n}-${['ci', 'ci', 'cü', 'cü', 'ci', 'cı', 'ci', 'ci', 'cu', 'cu'][(n - 1) % 10]}`, `${n} nömrəli`, ...(['birinci', 'ikinci', 'üçüncü', 'dördüncü', 'beşinci', 'altıncı', 'yeddinci', 'səkkizinci', 'doqquzuncu', 'onuncu'][n - 1] ? [['birinci', 'ikinci', 'üçüncü', 'dördüncü', 'beşinci', 'altıncı', 'yeddinci', 'səkkizinci', 'doqquzuncu', 'onuncu'][n - 1]] : [])];
const ACC = no => [`${no}-i`, `${no}-ni`, `${no}-ü`, `${no}`];
const NAMES = ['Satış', 'Gömrük', 'Tranzit', 'Kadrlar', 'Audit', 'Logistika', 'Müqavilələr', 'Arxiv 2025', 'Təchizat', 'Keyfiyyət'];
const mine = path => { const v = path.split('.').reduce((o, k) => (o && o[k]) || null, quickExtras()); return Array.isArray(v) ? v : []; };
const words = (base, path) => one([...base, ...mine(path)]).filter(w => !/[а-яё]/i.test(w) || true);

// a template: label, dims (lists), make(picks) -> { text, expect }
function T(id, label, dims, make) {
  const sizes = dims.map(d => Math.max(1, d.length));
  const size = sizes.reduce((a, b) => a * b, 1);
  return {
    id, label, size,
    at(i) {
      let r = i;
      const p = sizes.map((s, k) => { const v = dims[k][r % s]; r = Math.floor(r / s); return v; });
      return make(...p);
    }
  };
}

/** env: the İş Axışları list (quickDryRun.loadEnv('list')) */
export function buildTemplates(env) {
  const groups = (env?.ctx?.groups || []).filter(g => !/\./.test(String(g.no)));
  const items = env?.ctx?.processes || [];
  const G = groups.length ? groups : Array.from({ length: 10 }, (_, i) => ({ id: i + 1, no: String(i + 1), name: `Qovluq ${i + 1}` }));
  const I = items.length ? items : G.flatMap(g => [1, 2, 3, 4, 5].map(k => ({ id: `${g.no}.${k}`, no: `${g.no}.${k}`, title: `Proses ${g.no}.${k}` })));
  const sec = Object.entries(SECTIONS).flatMap(([k, l]) => words(l, `sections.${k}`).map(w => [k, w]));
  const open = words(OPEN, 'open');
  const verbs = k => words(ACT.verbs[k] || [], `verbs.${k}`).filter(w => w.length > 1);
  const noun = k => words(ACT.nouns[k] || [], `nouns.${k}`);
  const groupNouns = noun('group').filter(w => /^(qovluq|qrup|papka|folder|group|klasör|grup|qovluğu|qrupu)$/i.test(w));
  const statusWords = Object.entries(ACT.statuses.process).flatMap(([k, l]) => words(l, `statuses.process.${k}`).filter(w => w.length > 3).map(w => [k, w]));
  const helpers = ['et', 'olsun', 'elə'];
  const nameForms = g => { const w = String(g.name).split(/[ /]+/).filter(Boolean); return one([g.name, w[0], w[1] ? `${w[0]} ${w[1].slice(0, 3)}` : w[0], w.slice(0, 2).join(' ')]); };
  const GN = ['qovluqdakı', 'qrupdakı', 'qovluğun', 'qrupun', 'qovluqda', 'qrupunda'];
  const IN = ['iş axışını', 'diaqramı', 'prosesi', 'iş axınını', 'sxemi'];

  const list = [
    T('page', 'Səhifə açmaq', [sec, open, [0, 1]], ([k, w], v, o) => ({ text: o ? `${v} ${w}` : `${w} ${v}`, expect: `page:${k}`, does: `${LABEL[k]} açılır` })),
    T('create', 'Qovluq yaratmaq', [NAMES, verbs('create'), groupNouns, [0, 1, 2]],
      (n, v, g, pat) => ({ text: [`${n} adlı ${g} ${v}`, `"${n}" ${g} ${v}`, `${g} ${v} "${n}"`][pat], expect: 'create_group', does: `"${n}" qovluğu yaradılır` })),
    T('rename', 'Qovluğun adını dəyişmək', [G, ['-in', '-nin', '-ün', ' qrupunun', ' qovluğunun', ' nömrəli qovluğun'], ['adını X et', 'adını X qoy', 'adını X dəyiş', 'adını X dəyişdir'], NAMES],
      (g, e, p, n) => ({ text: `${g.no}${e} ${p.replace('X', n)}`, expect: 'rename_group', does: `${g.no} → "${n}"` })),
    T('delete', 'Silmək (təsdiqlə)', [[...G.map(g => [g, 'group']), ...I.map(i => [i, 'item'])], [0, 1, 2, 3], verbs('delete').filter(w => w.length > 2)],
      ([x, k], e, v) => ({ text: `${[...ACC(x.no), k === 'group' ? `${x.no} qovluğunu` : `${x.no} diaqramını`][e]} ${v}`, expect: k === 'group' ? 'delete_group' : 'delete_diagram', does: `${x.no} silinir` })),
    T('status', 'Diaqramın statusu', [I, ['-i', '-ni', '-ün statusunu', ' statusunu', ' diaqramını'], statusWords, helpers],
      (it, e, [k, w], h) => ({ text: `${it.no}${e} ${w} ${h}`, expect: 'set_status', does: `${it.no}: ${k}` })),
    T('groupStatus', 'Qovluğun bütün statusu', [G, ['qrupun', 'qovluğun', 'qrupun statusunu', 'qovluğun hamısını'], statusWords, helpers],
      (g, e, [k, w], h) => ({ text: `${ORD(Number(g.no) || 1)[0]} ${e} ${w} ${h}`, expect: I.some(i => String(i.no).startsWith(`${g.no}.`)) ? 'set_status' : 'info', does: `${g.no}: hamısı ${k}` })),
    T('openName', 'Qovluğu adla açmaq', [G, [0, 1, 2, 3], ['', ' qovluğunu', ' şöbəsini', ' folderini'], open.filter(w => w.length > 1)],
      (g, f, n, v) => { const nf = nameForms(g); return { text: `${nf[f % nf.length]}${n} ${v}`, expect: 'open_group', does: `${g.no} ${g.name} açılır`, soft: true }; }),
    T('openInner', 'Qovluqdakı N-ci diaqramı açmaq', [G, [1, 2, 3, 4, 5], [0, 1, 2], GN, IN, ['aç', 'açın', 'göstər', 'open']],
      (g, n, f, gn, i, v) => { const o = ORD(Number(g.no) || 1); const on = ORD(n); return { text: `${o[f % o.length]} ${gn} ${on[f % on.length]} ${i} ${v}`, expect: I.some(x => x.no === `${g.no}.${n}`) ? 'open_diagram' : 'info', does: `${g.no}.${n} açılır` }; }),
    T('move', 'Diaqramı köçürmək', [I, G, ['-ə', ' qovluğuna', ' qrupuna', ' nömrəli qovluğa', '-in içinə'], verbs('move').filter(w => w.length > 2)],
      (it, g, d, v) => ({ text: `${it.no}-i ${g.no}${d} ${v}`, expect: 'move_diagram', does: `${it.no} → ${g.no}` })),
    T('export', 'Yükləmək', [[...G.map(g => [g, 'g']), ...I.map(i => [i, 'i'])], ['pdf', 'visio', 'json'], [' kimi ', ' olaraq ', ' '], verbs('export').filter(w => w.length > 2)],
      ([x, k], f, s, v) => ({ text: `${x.no}-${k === 'g' ? 'ü' : 'ni'} ${f}${s}${v}`.replace(/\s+/g, ' '), expect: k === 'g' ? 'export_folder' : 'export_diagram', does: `${x.no}: ${f.toUpperCase()}` })),
    T('panel', 'Panel əmrləri', [PANEL.flatMap(p => words(p.say, `panel.${p.id}`).map(w => [p, w]))], ([p, w]) => ({ text: w, expect: `panel:${p.id}`, does: p.reply })),
    T('ui', 'Ekran düymələri', [ACT.ui.filter(u => u.scope === 'page').flatMap(u => words(u.say, `ui.${u.id}`).map(w => [u, w])), ['', ' aç']],
      ([u, w], a) => ({ text: `${w}${u.find && a && !/\s(aç|open)$/.test(w) ? a : ''}`, expect: `ui:${u.id}`, does: u.reply })),
    T('info', 'Dərhal cavablar', [Object.entries(ACT.info).filter(([k]) => k !== 'count').flatMap(([k, l]) => words(l, `info.${k}`).map(w => [k, w]))],
      ([k, w]) => ({ text: w, expect: 'info', does: k })),
    T('count', 'Say sualları', [['neçə', 'neçə dənə', 'cəmi neçə', 'how many'], ['diaqram', 'qovluq', 'iş axışı', 'təsdiqlənmiş diaqram'], ['var', '', 'mövcuddur'], ['', ...G.slice(0, 12).map(g => `${g.no}-ci qovluqda `)]],
      (q, n, v, g) => ({ text: `${g}${q} ${n} ${v}`.replace(/\s+/g, ' ').trim(), expect: 'info', does: 'sayır' }))
  ];
  let off = 0;
  for (const t of list) { t.offset = off; off += t.size; }
  return { templates: list, total: off };
}

/** sentence #n (0-based) over all templates, or within one template */
export function sentenceAt(built, n, only = null) {
  if (only) { const t = built.templates.find(x => x.id === only); return t && n < t.size ? { ...t.at(n), tpl: t, n: t.offset + n } : null; }
  const t = built.templates.find(x => n >= x.offset && n < x.offset + x.size);
  return t ? { ...t.at(n - t.offset), tpl: t, n } : null;
}
/** does the matcher's key fit what the sentence should do */
export function fits(got, s) {
  if (!got) return false;
  if (got === s.expect) return true;
  if (s.soft && got === 'ask') return true;                    // a name that fits two folders: asking is right
  if (s.expect.startsWith('ui:') && got.startsWith('ui:')) return true;
  if (s.expect.startsWith('ui:') && got.startsWith('page:')) return true;   // "proseslər": the tab where it is on screen, the page elsewhere
  if (s.expect.startsWith('page:') && got.startsWith(s.expect)) return true;
  return false;
}
