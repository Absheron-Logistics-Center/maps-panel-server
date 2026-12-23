// usePresentDock.js (1.9.41): the presentation bar can be dragged by its grip (the same ⠿ grip the
// folder rows have) to any edge of the screen: bottom (default) or top as a row, left or right as
// a column. While dragging, the bar follows the pointer and the edge it will land on lights up.
// The chosen edge is kept in this browser (localStorage 'mp-present-dock').
import { useEffect, useRef, useState } from 'react';

const KEY = 'mp-present-dock';
// 2.0: no left: the lane titles are there and the bar must not cover them (owner's wish)
const SIDES = ['bottom', 'top', 'right'];

function load() {
  try { const v = localStorage.getItem(KEY); return SIDES.includes(v) ? v : 'bottom'; } catch { return 'bottom'; }
}

// the nearest edge to the pointer, with the screen's shape taken into account
function sideAt(x, y) {
  const w = window.innerWidth, h = window.innerHeight;
  const d = { right: (w - x) / w, top: y / h, bottom: (h - y) / h };
  return SIDES.reduce((best, s) => (d[s] < d[best] ? s : best), 'bottom');
}

export function usePresentDock() {
  const [dock, setDock] = useState(load);
  const [drag, setDrag] = useState(null);   // { x, y, side } while dragging
  const off = useRef(null);

  useEffect(() => () => off.current?.(), []);

  function onGripDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const start = { x: e.clientX, y: e.clientY };
    setDrag({ ...start, side: sideAt(start.x, start.y) });
    const move = ev => setDrag({ x: ev.clientX, y: ev.clientY, side: sideAt(ev.clientX, ev.clientY) });
    const up = ev => {
      stop();
      const side = sideAt(ev.clientX, ev.clientY);
      setDock(side);
      try { localStorage.setItem(KEY, side); } catch { /* ignore */ }
      setDrag(null);
    };
    const key = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); stop(); setDrag(null); } };
    function stop() {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', key, true);
      off.current = null;
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', key, true);
    off.current = stop;
  }

  const vertical = dock === 'left' || dock === 'right';
  // while dragging, the grip stays under the pointer
  const style = drag
    ? { left: drag.x, top: drag.y, right: 'auto', bottom: 'auto', transform: vertical ? 'translate(-50%, -16px)' : 'translate(-22px, -50%)', animation: 'none', transition: 'none' }
    : undefined;

  return { dock, vertical, drag, style, onGripDown };
}
