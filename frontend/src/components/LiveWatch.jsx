// LiveWatch.jsx: watch someone's screen live, like TeamViewer but watch only.
// Their page is recorded with rrweb (only while someone watches) and replayed here
// as it happens: panels opening, typing, adding boxes, scrolling, their pointer.
// Nothing can be clicked in it. Anyone but the developer must first be let in by the
// watched person (İcazə ver / Rədd et) and is then named on their screen; the developer
// watches at once and silently. Transport: backend/routes/presence.js (/watch, /rr).
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, MonitorPlay, UserX } from 'lucide-react';
// 1.9.36: the app's own loader in place of the spinning circle
import Loader2 from './loader/MpLoader.jsx';
import { getToken } from '../api/client.js';
import 'rrweb/dist/style.css';
import './liveWatch/liveWatch.css';

const API_URL = import.meta.env.VITE_API_URL || '';
const META = 4, FULL = 2;

function postJson(path, body) {
  const token = getToken();
  return fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body)
  });
}

export default function LiveWatch({ target, myCid, onClose }) {
  const host = useRef(null);
  const stage = useRef(null);
  const [state, setState] = useState('connecting');   // connecting | asking | live | gone | error
  const [error, setError] = useState('');
  // when it ended (the person left, stopped it or said no): shown on the card
  const [endedAt, setEndedAt] = useState('');
  useEffect(() => {
    if (state === 'gone' || state === 'error') setEndedAt(new Date().toLocaleTimeString('az-AZ', { hour: '2-digit', minute: '2-digit' }));
  }, [state]);
  const [size, setSize] = useState(null);             // their screen size

  useEffect(() => {
    let replayer = null;
    let dead = false;
    let buffer = [];
    let rrweb = null;
    import('rrweb').then(m => { rrweb = m; tryStart(); }).catch(() => { setState('error'); setError('Canlı baxış yüklənmədi.'); });

    // Stay right behind the newest change: rrweb plays on a clock that starts when the first (large) page
    // snapshot arrives, so a slow first snapshot would delay everything after it for the whole session.
    // After each batch the clock is moved up to the newest event (15 ms kept for smooth pointer motion).
    function catchUp(events) {
      const tm = replayer?.timer;
      if (!tm || typeof tm.timeOffset !== 'number') return;
      let newest = -Infinity;
      for (const ev of events) if (typeof ev.delay === 'number' && ev.delay > newest) newest = ev.delay;
      if (!Number.isFinite(newest)) return;
      const behind = newest - tm.timeOffset;
      if (behind > 25) { tm.timeOffset += behind - 15; tm.updateLiveTime?.(); }
    }

    function tryStart() {
      if (replayer || !rrweb || dead) return;
      const mi = buffer.findIndex(e => e.type === META);
      const fi = buffer.findIndex(e => e.type === FULL);
      if (mi < 0 || fi < 0) return;
      const events = buffer.slice(Math.min(mi, fi));
      buffer = [];
      replayer = new rrweb.Replayer([], {
        root: stage.current,
        liveMode: true,
        mouseTail: false,
        showWarning: false,
        showDebug: false,
        triggerFocus: false,
        UNSAFE_replayCanvas: true,   // 2.3.1: the rulers (and other canvases) are drawn here too
        // their own live layer (other people's cursors) is left out of the recording:
        // its empty stand-in must not cover the page
        insertStyleRules: [
          '.pr-layer, .pr-watched, .lw-backdrop, .pr-pin, .pr-asks { display: none !important; }',
          // 2.3.1: the corner engine registers these two in JS as NOT inherited (g2Engine.js). Without the
          // same rule here they leaked into every child in the replay and made buttons, chips and samples
          // transparent ("missing buttons").
          "@property --g2-bg { syntax: '*'; inherits: false; }",
          "@property --g2-bgp { syntax: '*'; inherits: false; }"
          // 2.3.1: animations and transitions are no longer switched off: panels slide, menus fade, as on their screen
        ]
      });
      // the same registration in the replay window (insertStyleRules covers rebuilt pages; this covers browsers
      // that skip @property inside a sandboxed frame)
      const reg = () => {
        try {
          const w = replayer.iframe?.contentWindow;
          if (!w?.CSS?.registerProperty) return;
          for (const name of ['--g2-bg', '--g2-bgp']) { try { w.CSS.registerProperty({ name, syntax: '*', inherits: false }); } catch { /* already */ } }
        } catch { /* ignore */ }
      };
      reg();
      replayer.on('fullsnapshot-rebuilded', reg);
      if (import.meta.env.DEV || window.__lwDebug) window.__lwReplayer = replayer;
      replayer.on('resize', (d) => setSize({ w: d.width, h: d.height }));
      replayer.startLive(events[0].timestamp - 60);   // as little delay as possible
      events.forEach(e => replayer.addEvent(e));
      queueMicrotask(() => catchUp(events));
      const meta = events.find(e => e.type === META);
      if (meta?.data) setSize({ w: meta.data.width, h: meta.data.height });
      setState('live');
    }

    const onRr = (e) => {
      const { from, events } = e.detail || {};
      if (from !== target.cid || !Array.isArray(events)) return;
      // rrweb takes events in a microtask: catch up after it has given them their play time
      if (replayer) { events.forEach(ev => replayer.addEvent(ev)); queueMicrotask(() => catchUp(events)); }
      else { buffer.push(...events); if (buffer.length > 4000) buffer = buffer.slice(-4000); tryStart(); }
    };
    const onEnd = (e) => { if (e.detail?.from === target.cid) setState('gone'); };
    // the watched person's yes / no (not asked when the developer watches)
    const onAnswer = (e) => {
      const d = e.detail || {};
      if (d.target !== target.cid || dead) return;
      if (d.ok) { setState(s => (s === 'asking' ? 'connecting' : s)); return; }
      setState('error');
      setError(d.reason === 'timeout' ? `${target.name} cavab vermədi.` : d.reason === 'gone' ? `${target.name} paneldən çıxdı.`
        : d.reason === 'stopped' ? `${target.name} canlı baxışı dayandırdı.` : `${target.name} icazə vermədi.`);
    };
    window.addEventListener('mp-rr', onRr);
    window.addEventListener('mp-rr-end', onEnd);
    window.addEventListener('mp-watch-answer', onAnswer);

    postJson('/api/presence/watch', { cid: myCid, target: target.cid, on: true })
      .then(async r => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { setState('error'); setError(j.error || 'Baxmaq olmadı.'); return; }
        if (j.pending && !replayer) setState(s => (s === 'connecting' ? 'asking' : s));
      })
      .catch(() => { setState('error'); setError('Server cavab vermədi.'); });

    return () => {
      dead = true;
      window.removeEventListener('mp-rr', onRr);
      window.removeEventListener('mp-rr-end', onEnd);
      window.removeEventListener('mp-watch-answer', onAnswer);
      postJson('/api/presence/watch', { cid: myCid, target: target.cid, on: false }).catch(() => {});
      try { replayer?.destroy?.(); } catch { /* ignore */ }
    };
  }, [target.cid, myCid]);

  // fit their screen into this window
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = host.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = size && box.w ? Math.min(box.w / size.w, box.h / size.h, 1.25) : 1;

  useEffect(() => {
    const k = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);

  return createPortal(
    <div className="lw-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lw-sheet" role="dialog" aria-modal="true" aria-label={`${target.name}, canlı`}>
        <div className="lw-head">
          <span className="lw-dot" style={{ '--pc': target.color }} />
          <b>{target.name}</b>
          <span className="lw-state">
            {state === 'live' ? 'canlı' : state === 'gone' ? 'paneldən çıxdı' : state === 'error' ? '' : state === 'asking' ? 'icazə gözlənilir' : 'qoşulur…'}
          </span>
          <span className="lw-hint"><MonitorPlay size={14} /> Yalnız baxış: burada heç nə klikləmək olmur</span>
          <button type="button" className="upd-x" onClick={onClose} aria-label="Bağla"><X size={17} /></button>
        </div>
        <div className="lw-host" ref={host}>
          {(state === 'gone' || state === 'error') && (
            // the person left (or it ended): a clear card over their last picture, with the time
            <div className="lw-end" role="alert">
              <div className="lw-end-card">
                <span className="lw-end-icon" style={{ '--pc': target.color || '#3b6f8c' }}><UserX size={22} /></span>
                <b>{state === 'gone' ? `${target.name} paneldən çıxdı` : error}</b>
                <span>{endedAt ? `Saat ${endedAt}` : ''}{state === 'gone' ? ' · arxada son görüntü qalır' : ''}</span>
                <button type="button" className="lw-end-btn" onClick={onClose}>Bağla</button>
              </div>
            </div>
          )}
          {state !== 'live' && state !== 'gone' && state !== 'error' && (
            <div className="lw-wait">
              {state === 'asking' ? <><Loader2 size={18} className="spin" /><span>{target.name} icazə verməlidir: ekranında sorğu göründü…</span></>
                    : <><Loader2 size={18} className="spin" /><span>{target.name} ekranı açılır…</span></>}
            </div>
          )}
          <div className="lw-stage-wrap" style={size ? { width: size.w * scale, height: size.h * scale } : undefined}>
            {/* their pointer in their color, the same size whatever the zoom (styles: .lw-stage .replayer-mouse); no name: only they are here */}
            <div className="lw-stage" ref={stage} style={{
              transform: `scale(${scale})`, ...(size ? { width: size.w, height: size.h } : {}),
              '--pc': target.color || '#3b6f8c', '--lw-inv': 1 / (scale || 1)
            }} />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
