// LiveWatch.jsx: watch someone's screen live, like TeamViewer but watch only.
// Their page is recorded with rrweb (only while someone watches) and replayed here
// as it happens: panels opening, typing, adding boxes, scrolling, their pointer.
// Nothing can be clicked in it. The watched person sees a notice that their screen
// is being shown. Transport: backend/routes/presence.js (/watch, /rr).
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, MonitorPlay } from 'lucide-react';
import { getToken } from '../api/client.js';
import 'rrweb/dist/style.css';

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
  const [state, setState] = useState('connecting');   // connecting | live | gone | error
  const [error, setError] = useState('');
  const [size, setSize] = useState(null);             // their screen size

  useEffect(() => {
    let replayer = null;
    let dead = false;
    let buffer = [];
    let rrweb = null;
    import('rrweb').then(m => { rrweb = m; tryStart(); }).catch(() => { setState('error'); setError('Canlı baxış yüklənmədi.'); });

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
        UNSAFE_replayCanvas: false,
        // their own live layer (other people's cursors) is left out of the recording:
        // its empty stand-in must not cover the page
        insertStyleRules: [
          '.pr-layer, .pr-watched, .lw-backdrop, .pr-pin { display: none !important; }',
          // a replay can hold CSS animations at their first frame (often invisible): show end states
          '*, *::before, *::after { animation: none !important; transition: none !important; }'
        ]
      });
      replayer.on('resize', (d) => setSize({ w: d.width, h: d.height }));
      replayer.startLive(events[0].timestamp - 200);
      events.forEach(e => replayer.addEvent(e));
      const meta = events.find(e => e.type === META);
      if (meta?.data) setSize({ w: meta.data.width, h: meta.data.height });
      setState('live');
    }

    const onRr = (e) => {
      const { from, events } = e.detail || {};
      if (from !== target.cid || !Array.isArray(events)) return;
      if (replayer) events.forEach(ev => replayer.addEvent(ev));
      else { buffer.push(...events); if (buffer.length > 4000) buffer = buffer.slice(-4000); tryStart(); }
    };
    const onEnd = (e) => { if (e.detail?.from === target.cid) setState('gone'); };
    window.addEventListener('mp-rr', onRr);
    window.addEventListener('mp-rr-end', onEnd);

    postJson('/api/presence/watch', { cid: myCid, target: target.cid, on: true })
      .then(async r => { if (!r.ok) { const j = await r.json().catch(() => ({})); setState('error'); setError(j.error || 'Baxmaq olmadı.'); } })
      .catch(() => { setState('error'); setError('Server cavab vermədi.'); });

    return () => {
      dead = true;
      window.removeEventListener('mp-rr', onRr);
      window.removeEventListener('mp-rr-end', onEnd);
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
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);

  return createPortal(
    <div className="lw-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lw-sheet" role="dialog" aria-modal="true" aria-label={`${target.name}, canlı`}>
        <div className="lw-head">
          <span className="lw-dot" style={{ '--pc': target.color }} />
          <b>{target.name}</b>
          <span className="lw-state">
            {state === 'live' ? 'canlı' : state === 'gone' ? 'paneldən çıxdı' : state === 'error' ? '' : 'qoşulur…'}
          </span>
          <span className="lw-hint"><MonitorPlay size={14} /> Yalnız baxış: burada heç nə klikləmək olmur</span>
          <button type="button" className="upd-x" onClick={onClose} aria-label="Bağla"><X size={17} /></button>
        </div>
        <div className="lw-host" ref={host}>
          {state !== 'live' && (
            <div className="lw-wait">
              {state === 'error' ? <span>{error}</span>
                : state === 'gone' ? <span>{target.name} paneldən çıxdı.</span>
                  : <><Loader2 size={18} className="spin" /><span>{target.name} ekranı açılır…</span></>}
            </div>
          )}
          <div className="lw-stage-wrap" style={size ? { width: size.w * scale, height: size.h * scale } : undefined}>
            <div className="lw-stage" ref={stage} style={{ transform: `scale(${scale})`, ...(size ? { width: size.w, height: size.h } : {}) }} />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
