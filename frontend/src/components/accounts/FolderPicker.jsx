// FolderPicker.jsx (1.9.44): in the account form, for an İstifadəçi (design A of 23.12.2026):
// the "Hamısı / N qovluq" button on each section row, and under it that section's folders to tick.
// value: null = every folder (also folders made later); an array of folder ids = only those
// (a ticked folder includes its subfolders). The server does the hiding (backend/services/devOnly.js).
// The developer's test folders are not offered.
import { useEffect, useMemo, useState } from 'react';
import { Folder, ChevronDown, ChevronUp, Check, Search } from 'lucide-react';
import { api } from '../../api/client.js';
import { pdfsApi } from '../../api/pdfsClient.js';
import { templatesApi } from '../../api/templatesClient.js';
import { jobsApi } from '../../api/jobsClient.js';
import { MpLoader } from '../loader/MpLoader.jsx';
import './folderPicker.css';

const LOADERS = { diagrams: () => api.listProcesses(), pdfs: () => pdfsApi.list(), templates: () => templatesApi.list(), jobs: () => jobsApi.list() };
const cache = {};
const pidOf = g => (g?.parentId == null || g.parentId === '' ? null : Number(g.parentId));

function useGroups(kind, open) {
  const [groups, setGroups] = useState(cache[kind] || null);
  useEffect(() => {
    if (!open || cache[kind]) return;
    LOADERS[kind]?.().then(d => { cache[kind] = (d?.groups || []).filter(g => !g.devOnly); setGroups(cache[kind]); }).catch(() => setGroups([]));
  }, [kind, open]);
  return groups;
}

/** The button on the section row. */
export function FolderButton({ value, open, onToggle, disabled }) {
  const n = Array.isArray(value) ? value.length : null;
  return (
    <button type="button" className={`fp-btn ${open ? 'open' : ''} ${n != null ? 'limited' : ''}`} onClick={onToggle} disabled={disabled}
      aria-expanded={open} title={n == null ? 'Bütün qovluqlar' : `${n} qovluq seçilib`}>
      <Folder size={13} aria-hidden="true" />
      <span>{n == null ? 'Hamısı' : `${n} qovluq`}</span>
      {open ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
    </button>
  );
}

/** The folder list under the section row. */
export function FolderList({ kind, value, onChange }) {
  const groups = useGroups(kind, true);
  const [q, setQ] = useState('');
  const chosen = useMemo(() => new Set((value || []).map(Number)), [value]);
  const all = value == null;

  // folders in Home's order, with Home's numbers (1, 1.1, 2 …)
  const rows = useMemo(() => {
    if (!groups) return [];
    const out = [];
    const walk = (pid, prefix, depth) => {
      groups.filter(g => pidOf(g) === pid).forEach((g, i) => {
        const no = prefix ? `${prefix}.${i + 1}` : String(i + 1);
        out.push({ g, no, depth });
        walk(Number(g.id), no, depth + 1);
      });
    };
    walk(null, '', 0);
    return out;
  }, [groups]);
  // a folder whose parent is ticked is included already
  const coveredByParent = g => {
    let p = pidOf(g);
    for (let k = 0; p != null && k < 40; k++) { if (chosen.has(p)) return true; p = pidOf(groups.find(x => Number(x.id) === p)); }
    return false;
  };
  const shown = q.trim() ? rows.filter(r => `${r.no} ${r.g.name}`.toLocaleLowerCase('az').includes(q.trim().toLocaleLowerCase('az'))) : rows;

  const flip = id => {
    const n = new Set(chosen);
    if (n.has(id)) n.delete(id); else n.add(id);
    onChange([...n]);
  };

  return (
    <div className="fp-list">
      <label className="fp-row fp-all">
        <input type="checkbox" checked={all} onChange={e => onChange(e.target.checked ? null : [])} />
        <span className="fp-box">{all && <Check size={11} strokeWidth={3} />}</span>
        <span>Hamısı <small>(sonra yaranan qovluqlar da)</small></span>
      </label>
      {!all && rows.length > 8 && (
        <div className="fp-search"><Search size={13} aria-hidden="true" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Qovluq axtar..." /></div>
      )}
      {!groups && <div className="fp-empty"><MpLoader size={13} label="Yüklənir…" /></div>}
      {groups && !rows.length && <div className="fp-empty">Bu bölmədə qovluq yoxdur</div>}
      {!all && shown.map(({ g, no, depth }) => {
        const id = Number(g.id);
        const viaParent = !chosen.has(id) && coveredByParent(g);
        const on = chosen.has(id) || viaParent;
        return (
          <label key={id} className={`fp-row ${viaParent ? 'via' : ''}`} style={{ paddingLeft: 12 + depth * 18 }}
            title={viaParent ? 'Üst qovluq seçildiyi üçün daxildir' : undefined}>
            <input type="checkbox" checked={on} disabled={viaParent} onChange={() => flip(id)} />
            <span className="fp-box">{on && <Check size={11} strokeWidth={3} />}</span>
            <span className="fp-no">{no}</span>
            <span className="fp-name">{g.name}</span>
          </label>
        );
      })}
      {!all && chosen.size === 0 && groups && rows.length > 0 && <div className="fp-warn">Heç bir qovluq seçilməyib: bu bölmədə heç nə görməyəcək.</div>}
    </div>
  );
}
