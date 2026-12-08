// DiagramSwitcher.jsx
// The chevron next to the diagram's name in the top bar: opens a small list of the
// other İş axışları of the SAME folder (with the numbers Home shows: 2.1, 2.2 …),
// so the admin can jump to the next one without going back to Home.
// Same rules as Home: cancelled diagrams are not listed, numbers follow Home's order.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Check, Search, Folder } from 'lucide-react';
import { api } from '../api/client.js';
import { PROCESS_STATUS_META } from './Status.jsx';
import { useLabels } from '../labels/LabelsContext.jsx';

let cache = { at: 0, data: null };   // the Home list, kept for 20 s so opening it again is instant

const pidOf = g => (g?.parentId == null || g.parentId === '' ? null : Number(g.parentId));

export default function DiagramSwitcher({ processId, onOpen }) {
  const { t } = useLabels();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(cache.data);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const boxRef = useRef(null);
  const searchRef = useRef(null);

  // load (or refresh) the Home list when the menu opens
  useEffect(() => {
    if (!open) return;
    setError('');
    if (cache.data && Date.now() - cache.at < 20000) { setData(cache.data); return; }
    api.listProcesses()
      .then(d => { cache = { at: Date.now(), data: d }; setData(d); })
      .catch(() => setError('Siyahı yüklənmədi'));
  }, [open]);

  // close on outside click / Esc
  useEffect(() => {
    if (!open) return undefined;
    const onDown = e => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    const onKey = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    setTimeout(() => searchRef.current?.focus(), 30);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const view = useMemo(() => {
    if (!data) return null;
    const groups = data.groups || [];
    const procs = (data.processes || []).filter(Boolean);
    const me = procs.find(p => String(p.id) === String(processId));
    if (!me) return { folder: null, items: [] };
    const gid = Number(me.groupId);
    const folder = groups.find(g => Number(g.id) === gid) || null;
    // folder number exactly as Home computes it (position among siblings, up the tree)
    const numberOf = g => {
      const parts = [];
      let cur = g;
      for (let k = 0; cur && k < 20; k++) {
        const pid = pidOf(cur);
        const sib = groups.filter(x => pidOf(x) === pid);
        parts.unshift(sib.findIndex(s => s.id === cur.id) + 1);
        cur = pid != null ? groups.find(x => Number(x.id) === pid) : null;
      }
      return parts.join('.');
    };
    const no = folder ? numberOf(folder) : '';
    const items = procs.filter(p => Number(p.groupId) === gid && p.status !== 'cancelled')
      .map((p, i) => ({ ...p, no: no ? `${no}.${i + 1}` : String(i + 1) }));
    return { folder, no, items };
  }, [data, processId]);

  const shown = useMemo(() => {
    const list = view?.items || [];
    const s = q.trim().toLocaleLowerCase('az');
    if (!s) return list;
    return list.filter(p => `${p.no} ${p.title || ''} ${p.subtitle || ''}`.toLocaleLowerCase('az').includes(s));
  }, [view, q]);

  return (
    <div className="dsw" ref={boxRef}>
      <button
        className={`dsw-toggle ${open ? 'open' : ''}`}
        onClick={() => setOpen(v => !v)}
        title="Bu qovluğun digər iş axışları"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="dsw-pop" role="listbox">
          <div className="dsw-head">
            <Folder size={14} />
            <span className="dsw-folder">{view?.folder ? `${view.no} ${view.folder.name}` : 'Qovluq'}</span>
            {view?.items?.length > 0 && <span className="dsw-count">{view.items.length}</span>}
          </div>
          {(view?.items?.length || 0) > 6 && (
            <div className="dsw-search">
              <Search size={13} />
              <input ref={searchRef} value={q} onChange={e => setQ(e.target.value)} placeholder="Axtar…" />
            </div>
          )}
          <div className="dsw-list">
            {!data && !error && <div className="dsw-empty">Yüklənir…</div>}
            {error && <div className="dsw-empty">{error}</div>}
            {data && view && !view.items.length && <div className="dsw-empty">Bu qovluqda başqa iş axışı yoxdur</div>}
            {shown.map(p => {
              const cur = String(p.id) === String(processId);
              const st = PROCESS_STATUS_META[p.status];
              return (
                <button key={p.id} className={`dsw-item ${cur ? 'current' : ''}`} role="option" aria-selected={cur}
                  onClick={() => { setOpen(false); if (!cur) onOpen?.(p.id); }}>
                  <span className="dsw-no">{p.no}</span>
                  <span className="dsw-title">
                    <b>{p.title || 'Adsız'}</b>
                    {st && <em className={`dsw-st ${st.cls}`}><st.Icon size={11} />{t(st.id, st.default)}</em>}
                  </span>
                  {cur && <Check size={15} className="dsw-check" />}
                </button>
              );
            })}
            {data && view?.items?.length > 0 && !shown.length && <div className="dsw-empty">Tapılmadı</div>}
          </div>
        </div>
      )}
    </div>
  );
}
