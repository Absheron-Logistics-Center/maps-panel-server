// userColor.js (1.9.32): each person's own colour, the same one their live cursor and
// name tag use (backend/routes/presence.js colorFor). Keep COLORS and the hash in step with it.
const COLORS = ['#F7CF5B', '#6B7A99', '#7DD3FC', '#F7900A', '#4CAF6A', '#E0218A', '#1A73E8', '#8B5CF6', '#14B8A6', '#EF4444'];

export function userColor(username) {
  let h = 0;
  for (const c of String(username || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

/** dark or white letters, whichever reads on the colour */
export function textOnColor(hex) {
  const h = String(hex || '#000').replace('#', '');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 160 ? '#1f2937' : '#ffffff';
}
