// aiRead: Gemini can read every part of the panel to answer questions (1.9.15).
//
//   catalogText(user)  a short map of everything the user may see, put in the system prompt
//   runReads(user, a)  the "read_data" tool: a file's text, a hesabat table, comments, a search
//   diagramDetails()   colours, step notes, status, comments, hesabat row of a diagram (added to read_diagram)
//
// Everything is read with the asking user's rights. Archived / deleted items are not there.

import {
  KINDS, LABEL, PAGE, canList, canHesabat, sectionList, groupPath, hesabatRows, rowLine,
  itemText, visibleComments, commentLines, diagramDetails, statusName
} from './sections.js';
import { getFile } from '../store.js';
import { canRead } from '../aiFeatures.js';
import { diagramPath } from '../paths.js';

export { diagramDetails };

const FILE_KINDS = ['pdfs', 'templates', 'jobs'];
const extOf = name => (/\.([a-z0-9]+)$/i.exec(String(name || ''))?.[1] || '').toLowerCase();
const one = s => String(s || '').replace(/\s+/g, ' ').trim();

/* ------------------------------------------------------------------ */
/* the map in the system prompt                                       */
/* ------------------------------------------------------------------ */
export async function catalogText(user, { maxChars = 14000, feat = null } = {}) {
  const parts = [];
  for (const kind of FILE_KINDS) {
    if (!canList(user, kind) || !canRead(feat, kind)) continue;
    const { groups, items } = await sectionList(kind);
    const lines = [`${LABEL[kind]} (section "${kind}", ${items.length} fayl):`];
    const byGroup = new Map();
    for (const it of items) { const k = String(it.groupId ?? ''); if (!byGroup.has(k)) byGroup.set(k, []); byGroup.get(k).push(it); }
    for (const [gid, list] of byGroup) {
      const name = groupPath(groups, gid) || 'Qovluqsuz';
      const shown = [];
      for (const it of list.slice(0, 40)) shown.push(`[${it.id}] "${one(it.title)}"${it.subtitle ? ` (${one(it.subtitle)})` : ''} ${extOf(it.filename) || 'pdf'}${it.status ? `, status: ${await statusName(kind, it.status)}` : ''}`);
      lines.push(`  · ${name}: ${shown.join('; ')}${list.length > 40 ? `; … +${list.length - 40}` : ''}`);
    }
    if (!items.length) lines.push('  (boşdur)');
    parts.push(lines.join('\n'));
  }
  if (canList(user, 'diagrams') && canRead(feat, 'diagrams')) {
    const { items } = await sectionList('diagrams');
    const byStatus = new Map();
    for (const p of items) { const s = p.status ? await statusName('diagrams', p.status) : 'statussuz'; if (!byStatus.has(s)) byStatus.set(s, []); byStatus.get(s).push(p.id); }
    if (byStatus.size) {
      parts.push(`İş Axışları statusları: ${[...byStatus].map(([s, ids]) => `"${s}": ${ids.length} (${ids.slice(0, 30).map(i => `#${i}`).join(' ')}${ids.length > 30 ? ' …' : ''})`).join('; ')}`);
    }
  }
  const tables = [];
  for (const kind of KINDS) {
    if (!canHesabat(user, kind) || !canRead(feat, 'hesabat')) continue;
    const rows = await hesabatRows(kind);
    tables.push(`${LABEL[kind]} hesabatı (kind "${kind}"): ${rows.length} sətir`);
  }
  if (tables.length) parts.push(`Hesabat cədvəlləri (section "hesabat"): ${tables.join('; ')}`);
  if (canRead(feat, 'comments')) try {
    const th = await visibleComments(user);
    if (th.length) {
      const open = th.filter(t => !t.solved).length;
      const pages = new Map();
      th.forEach(t => pages.set(t.page, (pages.get(t.page) || 0) + 1));
      parts.push(`Şərhlər (section "comments"): ${th.length} (açıq ${open}, həll olunmuş ${th.length - open}); səhifələr: ${[...pages].slice(0, 30).map(([p, n]) => `${p} (${n})`).join(', ')}`);
    }
  } catch { /* comments are optional */ }
  let text = parts.join('\n');
  if (text.length > maxChars) text = text.slice(0, maxChars) + '\n… (siyahı uzundur: qalanını section "search" ilə tap)';
  return text;
}

/* ------------------------------------------------------------------ */
/* search over everything                                             */
/* ------------------------------------------------------------------ */
const norm = s => String(s || '').toLocaleLowerCase('az').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ');
// a word matches by its stem: Azerbaijani adds suffixes ("anbar" ~ "anbara", "anbarın")
const stems = q => [...new Set(norm(q).split(' ').filter(w => w.length >= 3).map(w => w.slice(0, Math.max(3, Math.min(w.length, 6)))))];

function scoreText(text, st) {
  const t = norm(text);
  let score = 0, first = -1;
  for (const s of st) {
    const i = t.indexOf(s);
    if (i >= 0) { score += 1; if (first < 0 || i < first) first = i; }
  }
  return { score, first, t };
}
const snippet = (t, at) => (at < 0 ? t.slice(0, 220) : `${at > 120 ? '…' : ''}${t.slice(Math.max(0, at - 120), at + 200)}…`);

async function search(user, query, { deadlineMs = 25000, feat = null } = {}) {
  const st = stems(query);
  if (!st.length) return 'Axtarış sözü çox qısadır.';
  const t0 = Date.now();
  const hits = [];
  const add = (where, title, text, extra = '') => {
    const s = scoreText(`${title} ${text}`, st);
    if (s.score) hits.push({ score: s.score + (scoreText(title, st).score ? 0.5 : 0), line: `${where} ${title}${extra}: ${snippet(s.t, s.first)}` });
  };
  for (const kind of FILE_KINDS) {
    if (!canList(user, kind) || !canRead(feat, kind)) continue;
    const { groups, items } = await sectionList(kind);
    for (const it of items) {
      let text = '';
      if (Date.now() - t0 < deadlineMs) { try { text = (await itemText(kind, it)).text; } catch { /* title only */ } }
      add(`[${LABEL[kind]} ${it.id}]`, `"${one(it.title)}"`, text, ` (${groupPath(groups, it.groupId)})`);
    }
  }
  if (canList(user, 'diagrams') && canRead(feat, 'diagrams')) {
    const { items } = await sectionList('diagrams');
    for (const p of items) {
      let body = '';
      try {
        const f = await getFile(diagramPath(p.id));
        const d = f?.content;
        if (d) body = [...(d.lanes || []).map(l => l.label), ...(d.nodes || []).flatMap(n => [n.text, JSON.stringify(n.info || '')]), ...(d.edges || []).map(e => e.label)].filter(Boolean).join(' ');
      } catch { /* title only */ }
      add(`[İş axını #${p.id}]`, `"${one(p.title)}"`, `${p.subtitle || ''} ${p.status ? await statusName('diagrams', p.status) : ''} ${body}`);
    }
  }
  for (const kind of KINDS) {
    if (!canHesabat(user, kind) || !canRead(feat, 'hesabat')) continue;
    for (const r of await hesabatRows(kind)) add(`[${LABEL[kind]} hesabatı]`, `"${one(r.title)}"`, rowLine(r));
  }
  if (canRead(feat, 'comments')) try {
    for (const t of await visibleComments(user)) add('[Şərh]', t.page, [t.text, ...(t.replies || []).map(r => r.text)].join(' '));
  } catch { /* optional */ }
  hits.sort((a, b) => b.score - a.score);
  const top = hits.slice(0, 12);
  const cut = Date.now() - t0 >= deadlineMs ? '\n(Vaxt bitdi: bəzi faylların mətni hələ oxunmayıb, yalnız adları axtarıldı.)' : '';
  return top.length ? top.map(h => `- ${h.line}`).join('\n') + cut : `"${query}" üzrə heç nə tapılmadı.${cut}`;
}

/* ------------------------------------------------------------------ */
/* the read_data tool                                                 */
/* ------------------------------------------------------------------ */
const MAX_FILE_CHARS = 60000;

/** one read_data action -> { title, text, status } (status: for the chat's progress chips) */
export async function readOne(user, a, { feat = null } = {}) {
  const section = String(a.section || a.what || '').toLowerCase();
  const OFF = t => ({ title: t, text: 'Bu bölməni oxumaq developer tərəfindən söndürülüb: icazə yoxdur.' });
  if (FILE_KINDS.includes(section) && !canRead(feat, section)) return OFF(LABEL[section]);
  if (section === 'hesabat' && !canRead(feat, 'hesabat')) return OFF('Hesabat');
  if (section === 'comments' && !canRead(feat, 'comments')) return OFF('Şərhlər');
  if (FILE_KINDS.includes(section)) {
    if (!canList(user, section)) return { title: `${LABEL[section]}`, text: 'Bu istifadəçinin bu bölməyə icazəsi yoxdur.' };
    const { groups, items } = await sectionList(section);
    const it = items.find(x => String(x.id) === String(a.id));
    if (!it) return { title: `${LABEL[section]} [${a.id}]`, text: 'Belə fayl yoxdur (və ya arxivdədir).' };
    const r = await itemText(section, it);
    const row = canRead(feat, 'hesabat') ? (await hesabatRows(section)).find(x => String(x.itemId) === String(it.id)) : null;
    const head = [`${LABEL[section]} [${it.id}] "${one(it.title)}"`, it.subtitle && `Alt başlıq: ${it.subtitle}`,
      `Qovluq: ${groupPath(groups, it.groupId)}`, `Fayl: ${it.filename || ''}${r.pages ? `, ${r.pages} səhifə` : ''}`,
      it.status && `Status: ${await statusName(section, it.status)}`, it.uploadedAt && `Yüklənib: ${String(it.uploadedAt).slice(0, 10)}`,
      row && `Hesabat sətri: ${rowLine(row)}`].filter(Boolean).join('\n');
    const body = r.text ? (r.text.length > MAX_FILE_CHARS ? `${r.text.slice(0, MAX_FILE_CHARS)}\n… (fayl uzundur: qalanı kəsildi)` : r.text) : `(${r.note || 'mətn yoxdur'})`;
    return { title: one(it.title), kind: section, id: `${section}:${it.id}`, text: `${head}\n--- MƏTN ---\n${body}` };
  }
  if (section === 'hesabat') {
    const kind = String(a.kind || 'diagrams');
    if (!KINDS.includes(kind)) return { title: 'Hesabat', text: `Belə hesabat yoxdur: ${kind}` };
    if (!canHesabat(user, kind)) return { title: `${LABEL[kind]} hesabatı`, text: 'Bu istifadəçinin bu hesabata icazəsi yoxdur.' };
    const rows = await hesabatRows(kind);
    const text = rows.map((r, i) => `${i + 1}. ${rowLine(r)}${r.itemId != null ? ` (bağlı element ${r.itemId})` : ''}`).join('\n') || '(boşdur)';
    return { title: `${LABEL[kind]} hesabatı`, kind: 'hesabat', id: `hesabat:${kind}`, text: `${LABEL[kind]} hesabatı, ${rows.length} sətir:\n${text.slice(0, MAX_FILE_CHARS)}` };
  }
  if (section === 'comments') {
    let th = await visibleComments(user);
    const page = a.page || (a.processId != null ? `${PAGE.diagrams}/${a.processId}` : null);
    if (page) th = th.filter(t => t.page === page || t.page.startsWith(`${page}/`));
    if (a.open === true) th = th.filter(t => !t.solved);
    return { title: page ? `Şərhlər: ${page}` : 'Şərhlər', kind: 'comments', id: `comments:${page || 'all'}`, text: th.length ? `${th.length} şərh:\n${commentLines(th, { max: 200 })}` : 'Şərh yoxdur.' };
  }
  if (section === 'search') {
    const q = one(a.query || a.q || '');
    return { title: `Axtarış: ${q}`, kind: 'search', id: `search:${q}`, text: `"${q}" üzrə axtarış nəticəsi:\n${await search(user, q, { feat })}` };
  }
  return { title: 'read_data', text: `Naməlum section: "${section}". Mümkün: pdfs, templates, jobs, hesabat, comments, search.` };
}
