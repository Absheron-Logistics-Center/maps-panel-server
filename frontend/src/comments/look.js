// look.js: the colours and letters of comment avatars and pins (shared by the comment layer,
// the compose card and the @ list).
const COLORS = ['#3a7894', '#D4537E', '#1D9E75', '#534AB7', '#BA7517', '#185FA5', '#993C1D', '#0F6E56'];
export function colorFor(name) {
  let h = 0;
  for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}
export function textOn(hex) {
  const h = String(hex || '#000').replace('#', '');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 160 ? '#1f2937' : '#ffffff';
}
export const initial = n => String(n || '?').trim().charAt(0).toLocaleUpperCase('az');
