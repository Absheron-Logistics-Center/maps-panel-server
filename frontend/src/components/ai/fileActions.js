// fileActions.js: Gemini's actions in Normativ Sənədlər, Şablonlar, Vəzifə Təlimatları (1.9.21).
//
//   file_add      a file attached in the chat goes into a section's folder
//   file_move     a file to another folder
//   file_rename   new title / subtitle
//   file_status   new status
//   file_archive  to the archive (nothing is deleted)
//
// They run like the admin's own clicks (the same /api/pdfs | /api/templates | /api/jobs calls),
// after the admin confirms them, on any page. A section whose "Dəyişir" switch is off refuses.

import { getToken } from '../../api/client.js';
import { aiApi } from '../../api/aiClient.js';

const API_URL = import.meta.env.VITE_API_URL || '';
export const FILE_ACTIONS = new Set(['file_add', 'file_move', 'file_rename', 'file_status', 'file_archive',
  'folder_add', 'folder_rename', 'folder_move', 'folder_delete']);   // folders: 1.9.25
export const SECTION_LABEL = { pdfs: 'Normativ Sənədlər', templates: 'Şablonlar', jobs: 'Vəzifə Təlimatları' };
const STATUS = {
  doc: { progress: 'Planlaşdırılır', prep: 'Hazırlıq prosesində', notdone: 'Müzakirədədir', sign: 'İmza prosesindədir', done: 'Təsdiq edildi', cancelled: 'Ləğv edildi', renew: 'Yeniləcək' },
  jobs: { exists: 'Mövcuddur', missing: 'Mövcud deyil' }
};

async function req(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  const t = getToken();
  if (t) headers.Authorization = `Bearer ${t}`;
  try { const c = sessionStorage.getItem('presence-cid'); if (c) headers['X-MP-Cid'] = c; } catch { /* ignore */ }
  const res = await fetch(`${API_URL}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => null);
  if (!res.ok) throw new Error(j?.error || `Xəta ${res.status}`);
  return j;
}

const norm = s => String(s || '').toLocaleLowerCase('az').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim();
function findGroup(groups, a) {
  if (a.groupId != null) return groups.find(g => String(g.id) === String(a.groupId)) || null;
  const n = norm(a.folder || a.group);
  if (!n) return null;
  return groups.find(g => norm(g.name) === n) || groups.find(g => norm(g.name).includes(n) || n.includes(norm(g.name))) || null;
}
function statusCode(section, v) {
  if (v == null || v === '' || v === 'null') return null;
  const map = section === 'jobs' ? STATUS.jobs : STATUS.doc;
  if (map[v]) return v;
  const n = norm(v);
  return Object.keys(map).find(k => norm(map[k]) === n || norm(map[k]).startsWith(n)) || undefined;
}
const blobToBase64 = b => new Promise((ok, bad) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] || '');
  r.onerror = () => bad(new Error('Fayl oxunmadı'));
  r.readAsDataURL(b);
});

/** describe for the confirm window */
export function describeFileAction(a, lists = {}) {
  const sec = SECTION_LABEL[a.section] || a.section;
  const item = lists[a.section]?.pdfs?.find(p => String(p.id) === String(a.id));
  const name = item ? `"${item.title}"` : `#${a.id}`;
  switch (a.type) {
    case 'file_add': return { title: `${sec}: faylı əlavə et`, detail: `"${a.file || 'fayl'}" → qovluq "${a.folder || a.groupId}", adı "${a.title || a.file || ''}"`, icon: 'plus' };
    case 'file_move': return { title: `${sec}: faylı köçür`, detail: `${name} → qovluq "${a.folder || a.groupId}"`, icon: 'arrow' };
    case 'file_rename': return { title: `${sec}: adı dəyiş`, detail: `${name} → "${a.title || ''}"${a.subtitle ? `, alt başlıq "${a.subtitle}"` : ''}`, icon: 'edit' };
    case 'file_status': {
      const map = a.section === 'jobs' ? STATUS.jobs : STATUS.doc;
      const code = statusCode(a.section, a.status);
      return { title: `${sec}: statusu dəyiş`, detail: `${name} → ${code ? map[code] : 'statussuz'}`, icon: 'edit' };
    }
    case 'file_archive': return { title: `${sec}: arxivə göndər`, detail: `${name} (silinmir, arxivdən qaytarmaq olar)`, icon: 'archive' };
    case 'folder_add': return { title: `${sec}: qovluq yarat`, detail: `"${a.name}"${a.parentName ? ` → "${a.parentName}" qovluğunun içində` : ' (ən üst səviyyədə)'}`, icon: 'folder' };
    case 'folder_rename': return { title: `${sec}: qovluğun adı`, detail: `"${a.oldName || a.groupId}" → "${a.name}"`, icon: 'edit' };
    case 'folder_move': return { title: `${sec}: qovluğu köçür`, detail: `"${a.oldName || a.groupId}" → ${a.parentId == null ? 'ən üst səviyyə' : `"${a.parentName || a.parentId}" qovluğunun içi`}`, icon: 'arrow' };
    case 'folder_delete': return { title: `${sec}: qovluğu sil`, detail: `"${a.oldName || a.groupId}" (içindəki fayllar arxivə köçür)`, icon: 'archive' };
    default: return { title: a.type, detail: '', icon: 'sparkles' };
  }
}

/**
 * Runs the confirmed file actions. attachments: the chat's attached files (newest first).
 * Returns result lines for the chat.
 */
export async function runFileActions(actions, { features = {}, attachments = [] } = {}) {
  const lines = [];
  const lists = {};
  const list = async s => (lists[s] ||= await req('GET', `/api/${s}`));
  for (const a of actions) {
    const sec = a.section;
    const label = SECTION_LABEL[sec];
    try {
      if (!label) throw new Error(`naməlum bölmə "${sec}"`);
      if (features[`${sec}Write`] === false || features[`${sec}Read`] === false) throw new Error('bu bölmədə dəyişiklik üçün Gemini-nin icazəsi yoxdur (developer söndürüb)');
      const data = await list(sec);
      // folders (1.9.25): the same calls as the page's own "+ Qovluq", rename and archive buttons
      if (a.type.startsWith('folder_')) {
        const g = a.groupId != null ? (data.groups || []).find(x => String(x.id) === String(a.groupId)) : null;
        if (a.type !== 'folder_add' && !g) throw new Error('qovluq tapılmadı');
        if (a.type === 'folder_add') {
          const made = await req('POST', `/api/${sec}/group`, { name: String(a.name || 'Yeni qovluq'), parentId: a.parentId ?? null });
          lines.push(`${label}: "${made.name}" qovluğu yaradıldı${a.parentName ? `, "${a.parentName}" qovluğunun içində` : ''}.`);
        } else if (a.type === 'folder_rename') {
          await req('PUT', `/api/${sec}/group/${g.id}`, { name: String(a.name) });
          lines.push(`${label}: "${g.name}" qovluğunun adı "${a.name}" oldu.`);
        } else if (a.type === 'folder_move') {
          await req('PUT', `/api/${sec}/group/${g.id}`, { parentId: a.parentId ?? null });
          lines.push(`${label}: "${g.name}" qovluğu ${a.parentId == null ? 'ən üst səviyyəyə' : `"${a.parentName || ''}" qovluğunun içinə`} köçürüldü.`);
        } else {
          const r = await req('DELETE', `/api/${sec}/group/${g.id}`);
          lines.push(`${label}: "${g.name}" qovluğu silindi${r?.deletedPdfs ? `, ${r.deletedPdfs} fayl arxivə köçdü` : ''}.`);
        }
        lists[sec] = null;
        continue;
      }
      const item = a.id != null ? (data.pdfs || []).find(p => String(p.id) === String(a.id)) : null;
      if (a.type !== 'file_add' && !item) throw new Error(`#${a.id} faylı tapılmadı (arxivdə ola bilər)`);
      if (a.type === 'file_add') {
        const g = findGroup(data.groups || [], a);
        if (!g) throw new Error(`"${a.folder || a.groupId}" qovluğu yoxdur. Qovluqlar: ${(data.groups || []).map(x => x.name).join(', ')}`);
        const want = norm(a.file);
        const att = attachments.find(x => norm(x.name) === want) || attachments.find(x => want && norm(x.name).includes(want)) || (attachments.length === 1 ? attachments[0] : null);
        if (!att) throw new Error(`söhbətdə "${a.file || ''}" adlı fayl yoxdur`);
        if (!att.stored) throw new Error(`"${att.name}" serverdə saxlanmayıb: faylı yenidən əlavə edin`);
        const blob = await aiApi.output(att.stored);
        const made = await req('POST', `/api/${sec}`, {
          title: String(a.title || att.name.replace(/\.[a-z0-9]{2,5}$/i, '')),
          subtitle: a.subtitle || '', filename: att.name, dataBase64: await blobToBase64(blob), groupId: g.id
        });
        lines.push(`${label}: "${made.title}" faylı "${g.name}" qovluğuna əlavə edildi.`);
      } else if (a.type === 'file_move') {
        const g = findGroup(data.groups || [], a);
        if (!g) throw new Error(`"${a.folder || a.groupId}" qovluğu yoxdur. Qovluqlar: ${(data.groups || []).map(x => x.name).join(', ')}`);
        await req('PUT', `/api/${sec}/${item.id}`, { groupId: g.id });
        lines.push(`${label}: "${item.title}" → "${g.name}" qovluğuna köçürüldü.`);
      } else if (a.type === 'file_rename') {
        const body = {};
        if (a.title) body.title = String(a.title);
        if (a.subtitle != null) body.subtitle = String(a.subtitle);
        await req('PUT', `/api/${sec}/${item.id}`, body);
        lines.push(`${label}: "${item.title}" adı "${a.title || item.title}" oldu.`);
      } else if (a.type === 'file_status') {
        const code = statusCode(sec, a.status);
        if (code === undefined) throw new Error(`"${a.status}" statusu yoxdur`);
        await req('PUT', `/api/${sec}/${item.id}/status`, { status: code });
        const map = sec === 'jobs' ? STATUS.jobs : STATUS.doc;
        lines.push(`${label}: "${item.title}" statusu: ${code ? map[code] : 'statussuz'}.`);
      } else if (a.type === 'file_archive') {
        await req('POST', `/api/${sec}/${item.id}/archive`);
        lines.push(`${label}: "${item.title}" arxivə göndərildi.`);
      }
      lists[sec] = null;                               // the list changed: read it again for the next action
    } catch (e) {
      lines.push(`${label || sec}: alınmadı: ${e.message}`);
    }
  }
  try { window.dispatchEvent(new CustomEvent('mp-files-changed', { detail: { sections: [...new Set(actions.map(a => a.section))] } })); } catch { /* ignore */ }
  return lines;
}

/** a section's folders and files, as its page reads them (quick commands keep a copy: quick/quickActions.js) */
export const listSection = sec => req('GET', `/api/${sec}`);
