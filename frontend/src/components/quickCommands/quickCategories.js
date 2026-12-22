// quickCategories.js: the word lists of the quick commands, as the developer page shows them (1.9.26).
// Each category: where the developer's own words are kept in data/system/quick-words.json (path), its name,
// and the built-in words (shown grey, not removable). The matchers read the same paths.

import { SECTIONS, OPEN, REPORT, FILLER, PANEL, ACT } from '../ai/quick/quickWords.js';
import { ORDER } from '../ai/quick/quickActions.js';

const PANEL_LABEL = { newChat: 'Yeni söhbət', liveOn: 'Canlını aç', liveOff: 'Canlını bağla', deepOn: 'Dərini aç', deepOff: 'Dərini bağla', close: 'Paneli bağla' };
const VERB_LABEL = {
  create: 'Yaratmaq', delete: 'Silmək', archive: 'Arxivə göndərmək', rename: 'Adını dəyişmək', move: 'Köçürmək', open: 'Açmaq (qovluq, diaqram)',
  search: 'Axtarmaq', export: 'Yükləmək (endirmək)', merge: 'Birləşdirmək', connect: 'Ox çəkmək', save: 'Yadda saxlamaq', present: 'Təqdimat',
  relayout: 'Səliqəyə salmaq', logout: 'Hesabdan çıxmaq', restore: 'Geri qaytarmaq'
};
const NOUN_LABEL = { group: 'Qovluq', diagram: 'Diaqram', lane: 'Panel (sütun)', node: 'Addım', edge: 'Ox', text: 'Mətn', title: 'Ad', archiveView: 'Arxiv', file: 'Fayl', status: 'Status' };
const STATUS_LABEL = {
  process: { progress: 'Planlaşdırılır', prep: 'Hazırlıq prosesindədir', notdone: 'Müzakirədədir', done: 'Təsdiqlənmiş', cancelled: 'Ləğv edilmiş' },
  doc: { progress: 'Planlaşdırılır', prep: 'Hazırlıq prosesində', notdone: 'Müzakirədədir', sign: 'İmza prosesindədir', done: 'Təsdiq edildi', cancelled: 'Ləğv edildi', renew: 'Yeniləcək' },
  jobs: { exists: 'Mövcuddur', missing: 'Mövcud deyil' }
};
const STATUS_SET = { process: 'İş Axışları', doc: 'Sənəd / Şablon', jobs: 'Təlimat' };
const ORDER_LABEL = { after: 'Sonraya', before: 'Əvvələ', up: 'Yuxarı', down: 'Aşağı', first: 'Başa', last: 'Sona' };
const FORMAT_LABEL = { pdf: 'PDF', visio: 'Visio', word: 'Word', excel: 'Excel', json: 'JSON' };

export const CATEGORIES = [
  { group: 'Bölmələr', path: 'sections.diagrams', label: 'İş Axışları', base: SECTIONS.diagrams },
  { group: 'Bölmələr', path: 'sections.pdfs', label: 'Normativ Sənədlər', base: SECTIONS.pdfs },
  { group: 'Bölmələr', path: 'sections.templates', label: 'Şablonlar', base: SECTIONS.templates },
  { group: 'Bölmələr', path: 'sections.jobs', label: 'Vəzifə Təlimatları', base: SECTIONS.jobs },
  { group: 'Bölmələr', path: 'sections.home', label: 'Əsas səhifə', base: SECTIONS.home },
  { group: 'Bölmələr', path: 'open', label: 'Açmaq / keçmək', base: OPEN },
  { group: 'Bölmələr', path: 'report', label: 'Hesabat', base: REPORT },
  ...Object.entries(ACT.verbs).map(([k, base]) => ({ group: 'Nə etmək', path: `verbs.${k}`, label: VERB_LABEL[k] || k, base })),
  ...Object.entries(ACT.nouns).map(([k, base]) => ({ group: 'Nəyi', path: `nouns.${k}`, label: NOUN_LABEL[k] || k, base })),
  ...Object.entries(ACT.statuses).flatMap(([set, o]) => Object.entries(o).map(([k, base]) => ({
    group: 'Status', path: `statuses.${set}.${k}`, label: `${STATUS_SET[set]}: ${STATUS_LABEL[set][k] || k}`, base }))),
  ...Object.entries(ORDER).map(([k, base]) => ({ group: 'Sıra', path: `order.${k}`, label: ORDER_LABEL[k] || k, base })),
  ...Object.entries(ACT.formats).map(([k, base]) => ({ group: 'Yükləmə formatı', path: `formats.${k}`, label: FORMAT_LABEL[k] || k, base })),
  ...PANEL.map(p => ({ group: 'Panel', path: `panel.${p.id}`, label: PANEL_LABEL[p.id] || p.id, base: p.say })),
  ...ACT.ui.map(u => ({ group: 'Ekran düymələri', path: `ui.${u.id}`, label: (u.find ? u.find[0] : u.reply.replace(/\.$/, '')) + (u.scope === 'dialog' ? ' (pəncərədə)' : ''), base: u.say })),
  { group: 'Ekran düymələri', path: 'write', label: 'Yazmaq (pəncərəyə, şərhə)', base: ACT.write },
  { group: 'Digər', path: 'helpers', label: 'Cümləni bitirən sözlər (et, olsun …)', base: ACT.helpers },
  { group: 'Digər', path: 'filler', label: 'Nəzərə alınmayan sözlər', base: FILLER },
  ...Object.entries(ACT.info).map(([k, base]) => ({ group: 'Dərhal cavab', path: `info.${k}`, label: { greet: 'Salamlaşma', thanks: 'Təşəkkür', time: 'Saat', date: 'Tarix', help: 'Kömək / nə edə bilərsən', who: 'Sən kimsən', count: 'Say sualı (neçə)' }[k] || k, base })),
  { group: 'Digər', path: 'aliases', label: 'Qısa adlar (HR = insan resursları)', base: Object.entries(ACT.aliases).map(([k, v]) => `${k} = ${v}`), aliases: true }
];

/** the developer's words of a category */
export function mineOf(extras, cat) {
  if (cat.aliases) return Object.entries(extras.aliases || {}).map(([k, v]) => `${k} = ${v}`);
  const v = cat.path.split('.').reduce((o, k) => (o && o[k]) || null, extras);
  return Array.isArray(v) ? v : [];
}
/** a copy of extras with the category's words replaced */
export function withMine(extras, cat, list) {
  const next = JSON.parse(JSON.stringify(extras || {}));
  if (cat.aliases) {
    next.aliases = Object.fromEntries(list.map(x => x.split('=').map(s => s.trim())).filter(([k, v]) => k && v));
    return next;
  }
  const keys = cat.path.split('.');
  let o = next;
  keys.slice(0, -1).forEach(k => { o[k] = o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) ? o[k] : {}; o = o[k]; });
  o[keys[keys.length - 1]] = list;
  return next;
}

/** how many sentence forms the lists make together (verbs × nouns × endings × the numbers and names on the page) */
export function sentenceForms(extras = {}, data = { groups: 10, items: 40 }) {
  const n = cat => cat.base.length + mineOf(extras, cat).length;
  const by = p => { const c = CATEGORIES.find(x => x.path === p); return c ? n(c) : 1; };
  const sum = pre => CATEGORIES.filter(c => c.path.startsWith(pre)).reduce((t, c) => t + n(c), 0);
  const ends = 6, g = Math.max(1, data.groups), it = Math.max(1, data.items);
  const pages = sum('sections.') * by('open') * 2 * (1 + by('report') / 10);
  const create = 40 * by('verbs.create') * by('nouns.group') * 3;
  const rename = g * ends * by('verbs.rename') * 40;
  const del = (g + it) * ends * (by('verbs.delete') + by('verbs.archive'));
  const status = it * 3 * sum('statuses.');
  const open = (g + it) * ends * by('verbs.open');
  const move = it * g * ends * by('verbs.move') + g * g * ends * 6;
  const exp = (g + it) * by('verbs.export') * 5;
  const screen = sum('ui.') * 4 + sum('panel.') * 4 + sum('info.') * 3;
  return Math.round(pages + create + rename + del + status + open + move + exp + screen);
}
export function wordCount(extras = {}) { return CATEGORIES.reduce((t, c) => t + c.base.length + mineOf(extras, c).length, 0); }
