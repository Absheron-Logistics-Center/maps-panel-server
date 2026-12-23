// sections.js: what each part of the panel holds, read for Gemini with the asking user's rights (1.9.15).
//   İş Axışları (diagrams), Normativ Sənədlər (pdfs), Şablonlar (templates), Vəzifə Təlimatları (jobs),
//   their hesabat tables, and the comments.
// Archived and deleted items are not there for Gemini (the same rule as for diagrams, 1.9.6).

import { getFile, getBinary } from '../store.js';
import { dataDir, homePath, hesabatPath, diagramPath } from '../paths.js';
import { homeWithoutHidden, askerIsDev } from '../devOnly.js';
import { sees } from '../../routes/comments.js';
import { fileText } from './fileText.js';

export const KINDS = ['diagrams', 'pdfs', 'templates', 'jobs'];
export const LABEL = { diagrams: 'İş Axışları', pdfs: 'Normativ Sənədlər', templates: 'Şablonlar', jobs: 'Vəzifə Təlimatları' };
export const PAGE = { diagrams: '/is-axislari', pdfs: '/normativ-senedler', templates: '/sablonlar', jobs: '/vezife-telimatlari' };
const FILE_DIR = { pdfs: 'files', templates: 'templates', jobs: 'jobs' };

/* ---------- status names, as the page shows them (frontend/src/components/Status.jsx + labels.json renames) ---------- */
const PROC_STATUS = { progress: 'Planlaşdırılır', prep: 'Hazırlıq prosesindədir', notdone: 'Müzakirədədir', done: 'Təsdiqlənmiş', cancelled: 'Ləğv edilmiş' };
const DOC_STATUS = { progress: 'Planlaşdırılır', prep: 'Hazırlıq prosesində', notdone: 'Müzakirədədir', sign: 'İmza prosesindədir', done: 'Təsdiq edildi', cancelled: 'Ləğv edildi', renew: 'Yeniləcək' };
let renames = null, renamesAt = 0;
async function labelRenames() {
  if (renames && Date.now() - renamesAt < 60000) return renames;
  try { const f = await getFile(`${dataDir()}/labels.json`); renames = (f && f.content) || {}; } catch { renames = {}; }
  renamesAt = Date.now();
  return renames;
}
export async function statusName(kind, code) {
  if (!code) return '';
  const r = await labelRenames();
  const doc = kind !== 'diagrams';
  return r[`${doc ? 'docstatus' : 'status'}.${code}`] || (doc ? DOC_STATUS : PROC_STATUS)[code] || code;
}

/* ---------- rights (the same rules as app.js section() and the hesabat routes) ---------- */
export const canList = (user, kind) => { const a = user?.access; return !a || a.includes(kind) || a.includes(`${kind}-hesabat`); };
export const canHesabat = (user, kind) => { const a = user?.access; return !a || a.includes(`${kind}-hesabat`); };

/* ---------- lists ---------- */
async function json(p, fallback) {
  try { const f = await getFile(p); return f && f.content != null ? f.content : fallback; } catch { return fallback; }
}

/** { groups, items } of a section (live only). diagrams: items = processes */
export async function sectionList(kind) {
  // 1.9.43: the developer's test folders are read only when the developer is the one asking
  const raw = await json(homePath(kind), {});
  const idx = askerIsDev() ? raw : homeWithoutHidden(raw, kind === 'diagrams' ? 'processes' : 'pdfs');
  const items = kind === 'diagrams' ? (idx.processes || []) : (idx.pdfs || []);
  return { groups: Array.isArray(idx.groups) ? idx.groups : [], items: Array.isArray(items) ? items : [] };
}

/** "Ana qovluq / Alt qovluq" path of a group */
export function groupPath(groups, gid) {
  const byId = new Map(groups.map(g => [String(g.id), g]));
  const names = [];
  let g = byId.get(String(gid)), guard = 0;
  while (g && guard++ < 20) { names.unshift(g.name || g.title || `#${g.id}`); g = g.parentId != null ? byId.get(String(g.parentId)) : null; }
  return names.join(' / ');
}

export async function hesabatRows(kind) {
  const h = await json(hesabatPath(kind), {});
  const rows = h.items || h.rows || [];
  return Array.isArray(rows) ? rows : [];
}

const SKIP_ROW = new Set(['id', 'order', 'itemId', 'date', 'updatedAt', 'createdAt', 'by', 'link']);
export function rowLine(r) {
  return Object.entries(r || {})
    .filter(([k, v]) => !SKIP_ROW.has(k) && v != null && v !== '' && typeof v !== 'object')
    .map(([k, v]) => `${k}: ${String(v).replace(/\s+/g, ' ').slice(0, 200)}`)
    .join('; ');
}

/* ---------- files ---------- */
const extOf = name => (/\.([a-z0-9]+)$/i.exec(String(name || ''))?.[1] || '').toLowerCase();
export async function itemFile(kind, item) {
  const id = item.id, ext = extOf(item.filename) || 'pdf';
  const d = dataDir();
  for (const p of [`${d}/${FILE_DIR[kind]}/pdf/pdf-${id}.${ext}`, `${d}/pdfs/files/pdf-${id}.pdf`, `${d}/files/files/pdf-${id}.pdf`]) {
    try { const b = await getBinary(p); if (b?.length) return b; } catch { /* next */ }
  }
  return null;
}

export async function itemText(kind, item) {
  const buf = await itemFile(kind, item);
  if (!buf) return { text: '', pages: 0, note: 'Faylın özü serverdə tapılmadı.' };
  return fileText(buf, item.filename);
}

/* ---------- comments ---------- */
export async function visibleComments(user) {
  const f = await json(`${dataDir()}/comments.json`, {});
  const all = Array.isArray(f.threads) ? f.threads : [];
  return all.filter(t => { try { return sees(user, t); } catch { return false; } });
}

export function commentLines(threads, { max = 60 } = {}) {
  return threads.slice(-max).map(t => {
    const when = String(t.at || '').slice(0, 10);
    const head = `- [${t.solved ? 'həll olunub' : 'açıq'}] ${t.page} · ${t.name || t.by} (${when}): ${String(t.text || '').replace(/\s+/g, ' ')}`;
    const reps = (t.replies || []).map(r => `    ↳ ${r.name || r.by}: ${String(r.text || '').replace(/\s+/g, ' ')}`);
    return [head, ...reps].join('\n');
  }).join('\n');
}

/* ---------- a diagram's details that the compact reader leaves out ---------- */
const flat = v => (Array.isArray(v) ? v.flatMap(flat) : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : [v])
  .filter(x => typeof x === 'string' && x.trim()).map(x => x.trim());

export async function diagramDetails(id, user, { comments = true, hesabat = true } = {}) {
  const d = await json(diagramPath(id), null);
  if (!d) return '';
  const { groups, items } = await sectionList('diagrams');
  const meta = items.find(p => String(p.id) === String(id)) || {};
  const out = [];
  if (meta.status) out.push(`Status: ${await statusName('diagrams', meta.status)}`);
  if (meta.groupId != null) out.push(`Qovluq: ${groupPath(groups, meta.groupId)}`);
  if (d.subtitle || meta.subtitle) out.push(`Kod: ${d.subtitle || meta.subtitle}`);
  const lanes = new Map((d.lanes || []).map((l, i) => [l.id, `${i + 1}. ${String(l.label || '').replace(/\s+/g, ' ')}`]));
  const notes = [], colors = [];
  for (const n of d.nodes || []) {
    const t = String(n.text || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const info = n.info || {};
    const general = flat(info.general), risks = flat(info.risks), detailed = flat(info.detailed);
    if (general.length || risks.length || detailed.length) {
      notes.push(`- node ${n.id} "${t}" (panel ${lanes.get(n.laneId) || '?'})`
        + (general.length ? `\n    ümumi: ${general.join(' / ')}` : '')
        + (detailed.length ? `\n    ətraflı: ${detailed.join(' / ')}` : '')
        + (risks.length ? `\n    risklər: ${risks.join(' / ')}` : ''));
    }
    if (n.color && t) colors.push(`node ${n.id} "${t}": ${n.color}`);
  }
  for (const e of d.edges || []) if (e.color) colors.push(`ox ${e.from}→${e.to}: ${e.color}`);
  if (notes.length) out.push(`Addımların qeydləri (məlumat pəncərəsi):\n${notes.join('\n')}`);
  if (colors.length) out.push(`Rənglər (Rəng seçimi): ${colors.join('; ')}`);
  else out.push('Rənglər: hamısı standart rəngdədir.');
  if (user && comments) {
    const th = (await visibleComments(user)).filter(t => t.page === `${PAGE.diagrams}/${id}`);
    if (th.length) out.push(`Şərhlər (${th.length}):\n${commentLines(th)}`);
  }
  const row = hesabat ? (await hesabatRows('diagrams')).find(r => String(r.itemId) === String(id)) : null;
  if (row) out.push(`Hesabat sətri: ${rowLine(row)}`);
  return out.join('\n');
}
