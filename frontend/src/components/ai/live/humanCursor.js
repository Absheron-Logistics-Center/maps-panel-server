// humanCursor.js: moves Gemini's cursor the way a hand moves a mouse (1.8.40).
//
// Not a straight line at a fixed speed: the path bends a little (a different bend every time),
// the cursor speeds up and slows down (ease in-out), a longer way takes longer (about like Fitts'
// law), it overshoots the target by a few pixels and settles back. Positions are set on the
// element directly (requestAnimationFrame), so React does not re-render every frame.
import { useCallback, useRef } from 'react';

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const rnd = (a, b) => a + Math.random() * (b - a);

export function useHumanCursor() {
  const ref = useRef(null);
  const pos = useRef(null);
  const anim = useRef(0);

  /** Put the cursor somewhere at once (where it appears). */
  const jump = useCallback((x, y) => {
    pos.current = { x, y };
    if (ref.current) ref.current.style.transform = `translate(${x}px, ${y}px)`;
  }, []);

  /** Glide to (x, y); resolves when it has arrived and settled. */
  const moveTo = useCallback((x, y, { speed = 1 } = {}) => new Promise(resolve => {
    cancelAnimationFrame(anim.current);
    const from = pos.current || { x, y };
    const dx = x - from.x, dy = y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2 || !ref.current) { jump(x, y); resolve(); return; }
    // longer ways take longer, like a hand: 0.45 s for a short hop up to about 1.6 s across the screen
    const dur = Math.min(1600, 420 + Math.sqrt(dist) * 32) / speed;
    // the path bends a little to one side, a different amount each time
    const bend = rnd(0.08, 0.22) * (Math.random() < 0.5 ? -1 : 1);
    const cx = from.x + dx / 2 - dy * bend, cy = from.y + dy / 2 + dx * bend;
    // and goes a few pixels past the target before settling
    const over = Math.min(7, dist * 0.02);
    const ox = x + (dx / dist) * over, oy = y + (dy / dist) * over;
    const t0 = performance.now();
    const frame = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      const k = ease(t), u = 1 - k;
      const px = u * u * from.x + 2 * u * k * cx + k * k * ox;
      const py = u * u * from.y + 2 * u * k * cy + k * k * oy;
      pos.current = { x: px, y: py };
      if (ref.current) ref.current.style.transform = `translate(${px}px, ${py}px)`;
      if (t < 1) { anim.current = requestAnimationFrame(frame); return; }
      // settle back onto the target
      const s0 = performance.now(), sx = px, sy = py;
      const settle = (n2) => {
        const v = Math.min(1, (n2 - s0) / 140);
        const qx = sx + (x - sx) * ease(v), qy = sy + (y - sy) * ease(v);
        pos.current = { x: qx, y: qy };
        if (ref.current) ref.current.style.transform = `translate(${qx}px, ${qy}px)`;
        if (v < 1) anim.current = requestAnimationFrame(settle); else resolve();
      };
      anim.current = requestAnimationFrame(settle);
    };
    anim.current = requestAnimationFrame(frame);
  }), [jump]);

  const stop = useCallback(() => cancelAnimationFrame(anim.current), []);
  const reset = useCallback(() => { cancelAnimationFrame(anim.current); pos.current = null; }, []);

  return { ref, jump, moveTo, stop, reset, pos };
}

/** A short human pause: over a button before clicking, between two things. */
export const humanPause = (min = 280, max = 620) => new Promise(r => setTimeout(r, rnd(min, max)));
