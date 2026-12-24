// Rulers.jsx (2.2.30): the rulers along the top and the left of the diagram (the ruler button).
// They are drawn for the current zoom and scroll; the selected box shows as a blue band on them.
// Dragging out of a ruler makes a guide line: out of the top ruler a level one, out of the left
// ruler an upright one.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Magnet } from 'lucide-react';
import { useRulers, rulerSet, rulerGet, RULER, overRuler, toCanvas } from './rulerStore.js';
import './rulers.css';

const STEPS = [10, 20, 50, 100, 200, 500, 1000, 2000];
function pickStep(z) { return STEPS.find(s => s * z >= 64) || 2000; }

function paint(cv, len, horiz, origin, z, band, dark) {
  if (!cv) return;
  const dpr = window.devicePixelRatio || 1;
  const w = horiz ? len : RULER, h = horiz ? RULER : len;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = `${w}px`; cv.style.height = `${h}px`; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  if (band) {
    g.fillStyle = dark ? 'rgba(90,160,191,.32)' : 'rgba(58,120,148,.18)';
    const a = origin + band[0] * z, b = band[1] * z;
    if (horiz) g.fillRect(a, 0, b, RULER); else g.fillRect(0, a, RULER, b);
  }
  const major = pickStep(z), minor = major / (major >= 100 ? 10 : 5);
  const u0 = Math.floor((-origin / z) / minor) * minor, u1 = (len - origin) / z;
  g.strokeStyle = dark ? '#5d7280' : '#b8c6cf'; g.fillStyle = dark ? '#9fb3bf' : '#7d929e'; g.lineWidth = 1;
  g.font = '600 9px system-ui, sans-serif'; g.textBaseline = 'top';
  g.beginPath();
  for (let u = u0; u <= u1; u += minor) {
    const p = Math.round(origin + u * z) + 0.5;
    const isMajor = Math.abs(u % major) < 1e-6, isMid = Math.abs(u % (major / 2)) < 1e-6;
    const t = isMajor ? 10 : isMid ? 7 : 4;
    if (horiz) { g.moveTo(p, RULER); g.lineTo(p, RULER - t); } else { g.moveTo(RULER, p); g.lineTo(RULER - t, p); }
    if (isMajor && u >= 0) {
      if (horiz) g.fillText(String(Math.round(u)), p + 3, 2);
      else { g.save(); g.translate(2, p + 3); g.rotate(Math.PI / 2); g.fillText(String(Math.round(u)), 0, -9); g.restore(); }
    }
  }
  g.stroke();
}

export default function Rulers({ containerRef, topInset = 0, zoom = 1, selRect = null, editable = true, onAddGuide }) {
  const st = useRulers();
  const [box, setBox] = useState(null);       // where the rulers sit on screen
  const top = useRef(null), left = useRef(null);
  const tick = useRef(0);

  // follow the view: scroll, resize, zoom, side panel
  useLayoutEffect(() => {
    const sc = containerRef.current; if (!sc) return undefined;
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = sc.getBoundingClientRect();
        setBox({ x: r.left, y: r.top + topInset, w: sc.clientWidth, h: sc.clientHeight - topInset });
        tick.current++;
      });
    };
    measure();
    sc.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    const ro = new ResizeObserver(measure); ro.observe(sc);
    const iv = setInterval(measure, 400);   // the side panel's slide moves the view without a resize event
    return () => { cancelAnimationFrame(raf); sc.removeEventListener('scroll', measure); window.removeEventListener('resize', measure); ro.disconnect(); clearInterval(iv); };
  }, [containerRef, topInset]);

  // draw
  useEffect(() => {
    const sc = containerRef.current; if (!sc || !box) return;
    const c = sc.querySelector('.diagram-canvas'); if (!c) return;
    const cr = c.getBoundingClientRect();
    const dark = document.documentElement.dataset.theme === 'dark';
    paint(top.current, Math.max(0, box.w - RULER), true, cr.left - (box.x + RULER), zoom, selRect ? [selRect.x, selRect.w] : null, dark);
    paint(left.current, Math.max(0, box.h - RULER), false, cr.top - (box.y + RULER), zoom, selRect ? [selRect.y, selRect.h] : null, dark);
  });

  if (!box) return null;
  const start = axis => e => {
    if (!editable || e.button !== 0) return;
    e.preventDefault();
    const move = ev => { const p = toCanvas(ev.clientX, ev.clientY); if (p) rulerSet({ drag: { axis, pos: Math.round(axis === 'v' ? p.x : p.y) } }); };
    const up = ev => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      const d = rulerGet().drag; rulerSet({ drag: null });
      if (d && !overRuler(ev.clientX, ev.clientY) && d.pos > 0) onAddGuide?.(axis, d.pos);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    move(e);
  };
  return (
    <div className="rulers" aria-hidden="true">
      <div className="ruler-corner" style={{ left: box.x, top: box.y }} title={st.magnet ? 'Maqnit açıqdır' : 'Maqnit bağlıdır'}>
        <Magnet size={12} className={st.magnet ? 'on' : ''} />
      </div>
      <canvas ref={top} className={`ruler-top ${editable ? 'can-drag' : ''}`} style={{ left: box.x + RULER, top: box.y }} onPointerDown={start('h')} title={editable ? 'Aşağı dartın: üfüqi bələdçi xətt' : undefined} />
      <canvas ref={left} className={`ruler-left ${editable ? 'can-drag' : ''}`} style={{ left: box.x, top: box.y + RULER }} onPointerDown={start('v')} title={editable ? 'Sağa dartın: şaquli bələdçi xətt' : undefined} />
    </div>
  );
}
