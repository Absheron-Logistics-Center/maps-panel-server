// useGridBg.js (2.2.32): the Tor grid covers the whole view, not only the diagram's own box.
// The grid is painted on the scrolling .diagram-container (so it also fills the space left of and
// below the diagram) and lined up with the canvas origin and zoom. The lane title column (sticky,
// covers what slides under it) paints the same grid, shifted by the sideways scroll, so the lines
// run on unbroken behind the lane titles.
import { useLayoutEffect } from 'react';

const STEP = 20;

export default function useGridBg(canvasRef, on) {
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const box = canvas?.closest('.diagram-container');
    if (!on || !canvas || !box) return undefined;
    let raf = 0;
    const sync = () => {
      raf = 0;
      const z = Number(canvas.dataset.zoom) || 1;
      const cs = getComputedStyle(box);
      box.style.setProperty('--g-size', `${STEP * z}px`);
      box.style.setProperty('--g-x', cs.paddingLeft);
      box.style.setProperty('--g-y', cs.paddingTop);
      canvas.style.setProperty('--g-off', `${((box.scrollLeft / z) % STEP).toFixed(2)}px`);
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(sync); };
    box.classList.add('show-grid');
    sync();
    box.addEventListener('scroll', ask, { passive: true });
    const ro = new ResizeObserver(ask); ro.observe(canvas); ro.observe(box);
    const mo = new MutationObserver(ask);
    mo.observe(canvas, { attributes: true, attributeFilter: ['data-zoom'] });
    mo.observe(box, { attributes: true, attributeFilter: ['style', 'class'] });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      box.removeEventListener('scroll', ask); ro.disconnect(); mo.disconnect();
      box.classList.remove('show-grid');
      ['--g-size', '--g-x', '--g-y'].forEach(k => box.style.removeProperty(k));
      canvas.style.removeProperty('--g-off');
    };
  }, [canvasRef, on]);
}
