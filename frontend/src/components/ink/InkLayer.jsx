// InkLayer.jsx (2.2.29): free-hand drawing on top of the diagram (the Çək tab, like Visio's Draw).
// The strokes are their own layer (process.ink): they never move or change a shape.
// Drawing happens only while the Çək panel is open: pen and marker draw, the eraser takes away
// the strokes it touches, "Seç" picks a stroke (drag to move it, Delete to take it away).
// Each finished stroke is one undo step (Ctrl+Z).
import { useRef, useState, useEffect } from 'react';
import { useInk, inkSet, strokePath, strokeLook } from './inkStore.js';
import './ink.css';

const near = (s, x, y, r) => {
  const rr = (r + (s.tool === 'marker' ? Math.max(8, s.width * 3) : s.width) / 2) ** 2;
  return s.points.some(([px, py], i) => {
    if ((px - x) ** 2 + (py - y) ** 2 <= rr) return true;
    const q = s.points[i + 1]; if (!q) return false;
    const dx = q[0] - px, dy = q[1] - py, l = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - px) * dx + (y - py) * dy) / l));
    return (px + t * dx - x) ** 2 + (py + t * dy - y) ** 2 <= rr;
  });
};

export default function InkLayer({ ink = [], width, height, editable, onInk, show = true }) {
  const st = useInk();
  const drawing = editable && st.active;
  const svg = useRef(null);
  const [live, setLive] = useState(null);       // the stroke being drawn
  const [drag, setDrag] = useState(null);       // { id, dx, dy } while moving a picked stroke
  const erased = useRef(new Set());

  // Delete / Backspace takes the picked stroke away
  useEffect(() => {
    if (!drawing || !st.selected) return undefined;
    const key = e => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && !e.target.closest?.('input, textarea, [contenteditable="true"]')) {
        e.preventDefault(); e.stopPropagation();   // the picked drawing goes, not a selected shape
        const id = st.selected; inkSet({ selected: null });
        onInk(list => list.filter(s => s.id !== id), `ink-del-${id}`);
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [drawing, st.selected, onInk]);
  useEffect(() => { if (!drawing && st.selected) inkSet({ selected: null }); }, [drawing]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (!show && !drawing) return null;
  const at = e => {
    const r = svg.current.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) * (width / r.width)) * 10) / 10, Math.round(((e.clientY - r.top) * (height / r.height)) * 10) / 10];
  };

  const down = e => {
    if (!drawing || e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    svg.current.setPointerCapture?.(e.pointerId);
    const p = at(e);
    if (st.tool === 'pen' || st.tool === 'marker') {
      setLive({ id: `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, tool: st.tool, color: st.tool === 'pen' ? st.pen : st.marker, width: st.width, points: [p] });
    } else if (st.tool === 'eraser') {
      erased.current = new Set(ink.filter(s => near(s, p[0], p[1], 6)).map(s => s.id));
      if (erased.current.size) onInk(list => list.filter(s => !erased.current.has(s.id)), `ink-erase-${Date.now()}`);
      setLive({ erasing: true, tag: `ink-erase-${Date.now()}` });
    } else if (st.tool === 'select') {
      const hit = [...ink].reverse().find(s => near(s, p[0], p[1], 5));
      inkSet({ selected: hit ? hit.id : null });
      if (hit) setDrag({ id: hit.id, from: p, dx: 0, dy: 0 });
    }
  };
  const move = e => {
    if (!drawing) return;
    if (live?.points) {
      const p = at(e), last = live.points[live.points.length - 1];
      if ((p[0] - last[0]) ** 2 + (p[1] - last[1]) ** 2 >= 4) setLive(l => ({ ...l, points: [...l.points, p] }));
    } else if (live?.erasing) {
      const p = at(e);
      const hit = ink.filter(s => near(s, p[0], p[1], 6)).map(s => s.id);
      if (hit.length) onInk(list => list.filter(s => !hit.includes(s.id)), live.tag);
    } else if (drag) {
      const p = at(e); setDrag(d => ({ ...d, dx: p[0] - d.from[0], dy: p[1] - d.from[1] }));
    }
  };
  const up = () => {
    if (live?.points) {
      const s = live;
      if (s.points.length) onInk(list => [...list, s], `ink-${s.id}`);
    }
    if (drag && (drag.dx || drag.dy)) {
      const { id, dx, dy } = drag;
      onInk(list => list.map(s => (s.id === id ? { ...s, points: s.points.map(([x, y]) => [Math.round((x + dx) * 10) / 10, Math.round((y + dy) * 10) / 10]) } : s)), `ink-move-${id}-${Date.now()}`);
    }
    setLive(null); setDrag(null);
  };

  const paint = (s, extra = {}) => {
    const look = strokeLook(s);
    const moved = drag && drag.id === s.id ? `translate(${drag.dx} ${drag.dy})` : undefined;
    return (
      <g key={s.id} transform={moved}>
        {drawing && st.selected === s.id && <path d={strokePath(s.points)} className="ink-sel" strokeWidth={look.strokeWidth + 8} />}
        <path d={strokePath(s.points)} fill="none" stroke={look.stroke} strokeWidth={look.strokeWidth} opacity={look.opacity}
          strokeLinecap="round" strokeLinejoin="round" {...extra} />
      </g>
    );
  };

  return (
    <svg ref={svg} className={`ink-layer ${drawing ? `drawing tool-${st.tool}` : ''}`} width={width} height={height} viewBox={`0 0 ${width} ${height}`}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onMouseDown={e => { if (drawing) e.stopPropagation(); }} onContextMenu={e => { if (drawing) e.preventDefault(); }}>
      {ink.filter(s => s && Array.isArray(s.points)).map(s => paint(s))}
      {live?.points && paint(live)}
    </svg>
  );
}
