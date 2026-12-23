// selfcheck/SelfCheck.jsx
// The developer's self-check of a newly installed version.
//   <SelfCheckAuto />  (developer only) runs the check by itself the first time this version is
//                      opened, shows a small card with the progress and then the result
//   <SelfCheckReport version onClose />  the full list: problems first, by diagram
//   window event 'mp-selfcheck-open' { version } opens the report; 'mp-selfcheck-run' runs again
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertTriangle, XCircle, X, RotateCcw, ListChecks } from 'lucide-react';
// 1.9.36: the app's own loader in place of the spinning circle
import Loader2 from '../components/loader/MpLoader.jsx';
import { systemApi } from '../api/systemClient.js';
import { runSelfCheck, myUiVersion } from './runner.js';
import './selfcheck.css';

export function SelfCheckAuto() {
  const [run, setRun] = useState(null);       // progress while running
  const [result, setResult] = useState(null); // the finished result (card)
  const [open, setOpen] = useState(null);     // version whose report is open
  const ctl = useRef(null);
  const version = myUiVersion();

  async function start() {
    if (ctl.current) return;
    ctl.current = new AbortController();
    setResult(null);
    setRun({ done: 0, total: 1, ok: 0, warn: 0, fail: 0, current: '' });
    try {
      const r = await runSelfCheck({ signal: ctl.current.signal, onProgress: p => setRun(p) });
      setResult(r);
      window.dispatchEvent(new CustomEvent('mp-selfcheck-done', { detail: r }));
    } finally { ctl.current = null; setRun(null); }
  }

  // first time this version is opened (and has no result yet): check it by itself
  useEffect(() => {
    if (version === 'dev') return undefined;
    let alive = true;
    const t = setTimeout(async () => {
      const all = await systemApi.selfChecks().catch(() => null);
      if (alive && all && !all.results?.[version]) start();
    }, 4000);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onOpen = e => setOpen(e.detail?.version || version);
    const onRun = () => start();
    window.addEventListener('mp-selfcheck-open', onOpen);
    window.addEventListener('mp-selfcheck-run', onRun);
    return () => { window.removeEventListener('mp-selfcheck-open', onOpen); window.removeEventListener('mp-selfcheck-run', onRun); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // an all-green result goes away by itself after a while
  useEffect(() => {
    if (!result || result.fail || result.warn) return undefined;
    const t = setTimeout(() => setResult(null), 15000);
    return () => clearTimeout(t);
  }, [result]);

  return (
    <>
      {(run || result) && createPortal(
        <div className={`sc-card ${result ? (result.fail ? 'bad' : result.warn ? 'meh' : 'good') : ''}`} role="status">
          {run ? (
            <>
              <div className="sc-card-row">
                <Loader2 size={16} className="sc-spin" />
                <b>{version} yoxlanılır</b>
                <span className="sc-num">{run.done} / {run.total}</span>
                <button type="button" className="sc-x" title="Dayandır" onClick={() => ctl.current?.abort()}><X size={14} /></button>
              </div>
              <span className="sc-bar"><i style={{ width: `${Math.min(100, Math.round((run.done / Math.max(1, run.total)) * 100))}%` }} /></span>
              <div className="sc-card-sub">
                <span className="sc-c ok">{run.ok}</span><span className="sc-c warn">{run.warn}</span><span className="sc-c fail">{run.fail}</span>
                <span className="sc-cur">{run.current}</span>
              </div>
            </>
          ) : (
            <>
              <div className="sc-card-row">
                {result.fail ? <XCircle size={17} /> : result.warn ? <AlertTriangle size={17} /> : <CheckCircle2 size={17} />}
                <b>
                  {result.aborted ? 'Yoxlama dayandırıldı' : result.fail ? `${result.fail} xəta tapıldı` : result.warn ? 'İşləyir, qeydlər var' : 'Hər şey işləyir'}
                </b>
                <button type="button" className="sc-x" title="Bağla" onClick={() => setResult(null)}><X size={14} /></button>
              </div>
              <div className="sc-card-sub">
                {result.total} yoxlama, {result.groups} bölmə, {Math.round(result.ms / 1000)} s
                {result.warn > 0 && `, ${result.warn} qeyd`}
              </div>
              <div className="sc-card-actions">
                <button type="button" className="sc-btn" onClick={() => setOpen(result.version)}><ListChecks size={14} /> Ətraflı</button>
                <button type="button" className="sc-btn ghost" onClick={start}><RotateCcw size={13} /> Yenidən</button>
              </div>
            </>
          )}
        </div>,
        document.body
      )}
      {open && <SelfCheckReport version={open} onClose={() => setOpen(null)} onRerun={open === version ? start : null} />}
    </>
  );
}

export function SelfCheckReport({ version, onClose, onRerun }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('fail');
  useEffect(() => {
    systemApi.selfChecks().then(all => setData(all?.results?.[version] || null)).catch(e => setErr(e.message));
  }, [version]);
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  useEffect(() => { if (data) setTab(data.fail ? 'fail' : data.warn ? 'warn' : 'fail'); }, [data]);

  const groups = useMemo(() => {
    const m = new Map();
    for (const p of data?.problems || []) {
      if (tab !== 'all' && p.status !== tab) continue;
      if (!m.has(p.group)) m.set(p.group, []);
      m.get(p.group).push(p);
    }
    return [...m.entries()];
  }, [data, tab]);

  return createPortal(
    <div className="sc-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sc-sheet" role="dialog" aria-modal="true" aria-label="Yoxlama">
        <div className="sc-head">
          <ListChecks size={17} />
          <h3>Yoxlama: {version}</h3>
          <button type="button" className="sc-x" onClick={onClose} aria-label="Bağla"><X size={17} /></button>
        </div>
        <div className="sc-body">
          {err && <p className="sc-muted">{err}</p>}
          {!data && !err && <p className="sc-muted">Bu versiya hələ yoxlanmayıb. Yeni ekranı açanda özü yoxlanacaq.</p>}
          {data && (
            <>
              <div className="sc-sum">
                <div className="sc-tile ok"><b>{data.ok}</b><span>işləyir</span></div>
                <div className="sc-tile warn"><b>{data.warn}</b><span>qeyd</span></div>
                <div className="sc-tile fail"><b>{data.fail}</b><span>xəta</span></div>
                <div className="sc-tile"><b>{data.total}</b><span>cəmi, {Math.round(data.ms / 1000)} s</span></div>
              </div>
              <p className="sc-muted">
                {new Date(data.at).toLocaleString('az-AZ')}. Server səhifələri, hər diaqram, hər fiqur, hər ox, panel adları,
                Çap et (bütöv, səhifələrə böl, portret), Word / PDF şəkli, Excel və JSON faylları yoxlanılır. Heç nə dəyişdirilmir.
              </p>
              <div className="sc-tabs">
                <button type="button" className={tab === 'fail' ? 'on' : ''} onClick={() => setTab('fail')}>Xətalar ({data.fail})</button>
                <button type="button" className={tab === 'warn' ? 'on' : ''} onClick={() => setTab('warn')}>Qeydlər ({data.warn})</button>
                <button type="button" className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>Hamısı</button>
              </div>
              {groups.length === 0 ? (
                <p className="sc-empty"><CheckCircle2 size={16} /> {tab === 'fail' ? 'Xəta yoxdur.' : tab === 'warn' ? 'Qeyd yoxdur.' : 'Problem yoxdur.'}</p>
              ) : groups.map(([g, list]) => (
                <div key={g} className="sc-group">
                  <h4>{g}</h4>
                  <ul>
                    {list.map((p, i) => (
                      <li key={i} className={p.status}>
                        {p.status === 'fail' ? <XCircle size={14} /> : <AlertTriangle size={14} />}
                        <span className="sc-n">{p.name}</span>
                        <span className="sc-d">{p.detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </>
          )}
        </div>
        {onRerun && (
          <div className="sc-foot">
            <button type="button" className="sc-btn" onClick={() => { onClose(); onRerun(); }}><RotateCcw size={14} /> Yenidən yoxla</button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
