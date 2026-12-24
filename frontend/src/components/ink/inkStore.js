// inkStore.js (2.2.29): what the Çək panel has picked, shared with the drawing layer on the canvas.
import { useSyncExternalStore } from 'react';

export const PEN_COLORS = ['#111827', '#dc2626', '#2563eb', '#16a34a', '#ea580c', '#7c3aed', '#6b7280', '#3a7894'];
export const MARKER_COLORS = ['#fde047', '#67e8f9', '#86efac', '#f9a8d4', '#fdba74', '#c4b5fd', '#e5e7eb', '#a5f3fc'];
export const WIDTHS = [1, 2, 4, 6, 10];

let state = { active: false, tool: 'pen', pen: PEN_COLORS[1], marker: MARKER_COLORS[0], width: 4, selected: null };
const subs = new Set();
export const inkGet = () => state;
export function inkSet(patch) { state = { ...state, ...patch }; subs.forEach(f => f()); }
export function useInk() { return useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, inkGet, inkGet); }

/** a stroke's line: a smooth path through its points (midpoint quadratic curves) */
export function strokePath(pts) {
  if (!pts?.length) return '';
  if (pts.length === 1) { const [x, y] = pts[0]; return `M${x} ${y} l0.01 0`; }
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i], [nx, ny] = pts[i + 1];
    d += ` Q${x} ${y} ${((x + nx) / 2).toFixed(1)} ${((y + ny) / 2).toFixed(1)}`;
  }
  const [lx, ly] = pts[pts.length - 1];
  return `${d} L${lx} ${ly}`;
}
/** how a stroke looks: a marker is wide and see-through */
export function strokeLook(s) {
  const marker = s.tool === 'marker';
  return { stroke: s.color, strokeWidth: marker ? Math.max(8, s.width * 3) : s.width, opacity: marker ? 0.45 : 1 };
}
