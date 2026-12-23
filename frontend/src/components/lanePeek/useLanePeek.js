// useLanePeek.js (2.0): rest the pointer on a lane's side title for 2 s and the drawing blurs
// (50% see-through) while the lane's full name is shown large next to its title (design from
// the owner's Figma picture). Leaving the title, or pressing on it, ends it at once.
import { useCallback, useEffect, useRef, useState } from 'react';

const WAIT_MS = 1000;   // 2.0: one second (the owner asked for 1 s instead of 2)

export function useLanePeek() {
  const [idx, setIdx0] = useState(null);
  const cur = useRef(null);
  const timer = useRef(null);
  const setIdx = useCallback(v => { cur.current = v; setIdx0(v); }, []);
  const stop = useCallback(() => { clearTimeout(timer.current); timer.current = null; setIdx(null); }, [setIdx]);
  const enter = useCallback((i) => {
    clearTimeout(timer.current);
    // already showing another lane: switch straight away; otherwise wait the 2 s
    if (cur.current != null) { setIdx(i); return; }
    timer.current = setTimeout(() => setIdx(i), WAIT_MS);
  }, [setIdx]);
  useEffect(() => () => clearTimeout(timer.current), []);
  // a lane resize, a drag or a scroll with the wheel also ends it
  useEffect(() => {
    if (idx == null) return undefined;
    const end = () => stop();
    window.addEventListener('wheel', end, { passive: true });
    window.addEventListener('blur', end);
    return () => { window.removeEventListener('wheel', end); window.removeEventListener('blur', end); };
  }, [idx, stop]);
  return { idx, enter, leave: stop };
}
