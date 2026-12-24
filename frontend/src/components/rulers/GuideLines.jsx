// GuideLines.jsx (2.2.30): the guide lines on the canvas (dragged out of the rulers). They are kept
// with the diagram (process.guides). In the editor a line can be dragged to a new place; dropped
// back on a ruler it goes away. With Maqnit on, boxes being moved stick to them (DiagramCanvas).
import { useRulers, rulerSet, rulerGet, guidesOf, overRuler, toCanvas } from './rulerStore.js';
import './rulers.css';

export default function GuideLines({ process, width, height, editable, onGuides }) {
  const st = useRulers();
  if (!st.rulers) return null;
  const g = guidesOf(process);
  const drag = st.drag;

  const grab = (axis, index) => e => {
    if (!editable || e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const move = ev => { const p = toCanvas(ev.clientX, ev.clientY); if (p) rulerSet({ drag: { axis, index, pos: Math.round(axis === 'v' ? p.x : p.y) } }); };
    const up = ev => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      const d = rulerGet().drag; rulerSet({ drag: null });
      if (!d) return;
      if (overRuler(ev.clientX, ev.clientY) || d.pos <= 0) onGuides(cur => ({ ...cur, [axis]: cur[axis].filter((_, i) => i !== index) }), `guide-del-${Date.now()}`);
      else onGuides(cur => ({ ...cur, [axis]: cur[axis].map((v, i) => (i === index ? d.pos : v)) }), `guide-move-${Date.now()}`);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };

  const line = (axis, pos, i, preview) => (
    <div key={`${axis}${i}`} className={`guide guide-${axis} ${preview ? 'preview' : ''} ${editable ? 'can-drag' : ''}`}
      style={axis === 'v' ? { left: pos, height } : { top: pos, width }} onPointerDown={preview ? undefined : grab(axis, i)}>
      {preview && <span className="guide-tag">{pos}</span>}
    </div>
  );
  return (
    <div className="guide-layer" style={{ width, height }}>
      {g.v.map((x, i) => (drag && drag.axis === 'v' && drag.index === i ? null : line('v', x, i)))}
      {g.h.map((y, i) => (drag && drag.axis === 'h' && drag.index === i ? null : line('h', y, i)))}
      {drag && line(drag.axis, drag.pos, 'p', true)}
    </div>
  );
}
