import ErrorBoundary from './components/ErrorBoundary.jsx';
import { SelfCheckAuto } from './selfcheck/SelfCheck.jsx';
import { useState, useEffect, useRef } from 'react';
import { api, getToken, setToken, logActivityLogout } from './api/client.js';

import Login from './components/Login.jsx';
import SectionsHub from './components/SectionsHub.jsx';
import Home from './components/Home.jsx';
import Diagram from './components/Diagram.jsx';
import PdfList from './components/pdfs/PdfList.jsx';
import TemplateList from './components/pdfs/TemplateList.jsx';
import JobList from './components/pdfs/JobList.jsx';
import SheetsPage from './components/SheetsPage.jsx';
import EditorBar from './components/EditorBar.jsx';
import { syncMyInterface, AutoUpdater, PreviewBar } from './components/UpdateCenter.jsx';
import PresenceLayer from './components/PresenceLayer.jsx';
import CommentsLayer from './comments/CommentsLayer.jsx';
import { AiProvider } from './components/ai/AiHost.jsx';
import './components/sidePanel/dialogs.css';
import WelcomeSplash from './components/WelcomeSplash.jsx';
import WhatsNew, { shouldShowWhatsNew } from './components/WhatsNew.jsx';
import { ChangePasswordModal } from './components/AccountsCenter.jsx';
import { LabelsProvider } from './labels/LabelsContext.jsx';
import { PlaceholderPens } from './labels/AutoLabel.jsx';
import { canView, canList, canHesabat } from './access.js';
import { MpLoader } from './components/loader/MpLoader.jsx';

// ---------------------------------------------------------------------
// URL <-> view sync. The app has no router (views are just React state),
// so the address bar used to never change while navigating. These two
// helpers translate between a `view`/id and a real path, so every screen
// gets its own URL, refresh keeps you on the same screen, and the
// browser Back/Forward buttons work via the popstate listener below.
// ---------------------------------------------------------------------
// Path this app is actually served under. Empty for the normal
// root-domain deploy (Vercel); e.g. "/maps-panel" when self-hosted
// alongside other apps (see vite.config.js's VITE_BASE / server.js's
// BASE_PATH). Vite bakes this in from VITE_BASE at build time. Every
// pushed/parsed URL below is relative to this — it must stay in front
// of the app's own routes rather than get replaced by them.
// '' or e.g. '/maps-panel'. An interface version is served from
// <base>/ui/<version>/ (its files), but its page addresses stay <base>/…
const BASE = (import.meta.env.BASE_URL || '/').replace(/\/ui\/[^/]+\/?$/, '').replace(/\/+$/, '');

function withBase(subPath) {
  return BASE + subPath;
}

function stripBase(pathname) {
  if (BASE && pathname.startsWith(BASE)) {
    const rest = pathname.slice(BASE.length);
    return rest === '' ? '/' : rest;
  }
  return pathname;
}

function pathForView(view, { processId, sheetsKind } = {}) {
  if (view === 'diagram' && processId != null) return `/is-axislari/${processId}`;
  if (view === 'sheets') {
    if (sheetsKind === 'pdfs') return '/normativ-senedler/hesabat';
    if (sheetsKind === 'templates') return '/sablonlar/hesabat';
    if (sheetsKind === 'jobs') return '/vezife-telimatlari/hesabat';
    return '/is-axislari/hesabat';
  }
  if (view === 'diagrams') return '/is-axislari';
  if (view === 'pdfs') return '/normativ-senedler';
  if (view === 'templates') return '/sablonlar';
  if (view === 'jobs') return '/vezife-telimatlari';
  if (view === 'hub') return '/hub';
  return '/';
}

function viewFromPath(pathname) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length === 0 || parts[0] === 'hub') return { view: 'hub' };
  if (parts[0] === 'is-axislari') {
    if (parts[1] === 'hesabat') return { view: 'sheets', sheetsKind: 'diagrams' };
    if (parts[1]) return { view: 'diagram', processId: /^\d+$/.test(parts[1]) ? Number(parts[1]) : parts[1] };
    return { view: 'diagrams' };
  }
  if (parts[0] === 'normativ-senedler') {
    if (parts[1] === 'hesabat') return { view: 'sheets', sheetsKind: 'pdfs' };
    return { view: 'pdfs' };
  }
  if (parts[0] === 'vezife-telimatlari') {
    if (parts[1] === 'hesabat') return { view: 'sheets', sheetsKind: 'jobs' };
    return { view: 'jobs' };
  }
  if (parts[0] === 'sablonlar') {
    if (parts[1] === 'hesabat') return { view: 'sheets', sheetsKind: 'templates' };
    return { view: 'templates' };
  }
  return null;
}

// who is logged in, for the parts that read it straight from localStorage
function rememberUser(u) {
  localStorage.setItem('role', u.role);
  localStorage.setItem('username', u.username);
  localStorage.setItem('displayName', u.name || u.username);
  if (u.dev) localStorage.setItem('dev', '1'); else localStorage.removeItem('dev');
  // an İstifadəçi's sections (null for everyone else = all)
  if (Array.isArray(u.access)) localStorage.setItem('access', JSON.stringify(u.access)); else localStorage.removeItem('access');
}
function forgetUser() {
  ['role', 'username', 'displayName', 'dev', 'access'].forEach(k => localStorage.removeItem(k));
}

export default function App() {
  // views: 'login' | 'hub' | 'diagrams' | 'pdfs' | 'templates' | 'files' | 'diagram' | 'sheets'
  const [view, setView] = useState('login');
  const [user, setUser] = useState(null);
  const [processId, setProcessId] = useState(null);
  const [focusNodeId, setFocusNodeId] = useState(null);
  // Remembers the diagram we came from so, on returning to the list, it can
  // scroll to and open the right folder for that item (fix 15). Not cleared
  // on backToDiagrams — only replaced the next time a diagram is opened.
  const [lastOpenedProcessId, setLastOpenedProcessId] = useState(null);
  const [sheetsKind, setSheetsKind] = useState('diagrams'); // diagrams | pdfs | templates
  // itemId to scroll to / highlight when landing back on the pdfs or
  // templates list after opening it from a Sheets row (see openSheetItem).
  const [pdfsFocusId, setPdfsFocusId] = useState(null);
  const [templatesFocusId, setTemplatesFocusId] = useState(null);
  const [jobsFocusId, setJobsFocusId] = useState(null);
  const [bootChecking, setBootChecking] = useState(true);
  const [welcome, setWelcome] = useState(null); // admin name, shown once right after login
  // new features since the last update: shown once per login (WhatsNew.jsx)
  const [whatsNew, setWhatsNew] = useState(false);
  useEffect(() => { setWhatsNew(shouldShowWhatsNew(user)); }, [user?.username, user?.role]);
  function takeWelcome() {
    try {
      const n = sessionStorage.getItem('mp-welcome');
      if (n) { sessionStorage.removeItem('mp-welcome'); setWelcome(n); }
    } catch { /* ignore */ }
  }
  // A diagram id parsed from a share link (?d=<id>&n=<nodeId>), pending until
  // the user is authenticated. Kept in a ref so it survives re-renders.
  const pendingShare = useRef(null);
  // Set right before a popstate-driven state update so the URL-sync effect
  // below doesn't push a brand new history entry for a navigation the
  // browser Back/Forward button already produced.
  const suppressPushRef = useRef(false);

  // Read the share-link params once, and strip them from the URL so a refresh
  // doesn't keep forcing the same diagram open.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const d = params.get('d');
    if (d) {
      pendingShare.current = { id: d, nodeId: params.get('n') || null };
      const clean = window.location.pathname + window.location.hash;
      try { window.history.replaceState({}, '', clean); } catch (e) { }
    }
  }, []);

  function consumeShare() {
    const share = pendingShare.current;
    if (!share) return false;
    pendingShare.current = null;
    const id = /^\d+$/.test(share.id) ? Number(share.id) : share.id;
    openProcess(id, share.nodeId ? (/^\d+$/.test(share.nodeId) ? Number(share.nodeId) : share.nodeId) : null);
    return true;
  }

  // Restore whatever screen the address bar points to (deep link / page
  // refresh) instead of always dropping the user back on the hub.
  function restoreFromUrl() {
    const parsed = viewFromPath(stripBase(window.location.pathname));
    if (!parsed) { setView('hub'); return; }
    // a section this login may not open: back to the hub
    if (!canView(parsed.view, parsed.sheetsKind)) { setView('hub'); return; }
    if (parsed.view === 'diagram') {
      setProcessId(parsed.processId);
      setLastOpenedProcessId(parsed.processId);
      setView('diagram');
    } else if (parsed.view === 'sheets') {
      setSheetsKind(parsed.sheetsKind || 'diagrams');
      setView('sheets');
    } else {
      setView(parsed.view);
    }
  }

  useEffect(() => {
    (async () => {
      const token = getToken();
      if (!token) {
        setBootChecking(false);
        return;
      }
      try {
        const me = await api.me();
        // this user is on another interface version than this page → load theirs
        if (await syncMyInterface()) return;
        setUser(me);
        rememberUser(me);
        takeWelcome();
        if (!consumeShare()) restoreFromUrl();
      } catch (e) {
        console.error(e);
        setToken(null);
        forgetUser();
      } finally {
        setBootChecking(false);
      }
    })();
    // eslint-disable-next-line
  }, []);

  // Keep the address bar in sync with the current screen. Runs after every
  // navigation; skipped once right after a popstate-driven update, since
  // the browser already changed the URL for us in that case.
  useEffect(() => {
    if (bootChecking || view === 'login') return;
    if (suppressPushRef.current) { suppressPushRef.current = false; return; }
    const path = withBase(pathForView(view, { processId, sheetsKind }));
    if (window.location.pathname !== path) {
      try { window.history.pushState({}, '', path + window.location.search); } catch (e) { }
    }
  }, [view, processId, sheetsKind, bootChecking]);

  // Browser Back/Forward support.
  useEffect(() => {
    function onPopState() {
      if (!user) return;
      suppressPushRef.current = true;
      restoreFromUrl();
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  async function onLogin(data) {
    rememberUser(data);
    // the welcome survives the reload onto this user's own interface version
    if (data.role === 'admin') { try { sessionStorage.setItem('mp-welcome', data.name || data.username); } catch { /* ignore */ } }
    if (await syncMyInterface()) return;
    setUser(data);
    takeWelcome();
    if (!consumeShare()) restoreFromUrl();
  }

  // Screen time for the developer's activity page: one beat a minute while this
  // person is really using the panel (tab in front, moved or typed in the last 5 min).
  const pageNow = useRef('/hub');
  pageNow.current = pathForView(view, { processId, sheetsKind });
  useEffect(() => {
    if (!user || user.dev || view === 'login') return undefined;
    let lastInput = Date.now();
    const mark = () => { lastInput = Date.now(); };
    const evs = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'];
    evs.forEach(e => window.addEventListener(e, mark, { passive: true }));
    const beat = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastInput > 5 * 60000) return;
      api.activityBeat(pageNow.current).catch(() => {});
    };
    const first = setTimeout(beat, 8000);
    const t = setInterval(beat, 60000);
    return () => { clearTimeout(first); clearInterval(t); evs.forEach(e => window.removeEventListener(e, mark)); };
  }, [user?.username, user?.dev, view === 'login']);

  function onLogout() {
    logActivityLogout();
    setToken(null);
    forgetUser();
    setUser(null);
    setProcessId(null);
    setView('login');
    try { window.history.pushState({}, '', withBase('/')); } catch (e) { }
  }

  function pickSection(key) {
    // only the hesabat is open for this section: go straight to it
    if (!canList(key) && canHesabat(key)) { openSheets(key); return; }
    if (!canList(key)) return;
    if (key === 'diagrams') setView('diagrams');
    else if (key === 'pdfs') setView('pdfs');
    else if (key === 'templates') setView('templates');
    else if (key === 'jobs') setView('jobs');
  }

  function openProcess(id, nodeId = null) {
    setProcessId(id);
    setFocusNodeId(nodeId);
    setLastOpenedProcessId(id);
    setView('diagram');
  }

  function backToDiagrams() {
    setProcessId(null);
    setFocusNodeId(null);
    setView('diagrams');
  }

  function openSheets(kind = 'diagrams') {
    setSheetsKind(kind);
    setView('sheets');
  }

  function backFromSheets() {
    if (!canList(sheetsKind)) { setView('hub'); return; }
    if (sheetsKind === 'pdfs') setView('pdfs');
    else if (sheetsKind === 'templates') setView('templates');
    else if (sheetsKind === 'jobs') setView('jobs');
    else setView('diagrams');
  }

  // Open the real item (diagram / pdf / template) a Sheets row is linked
  // to — the "open" button next to the trash can on the sheets table.
  function openSheetItem(kind, row) {
    const itemId = row?.itemId ?? row?.processId;
    if (itemId == null || !canList(kind)) return;
    if (kind === 'diagrams') {
      openProcess(itemId);
    } else if (kind === 'pdfs') {
      setPdfsFocusId(itemId);
      setView('pdfs');
    } else if (kind === 'templates') {
      setTemplatesFocusId(itemId);
      setView('templates');
    } else if (kind === 'jobs') {
      setJobsFocusId(itemId);
      setView('jobs');
    }
  }

  function backToHub() {
    setProcessId(null);
    setFocusNodeId(null);
    setView('hub');
  }

  function renderView() {
    if (bootChecking) {
      return <div className="boot-screen"><MpLoader size="page" label="Yüklənir..." /></div>;
    }

    if (view === 'login') {
      return <Login onLogin={onLogin} />;
    }

    if (view === 'hub') {
      return <SectionsHub onPick={pickSection} onLogout={onLogout} />;
    }

    if (view === 'diagrams') {
      return (
        <Home
          onOpen={openProcess}
          onLogout={onLogout}
          onBack={backToHub}
          onOpenSheets={() => openSheets('diagrams')}
          focusProcessId={lastOpenedProcessId}
          onSwitchHub={pickSection}
        />
      );
    }

    if (view === 'sheets') {
      return (
        <SheetsPage
          key={sheetsKind}
          kind={sheetsKind}
          reportKinds={['diagrams', 'pdfs', 'templates', 'jobs'].filter(k => canHesabat(k))}
          onSwitchReport={openSheets}
          withStatus={sheetsKind !== 'templates'}
          onBack={backFromSheets}
          onLogout={onLogout}
          onOpenItem={openSheetItem}
        />
      );
    }

    if (view === 'pdfs') {
      return (
        <PdfList
          onBack={backToHub}
          onLogout={onLogout}
          onOpenSheets={() => openSheets('pdfs')}
          onSwitchHub={pickSection}
          focusItemId={pdfsFocusId}
        />
      );
    }

    if (view === 'templates') {
      return (
        <TemplateList
          onBack={backToHub}
          onLogout={onLogout}
          onOpenSheets={() => openSheets('templates')}
          onSwitchHub={pickSection}
          focusItemId={templatesFocusId}
        />
      );
    }

    if (view === 'jobs') {
      return (
        <JobList
          onBack={backToHub}
          onLogout={onLogout}
          onOpenSheets={() => openSheets('jobs')}
          onSwitchHub={pickSection}
          focusItemId={jobsFocusId}
        />
      );
    }

    if (view === 'diagram') {
      return (
        <Diagram
          key={processId}
          processId={processId}
          focusNodeId={focusNodeId}
          onBack={backToDiagrams}
          onOpenProcess={id => openProcess(id)}
          onLogout={onLogout}
          user={user}
        />
      );
    }

    return null;
  }

  return (
    <LabelsProvider enabled={!!user}>
      {user && view !== 'login' && !user.mustChange && !welcome && whatsNew && (
        <WhatsNew user={user} onClose={() => setWhatsNew(false)} />
      )}
      <AiProvider enabled={user?.role === 'admin' && view !== 'login'}>
      {user?.role === 'editor_2' && <EditorBar onLogout={onLogout} />}
      {/* a crash on a page shows a short message with a reload button instead of a blank screen */}
      <ErrorBoundary resetKey={`${view}|${processId ?? ''}|${sheetsKind ?? ''}`} fallback={<PageCrashed />}>
        {renderView()}
      </ErrorBoundary>
      {user && view !== 'login' && (
        <PresenceLayer
          page={pathForView(view, { processId, sheetsKind })}
          me={user}
        />
      )}
      {/* pinned comments: admins, editors and the developer; an İstifadəçi (viewer) sees only the ones that name them */}
      {user && view !== 'login' && !user.mustChange && (
        <CommentsLayer page={pathForView(view, { processId, sheetsKind })} me={user} />
      )}
      {user?.mustChange && (
        <ChangePasswordModal forced onDone={() => setUser(u => ({ ...u, mustChange: false }))} onLogout={onLogout} />
      )}
      {user && view !== 'login' && <AutoUpdater />}
      {/* the developer looking at an older interface: the way back */}
      {user && view !== 'login' && <PreviewBar />}
      {/* the developer's self-check of a newly installed version (runs by itself once per version) */}
      {user?.dev && view !== 'login' && <SelfCheckAuto />}
      {user && view !== 'login' && <PlaceholderPens />}
      {welcome && <WelcomeSplash name={welcome} onDone={() => setWelcome(null)} />}
      </AiProvider>
    </LabelsProvider>
  );
}

// shown instead of a page that crashed (the console has the details)
function PageCrashed() {
  return (
    <div className="page-crashed" role="alert">
      <b>Bu səhifədə xəta baş verdi</b>
      <span>Məlumatlarınız yerindədir. Səhifəni yeniləyin; təkrarlanarsa, developer-ə bildirin.</span>
      <button type="button" onClick={() => window.location.reload()}>Səhifəni yenilə</button>
    </div>
  );
}
