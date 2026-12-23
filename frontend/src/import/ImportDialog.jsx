// ImportDialog.jsx: "Diaqram yüklə". Pick (or drop) a Visio, JSON or Excel file; every page
// becomes a diagram. The window shows the converted diagram next to the original page, says
// what was skipped, lets ALM-AI check it in the background (admins), and asks which folder
// the new diagram(s) go into.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Upload, FileUp, Sparkles, AlertTriangle, Check, Undo2, RotateCcw, Columns2 } from 'lucide-react';
// 1.9.36: the app's own loader in place of the spinning circle
import Loader2 from '../components/loader/MpLoader.jsx';
import { readImportFile, ACCEPT, FORMAT_HINT } from './importFile.js';
import { askAiCheck, applyAiPatch } from './aiAssist.js';
import { buildDiagramSvg } from '../components/diagramExport.js';
import { autoNodeHeight } from '../components/nodeMeasure.js';
import { orderedGroupOptions } from '../components/NameModal.jsx';
import FolderPicker from './FolderPicker.jsx';
import './importDialog.css';

const AI_KEY = 'mp-import-ai';
const KIND_LABEL = { vsdx: 'Visio', vsd: 'Visio (köhnə .vsd)', vdx: 'Visio XML', json: 'JSON', excel: 'Excel' };

export default function ImportDialog({ groups, groupId0, isAdmin, autoPick = true, onClose, onCreate }) {
  const fileRef = useRef(null);
  const [phase, setPhase] = useState('pick');        // pick | reading | review | saving
  const [file, setFile] = useState(null);
  const [res, setRes] = useState(null);
  const [error, setError] = useState('');
  const [sel, setSel] = useState(() => new Set());
  const [cur, setCur] = useState(null);
  const [titles, setTitles] = useState({});
  const [subs, setSubs] = useState({});           // İş axışının nömrəsi (the diagram's subtitle) per page
  const [view, setView] = useState('both');
  const [keepColors, setKeepColors] = useState(false);
  const [joinPages, setJoinPages] = useState(true);   // pages that continue each other -> one diagram
  const [drag, setDrag] = useState(false);
  const [ai, setAi] = useState({});                  // key → { state, changes, diagram, applied, error, model }
  const [aiOn, setAiOn] = useState(() => { try { return localStorage.getItem(AI_KEY) !== '0'; } catch { return true; } });
  const opts = useMemo(() => orderedGroupOptions(groups || []), [groups]);
  const [groupId, setGroupId] = useState(() => String(groupId0 || (opts[0]?.g.id ?? '')));
  const abort = useRef(null);

  useEffect(() => { if (autoPick) setTimeout(() => fileRef.current?.click(), 0); }, [autoPick]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape' && phase !== 'saving') onClose(); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [phase, onClose]);

  const measure = (node, text) => { try { return autoNodeHeight(node, text); } catch { return 0; } };

  async function read(f, { colors = keepColors, join = joinPages } = {}) {
    if (!f) return;
    abort.current?.abort();
    setFile(f); setError(''); setPhase('reading'); setAi({});
    try {
      const r = await readImportFile(f, { measure, keepColors: colors, join });
      setRes(r);
      setSel(new Set(r.pages.map(p => p.key)));
      setCur(r.pages[0].key);
      setTitles(Object.fromEntries(r.pages.map(p => [p.key, p.title])));
      setSubs(Object.fromEntries(r.pages.map(p => [p.key, p.subtitle || ''])));
      setView(r.pages[0].original ? 'both' : 'conv');
      setPhase('review');
      if (isAdmin && aiOn) runAiAll(r);
    } catch (e) {
      setError(e.message || 'Fayl oxunmadı');
      setPhase('pick');
    }
  }

  async function runAi(page) {
    if (!abort.current || abort.current.signal.aborted) abort.current = new AbortController();
    setAi(a => ({ ...a, [page.key]: { state: 'run' } }));
    try {
      const r = await askAiCheck(page, file?.name || '', { signal: abort.current.signal });
      const { diagram, changes } = applyAiPatch(page.diagram, r.patch);
      setAi(a => ({ ...a, [page.key]: { state: 'done', changes, summary: r.patch.summary || [], diagram, applied: changes.length > 0, model: r.model } }));
    } catch (e) {
      if (e.name === 'AbortError') return;
      setAi(a => ({ ...a, [page.key]: { state: 'err', error: e.message || 'Gemini cavab vermədi' } }));
    }
  }
  async function runAiAll(r) {
    abort.current = new AbortController();
    for (const p of r.pages.slice(0, 6)) { if (abort.current.signal.aborted) return; await runAi(p); }
  }

  const page = res?.pages.find(p => p.key === cur) || null;
  const aiOf = (p) => ai[p.key] || {};
  const diagramOf = (p) => (aiOf(p).applied && aiOf(p).diagram) ? aiOf(p).diagram : p.diagram;
  const convSvg = useMemo(() => {
    if (!page) return '';
    try { return buildDiagramSvg({ ...diagramOf(page), title: titles[page.key] }).svg || ''; } catch { return ''; }
  }, [page, ai, titles]);

  async function create() {
    const chosen = res.pages.filter(p => sel.has(p.key));
    if (!chosen.length) { setError('Ən azı bir səhifə seçin'); return; }
    if (!groupId) { setError('Qovluq seçin'); return; }
    setPhase('saving'); setError('');
    abort.current?.abort();
    try {
      await onCreate(chosen.map(p => ({ title: (titles[p.key] || p.title || 'İdxal edilmiş diaqram').trim(), subtitle: (subs[p.key] ?? p.subtitle ?? '').trim(), diagram: diagramOf(p) })), Number(groupId));
    } catch (e) {
      setError(e.message || 'Yaradılmadı');
      setPhase('review');
    }
  }

  const onDrop = (e) => {
    e.preventDefault(); setDrag(false);
    const f = e.dataTransfer?.files?.[0];
    if (f && phase !== 'saving') read(f);
  };
  const toggleAi = (v) => { setAiOn(v); try { localStorage.setItem(AI_KEY, v ? '1' : '0'); } catch { /* private mode */ } if (v && res) runAiAll(res); };
  const count = sel.size;

  const totals = page ? page.stats : null;
  const notesCount = page ? page.warnings.length + page.notes.length : 0;

  return createPortal(
    <div className="pdf-modal-backdrop vi-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && phase !== 'saving') onClose(); }}>
      <div className={`vi-card ${phase === 'review' || phase === 'saving' ? 'wide' : ''} ${drag ? 'drag' : ''}`}
        role="dialog" aria-modal="true" aria-label="Diaqram yüklə"
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false); }} onDrop={onDrop}>
        <header className="vi-head">
          <span className="vi-head-ico"><FileUp size={17} /></span>
          <h3>Diaqram yüklə</h3>
          {res && (phase === 'review' || phase === 'saving') && (
            <div className="vi-filechip" title={res.fileName}>
              <span className="vi-fmt">{(res.fileName.split('.').pop() || '').toUpperCase()}</span>
              <b>{res.fileName}</b>
              <span className="vi-dot">·</span>
              <span>{KIND_LABEL[res.kind] || res.kind}{res.version ? ` v${res.version}` : ''}</span>
              <span className="vi-dot">·</span>
              <span>{res.pages.length} səhifə</span>
              <button type="button" className="vi-link" onClick={() => fileRef.current?.click()} disabled={phase === 'saving'}>Başqa fayl</button>
            </div>
          )}
          <button type="button" className="vi-x" onClick={onClose} disabled={phase === 'saving'} aria-label="Bağla"><X size={17} /></button>
        </header>
        <input ref={fileRef} type="file" accept={ACCEPT} hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) read(f); }} />

        {(phase === 'pick' || phase === 'reading') && (
          <div className="vi-pick">
            <button type="button" className="vi-drop" onClick={() => fileRef.current?.click()} disabled={phase === 'reading'}>
              {phase === 'reading' ? (
                <>
                  <span className="vi-drop-ico"><Loader2 size={24} className="spin" /></span>
                  <b>{file?.name}</b>
                  <span>Oxunur və diaqrama çevrilir…</span>
                </>
              ) : (
                <>
                  <span className="vi-drop-ico"><Upload size={24} /></span>
                  <b>Faylı bura atın və ya seçin</b>
                  <span>Hər səhifə ayrıca diaqram olur. Zolaqlar panel, formalar addım, oxlar ox kimi gəlir.</span>
                  <span className="vi-formats">
                    {['VSDX', 'VSDM', 'VSD', 'VDW', 'VDX', 'VSTX', 'JSON', 'XLSX'].map(f => <i key={f}>{f}</i>)}
                  </span>
                </>
              )}
            </button>
            {error && <div className="vi-error"><AlertTriangle size={15} /> {error}</div>}
          </div>
        )}

        {(phase === 'review' || phase === 'saving') && res && page && (
          <div className="vi-body">
            <section className="vi-main">
              <div className="vi-toolbar">
                {page.original ? (
                  <div className="vi-seg" role="tablist" aria-label="Görünüş">
                    <button type="button" role="tab" aria-selected={view === 'conv'} className={view === 'conv' ? 'on' : ''} onClick={() => setView('conv')}>Çevrilmiş</button>
                    <button type="button" role="tab" aria-selected={view === 'orig'} className={view === 'orig' ? 'on' : ''} onClick={() => setView('orig')}>Orijinal</button>
                    <button type="button" role="tab" aria-selected={view === 'both'} className={view === 'both' ? 'on' : ''} onClick={() => setView('both')}><Columns2 size={14} /> Yan-yana</button>
                  </div>
                ) : <span className="vi-toolbar-label">Çevrilmiş diaqram</span>}
                <span className="vi-stats">
                  <span><b>{totals.nodes}</b> addım</span>
                  <span><b>{totals.edges}</b> ox</span>
                  <span><b>{totals.lanes || 0}</b> panel</span>
                </span>
              </div>

              <div className={`vi-views ${page.original ? view : 'conv'}`}>
                {(view !== 'orig' || !page.original) && (
                  <figure className="vi-canvas">
                    <figcaption>Map-Panel-də{aiOf(page).applied ? <em><Sparkles size={12} /> Gemini düzəlişləri ilə</em> : null}</figcaption>
                    <div className="vi-svg" dangerouslySetInnerHTML={{ __html: convSvg }} />
                  </figure>
                )}
                {view !== 'conv' && page.original && (
                  <figure className="vi-canvas orig">
                    <figcaption>Visio-da</figcaption>
                    {page.originalPages?.length > 1
                      ? <div className="vi-svg vi-svg-pages">{page.originalPages.map((svg, i) => <div key={i} dangerouslySetInnerHTML={{ __html: svg }} />)}</div>
                      : <div className="vi-svg" dangerouslySetInnerHTML={{ __html: page.original }} />}
                  </figure>
                )}
              </div>

              {notesCount > 0 && (
                <details className="vi-notes">
                  <summary><AlertTriangle size={14} /> {notesCount} qeyd: atlanan və ayrıca saxlanan şeylər</summary>
                  <ul>
                    {page.warnings.map((w, i) => <li key={`w${i}`}>{w}</li>)}
                    {page.notes.map((n, i) => <li key={`n${i}`}><span className="vi-tag">Səhifədəki mətn</span>{n}</li>)}
                  </ul>
                </details>
              )}
            </section>

            <aside className="vi-rail">
              <div className="vi-field">
                <label htmlFor="vi-title">Diaqramın adı</label>
                <input id="vi-title" className="vi-input" value={titles[page.key] || ''} onChange={(e) => setTitles(t => ({ ...t, [page.key]: e.target.value }))} placeholder="Diaqramın adı" />
              </div>
              <div className="vi-field">
                <label htmlFor="vi-sub">İş axışının nömrəsi <small>məcburi deyil</small></label>
                <input id="vi-sub" className="vi-input" value={subs[page.key] || ''} onChange={(e) => setSubs(t => ({ ...t, [page.key]: e.target.value }))} placeholder="Qısa İş axışının nömrəsi" />
              </div>
              <div className="vi-field">
                <span className="vi-label">Qovluq</span>
                <FolderPicker options={opts} value={groupId} onChange={setGroupId} disabled={phase === 'saving'} />
              </div>

              {res.pages.length > 1 && (
                <div className="vi-field">
                  <span className="vi-label">Səhifələr <small>{count} / {res.pages.length} seçilib</small></span>
                  <div className="vi-pages">
                    {res.pages.map(p => {
                      const a = aiOf(p);
                      return (
                        <div key={p.key} className={`vi-page ${p.key === cur ? 'on' : ''}`} onClick={() => setCur(p.key)}>
                          <input type="checkbox" checked={sel.has(p.key)} aria-label={`${titles[p.key] || p.name} yaradılsın`} onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setSel(s => { const n = new Set(s); if (e.target.checked) n.add(p.key); else n.delete(p.key); return n; })} />
                          <span className="vi-page-main">
                            <b>{titles[p.key] || p.name}</b>
                            <small>{p.stats.nodes} addım · {p.stats.edges} ox · {p.stats.lanes || 0} panel</small>
                          </span>
                          {a.state === 'run' && <Loader2 size={14} className="spin vi-ai-dot" />}
                          {a.state === 'done' && a.applied && <Sparkles size={14} className="vi-ai-dot on" />}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {res.canJoin && (
                <label className="vi-toggle">
                  <input type="checkbox" checked={joinPages} disabled={phase === 'saving'} onChange={(e) => { setJoinPages(e.target.checked); read(file, { join: e.target.checked }); }} />
                  <span><b>Davam edən səhifələri birləşdir</b><small>"Başqa səhifəyə" nişanı ilə bağlanan səhifələr bir diaqram olur</small></span>
                </label>
              )}

              {res.kind !== 'json' && res.kind !== 'excel' && (
                <label className="vi-toggle">
                  <input type="checkbox" checked={keepColors} disabled={phase === 'saving'} onChange={(e) => { setKeepColors(e.target.checked); read(file, { colors: e.target.checked }); }} />
                  <span><b>Visio rənglərini saxla</b><small>Bağlı: Map-Panel-in öz rəngləri</small></span>
                </label>
              )}

              {isAdmin && (
                <AiBox a={aiOf(page)} on={aiOn} onToggle={toggleAi} onRun={() => runAi(page)}
                  onApply={(v) => setAi(x => ({ ...x, [page.key]: { ...x[page.key], applied: v } }))} />
              )}
              {res.warnings?.length > 0 && <ul className="vi-filewarn">{res.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
            </aside>
          </div>
        )}

        {(phase === 'review' || phase === 'saving') && (
          <footer className="vi-foot">
            {error ? <span className="vi-error inline"><AlertTriangle size={15} /> {error}</span> : <span className="vi-foot-hint">{count > 1 ? `${count} diaqram seçilmiş qovluğun sonuna əlavə olunacaq` : 'Diaqram seçilmiş qovluğun sonuna əlavə olunacaq və açılacaq'}</span>}
            <button type="button" className="vi-btn" onClick={onClose} disabled={phase === 'saving'}>Ləğv et</button>
            <button type="button" className="vi-btn primary" onClick={create} disabled={phase === 'saving' || !count || !groupId}>
              {phase === 'saving' ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
              {count > 1 ? `${count} diaqram yarat` : 'Yarat və aç'}
            </button>
          </footer>
        )}
      </div>
    </div>,
    document.body
  );
}

function AiBox({ a, on, onToggle, onRun, onApply }) {
  const st = a.state || 'idle';
  return (
    <section className={`vi-ai ${st}`} aria-live="polite">
      <header className="vi-ai-head">
        <span className="vi-ai-ico"><Sparkles size={14} /></span>
        <b>Gemini yoxlaması</b>
        <label className="vi-switch" title="Hər yükləmədə Gemini arxa planda yoxlasın">
          <input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} />
          <span className="vi-switch-track" aria-hidden="true"><i /></span>
          <span>Avtomatik</span>
        </label>
      </header>

      {st === 'idle' && (
        <div className="vi-ai-body">
          <p>Orijinal səhifənin şəklinə baxıb formaları, panelləri, oxları və mətni yoxlayır.</p>
          <button type="button" className="vi-btn small" onClick={onRun}><Sparkles size={14} /> Yoxlat</button>
        </div>
      )}
      {st === 'run' && (
        <div className="vi-ai-body">
          <p className="vi-ai-run"><Loader2 size={14} className="spin" /> Arxa planda yoxlayır. Gözləmədən yarada bilərsiniz.</p>
        </div>
      )}
      {st === 'err' && (
        <div className="vi-ai-body">
          <p className="vi-ai-err">Gemini işləmədi: {a.error}</p>
          <button type="button" className="vi-btn small" onClick={onRun}><RotateCcw size={14} /> Yenə yoxlat</button>
        </div>
      )}
      {st === 'done' && (a.changes.length ? (
        <div className="vi-ai-body">
          <ul className={`vi-ai-list ${a.applied ? '' : 'off'}`}>
            {a.changes.map((c, i) => <li key={i}><Check size={13} /><span>{c}</span></li>)}
          </ul>
          {a.summary?.length > 0 && <p className="vi-ai-sum">{a.summary.join(' ')}</p>}
          <div className="vi-ai-foot">
            <span>{a.applied ? `${a.changes.length} düzəliş tətbiq olunub` : 'Düzəlişlər geri alınıb'}</span>
            <button type="button" className="vi-btn small" onClick={() => onApply(!a.applied)}>
              {a.applied ? <><Undo2 size={14} /> Geri al</> : <><Check size={14} /> Tətbiq et</>}
            </button>
          </div>
        </div>
      ) : (
        <div className="vi-ai-body"><p className="vi-ai-ok"><Check size={14} /> {a.summary?.[0] || 'Düzəliş lazım deyil.'}</p></div>
      ))}
    </section>
  );
}
