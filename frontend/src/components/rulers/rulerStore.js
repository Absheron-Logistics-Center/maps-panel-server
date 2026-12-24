// rulerStore.js (2.2.30): the ruler menu's switches (kept per browser) and a guide being dragged.
import { useSyncExternalStore } from 'react';

const KEY = 'mp-rulers';
const load = () => { try { return { rulers: false, magnet: true, grid: false, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { rulers: false, magnet: true, grid: false }; } };
let state = { ...load(), drag: null };   // drag: { axis: 'v' | 'h', pos, index? } while a guide is dragged
const subs = new Set();
export const rulerGet = () => state;
export function rulerSet(patch) {
  state = { ...state, ...patch };
  if ('rulers' in patch || 'magnet' in patch || 'grid' in patch) {
    try { localStorage.setItem(KEY, JSON.stringify({ rulers: state.rulers, magnet: state.magnet, grid: state.grid })); } catch { /* private mode */ }
  }
  subs.forEach(f => f());
}
export function useRulers() { return useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, rulerGet, rulerGet); }

export const RULER = 20;              // ruler thickness, px on screen
export const guidesOf = p => ({ v: Array.isArray(p?.guides?.v) ? p.guides.v : [], h: Array.isArray(p?.guides?.h) ? p.guides.h : [] });

/** is a screen point over one of the two rulers (dropping a guide there takes it away) */
export function overRuler(x, y) {
  for (const sel of ['.ruler-top', '.ruler-left']) {
    const el = document.querySelector(sel); if (!el) continue;
    const r = el.getBoundingClientRect();
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return true;
  }
  return false;
}
/** a screen point -> canvas units */
export function toCanvas(x, y) {
  const c = document.querySelector('.diagram-container .diagram-canvas');
  if (!c) return null;
  const r = c.getBoundingClientRect(), z = Number(c.dataset.zoom) || 1;
  return { x: (x - r.left) / z, y: (y - r.top) / z };
}
