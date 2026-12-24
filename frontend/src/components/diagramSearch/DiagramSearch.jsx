// DiagramSearch.jsx (2.2.23): find a step on the open diagram by its number ("23", "3.1", "B.2")
// or by its text, next to the zoom box. Enter / a click scrolls the diagram to the step and
// lets it glow for 2 seconds; ↑ ↓ move through the list, Esc clears.
//   variant "bar"   – editor (Redaktə): the box is always there, the list opens under it (design C)
//   variant "float" – view mode: a small faded search button beside the zoom box; a click turns it
//                     into the same box and list (design B → C); it folds back when left empty.
//   variant "drop"  – editor with the side panel open (no room): the search button stays a button and
//                     opens a small panel under it with the box and the list (design B)
// Ctrl+F opens / focuses it.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import './diagramSearch.css';

const GLOW_MS = 2000;
const low = s => String(s ?? '').toLocaleLowerCase('az');
const oneLine = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const ID_LIKE = /^[0-9a-z]+(\.[0-9a-z]*)*$/i;

function findSteps(process, q) {
  const t = q.trim();
  if (!t) return [];
  const lq = low(t);
  const idQ = ID_LIKE.test(t) && t.length <= 8;
  const out = [];
  for (const n of process?.nodes || []) {
    const id = String(n.id), text = oneLine(n.text);
    let rank = -1;
    if (idQ && low(id) === lq) rank = 0;
    else if (idQ && low(id).startsWith(lq) && /^\d/.test(t) === /^\d/.test(id)) rank = 1;
    else if (t.length >= 2 && low(text).includes(lq)) rank = 2;
    if (rank >= 0) out.push({ n, id, text, rank });
  }
  const num = s => s.split('.').map(p => (/^\d+$/.test(p) ? Number(p) : p));
  out.sort((a, b) => a.rank - b.rank || (() => {
    const x = num(a.id), y = num(b.id);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if (x[i] === undefined) return -1; if (y[i] === undefined) return 1;
      if (x[i] !== y[i]) return typeof x[i] === 'number' && typeof y[i] === 'number' ? x[i] - y[i] : String(x[i]).localeCompare(String(y[i]));
    }
    return 0;
  })());
  return out.slice(0, 8);
}

function Marked({ text, q }) {
  const lq = low(q.trim());
  const i = lq.length >= 2 ? low(text).indexOf(lq) : -1;
  const shown = text.length > 70 ? `${text.slice(0, 70)}…` : text;
  if (i < 0 || i >= shown.length) return <>{shown}</>;
  return <>{shown.slice(0, i)}<mark>{shown.slice(i, i + lq.length)}</mark>{shown.slice(i + lq.length)}</>;
}

export function scrollToStep(id) {
  const el = document.querySelector(`.diagram-container .node[data-nid="${CSS.escape(String(id))}"]`);
  if (!el) return false;
  el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  el.classList.remove('ds-hit');
  void el.offsetWidth;                       // the glow restarts when the same step is picked again
  el.classList.add('ds-hit');
  setTimeout(() => el.classList.remove('ds-hit'), GLOW_MS + 100);
  return true;
}

export default function DiagramSearch({ process, variant = 'bar' }) {
  const float = variant === 'float' || variant === 'drop';
  const drop = variant === 'drop';
  const [open, setOpen] = useState(!float);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const [focus, setFocus] = useState(false);
  const input = useRef(null);
  const wrap = useRef(null);
  const found = useMemo(() => findSteps(process, q), [process, q]);
  useEffect(() => { setHi(0); }, [q]);
  // 2.2.24: the editor's box folds into the button while the side panel is open (no second row)
  useEffect(() => { if (!float) setOpen(true); else if (drop || !q.trim()) setOpen(false); }, [float, drop]);   // eslint-disable-line react-hooks/exhaustive-deps
  // a click outside: the list closes (and the view-mode box folds back when empty)
  useEffect(() => {
    if (!focus && !(float && open)) return undefined;
    const away = e => { if (wrap.current && !wrap.current.contains(e.target)) { setFocus(false); if (drop || (float && !q.trim())) setOpen(false); } };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [focus, float, drop, open, q]);

  // Ctrl+F: the diagram's own search instead of the browser's
  useEffect(() => {
    const onKey = e => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        setOpen(true); setFocus(true);
        setTimeout(() => { input.current?.focus(); input.current?.select(); }, 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pick = (r) => { if (r && scrollToStep(r.n.id)) { setHi(found.indexOf(r)); setFocus(false); input.current?.blur(); if (drop) setOpen(false); } };
  const showList = focus && q.trim().length > 0;

  if (float && !open) {
    return (
      <button type="button" className="ds-btn" title="Diaqramda axtar (nömrə və ya mətn)" aria-label="Diaqramda axtar"
        onMouseDown={e => e.stopPropagation()}
        onClick={() => { setOpen(true); setFocus(true); setTimeout(() => input.current?.focus(), 0); }}>
        <Search size={15} />
      </button>
    );
  }
  const box = (
      <label className="ds-box">
        <Search size={14} aria-hidden="true" />
        <input
          ref={input} type="text" value={q} placeholder="Addım: nömrə və ya mətn"
          aria-label="Diaqramda axtar"
          onChange={e => { setQ(e.target.value); setFocus(true); }}
          onFocus={() => setFocus(true)}
          onKeyDown={e => {
            e.stopPropagation();
            if (e.key === 'ArrowDown' && found.length) { e.preventDefault(); setHi(i => (i + 1) % found.length); }
            else if (e.key === 'ArrowUp' && found.length) { e.preventDefault(); setHi(i => (i - 1 + found.length) % found.length); }
            else if (e.key === 'Enter') { e.preventDefault(); pick(found[hi] || found[0]); }
            else if (e.key === 'Escape') { e.preventDefault(); setQ(''); setFocus(false); e.currentTarget.blur(); if (float) setOpen(false); }
          }}
        />
        {q.trim() && <span className="ds-count">{found.length ? `${found.length} tapıldı` : 'yoxdur'}</span>}
        {(q || float) && (
          <button type="button" className="ds-x" aria-label="Təmizlə" title="Təmizlə"
            onClick={() => { setQ(''); if (float) { setOpen(false); setFocus(false); } else input.current?.focus(); }}><X size={13} /></button>
        )}
      </label>
  );
  const list = (drop ? q.trim().length > 0 : showList) && (
        <div className="ds-list" role="listbox" aria-label="Tapılan addımlar">
          {found.length ? found.map((r, i) => (
            <button key={r.id} type="button" role="option" aria-selected={i === hi} className={`ds-row ${i === hi ? 'on' : ''}`}
              onMouseEnter={() => setHi(i)} onMouseDown={e => e.preventDefault()} onClick={() => pick(r)}>
              <span className="ds-num">{r.id}</span>
              <span className="ds-text">{r.text ? <Marked text={r.text} q={q} /> : <em>mətnsiz</em>}</span>
              <small>{(process.lanes || []).find(l => l.id === r.n.laneId)?.label || ''}</small>
            </button>
          )) : <div className="ds-none">Belə addım yoxdur</div>}
        </div>
  );
  if (drop) {
    return (
      <div className="ds-wrap drop" ref={wrap} onMouseDown={e => e.stopPropagation()}>
        <button type="button" className="ds-btn on" aria-expanded="true" title="Bağla" aria-label="Axtarışı bağla"
          onClick={() => { setOpen(false); setFocus(false); setQ(''); }}><Search size={15} /></button>
        <div className="ds-pop" role="dialog" aria-label="Diaqramda axtar">{box}{list}</div>
      </div>
    );
  }
  return (
    <div className={`ds-wrap ${float ? 'float' : 'bar'}`} ref={wrap} onMouseDown={e => e.stopPropagation()}>
      {box}
      {list}
    </div>
  );
}
