// UpdateCenter.jsx — "Sistem yeniləməsi": install a new version from the
// panel, like a phone / OS update. The service keeps running; only the
// worker process restarts when backend code changed (see backend/server.js).
//
//   <UpdateButton />   topbar chip for admins (shows the version)
//   <UpdateWatcher />  for everyone: after an update, offers a page reload
import { userColor, textOnColor } from '../theme/userColor.js';
import { useEffect, useRef, useState } from 'react';
import { AutoLabel } from '../labels/AutoLabel.jsx';
import { createPortal } from 'react-dom';
import { X, UploadCloud, Check, AlertTriangle, RotateCcw, ChevronDown, FileCode2, MonitorCog, Server, PackageCheck, CircleDot, History, RefreshCw, Sparkles, Bell, Send, GitCommitHorizontal, ExternalLink, FlaskConical, ListChecks, Eye, AudioLines } from 'lucide-react';
// 1.9.36: the app's own loader in place of the spinning circle
import Loader2 from './loader/MpLoader.jsx';
import { systemApi } from '../api/systemClient.js';
import AiFeaturesSection from './aiFeatures/AiFeaturesSection.jsx';
import QuickCommandsSection from './quickCommands/QuickCommandsSection.jsx';

function fmtDate(s) {
  if (!s) return '';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return String(s);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const time = /T/.test(String(s)) ? ` ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
  return `${dd}.${mm}.${d.getFullYear()}${time}`;
}
const mb = n => (n / 1024 / 1024).toFixed(n > 10 * 1024 * 1024 ? 0 : 1) + ' MB';

/* ------------------------------------------------------------------ */
export function UpdateButton() {
  const [info, setInfo] = useState(null);
  const [open, setOpen] = useState(false);
  // developer only: admins do not see versions or installs
  const dev = typeof localStorage !== 'undefined' && localStorage.getItem('dev') === '1';
  const refresh = () => systemApi.overview().then(setInfo).catch(() => setInfo(null));
  useEffect(() => { if (dev) refresh(); }, [dev]);
  if (!dev || !info) return null;
  const pending = !!info.pending;
  const busy = ['installing', 'restarting'].includes(info.status?.state);
  return (
    <>
      <button
        type="button"
        className={`pill-chip upd-chip ${pending || busy ? 'has-news' : ''}`}
        onClick={() => setOpen(true)}
        title="Sistem yeniləməsi"
      >
        {busy ? <Loader2 size={15} className="upd-spin" /> : <PackageCheck size={15} />}
        <span>{busy ? 'Yenilənir…' : pending ? `Yeni: ${info.pending.version}` : `v${info.current.version}`}</span>
        {pending && !busy && <i className="upd-dot" />}
      </button>
      {open && <UpdateCenter initial={info} onClose={() => { setOpen(false); refresh(); }} />}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Each user's own interface version                                   */
/* ------------------------------------------------------------------ */
// eslint-disable-next-line no-undef
export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0';

function setUiCookie(version) {
  try { document.cookie = `mp_ui=${encodeURIComponent(version)}; path=/; max-age=${60 * 60 * 24 * 400}; samesite=lax`; } catch { /* ignore */ }
}

const isDev = () => { try { return localStorage.getItem('dev') === '1'; } catch { return false; } };

/** After login / on load: if this user runs another version than this page, load theirs. true = reloading.
 *  Everyone but the developer is moved to the newest version here first, so a user who
 *  pressed "Sonra" during work opens the site already updated next time. */
export async function syncMyInterface() {
  try {
    // ".../?ui=reset" (the way back from any old interface): this newest one becomes this user's interface
    if (new URLSearchParams(window.location.search).get('ui') === 'reset') {
      try { await systemApi.setMyUi(APP_VERSION); } catch { /* not logged in yet: the next sync does it */ }
      setUiCookie(APP_VERSION);
      try { sessionStorage.removeItem('mp-ui-switch'); } catch { /* ignore */ }
      const u = new URL(window.location.href); u.searchParams.delete('ui');
      window.history.replaceState(null, '', u.pathname + u.search + u.hash);
      return false;
    }
    let me = await systemApi.myUi();
    if (!me?.enabled) return false;
    if (!isDev() && me.newer?.length) {
      try { me = await systemApi.setMyUi(me.newer[0].version); } catch { /* stay on the current one */ }
    }
    setUiCookie(me.mine);
    if (me.mine === APP_VERSION) { sessionStorage.removeItem('mp-ui-switch'); return false; }
    if (sessionStorage.getItem('mp-ui-switch') === me.mine) return false; // tried once already, do not loop
    sessionStorage.setItem('mp-ui-switch', me.mine);
    window.location.reload();
    return true;
  } catch { return false; }
}

async function switchTo(version, preview = false) {
  await systemApi.setMyUi(version, preview);
  setUiCookie(version);
  try { sessionStorage.removeItem('mp-ui-switch'); } catch { /* ignore */ }
  window.location.reload();
}

/* ------------------------------------------------------------------ */
const STATE_DONE = s => s === 'done';

function verNewer(a, b) {
  const pa = String(a).split(/[.-]/), pb = String(b).split(/[.-]/);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? '0', y = pb[i] ?? '0';
    const nx = Number(x), ny = Number(y);
    if (!Number.isNaN(nx) && !Number.isNaN(ny)) { if (nx !== ny) return nx > ny; }
    else if (x !== y) return x > y;
  }
  return false;
}

export default function UpdateCenter({ initial, onClose }) {
  const [info, setInfo] = useState(initial);
  const [status, setStatus] = useState(initial?.status || null);
  const [upload, setUpload] = useState(null);      // { name, size, p }
  const [error, setError] = useState('');
  const [drag, setDrag] = useState(false);
  const [showFiles, setShowFiles] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [confirmRollback, setConfirmRollback] = useState(false);
  const [confirmTest, setConfirmTest] = useState(null);   // 'cancel' while asking
  const [instantPub, setInstantPub] = useState(() => { try { return localStorage.getItem('mp-publish-instant') === '1'; } catch { return false; } });   // 2.2.2
  const fileRef = useRef(null);
  const bootRef = useRef(initial?.bootedAt || null);

  const active = status && ['installing', 'restarting'].includes(status.state);
  const finished = status && ['done', 'failed'].includes(status.state) && status.finishedAt
    && (!initial?.status?.finishedAt || status.finishedAt !== initial.status.finishedAt || active);
  const [watching, setWatching] = useState(active);

  async function reload() {
    try { const o = await systemApi.overview(); setInfo(o); setStatus(o.status); } catch (e) { setError(e.message); }
  }

  // follow the install, including the moment the server restarts
  useEffect(() => {
    if (!watching) return;
    let stop = false;
    async function tick() {
      try {
        const st = await systemApi.status();
        if (stop) return;
        setStatus(st);
        const restarted = st.bootedAt && bootRef.current && st.bootedAt !== bootRef.current;
        if (st.state === 'done' || st.state === 'failed') {
          if (st.state === 'done' && st.needs?.workerRestart && !restarted && !st.manualRestart) {
            // status says done, but this answer came from the old process
          } else {
            setWatching(false);
            reload();
            return;
          }
        }
      } catch { /* server restarting: keep polling */ }
      if (!stop) setTimeout(tick, 1000);
    }
    tick();
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watching]);

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape' && !active) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [active, onClose]);

  async function pickFile(file) {
    if (!file) return;
    setError('');
    if (!/\.zip$/i.test(file.name)) { setError('Yeniləmə .zip faylı olmalıdır.'); return; }
    setUpload({ name: file.name, size: file.size, p: 0 });
    try {
      const plan = await systemApi.upload(file, p => setUpload(u => (u ? { ...u, p } : u)));
      setInfo(i => ({ ...i, pending: plan }));
      setUpload(null);
    } catch (e) {
      setUpload(null);
      setError(e.message);
    }
  }

  async function discard() {
    setError('');
    try { await systemApi.discard(); setInfo(i => ({ ...i, pending: null })); } catch (e) { setError(e.message); }
  }

  // one click = one install: a double click sent two requests and two builds ran into the same folder
  const startingRef = useRef(false);
  const [starting, setStarting] = useState(false);
  async function install() {
    if (startingRef.current) return;
    startingRef.current = true; setStarting(true);
    setError('');
    try {
      bootRef.current = (await systemApi.version().catch(() => null))?.bootedAt || bootRef.current;
      const st = await systemApi.install();
      setStatus(st);
      setWatching(true);
    } catch (e) { setError(e.message); }
    finally { startingRef.current = false; setStarting(false); }
  }

  async function rollback() {
    if (startingRef.current) return;
    startingRef.current = true; setStarting(true);
    setError('');
    setConfirmRollback(false);
    try {
      bootRef.current = (await systemApi.version().catch(() => null))?.bootedAt || bootRef.current;
      const st = await systemApi.rollback();
      setStatus(st);
      setWatching(true);
    } catch (e) { setError(e.message); }
    finally { startingRef.current = false; setStarting(false); }
  }

  // self-check results per version (frontend/src/selfcheck)
  const [checks, setChecks] = useState({});
  useEffect(() => {
    const load = () => systemApi.selfChecks().then(r => setChecks(r?.results || {})).catch(() => {});
    load();
    window.addEventListener('mp-selfcheck-done', load);
    return () => window.removeEventListener('mp-selfcheck-done', load);
  }, []);

  // a test version: installed, but only the developer has it until "Yayımla"
  // (only a test version NEWER than the newest released one: an older one is out of date)
  const publicUi = (info?.interfaces || []).find(v => !v.draft);
  const testUi = (info?.interfaces || []).find(v => v.draft && (!publicUi || verNewer(v.version, publicUi.version)));
  async function publishTest() {
    if (!testUi) return;
    setError('');
    try { await systemApi.publish(testUi.version, instantPub); setConfirmTest(null); await reload(); } catch (e) { setError(e.message); }
  }
  async function cancelTest() {
    if (!testUi) return;
    setError('');
    try {
      bootRef.current = (await systemApi.version().catch(() => null))?.bootedAt || bootRef.current;
      const st = await systemApi.cancelTest(testUi.version);
      setConfirmTest(null);
      setStatus(st); setWatching(true);
    } catch (e) { setError(e.message); }
  }

  const cur = info?.current || { version: '?' };
  const pending = info?.pending;
  const lastInstalled = (info?.history || []).find(h => !h.rolledBack);

  let body;
  if (!info?.canUpdate) {
    body = (
      <div className="upd-section">
        <VersionHero caption="Hazırkı versiya" version={cur.version} sub={cur.date ? fmtDate(cur.date) : ''} />
        <p className="upd-muted">Bu Vercel versiyasıdır. Burada yeniləmə GitHub-a push ilə olur; bu pəncərə yalnız öz serverdə yeniləmə quraşdırır.</p>
      </div>
    );
  } else if (watching || active || finished) {
    body = <Progress status={status} showLog={showLog} setShowLog={setShowLog} />;
  } else if (pending) {
    body = <PlanView plan={pending} showFiles={showFiles} setShowFiles={setShowFiles} supervised={info.supervised} />;
  } else {
    body = (
      <>
        <div className="upd-section">
          <VersionHero caption="Hazırkı versiya" version={cur.version} sub={[cur.date && fmtDate(cur.date), cur.title].filter(Boolean).join(', ')} />
          {cur.notes?.length > 0 && <Notes notes={cur.notes} title="Bu versiyada" collapsed />}
        </div>
        <label
          className={`upd-drop ${drag ? 'over' : ''} ${upload ? 'busy' : ''}`}
          onDragOver={e => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); pickFile(e.dataTransfer.files?.[0]); }}
        >
          <input ref={fileRef} type="file" accept=".zip,application/zip" hidden onChange={e => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
          {upload ? (
            <>
              <Loader2 size={22} className="upd-spin" />
              <b>{upload.p < 1 ? 'Yüklənir' : 'Yoxlanılır'}: {upload.name}</b>
              <span className="upd-bar"><i style={{ width: `${Math.round(upload.p * 100)}%` }} /></span>
              <span className="upd-muted">{mb(upload.size)}</span>
            </>
          ) : (
            <>
              <UploadCloud size={24} />
              <b>Yeniləmə faylını seçin</b>
              <span className="upd-muted">.zip faylını bura sürükləyin və ya klikləyin. Quraşdırmadan əvvəl nəyin dəyişəcəyini görəcəksiniz.</span>
            </>
          )}
        </label>
        {status?.state === 'failed' && status.error && (
          <p className="upd-note bad"><AlertTriangle size={14} /> Son yeniləmə: {status.error}</p>
        )}
        {!info.supervised && (
          <p className="upd-note"><AlertTriangle size={14} /> Server köhnə qaydada işləyir. Bu versiyanı quraşdırdıqdan sonra xidməti bir dəfə əl ilə yenidən başladın; ondan sonra yeniləmələr dayanmadan quraşdırılacaq.</p>
        )}
        {testUi && (
          <div className="upd-section upd-test">
            <h4 className="upd-h"><FlaskConical size={14} /> Test rejimində: {testUi.version}</h4>
            <p className="upd-muted">
              Bu versiyanın ekranı hələlik ancaq sizdədir. Digər istifadəçilər {publicUi ? `${publicUi.version} versiyasında` : 'əvvəlki versiyada'} qalır.
              Yoxladıqdan sonra <b>Yayımla</b> basın, hamı keçsin. Bəyənməsəniz <b>Ləğv et</b>: əvvəlki versiya qaytarılır.
              Server tərəfindəki dəyişikliklər (AI, yadda saxlama və s.) quraşdırılan kimi hamıda işləyir.
            </p>
            {(() => {
              const c = checks[testUi.version];
              if (!c) return <div className="upd-sc none"><ListChecks size={14} /> Hələ yoxlanmayıb: yeni ekranı açanda özü yoxlanacaq.</div>;
              const cls = c.fail ? 'bad' : c.warn ? 'meh' : 'good';
              return (
                <div className={`upd-sc ${cls}`}>
                  <ListChecks size={14} />
                  {c.fail ? `Yoxlama: ${c.fail} xəta, ${c.ok} işləyir` : `Yoxlama: ${c.total} yoxlamanın hamısı işləyir${c.warn ? ` (${c.warn} qeyd)` : ''}`}
                  <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('mp-selfcheck-open', { detail: { version: testUi.version } }))}>Ətraflı</button>
                </div>
              );
            })()}
            {confirmTest === 'cancel' ? (
              <div className="upd-confirm">
                <span>{testUi.version} ləğv edilsin və {lastInstalled?.from || 'əvvəlki'} versiyası qaytarılsın? Data (diaqramlar, hesabat) dəyişmir.</span>
                <div>
                  <button type="button" className="upd-btn ghost" onClick={() => setConfirmTest(null)}>Xeyr</button>
                  <button type="button" className="upd-btn primary danger" onClick={cancelTest}>Bəli, ləğv et</button>
                </div>
              </div>
            ) : (
              <div className="upd-test-actions">
                <button type="button" className="upd-btn ghost danger" onClick={() => setConfirmTest('cancel')}>
                  <RotateCcw size={14} /> Ləğv et
                </button>
                {/* 2.2.2: everyone's open page moves to it at once (no 60 s countdown, also while editing) */}
                <button type="button" role="switch" aria-checked={instantPub}
                  className={`upd-instant ${instantPub ? 'on' : ''}`}
                  onClick={() => setInstantPub(v => { try { localStorage.setItem('mp-publish-instant', v ? '0' : '1'); } catch { /* ignore */ } return !v; })}
                  title="Açıq: Yayımla basanda hamının açıq səhifəsi dərhal yeni versiyaya keçir (geri sayım olmadan, redaktə edərkən də)">
                  <span className="upd-instant-track" aria-hidden="true"><span /></span>
                  Hamını dərhal yenilə
                </button>
                <button type="button" className="upd-btn primary" onClick={publishTest}>
                  <Send size={14} /> Yayımla
                </button>
              </div>
            )}
          </div>
        )}
        <GithubSection />
        <VoiceKeySection />
        <AiFeaturesSection />
        <QuickCommandsSection />
        {(info.history || []).length > 0 && (
          <div className="upd-section">
            <h4 className="upd-h"><History size={14} /> Tarixçə</h4>
            <ul className="upd-history">
              {info.history.slice(0, 8).map((h, i) => (
                <li key={i} className={h.rolledBack ? 'rolled' : ''}>
                  <span className="upd-hv">{h.version}</span>
                  <span className="upd-hm">{fmtDate(h.at)}{h.by ? `, ${h.by}` : ''}</span>
                  {h.rolledBack && <span className="upd-tag">{h.failedToStart ? 'açılmadı, geri qaytarıldı' : 'geri qaytarıldı'}</span>}
                </li>
              ))}
            </ul>
            {lastInstalled && !confirmRollback && !testUi && (
              <button type="button" className="upd-btn ghost danger" onClick={() => setConfirmRollback(true)}>
                <RotateCcw size={14} /> {lastInstalled.from} versiyasına qayıt
              </button>
            )}
            {confirmRollback && (
              <div className="upd-confirm">
                <span>{lastInstalled.version} silinib {lastInstalled.from} versiyası qaytarılsın? Data (diaqramlar, hesabat) dəyişmir.</span>
                <div>
                  <button type="button" className="upd-btn ghost" onClick={() => setConfirmRollback(false)}>Xeyr</button>
                  <button type="button" className="upd-btn primary danger" onClick={rollback}>Bəli, qayıt</button>
                </div>
              </div>
            )}
          </div>
        )}
      </>
    );
  }

  let footer = null;
  if (info?.canUpdate && !watching && !active) {
    if (finished) {
      footer = status.state === 'done'
        ? <button type="button" className="upd-btn primary" onClick={() => (status.rollback ? window.location.reload() : switchTo(status.to).catch(() => window.location.reload()))}><RefreshCw size={15} /> {status.rollback ? 'Səhifəni yenilə' : 'Mənim ekranımı yenilə'}</button>
        : <button type="button" className="upd-btn" onClick={() => { setStatus({ state: 'idle' }); reload(); }}>Bağla</button>;
    } else if (pending) {
      footer = (
        <>
          <button type="button" className="upd-btn ghost" onClick={discard}>Ləğv et</button>
          <button type="button" className="upd-btn primary" onClick={install} disabled={pending.nothingChanged || starting}>
            <PackageCheck size={15} /> {pending.nothingChanged ? 'Dəyişiklik yoxdur' : 'Quraşdır'}
          </button>
        </>
      );
    }
  }

  return createPortal(
    <div className="upd-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !active) onClose(); }}>
      <div className="upd-sheet" role="dialog" aria-modal="true" aria-label="Sistem yeniləməsi">
        <div className="upd-head">
          <span className="upd-head-icon"><PackageCheck size={17} /></span>
          <h3>Sistem yeniləməsi</h3>
          <button type="button" className="upd-x" onClick={onClose} disabled={active} aria-label="Bağla"><X size={17} /></button>
        </div>
        <div className="upd-body">
          {body}
          {error && <div className="upd-error"><AlertTriangle size={15} /><span>{error}</span></div>}
        </div>
        {footer && <div className="upd-foot">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/* GitHub: the developer sends everything on this server (code + data) to the
   repo as one commit. backend/services/githubPush.js */
function GithubSection() {
  const [gh, setGh] = useState(null);
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ repo: '', branch: 'main', token: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const g = await systemApi.github();
      setGh(g);
      return g;
    } catch (e) { setErr(e.message); return null; }
  }
  useEffect(() => { load(); }, []);
  // while a push runs, follow its progress
  useEffect(() => {
    if (!gh?.running) return undefined;
    const t = setInterval(load, 1000);
    return () => clearInterval(t);
  }, [gh?.running]);

  if (!gh) return null;
  const showForm = edit || !gh.configured;

  async function saveCfg() {
    setSaving(true); setErr('');
    try {
      const g = await systemApi.githubConfig({ repo: form.repo || gh.repo, branch: form.branch || gh.branch, token: form.token || undefined });
      setGh(g); setEdit(false); setForm(f => ({ ...f, token: '' }));
    } catch (e) { setErr(e.message); }
    finally { setSaving(false); }
  }
  async function push() {
    setErr('');
    try {
      await systemApi.githubPush(msg);
      setMsg('');
      setGh(g => ({ ...g, running: true, progress: { step: 'Başlayır', done: 0, total: 0 } }));
    } catch (e) { setErr(e.message); }
  }

  const last = gh.last;
  const p = gh.progress;
  return (
    <div className="upd-section gh-section">
      <h4 className="upd-h"><GitCommitHorizontal size={14} /> GitHub</h4>
      {showForm ? (
        <div className="gh-form">
          <p className="upd-muted">Serverdəki hər şey (kod və data) GitHub reposuna bir commit kimi göndərilir. Token yalnız bu serverdə saxlanılır, GitHub-a göndərilmir.</p>
          <label><span>Repo</span>
            <input value={form.repo || gh.repo || ''} placeholder="Absheron-Logistics-Center/maps-panel-server" onChange={e => setForm(f => ({ ...f, repo: e.target.value }))} />
          </label>
          <label><span>Branch</span>
            <input value={form.branch || gh.branch || 'main'} placeholder="main" onChange={e => setForm(f => ({ ...f, branch: e.target.value }))} />
          </label>
          <label><span>Token</span>
            <input type="password" autoComplete="off" value={form.token} placeholder={gh.hasToken ? 'Saxlanılıb (dəyişmək üçün yenisini yazın)' : 'github_pat_...'}
              onChange={e => setForm(f => ({ ...f, token: e.target.value }))} />
          </label>
          <p className="upd-muted gh-hint">Token: GitHub, Settings, Developer settings, Fine-grained token. Yalnız bu repo, "Contents: Read and write".</p>
          <div className="gh-row">
            {gh.configured && <button type="button" className="upd-btn ghost" onClick={() => { setEdit(false); setErr(''); }}>Ləğv et</button>}
            <button type="button" className="upd-btn primary" disabled={saving || (!gh.hasToken && !form.token) || !(form.repo || gh.repo)} onClick={saveCfg}>
              {saving ? <Loader2 size={14} className="upd-spin" /> : <Check size={14} />} Yadda saxla
            </button>
          </div>
        </div>
      ) : (
        <div className="gh-ready">
          <div className="gh-repo">
            <b>{gh.repo}</b><span className="upd-tag">{gh.branch}</span>
            <button type="button" className="gh-link" onClick={() => { setEdit(true); setForm({ repo: gh.repo, branch: gh.branch, token: '' }); }}>Dəyiş</button>
          </div>
          {gh.running ? (
            <div className="gh-progress">
              <Loader2 size={16} className="upd-spin" />
              <span>{p?.step || 'Göndərilir'}{p?.total ? `: ${p.done} / ${p.total}` : ''}</span>
              {p?.total > 0 && <span className="upd-bar"><i style={{ width: `${Math.round((p.done / p.total) * 100)}%` }} /></span>}
            </div>
          ) : (
            <div className="gh-push">
              <input value={msg} onChange={e => setMsg(e.target.value)} placeholder="Qeyd (istəyə görə): nə dəyişdi" maxLength={200}
                onKeyDown={e => { if (e.key === 'Enter') push(); }} />
              <button type="button" className="upd-btn primary" onClick={push}><Send size={14} /> GitHub-a göndər</button>
            </div>
          )}
          {last && !gh.running && (
            <p className="upd-muted gh-last">
              Son göndərmə: {fmtDate(last.at)}{last.by ? `, ${last.by}` : ''}.{' '}
              {last.nothing ? 'Dəyişiklik yox idi.' : <>{last.changed} fayl. <a href={last.url} target="_blank" rel="noreferrer">Commit <ExternalLink size={11} /></a></>}
              {last.skipped?.length > 0 && ` ${last.skipped.length} böyük fayl (50 MB+) göndərilmədi.`}
            </p>
          )}
          {gh.lastError && !gh.running && <p className="upd-note bad"><AlertTriangle size={14} /> {gh.lastError.error}</p>}
        </div>
      )}
      {err && <p className="upd-note bad"><AlertTriangle size={14} /> {err}</p>}
    </div>
  );
}

/* ElevenLabs: the key for Gemini's spoken answers (voice chat). Kept only on this server
   (.mp-secrets/), never shown again: only its last 4 characters. backend/services/aiVoice.js */
function VoiceKeySection() {
  const [v, setV] = useState(null);
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ key: '', voiceId: '' });
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [groqEdit, setGroqEdit] = useState(false);
  const [groqForm, setGroqForm] = useState('');

  async function load(fresh) {
    try { setV(await systemApi.voice(fresh)); } catch (e) { setErr(e.message); }
  }
  async function saveGroq(body) {
    setSaving(true); setErr('');
    try { setV(await systemApi.voiceConfig(body)); setGroqEdit(false); setGroqForm(''); }
    catch (e) { setErr(e.message); }
    finally { setSaving(false); }
  }
  useEffect(() => { load(); }, []);
  if (!v) return null;
  const showForm = edit || !v.hasKey;

  async function save(extra = {}) {
    setSaving(true); setErr('');
    try {
      const body = { ...extra };
      if (form.key.trim()) body.key = form.key.trim();
      if (form.voiceId.trim() !== (v.voiceId === v.voiceDefault ? '' : v.voiceId)) body.voiceId = form.voiceId.trim();
      setV(await systemApi.voiceConfig(body));
      setEdit(false); setForm({ key: '', voiceId: '' });
    } catch (e) { setErr(e.message); }
    finally { setSaving(false); }
  }

  async function downloadCert() {
    try {
      const blob = await systemApi.tlsCert();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'map-panel.crt'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) { setErr(e.message); }
  }

  const u = v.usage;
  const left = u && u.limit != null && u.used != null ? Math.max(0, u.limit - u.used) : null;
  return (
    <div className="upd-section gh-section">
      <h4 className="upd-h"><AudioLines size={14} /> Gemini səsi (ElevenLabs, Groq)</h4>
      {showForm ? (
        <div className="gh-form">
          <p className="upd-muted">Səsli söhbətdə Gemini cavabları bu açarla səslə deyir. Açar yalnız bu serverdə saxlanılır, yenidən göstərilmir, yeniləmə paketinə və GitHub-a düşmür.</p>
          <label><span>Açar</span>
            <input type="password" autoComplete="off" value={form.key} placeholder={v.hasKey ? `Saxlanılıb (…${v.last4}), dəyişmək üçün yenisini yazın` : 'sk_...'}
              onChange={e => setForm(f => ({ ...f, key: e.target.value }))} />
          </label>
          <label><span>Səs ID</span>
            <input value={form.voiceId} placeholder={`İstəyə görə (indiki: ${v.voiceId})`} onChange={e => setForm(f => ({ ...f, voiceId: e.target.value }))} />
          </label>
          <p className="upd-muted gh-hint">Açar: elevenlabs.io, Developers, API Keys, Create Key. "Text to Speech" icazəsi kifayətdir; "User: Read" də versəniz, aşağıda qalan limit görünür.</p>
          <div className="gh-row">
            {v.hasKey && <button type="button" className="upd-btn ghost" onClick={() => { setEdit(false); setErr(''); setForm({ key: '', voiceId: '' }); }}>Ləğv et</button>}
            <button type="button" className="upd-btn primary" disabled={saving || (!v.hasKey && !form.key.trim())} onClick={() => save()}>
              {saving ? <Loader2 size={14} className="upd-spin" /> : <Check size={14} />} Yadda saxla
            </button>
          </div>
        </div>
      ) : (
        <div className="gh-ready">
          <div className="gh-repo">
            <b>Açar: …{v.last4}</b>
            <span className="upd-tag">{v.from === 'env' ? '.env faylından' : 'paneldə'}</span>
            <button type="button" className="gh-link" onClick={() => { setEdit(true); setForm({ key: '', voiceId: v.voiceId === v.voiceDefault ? '' : v.voiceId }); }}>Dəyiş</button>
            {v.from === 'panel' && <button type="button" className="gh-link" onClick={() => { if (window.confirm('ElevenLabs açarı silinsin? Gemini cavabları yalnız yazı ilə olacaq.')) save({ remove: true }); }}>Sil</button>}
          </div>
          {u?.bad && <p className="upd-note bad"><AlertTriangle size={14} /> ElevenLabs bu açarı qəbul etmir: yenisini yazın.</p>}
          {u?.error && <p className="upd-muted gh-last">{u.error}</p>}
          {u?.noRead && <p className="upd-muted gh-last">Açar işləyir. Qalan limiti görmək üçün açara "User: Read" icazəsi verin.</p>}
          {left != null && (
            <p className="upd-muted gh-last">
              Bu ay: {u.used.toLocaleString('az')} / {u.limit.toLocaleString('az')} simvol işlənib, {left.toLocaleString('az')} qalıb
              {u.resetAt ? `, ${fmtDate(u.resetAt)} yenilənir` : ''}.{' '}
              <button type="button" className="gh-link" onClick={() => load(true)}>Yenilə</button>
            </p>
          )}
          {!v.hear && <p className="upd-note bad"><AlertTriangle size={14} /> Səsin tanınması üçün aşağıda Groq açarı və ya serverdə GEMINI_API_KEY lazımdır.</p>}
        </div>
      )}
      {/* 1.9.19: Groq Whisper writes the admin's speech down first (free); Gemini is the backup */}
      {v.groq && (
        <div className="gh-groq">
          <h5 className="upd-h sub">Səsi mətnə çevirmək (Groq Whisper, pulsuz)</h5>
          {(groqEdit || !v.groq.hasKey) ? (
            <div className="gh-form">
              <p className="upd-muted">Danışdığınızı Groq-un Whisper modeli yazır (Azərbaycan dilini bilir, sürətlidir, Gemini limitinə toxunmur). Groq olmasa və ya məşğul olsa, Gemini yazır.</p>
              <label><span>Açar</span>
                <input type="password" autoComplete="off" value={groqForm}
                  placeholder={v.groq.hasKey ? `Saxlanılıb (…${v.groq.last4}), dəyişmək üçün yenisini yazın` : 'gsk_...'}
                  onChange={e => setGroqForm(e.target.value)} />
              </label>
              <p className="upd-muted gh-hint">Açar: console.groq.com, qeydiyyat (kart lazım deyil), API Keys, Create API Key.</p>
              <div className="gh-row">
                {v.groq.hasKey && <button type="button" className="upd-btn ghost" onClick={() => { setGroqEdit(false); setGroqForm(''); setErr(''); }}>Ləğv et</button>}
                <button type="button" className="upd-btn primary" disabled={saving || !groqForm.trim()} onClick={() => saveGroq({ groqKey: groqForm.trim() })}>
                  {saving ? <Loader2 size={14} className="upd-spin" /> : <Check size={14} />} Yadda saxla
                </button>
              </div>
            </div>
          ) : (
            <div className="gh-repo">
              <b>Açar: …{v.groq.last4}</b>
              <span className="upd-tag">{v.groq.from === 'env' ? '.env faylından' : 'paneldə'}</span>
              <span className="upd-muted">{v.groq.model}</span>
              <button type="button" className="gh-link" onClick={() => { setGroqEdit(true); setGroqForm(''); }}>Dəyiş</button>
              {v.groq.from === 'panel' && <button type="button" className="gh-link" onClick={() => { if (window.confirm('Groq açarı silinsin? Səsi yenə Gemini yazacaq.')) saveGroq({ groqRemove: true }); }}>Sil</button>}
            </div>
          )}
        </div>
      )}
      {v.https && (
        <div className="gh-https">
          {v.https.running ? (
            <p className="upd-muted gh-last">
              Mikrofon yalnız https ünvanında işləyir:{' '}
              <a href={`https://${window.location.hostname}:${v.https.port}${window.location.pathname}`}>https://{window.location.hostname}:{v.https.port}</a>.{' '}
              {v.https.selfMade && <>Brauzer xəbərdarlığı olmasın deyə sertifikatı kompüterlərə "etibarlı kök sertifikat" kimi quraşdırın:{' '}</>}
              <button type="button" className="gh-link" onClick={downloadCert}>Sertifikatı yüklə (.crt)</button>
            </p>
          ) : (
            <p className="upd-note bad"><AlertTriangle size={14} /> HTTPS işləmir{v.https.error ? `: ${v.https.error}` : ''}. Mikrofon http ünvanında açılmır.</p>
          )}
        </div>
      )}
      {err && <p className="upd-note bad"><AlertTriangle size={14} /> {err}</p>}
    </div>
  );
}

function VersionHero({ caption, version, sub, from }) {
  return (
    <div className="upd-hero">
      <span className="upd-hero-cap">{caption}</span>
      <span className="upd-hero-ver">{version}</span>
      {(sub || from) && <span className="upd-hero-sub">{from ? `hazırkı: ${from}` : ''}{from && sub ? ', ' : ''}{sub}</span>}
    </div>
  );
}

function Notes({ notes, title = 'Nə yenidir', collapsed = false }) {
  const [open, setOpen] = useState(!collapsed);
  if (!notes?.length) return null;
  return (
    <div className="upd-notes">
      <button type="button" className="upd-h as-btn" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <Sparkles size={14} /> {title} <ChevronDown size={14} className={`upd-chev ${open ? 'open' : ''}`} />
      </button>
      {open && <ul>{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
    </div>
  );
}

function PlanView({ plan, showFiles, setShowFiles, supervised }) {
  const f = plan.files;
  const n = f.added.length + f.changed.length + f.remove.length;
  const effects = [
    { icon: FileCode2, text: `${n} fayl dəyişəcək: ${f.added.length} yeni, ${f.changed.length} yenilənmiş${f.remove.length ? `, ${f.remove.length} silinəcək` : ''}`, sub: f.same ? `${f.same} fayl eynidir, toxunulmur` : null },
    plan.needs.frontendBuild && { icon: MonitorCog, text: 'Yeni interfeys versiyası qurulacaq', sub: 'Heç kimin ekranı özü dəyişmir. Hər istifadəçi öz zəngindən istədiyi vaxt keçəcək.' },
    plan.needs.backendInstall && { icon: PackageCheck, text: 'Server paketləri yenilənəcək (npm install)' },
    plan.needs.workerRestart
      ? { icon: Server, text: supervised ? 'Server özü yenidən başlayacaq' : 'Server əl ilə yenidən başladılmalıdır', sub: supervised ? 'Bir neçə saniyə. Xidməti dayandırmaq lazım deyil.' : 'net stop MapsPanel, sonra net start MapsPanel' }
      : { icon: Server, text: 'Server dayanmadan işləməyə davam edir' }
  ].filter(Boolean);
  const warnings = [
    plan.older && `Bu versiya (${plan.version}) hazırkından (${plan.from}) köhnədir.`,
    plan.sameVersion && !plan.nothingChanged && `Versiya nömrəsi eynidir (${plan.version}).`,
    plan.nothingChanged && 'Bu paketdəki bütün fayllar artıq quraşdırılıb.',
    plan.needs.fullRestart && 'server.js dəyişir: bu dəyişiklik xidmət növbəti dəfə yenidən başlayanda işə düşəcək.',
    !plan.hasManifest && 'Paketdə update.json yoxdur, versiya nömrəsi avtomatik verildi.'
  ].filter(Boolean);
  return (
    <div className="upd-section">
      <VersionHero caption={plan.title || 'Yeni versiya'} version={plan.version} from={plan.from} sub={fmtDate(plan.date)} />
      <Notes notes={plan.notes} />
      <div className="upd-effects">
        {effects.map((e, i) => (
          <div key={i} className="upd-effect">
            <e.icon size={16} />
            <div><b>{e.text}</b>{e.sub && <span>{e.sub}</span>}</div>
          </div>
        ))}
      </div>
      {warnings.map((w, i) => <p key={i} className="upd-note"><AlertTriangle size={14} /> {w}</p>)}
      {n > 0 && (
        <div className="upd-files">
          <button type="button" className="upd-h as-btn" onClick={() => setShowFiles(v => !v)} aria-expanded={showFiles}>
            <FileCode2 size={14} /> Faylların siyahısı <ChevronDown size={14} className={`upd-chev ${showFiles ? 'open' : ''}`} />
          </button>
          {showFiles && (
            <ul>
              {f.added.map(p => <li key={'a' + p}><i className="add">yeni</i>{p}</li>)}
              {f.changed.map(p => <li key={'c' + p}><i className="chg">dəyişib</i>{p}</li>)}
              {f.remove.map(p => <li key={'r' + p}><i className="del">silinir</i>{p}</li>)}
            </ul>
          )}
        </div>
      )}
      <p className="upd-muted small">Data (diaqramlar, hesabat, PDF-lər) və .env parametrləri yeniləmədə dəyişmir. Hazırkı fayllar ehtiyata alınır, xəta olsa avtomatik geri qaytarılır.</p>
    </div>
  );
}

function Progress({ status, showLog, setShowLog }) {
  if (!status) return <div className="upd-section"><Loader2 className="upd-spin" /></div>;
  const steps = status.steps || [];
  const done = steps.filter(s => STATE_DONE(s.state)).length;
  const pct = status.state === 'done' ? 100 : Math.round(((done + (steps.some(s => s.state === 'active') ? 0.5 : 0)) / Math.max(1, steps.length)) * 100);
  const failed = status.state === 'failed';
  const ok = status.state === 'done';
  return (
    <div className="upd-section">
      <div className={`upd-hero ${ok ? 'ok' : failed ? 'bad' : ''}`}>
        <span className="upd-hero-cap">
          {ok ? (status.rollback ? 'Geri qaytarıldı' : 'Quraşdırıldı') : failed ? 'Alınmadı' : status.rollback ? 'Geri qaytarılır' : 'Quraşdırılır'}
        </span>
        <span className="upd-hero-ver">{status.to}</span>
        {status.from && <span className="upd-hero-sub">{status.rollback ? `${status.from} əvəzinə` : `${status.from} versiyasından`}</span>}
      </div>
      <span className={`upd-bar big ${failed ? 'bad' : ''}`}><i style={{ width: `${failed ? 100 : pct}%` }} /></span>
      <ol className="upd-steps">
        {steps.map(s => (
          <li key={s.key} className={s.state}>
            <span className="upd-step-icon">
              {s.state === 'done' ? <Check size={13} /> : s.state === 'active' ? <Loader2 size={13} className="upd-spin" /> : s.state === 'failed' ? <X size={13} /> : <CircleDot size={11} />}
            </span>
            <span className="upd-step-text">{s.label}{s.detail ? <em>{s.detail}</em> : null}</span>
          </li>
        ))}
      </ol>
      {status.state === 'restarting' && <p className="upd-muted small">Server yenidən başlayır. Bu pəncərə özü yenilənəcək.</p>}
      {ok && status.manualRestart && (
        <p className="upd-note"><AlertTriangle size={14} /> Fayllar quraşdırıldı. Server kodu dəyişdiyi üçün xidməti bir dəfə yenidən başladın: net stop MapsPanel, sonra net start MapsPanel.</p>
      )}
      {ok && !status.manualRestart && !status.rollback && <p className="upd-muted">Hazırdır. Yeni ekran <b>test rejimindədir</b>: hələlik ancaq sizdədir, digər istifadəçilər əvvəlki versiyada qalır. Öz ekranınız üçün aşağıdakı düyməni basın, yoxlayın, sonra bu pəncərədə <b>Yayımla</b> və ya <b>Ləğv et</b> seçin.</p>}
      {ok && status.rollback && <p className="upd-muted">Hazırdır. Geri alınan versiyada olanlar avtomatik olaraq qalan ən yeni versiyaya keçir.</p>}
      {failed && (
        <div className="upd-error"><AlertTriangle size={15} /><span>{status.error}{status.rolledBack ? ' Əvvəlki fayllar geri qaytarıldı, panel köhnə versiya ilə işləyir.' : ''}</span></div>
      )}
      {status.log && (
        <div className="upd-files">
          <button type="button" className="upd-h as-btn" onClick={() => setShowLog(v => !v)} aria-expanded={showLog}>
            <FileCode2 size={14} /> Jurnal <ChevronDown size={14} className={`upd-chev ${showLog ? 'open' : ''}`} />
          </button>
          {showLog && <pre className="upd-log">{status.log.trim().split('\n').slice(-80).join('\n')}</pre>}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Everyone: a bell when a newer interface is installed on the server.   */
/* Each user switches when they want, like a phone update.               */
/* ------------------------------------------------------------------ */
const notice = (() => {
  let data = null, timer = null, busy = false;
  const subs = new Set();
  async function refresh() {
    if (busy) return;
    busy = true;
    try { data = await systemApi.myUi(); } catch { /* keep the last answer */ }
    busy = false;
    subs.forEach(f => f(data));
  }
  return {
    refresh,
    subscribe(f) {
      subs.add(f);
      if (data) f(data);
      if (subs.size === 1) {
        refresh();
        timer = setInterval(refresh, 60000);
        window.addEventListener('focus', refresh);
        window.addEventListener('mp-ui-published', refresh);   // 2.2.2: told at once when it is published
      }
      return () => {
        subs.delete(f);
        if (!subs.size) { clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('mp-ui-published', refresh); }
      };
    }
  };
})();

const initials = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();

/**
 * Hub page, top right: who you are, which version YOUR screen runs, and a
 * bell that always opens: either "a new version is ready" or "you are up to
 * date", plus your own "update by itself" switch.
 */
// Under the name: who this login is (instead of the version number,
// which stays in the bell and in the tooltip).
const ROLE_BADGE = {
  dev: { label: 'Developer', cls: 'dev' },
  admin: { label: 'Admin', cls: 'admin' },
  viewer: { label: 'İstifadəçi', cls: 'user' },
  editor_2: { label: 'Mətn redaktoru', cls: 'editor' }
};
function RoleBadge() {
  let key = null;
  try { key = localStorage.getItem('dev') === '1' ? 'dev' : localStorage.getItem('role'); } catch { /* ignore */ }
  const b = ROLE_BADGE[key];
  if (!b) return null;
  return <i className={`role-badge rb-${b.cls}`}><AutoLabel s={b.label} /></i>;
}

export function HubAccount() {
  const [n, setN] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [err, setErr] = useState('');
  const wrap = useRef(null);
  const name = (typeof localStorage !== 'undefined' && (localStorage.getItem('displayName') || localStorage.getItem('username'))) || '';
  useEffect(() => notice.subscribe(setN), []);
  useEffect(() => {
    if (!open) return;
    const off = e => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, [open]);

  const enabled = !!n?.enabled;
  const mine = enabled ? n.mine : APP_VERSION;
  const newer = enabled ? n.newer || [] : [];
  const latest = newer[0];
  const notes = newer.flatMap(v => v.notes || []).slice(0, 10);

  async function update() {
    setBusy(true); setErr('');
    try { await switchTo(latest.version); }
    catch (e) { setErr(e.message); setBusy(false); }
  }
  async function check() {
    setChecking(true);
    await notice.refresh();
    setTimeout(() => setChecking(false), 400);
  }


  const dev = isDev();
  const myColor = userColor((typeof localStorage !== 'undefined' && localStorage.getItem('username')) || name);
  const chip = (
    <span className="hub-me-chip" title={dev ? `${name}, versiya ${mine}` : name}>
      {/* 1.9.32: the avatar wears the person's own colour, the same as their live cursor */}
      <span className="hub-me-av" style={{ background: myColor, color: textOnColor(myColor) }}>{initials(name)}</span>
      <span className="hub-me-text"><b>{name}</b><RoleBadge /></span>
      {/* 1.9.31: everyone sees which version they are on (only the developer gets the bell below) */}
      {mine && <i className="hub-me-ver" title="Versiya">v{mine}</i>}
    </span>
  );
  // admins and users get no update bell: updates come by themselves (AutoUpdater)
  if (!dev) return <div className="hub-me">{chip}</div>;

  return (
    <div className="hub-me" ref={wrap}>
      {chip}
      <div className="notif-wrap">
        <button
          type="button"
          className={`hist-btn notif-bell upd-bell ${open ? 'active' : ''}`}
          onClick={() => { setOpen(o => !o); if (!open) notice.refresh(); }}
          title={latest ? `Yeni versiya: ${latest.version}` : 'Yeniləmələr'}
          aria-expanded={open}
        >
          <Bell size={16} />
          {latest && <i className="upd-bell-dot" />}
        </button>
        {open && (
          <div className="notif-panel upd-bell-panel">
            {latest ? (
              <>
                <span className="upd-hero-cap">Yeni versiya hazırdır</span>
                <span className="upd-bell-ver">{latest.version}</span>
                <span className="upd-hero-sub">{latest.date ? `${fmtDate(latest.date)} tarixli. ` : ''}Sizdəki: {mine}</span>
                {notes.length > 0 && <ul className="upd-bell-notes">{notes.map((x, i) => <li key={i}>{x}</li>)}</ul>}
                <p className="upd-muted small">Yalnız sizin ekranınız yenilənir. Data hamı üçün eynidir, heç nə itmir.</p>
              </>
            ) : (
              <>
                <span className="upd-hero-cap">Ən son versiya sizdədir</span>
                <span className="upd-bell-ver ok">{mine}</span>
                <span className="upd-hero-sub">{enabled ? 'Yeni versiya çıxanda burada görünəcək.' : 'Bu serverdə versiya yeniləmələri yoxdur.'}</span>
              </>
            )}
            {/* the developer: look at any interface still kept on the server (only this screen, data is the same) */}
            {enabled && (n.all || []).length > 1 && (
              <details className="upd-old">
                <summary>Köhnə versiyaya bax <small>({(n.all || []).length} versiya serverdə)</small></summary>
                <p className="upd-muted small">Yalnız baxmaq üçündür: yalnız sizin ekranınız dəyişir. Data hamı üçün eynidir, orada dəyişiklik etsəniz əsl dataya yazılır. Geri qayıtmaq üçün aşağıdakı "Qayıt" düyməsi.</p>
                <div className="upd-old-list">
                  {(n.all || []).map(v => (
                    <button key={v.version} type="button" className={`upd-old-row ${v.version === mine ? 'on' : ''}`} disabled={busy || v.version === mine}
                      onClick={async () => { setBusy(true); setErr(''); try { await switchTo(v.version, true); } catch (e) { setErr(e.message); setBusy(false); } }}>
                      <b>{v.version}</b><span>{v.date ? fmtDate(v.date) : ''}{v.draft ? ' · test' : ''}</span>
                      {v.version === mine ? <em>indi bu</em> : <Eye size={14} />}
                    </button>
                  ))}
                </div>
              </details>
            )}
            {/* no "Avtomatik yenilə" switch: everyone else updates by itself anyway, and the developer
                moves with "Yenilə" here or "Mənim ekranımı yenilə" after an install */}
            {err && <p className="upd-muted small" style={{ color: 'var(--danger)' }}>{err}</p>}
            <div className="upd-bell-actions">
              {enabled && (
                <button type="button" className="upd-btn ghost sm" onClick={check} disabled={checking}>
                  {checking ? <Loader2 size={14} className="upd-spin" /> : <RotateCcw size={14} />} Yoxla
                </button>
              )}
              {latest && (
                <button type="button" className="upd-btn primary sm" onClick={update} disabled={busy}>
                  {busy ? <Loader2 size={14} className="upd-spin" /> : <RefreshCw size={14} />} Yenilə
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Anywhere in the app, when a new version appears:
 *   admins and users (always): a 60 second countdown, then the page updates by itself.
 *     No version numbers. "Sonra" lets them finish their work: the site is then
 *     already updated the next time it is opened (syncMyInterface).
 *   developer: only with "Avtomatik yenilə" on; "Ləğv et" skips that version for
 *     this session and the bell still offers it.
 */
/** The developer looking at an older interface: a small bar with the way back, on every page. */
export function PreviewBar() {
  const [n, setN] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => notice.subscribe(setN), []);
  if (!isDev() || !n?.enabled || !n.previewFrom) return null;
  return (
    <div className="upd-preview" role="status">
      <Eye size={15} />
      <span>Baxış rejimi: <b>{n.mine}</b></span>
      <button type="button" className="upd-btn primary sm" disabled={busy}
        onClick={async () => { setBusy(true); try { await switchTo(n.previewFrom); } catch { setBusy(false); } }}>
        {busy ? <Loader2 size={14} className="upd-spin" /> : <RotateCcw size={14} />} Qayıt ({n.previewFrom})
      </button>
    </div>
  );
}

export function AutoUpdater() {
  const [n, setN] = useState(null);
  const [left, setLeft] = useState(null);
  const [later, setLater] = useState(false);
  const [skipped, setSkipped] = useState(() => { try { return sessionStorage.getItem('mp-auto-skip') || ''; } catch { return ''; } });
  useEffect(() => notice.subscribe(setN), []);
  const dev = isDev();
  const target = n?.enabled && (n.auto || !dev) && n.newer?.length ? n.newer[0].version : null;
  const active = target && target !== skipped;
  useEffect(() => {
    if (!later) return;
    const t = setTimeout(() => setLater(false), 5000);
    return () => clearTimeout(t);
  }, [later]);

  // 2.2.2: published with "Hamını dərhal yenilə": the page moves to it at once (also while editing;
  // unsaved diagram changes stay as the draft, which the page offers back after the reload)
  const instant = !dev && !!target && !!n?.newer?.[0]?.instant;
  useEffect(() => {
    if (instant) switchTo(target).catch(() => {});
  }, [instant, target]);
  useEffect(() => {
    if (!active || instant) { setLeft(null); return; }
    setLeft(60);   // 60 s before the page reloads itself (owner's wish; was 10)
    const t = setInterval(() => setLeft(s => (s == null ? s : s - 1)), 1000);
    return () => clearInterval(t);
  }, [active, target, instant]);
  useEffect(() => {
    if (left === 0 && target) switchTo(target).catch(() => setLeft(null));
  }, [left, target]);

  function cancel() {
    try { sessionStorage.setItem('mp-auto-skip', target); } catch { /* ignore */ }
    setSkipped(target);
    if (!dev) setLater(true);
  }
  if (later) {
    return createPortal(
      <div className="upd-toast upd-countdown" role="status">
        <div className="upd-toast-text">
          <b>Yeniləmə sonraya qaldı</b>
          <span>Saytı növbəti dəfə açanda artıq yenilənmiş olacaq.</span>
        </div>
      </div>,
      document.body
    );
  }
  if (!active || left == null) return null;
  if (!dev) {
    return createPortal(
      <div className="upd-toast upd-countdown" role="status">
        <span className="upd-count">{Math.max(0, left)}</span>
        <div className="upd-toast-text">
          <b>Yeniləmə hazırdır</b>
          <span>{left > 0 ? `${left} saniyəyə səhifə özü yenilənəcək` : 'Yenilənir…'}</span>
        </div>
        <button type="button" className="upd-btn ghost sm" onClick={cancel}>Sonra</button>
        <button type="button" className="upd-btn primary sm" onClick={() => switchTo(target)}><RefreshCw size={14} /> İndi yenilə</button>
      </div>,
      document.body
    );
  }
  return createPortal(
    <div className="upd-toast upd-countdown" role="status">
      <span className="upd-count">{Math.max(0, left)}</span>
      <div className="upd-toast-text">
        <b>Yeni versiya {target}</b>
        <span>{left > 0 ? `${left} saniyəyə avtomatik yenilənir` : 'Yenilənir…'}</span>
      </div>
      <button type="button" className="upd-btn ghost sm" onClick={cancel}>Ləğv et</button>
      <button type="button" className="upd-btn primary sm" onClick={() => switchTo(target)}><RefreshCw size={14} /> İndi</button>
    </div>,
    document.body
  );
}
