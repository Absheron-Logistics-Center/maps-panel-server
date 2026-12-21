// LiveStage.jsx: watch Gemini build a process map, live (1.8.39, design C).
//
// With "Canlı" on in the Gemini panel, the moment Gemini starts writing a diagram this opens over
// the page. Gemini's own blue cursor (the same pointer and name pill every user has, PresenceLayer)
// first goes to the folder on the list, then places each step the moment its text arrives and
// draws each arrow as soon as both of its steps are there. Nothing here is a replay: it shows what
// has been written so far. The bar at the bottom pauses the view, speeds it up or jumps to all of
// it; Gemini keeps writing either way. The real diagram is made only when you confirm it in the
// panel, as before.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, SkipForward, X } from 'lucide-react';
import DiagramCanvas from '../../DiagramCanvas.jsx';
import { buildFromSpec } from '../aiBuild.js';
import { GeminiMark } from '../AiButton.jsx';
import { readLiveSpec } from './streamSpec.js';
import { liveBus, setLiveBusy } from './liveBus.js';
import { useHumanCursor, humanPause } from './humanCursor.js';
import './live.css';

const TICK = 1150;                // ms per step at 1x: the pace of a person placing boxes
const ZOOM = 0.72;
const NOOP = () => {};
const sid = (n, i) => String(n?.id ?? i + 1);

export default function LiveStage() {
  const [on, setOn] = useState(false);
  const [spec, setSpec] = useState(null);          // what Gemini has written so far (current page)
  const [shown, setShown] = useState({ nodes: 0, edges: [] });
  const [page, setPage] = useState(null);          // { k, n, phase } while a PDF is built page by page
  const [pagesDone, setPagesDone] = useState([]);  // pages already built
  const [finalDiagram, setFinalDiagram] = useState(null);
  const [ended, setEnded] = useState(false);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [instant, setInstant] = useState(false);
  const [fly, setFly] = useState(null);            // { label, click } the cursor moving over the page
  const [cursor, setCursor] = useState(null);      // { label } the cursor inside the stage
  const flyCur = useHumanCursor();                 // both glide like a hand on a mouse (humanCursor.js)
  const stageCur = useHumanCursor();
  const folderRef = useRef(null);
  const startedRef = useRef(false);
  const scrollRef = useRef(null);
  const lastRef = useRef(null);                    // what the cursor points at: { node } | { edge }

  /* ---------- what the chat says ---------- */
  useEffect(() => liveBus.subscribe((type, data) => {
    if (type === 'turn') {
      folderRef.current = data?.folder || null;
      startedRef.current = false;
      setOn(false); setSpec(null); setShown({ nodes: 0, edges: [] }); setPage(null); setPagesDone([]);
      setFinalDiagram(null); setEnded(false); setPaused(false); setInstant(false); setFly(null); setCursor(null);
      stageCur.reset(); flyCur.reset();
      return;
    }
    if (type === 'raw' || type === 'pageRaw') {
      const r = readLiveSpec(data);
      if (!r.found) return;
      if (!startedRef.current) { startedRef.current = true; begin(r); }
      setSpec(r);
      return;
    }
    // a diagram that came ready from an attached file (Excel, Visio, JSON): shown step by step
    // in reading order, every box already in its final place (1.9.8)
    if (type === 'ready') {
      const d = data?.diagram;
      if (!d?.nodes?.length) return;
      const nodesInOrder = [...d.nodes].sort((a, b) => ((a.x || 0) - (b.x || 0)) || ((a.y || 0) - (b.y || 0)));
      const r = { found: true, ready: d, title: data.title || d.title || '', groupId: data.groupId ?? null, lanes: d.lanes || [], nodes: nodesInOrder, edges: d.edges || [] };
      if (!startedRef.current) { startedRef.current = true; begin(r); }
      setSpec(r);
      return;
    }
    if (type === 'reset') { setSpec(null); setShown({ nodes: 0, edges: [] }); return; }
    if (type === 'page') {
      if (!startedRef.current) { startedRef.current = true; begin({ title: null }); }
      setPage(data);
      setSpec(null); setShown({ nodes: 0, edges: [] });     // a new page, or the page drawn again after the check
      return;
    }
    if (type === 'pageDone') { setPagesDone(d => [...d.filter(p => p.k !== data.k), { k: data.k, n: data.n }]); return; }
    if (type === 'final') { setFinalDiagram(data?.diagram || null); return; }
    if (type === 'end') { setEnded(true); return; }
    if (type === 'close') { setOn(false); setFly(null); setLiveBusy(false); }
    if (type === 'point') pointAt(data);
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  // before a confirmed action: the cursor glides to what a person would click, clicks it (a pulse),
  // and only then the action runs. Elements not on the screen are skipped.
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  // the page cursor appears at the edge of the Gemini panel, like a hand coming in from there
  async function showFly(label) {
    if (flyCur.pos.current) { setFly(f => ({ ...(f || {}), label, click: false })); return; }
    const a = document.querySelector('aside.aip')?.getBoundingClientRect();
    setFly({ label, click: false });
    await wait(30);
    flyCur.jump(a ? a.left - 24 : window.innerWidth - 420, a ? a.top + 180 + Math.random() * 120 : 240);
    await wait(120);
  }
  async function pointAt({ steps = [], id } = {}) {
    try {
      for (const st of steps) {
        const el = st.sel ? document.querySelector(st.sel) : null;
        if (!el) continue;
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        await wait(350);
        await showFly('Gemini');
        const b = el.getBoundingClientRect();
        // not the exact middle every time: somewhere on the button, as a person would aim
        const x = b.left + (st.hover ? Math.min(220, b.width * 0.35) : b.width * (0.4 + Math.random() * 0.2));
        const y = b.top + b.height * (0.4 + Math.random() * 0.2);
        setFly({ label: `Gemini · ${st.label}`, click: false });
        await flyCur.moveTo(x, y);
        el.classList.add('live-target');
        await humanPause(st.hover ? 350 : 300, st.hover ? 700 : 650);   // reads it, then clicks
        if (!st.hover) { setFly({ label: `Gemini · ${st.label}`, click: true }); await wait(420); }
        el.classList.remove('live-target');
        await humanPause(150, 350);
      }
    } finally {
      liveBus.emit('pointDone', { id });
      setTimeout(() => { setFly(null); flyCur.reset(); }, 700);
    }
  }

  // first the cursor goes to the folder on the list (folder screen), then the stage opens
  async function begin(r) {
    setLiveBusy(true);
    const gid = r.groupId ?? folderRef.current?.id;
    const row = gid != null ? document.querySelector(`[data-sel="g:${gid}"]`) : null;
    if (!row) { setOn(true); return; }
    row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    await wait(350);
    await showFly('Gemini');
    const b = row.getBoundingClientRect();
    setFly({ label: `Gemini · ${folderRef.current?.name || 'qovluğa'} gedir`, click: false });
    await flyCur.moveTo(b.left + Math.min(260, b.width * 0.4), b.top + b.height / 2);
    row.classList.add('live-target');
    await humanPause(450, 800);
    setFly(f => ({ ...f, click: true }));
    await wait(420);
    row.classList.remove('live-target');
    setFly(null); flyCur.reset();
    setOn(true);
  }

  /* ---------- reveal one thing per tick ---------- */
  const nodes = spec?.nodes || [];
  const edges = spec?.edges || [];
  useEffect(() => {
    if (!on || paused) return undefined;
    const step = () => setShown(s => {
      const vis = new Set(nodes.slice(0, s.nodes).map(sid));
      if (instant) {
        const all = new Set(nodes.map(sid));
        const es = edges.map((e, i) => i).filter(i => all.has(String(edges[i].from)) && all.has(String(edges[i].to)));
        if (s.nodes === nodes.length && es.length === s.edges.length) return s;
        lastRef.current = nodes.length ? { node: nodes.length - 1 } : null;
        return { nodes: nodes.length, edges: es };
      }
      // an arrow whose two steps are both there goes first, then the next step
      const done = new Set(s.edges);
      const ei = edges.findIndex((e, i) => !done.has(i) && vis.has(String(e.from)) && vis.has(String(e.to)));
      if (ei >= 0) { lastRef.current = { edge: ei }; return { ...s, edges: [...s.edges, ei] }; }
      if (s.nodes < nodes.length) { lastRef.current = { node: s.nodes }; return { ...s, nodes: s.nodes + 1 }; }
      return s;
    });
    const t = setInterval(step, instant ? 60 : TICK / speed);
    return () => clearInterval(t);
  }, [on, paused, speed, instant, nodes, edges]);

  /* ---------- the diagram as far as it is shown ---------- */
  const process = useMemo(() => {
    if (finalDiagram && ended) return { id: 'live', title: spec?.title || '', ...finalDiagram };
    if (!spec) return null;
    if (spec.ready) {
      return {
        id: 'live', title: spec.title || '', width: spec.ready.width, height: spec.ready.height, lanes: spec.ready.lanes,
        nodes: nodes.slice(0, shown.nodes), edges: shown.edges.map(i => edges[i]).filter(Boolean)
      };
    }
    const vis = { type: 'create_diagram', lanes: spec.lanes, nodes: nodes.slice(0, shown.nodes), edges: shown.edges.map(i => edges[i]).filter(Boolean) };
    try { return { id: 'live', title: spec.title || '', ...buildFromSpec(vis) }; } catch { return null; }
  }, [spec, shown, finalDiagram, ended, nodes, edges]);

  // the cursor goes to the step just placed, or to the end of the arrow just drawn
  useLayoutEffect(() => {
    const box = scrollRef.current;
    const last = lastRef.current;
    if (!box || !process || !last) return;
    const idx = last.node != null ? last.node : null;
    const e = last.edge != null ? edges[last.edge] : null;
    let target = null, label = '';
    if (idx != null && process.nodes[idx]) {
      target = process.nodes[idx];
      label = `Gemini · ${target.id} addımını qoyur`;
    } else if (e) {
      const toIdx = nodes.findIndex((n, i) => sid(n, i) === String(e.to));
      target = process.nodes[toIdx] || null;
      label = `Gemini · ${e.from} → ${e.to} oxunu çəkir`;
    }
    if (!target) return;
    const el = box.querySelector(`.node[data-nid="${CSS.escape(String(target.id))}"]`);
    if (!el) return;
    const br = box.getBoundingClientRect(), r = el.getBoundingClientRect();
    const x = r.left - br.left + box.scrollLeft + r.width * 0.7, y = r.top - br.top + box.scrollTop + r.height * 0.6;
    setCursor({ label });
    if (!stageCur.pos.current) stageCur.jump(x - 120, y + 60);
    stageCur.moveTo(x, y, { speed: instant ? 4 : Math.max(1, speed * 0.8) });
    // keep the cursor in view
    const vx = x - box.scrollLeft, vy = y - box.scrollTop;
    if (vx > box.clientWidth - 160 || vx < 60 || vy > box.clientHeight - 80 || vy < 40) {
      box.scrollTo({ left: Math.max(0, x - box.clientWidth / 2), top: Math.max(0, y - box.clientHeight / 2), behavior: 'smooth' });
    }
  }, [process]); // eslint-disable-line react-hooks/exhaustive-deps

  // the stage sits left of the Gemini panel
  const [right, setRight] = useState(16);
  useLayoutEffect(() => {
    if (!on) return undefined;
    const fit = () => {
      const a = document.querySelector('aside.aip');
      const r = a?.getBoundingClientRect();
      setRight(r && !a.classList.contains('aip-float') && !a.classList.contains('aip-max') ? Math.max(16, window.innerWidth - r.left + 12) : 16);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [on]);

  const total = nodes.length;
  const ready = ended && shown.nodes >= total && (!page || pagesDone.length >= (page?.n || 0));
  // tell the chat when everything is shown (the confirm window waits for it)
  useEffect(() => { setLiveBusy(on && !ready); if (on && ready) liveBus.emit('shown'); }, [on, ready]);
  const closeStage = () => { setOn(false); setLiveBusy(false); liveBus.emit('stageClosed'); };
  const pct = total ? Math.round((shown.nodes / total) * 100) : 0;

  return (
    <>
      {fly && (
        <div className="pr-layer live-fly" aria-hidden="true">
          <div className={`pr-cursor live-cursor ${fly.click ? 'clicking' : ''}`} ref={flyCur.ref} style={{ '--pc': '#1a73e8', '--pf': '#ffffff' }}>
            {fly.click && <span className="live-click" />}
            <span className="pr-arrow" /><span className="pr-name">{fly.label}</span>
          </div>
        </div>
      )}
      {on && (
        <section className="live-stage" style={{ right }} aria-label="Gemini canlı qurur">
          <header className="live-head">
            <span className="live-mark"><GeminiMark size={15} /></span>
            <div className="live-title">
              <strong>{spec?.title || 'Yeni diaqram'}</strong>
              <span>
                {page ? `Səhifə ${page.k}/${page.n} · ${page.phase === 'check' ? 'şəkli ilə yoxlanılır' : 'qurulur'}` : 'Gemini canlı qurur'}
                {(spec?.groupName || folderRef.current?.name) ? ` · ${spec?.groupName || folderRef.current?.name}` : ''}
              </span>
            </div>
            <button className="live-x" onClick={closeStage} title="Bağla (Gemini işini davam etdirir)"><X size={16} /></button>
          </header>
          <div className="live-body" ref={scrollRef}>
            {process && (
              <div className="live-canvas">
                <DiagramCanvas process={process} editMode={false} zoom={ZOOM}
                  onNodeClick={NOOP} onLaneClick={NOOP} onEdgeClick={NOOP} onBackgroundClick={NOOP}
                  presentActiveId={lastRef.current?.node != null ? process.nodes[lastRef.current.node]?.id ?? null : null} />
                {cursor && !ready && (
                  <div className="pr-cursor live-cursor" ref={stageCur.ref} style={{ '--pc': '#1a73e8', '--pf': '#ffffff' }}>
                    <span className="pr-arrow" /><span className="pr-name">{cursor.label}</span>
                  </div>
                )}
              </div>
            )}
            {!process && <div className="live-wait">Gemini yazmağa başlayır…</div>}
          </div>
          <footer className="live-bar">
            <span className="live-mark sm"><GeminiMark size={13} /></span>
            <strong>{ready ? 'Hazırdır' : 'Gemini qurur'}</strong>
            <span className="live-count">{shown.nodes} / {total}{ended ? '' : '…'}</span>
            <span className="live-track"><i style={{ width: `${pct}%` }} /></span>
            {ready ? (
              <span className="live-ready">Gemini panelində təsdiq edin</span>
            ) : (
              <>
                <button className="live-btn" onClick={() => setPaused(p => !p)}>
                  {paused ? <><Play size={14} /> Davam et</> : <><Pause size={14} /> Dayandır</>}
                </button>
                <span className="live-seg">
                  {[1, 2, 4].map(v => (
                    <button key={v} className={speed === v && !instant ? 'on' : ''} onClick={() => { setSpeed(v); setInstant(false); }}>{v}x</button>
                  ))}
                </span>
                <button className="live-btn" onClick={() => { setInstant(true); setPaused(false); }}><SkipForward size={14} /> Sona keç</button>
              </>
            )}
          </footer>
        </section>
      )}
    </>
  );
}
