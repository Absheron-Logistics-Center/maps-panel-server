// OpenList.jsx (1.9.33): the popup under "N açıq şərh" (design A of 22.12.2026):
// a search box and the open comments of this page, newest first. Click one: the popup
// closes and the page jumps to it (jumpTo.js). With one open comment there is no popup,
// unless its spot cannot be shown (1.9.35): then the list says so under it.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, MapPin, Lock } from 'lucide-react';
import { placeOf } from './jumpTo.js';
import './jump.css';

const fold = s => String(s || '').toLocaleLowerCase('az').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ə/g, 'e').replace(/ı/g, 'i');

export default function OpenList({ threads, colorOf, textOn, initial, when, onPick, onClose, anchorEl, missingId }) {
  const [q, setQ] = useState('');
  const box = useRef(null);
  const input = useRef(null);
  const rows = useMemo(() => threads
    .map(t => ({ t, place: placeOf(t) }))
    .sort((x, y) => String(y.t.at || '').localeCompare(String(x.t.at || ''))), [threads]);
  const shown = useMemo(() => {
    const f = fold(q.trim());
    if (!f) return rows;
    return rows.filter(({ t, place }) => fold(`${t.name} ${t.text} ${place} ${(t.replies || []).map(r => r.text).join(' ')}`).includes(f));
  }, [rows, q]);

  useEffect(() => {
    input.current?.focus();
    const off = e => { if (!box.current?.contains(e.target) && !anchorEl?.contains(e.target)) onClose(); };
    const key = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', off);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', key); };
  }, [onClose, anchorEl]);

  // under the chip, kept inside the window
  const r = anchorEl?.getBoundingClientRect();
  const left = r ? Math.max(8, Math.min(r.left, window.innerWidth - 348)) : 8;
  const top = r ? r.bottom + 6 : 60;

  return (
    <div className="cmj-pop" ref={box} style={{ left, top }} role="dialog" aria-label="Açıq şərhlər">
      <label className="cmj-search">
        <Search size={14} aria-hidden="true" />
        <input ref={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Şərhlərdə axtar..."
          onKeyDown={e => { if (e.key === 'Enter' && shown[0]) onPick(shown[0].t); }} />
      </label>
      <div className="cmj-list">
        {shown.map(({ t, place }) => {
          const c = colorOf(t);
          return (
            <button type="button" key={t.id} className="cmj-row" onClick={() => onPick(t)}>
              <span className="cmj-av" style={{ background: c, color: textOn(c) }}>{initial(t.name)}</span>
              <span className="cmj-body">
                <span className="cmj-head"><b>{t.name}</b><i>{when(t.at)}</i>{t.to?.length > 0 && <Lock size={11} aria-label="Şəxsi" />}</span>
                <span className="cmj-text">{t.text}</span>
                <span className="cmj-place"><MapPin size={11} aria-hidden="true" />{place}{t.replies?.length ? ` · ${t.replies.length} cavab` : ''}</span>
                {missingId === t.id && (
                  <span className="cmj-missing">Bu şərhin yeri indi ekranda deyil{t.page === '*ai' ? ': yazıldığı Gemini söhbətini tarixçədən açın' : ''}.</span>
                )}
              </span>
            </button>
          );
        })}
        {!shown.length && <div className="cmj-empty">Heç nə tapılmadı</div>}
      </div>
    </div>
  );
}
