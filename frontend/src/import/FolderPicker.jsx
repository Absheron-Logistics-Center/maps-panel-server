// FolderPicker.jsx: the import window's folder field. A button with the chosen folder (and its
// parent), opening a list of every folder as a tree, with search and keyboard (↑ ↓ Enter Esc).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Folder, FolderOpen, ChevronDown, Check, Search } from 'lucide-react';

export default function FolderPicker({ options, value, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const wrap = useRef(null);
  const list = useRef(null);

  const byId = useMemo(() => new Map(options.map(o => [String(o.g.id), o])), [options]);
  const parentName = (o) => {
    const pid = o?.g.parentId;
    return pid != null && pid !== 0 ? byId.get(String(pid))?.g.name || '' : '';
  };
  const cur = byId.get(String(value)) || null;
  const norm = (s) => String(s || '').toLocaleLowerCase('az');
  const shown = useMemo(() => (q.trim() ? options.filter(o => norm(o.g.name).includes(norm(q.trim()))) : options), [q, options]);

  useEffect(() => {
    if (!open) return undefined;
    const i = Math.max(0, shown.findIndex(o => String(o.g.id) === String(value)));
    setHi(i);
    const down = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', down);
    return () => document.removeEventListener('mousedown', down);
  }, [open]);
  useEffect(() => { setHi(0); }, [q]);
  useEffect(() => {
    const el = list.current?.children[hi];
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [hi, open]);

  const pick = (o) => { onChange(String(o.g.id)); setOpen(false); setQ(''); };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(shown.length - 1, h + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (shown[hi]) pick(shown[hi]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };

  return (
    <div className="fp" ref={wrap}>
      <button type="button" className={`fp-btn ${open ? 'on' : ''}`} onClick={() => setOpen(v => !v)} disabled={disabled}
        aria-haspopup="listbox" aria-expanded={open}>
        <Folder size={16} className="fp-ico" />
        <span className="fp-val">
          {cur ? <><b>{cur.g.name}</b>{parentName(cur) && <small>{parentName(cur)}</small>}</> : <b className="fp-none">Qovluq seçin</b>}
        </span>
        <ChevronDown size={15} className="fp-chev" />
      </button>
      {open && (
        <div className="fp-pop">
          <label className="fp-search">
            <Search size={14} />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Qovluq axtar" aria-label="Qovluq axtar" />
          </label>
          <ul className="fp-list" role="listbox" ref={list}>
            {shown.map((o, i) => {
              const sel = String(o.g.id) === String(value);
              return (
                <li key={o.g.id} role="option" aria-selected={sel}
                  className={`${i === hi ? 'hi' : ''} ${sel ? 'sel' : ''}`}
                  style={{ paddingLeft: 10 + (q.trim() ? 0 : o.depth * 18) }}
                  onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); pick(o); }}>
                  {sel ? <FolderOpen size={15} /> : <Folder size={15} />}
                  <span className="fp-name">{o.g.name}{q.trim() && parentName(o) ? <small> · {parentName(o)}</small> : null}</span>
                  {sel && <Check size={14} className="fp-check" />}
                </li>
              );
            })}
            {!shown.length && <li className="fp-empty">Belə qovluq yoxdur</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
