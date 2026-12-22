// SentencesView.jsx: every sentence form of the quick commands, numbered and checked (1.9.29).
// Sentence #n is made from its number (quickSentences.js), so all of them can be paged: each row on the
// page is checked with the real matcher (✓ understood as meant, ✗ not). Search scans them in batches.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, Check, X, Play, Square } from 'lucide-react';
import { buildTemplates, sentenceAt, fits } from './quickSentences.js';
import { classify } from './quickDryRun.js';
import { clean } from '../ai/quick/quickCommands.js';

const PER = 40;
const fmt = v => Math.round(v).toLocaleString('az').replace(/,/g, ' ');

export default function SentencesView({ env, extras, onTry }) {
  const built = useMemo(() => (env ? buildTemplates(env) : null), [env, extras]);
  const [only, setOnly] = useState('');
  const [page, setPage] = useState(0);
  const [jump, setJump] = useState('');
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);           // { rows, scanned, done }
  const stopRef = useRef(false);
  useEffect(() => { setPage(0); setFound(null); }, [only, built]);
  if (!built) return <p className="upd-muted">Siyahı yüklənir…</p>;

  const size = only ? built.templates.find(t => t.id === only)?.size || 0 : built.total;
  const pages = Math.max(1, Math.ceil(size / PER));
  const rows = [];
  if (!found) for (let i = page * PER; i < Math.min(size, (page + 1) * PER); i++) { const s = sentenceAt(built, i, only || null); if (s) rows.push(s); }
  const shown = (found ? found.rows : rows).map(s => ({ ...s, got: classify(s.text, env, extras) }));

  async function search() {
    const want = clean(q);
    if (!want) { setFound(null); return; }
    stopRef.current = false;
    const out = [];
    let i = 0;
    setFound({ rows: [], scanned: 0, done: false });
    while (i < size && out.length < 200 && !stopRef.current) {
      const end = Math.min(size, i + 20000);
      for (; i < end && out.length < 200; i++) { const s = sentenceAt(built, i, only || null); if (s && clean(s.text).includes(want)) out.push(s); }
      setFound({ rows: [...out], scanned: i, done: false });
      await new Promise(r => setTimeout(r, 0));           // keep the window responsive
    }
    setFound({ rows: out, scanned: i, done: true });
  }

  return (
    <div className="qcw-sent">
      <div className="qcw-tools">
        <select value={only} onChange={e => setOnly(e.target.value)} aria-label="Əmr növü">
          <option value="">Hamısı ({fmt(built.total)})</option>
          {built.templates.map(t => <option key={t.id} value={t.id}>{t.label} ({fmt(t.size)})</option>)}
        </select>
        <div className="qcs-search"><Search size={14} aria-hidden="true" />
          <input value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && search()} placeholder="Cümlələrdə axtar (məs. hüquq, təsdiq, klasör)…" aria-label="Cümlələrdə axtar" /></div>
        {found && !found.done
          ? <button type="button" className="upd-btn" onClick={() => { stopRef.current = true; }}><Square size={13} /> Dayan</button>
          : <button type="button" className="upd-btn" onClick={search}><Play size={13} /> Axtar</button>}
        {found && <button type="button" className="upd-btn" onClick={() => { stopRef.current = true; setFound(null); setQ(''); }}><X size={13} /> Təmizlə</button>}
      </div>
      {found && <p className="qcs-hint">{fmt(found.rows.length)} tapıldı{found.rows.length >= 200 ? ' (ilk 200)' : ''} · {fmt(found.scanned)} / {fmt(size)} cümlə baxıldı{found.done ? '' : '…'}</p>}
      <div className="qcw-rows" role="list">
        {shown.map(s => {
          const ok = fits(s.got, s);
          return (
            <div key={s.n} className="qcw-row" role="listitem">
              <span className="qcw-num">#{fmt(s.n + 1)}</span>
              <button type="button" className="qcw-text" title="Sınağa qoy" onClick={() => onTry?.(s.text)}>{s.text}</button>
              <span className="qcw-does">{s.does}</span>
              <span className={`qcw-ok ${ok ? 'y' : 'n'}`} title={ok ? 'Başa düşür' : `Gözlənilən: ${s.expect} · alınan: ${s.got || 'Gemini'}`}>{ok ? <Check size={13} /> : <X size={13} />}</span>
            </div>
          );
        })}
        {!shown.length && <p className="upd-muted">Heç nə yoxdur.</p>}
      </div>
      {!found && (
        <div className="qcw-pager">
          <button type="button" className="upd-btn" disabled={page <= 0} onClick={() => setPage(p => Math.max(0, p - 1))} aria-label="Əvvəlki səhifə"><ChevronLeft size={14} /></button>
          <span>Səhifə {fmt(page + 1)} / {fmt(pages)}</span>
          <button type="button" className="upd-btn" disabled={page >= pages - 1} onClick={() => setPage(p => Math.min(pages - 1, p + 1))} aria-label="Növbəti səhifə"><ChevronRight size={14} /></button>
          <input className="qcw-jump" value={jump} onChange={e => setJump(e.target.value.replace(/\D/g, ''))}
            onKeyDown={e => { if (e.key === 'Enter' && jump) { setPage(Math.min(pages - 1, Math.max(0, Number(jump) - 1))); setJump(''); } }} placeholder="Səhifəyə keç" aria-label="Səhifə nömrəsi" />
          <button type="button" className="upd-btn" onClick={() => setPage(Math.floor(Math.random() * pages))}>Təsadüfi səhifə</button>
        </div>
      )}
    </div>
  );
}
