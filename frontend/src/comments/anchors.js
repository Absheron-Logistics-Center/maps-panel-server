// anchors.js: where a pinned comment sits, so it moves with what it is on.
//   d  a point of the open diagram (diagram units: it follows zoom and scroll)
//   e  a spot on a tagged element: a list row or folder (data-sel), a report row
//      (tr[data-key]), an AI message (data-cm). ax / ay are fractions of its box,
//      so the pin stays on that row; when the row is hidden (its folder closed,
//      the AI panel shut) the pin is hidden too.
//   r  anywhere else on the page: a fraction of the page's width, pixels from its top

const OWN = '.sel-menu, .sel-bar, .cm-ctx, .cm-card, .cm-pin, .cm-bar, .pr-msgs, .pr-peer, .pr-asks, .pr-watched, .canvas-add-menu, .dnd-hand';
const TAGGED = '[data-cm], [data-sel], tr[data-key]';
const ROOTS = ['.home-wrap', '.hs-page', '.hesabat-page', 'main', '.app-main'];

export function pageRoot() {
  for (const s of ROOTS) {
    const el = document.querySelector(s);
    if (el && el.offsetParent !== null) return el;
  }
  return null;
}
function idOf(el) {
  if (el.hasAttribute('data-cm')) return `c:${el.getAttribute('data-cm')}`;
  if (el.hasAttribute('data-sel')) return `s:${el.getAttribute('data-sel')}`;
  return `k:${el.getAttribute('data-key')}`;
}
export function findTagged(id) {
  const v = id.slice(2);
  const esc = (window.CSS && CSS.escape) ? CSS.escape(v) : v.replace(/"/g, '\\"');
  if (id.startsWith('c:')) return document.querySelector(`[data-cm="${esc}"]`);
  if (id.startsWith('s:')) return document.querySelector(`[data-sel="${esc}"]:not(.dnd-hand)`);
  if (id.startsWith('k:')) return document.querySelector(`tr[data-key="${esc}"]`);
  return null;
}
const frac = (v, a, b) => Math.max(0, Math.min(1, (v - a) / Math.max(1, b - a)));

/** The spot under the pointer: { page, anchor } or null when nothing there takes comments. */
export function anchorFromPoint(x, y, page) {
  const el = document.elementFromPoint(x, y);
  if (!el || el.closest(OWN)) return null;
  // the AI panel: only on a message; those comments show on every page while the panel is open
  if (el.closest('.aip')) {
    const msg = el.closest('[data-cm]');
    if (!msg) return null;
    const r = msg.getBoundingClientRect();
    return { page: '*ai', anchor: { k: 'e', a: idOf(msg), ax: frac(x, r.left, r.right), ay: frac(y, r.top, r.bottom) } };
  }
  if (el.closest('.topbar, .app-topbar, header, nav, .modal, [role="dialog"]')) return null;
  const canvas = el.closest('.diagram-canvas');
  if (canvas) {
    const r = canvas.getBoundingClientRect();
    const z = Number(canvas.dataset.zoom) || 1;
    return { page, anchor: { k: 'd', x: (x - r.left) / z, y: (y - r.top) / z } };
  }
  const tagged = el.closest(TAGGED);
  if (tagged && !tagged.classList.contains('dnd-hand')) {
    const r = tagged.getBoundingClientRect();
    return { page, anchor: { k: 'e', a: idOf(tagged), ax: frac(x, r.left, r.right), ay: frac(y, r.top, r.bottom) } };
  }
  // the page itself, also the empty space beside the list: measured from the page's main column
  // (x may go past its edges, so a pin in the margin stays in the margin)
  if (el.closest('[class*="backdrop"], .wn-card, .lw-backdrop')) return null;
  const root = pageRoot();
  if (root && (root.contains(el) || el === document.body || el === document.documentElement || el.id === 'root' || el.parentElement?.id === 'root')) {
    const r = root.getBoundingClientRect();
    const w = Math.max(1, r.width);
    return { page, anchor: { k: 'r', x: Math.max(-2, Math.min(3, (x - r.left) / w)), y: Math.max(0, y - r.top) } };
  }
  return null;
}

/** The element a pin is drawn inside, and where in it. null: not on screen now (hidden row, closed panel...). */
export function hostFor(anchor) {
  if (!anchor) return null;
  if (anchor.k === 'd') {
    const el = document.querySelector('.diagram-canvas');
    if (!el) return null;
    return { el, left: `${anchor.x}px`, top: `${anchor.y}px`, zoom: Number(el.dataset.zoom) || 1 };
  }
  if (anchor.k === 'e') {
    const el = findTagged(anchor.a);
    if (!el || !el.isConnected) return null;
    // a row inside a closed folder (or any hidden box) has no size: its pin hides with it
    if (!el.offsetWidth || !el.offsetHeight || el.closest('[aria-hidden="true"], [inert]')) return null;
    if (el.closest('.collapse-closed, .is-collapsed')) return null;
    return { el, left: `${anchor.ax * 100}%`, top: `${anchor.ay * 100}%`, zoom: 1 };
  }
  if (anchor.k === 'r') {
    const el = pageRoot();
    if (!el) return null;
    // 2.2: kept inside the page (a pin saved on a wider window used to make the page scroll sideways)
    return { el, left: `clamp(4px, ${anchor.x * 100}%, calc(100% - 32px))`, top: `${anchor.y}px`, zoom: 1 };
  }
  return null;
}
