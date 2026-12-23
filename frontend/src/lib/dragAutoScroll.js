// dragAutoScroll.js (2.3): while something is dragged (a row to another folder, a folder ...)
// and the pointer comes near the top or bottom edge, the page (or the panel being scrolled)
// scrolls that way, faster the closer to the edge. Installed once for the whole app (main.jsx).
const EDGE = 90, MAX = 22;
let raf = 0, speed = 0, target = null, lastOver = 0;

function scrollerOf(el) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 2) return n;
  }
  return document.scrollingElement || document.documentElement;
}
function tick() {
  // no drag report for a moment (the drag ended without telling us): stop, never run on
  if (!speed || !target || Date.now() - lastOver > 150) { raf = 0; speed = 0; return; }
  target.scrollTop += speed;
  raf = requestAnimationFrame(tick);
}
function stop() { speed = 0; target = null; if (raf) cancelAnimationFrame(raf); raf = 0; }

export function installDragAutoScroll() {
  if (typeof window === 'undefined' || window.__mpDragScroll) return;
  window.__mpDragScroll = true;
  document.addEventListener('dragover', (e) => {
    const s = scrollerOf(e.target instanceof Element ? e.target : document.body);
    const r = s === document.scrollingElement || s === document.documentElement
      ? { top: 0, bottom: window.innerHeight } : s.getBoundingClientRect();
    const y = e.clientY;
    let v = 0;
    if (y < r.top + EDGE) v = -Math.ceil(MAX * (1 - Math.max(0, y - r.top) / EDGE));
    else if (y > r.bottom - EDGE) v = Math.ceil(MAX * (1 - Math.max(0, r.bottom - y) / EDGE));
    target = s; speed = v; lastOver = Date.now();
    if (v && !raf) raf = requestAnimationFrame(tick);
  }, true);
  ['dragend', 'drop', 'dragleave'].forEach(t => document.addEventListener(t, (e) => {
    if (t === 'dragleave' && e.relatedTarget) return;   // only when the pointer leaves the window
    stop();
  }, true));
}
