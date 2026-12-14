// laneLabelLayout.js
// The lane title on the left rail: its font size and its lines, worked out from the text and the
// lane's height only. Measured with a canvas (not with the page's layout), so the result is the
// same at every zoom and does not drift smaller after a re-render. Used by the editor
// (LaneLabel in DiagramCanvas) and by the Çap et picture (printDiagramSvg).
//
// Rail: 56 px wide with a 2 px white border; the label has 6 px padding at both ends and is
// written vertically (bottom to top), 700 weight, letter-spacing 0.03em, line-height 1.3.

export const LANE_FONT_MAX = 12;
export const LANE_FONT_MIN = 8;
const ACROSS = 56 - 4 - 4;          // room for the lines side by side (rail inside, minus 4 px)
const PAD = 2 * 2 + 6 * 2;          // border + padding along the lane
export const LANE_LINE_H = 1.3;

let ctx = null;
function measurer() {
  if (ctx) return ctx;
  if (typeof document === 'undefined') return null;
  ctx = document.createElement('canvas').getContext('2d');
  return ctx;
}
function fontFamily() {
  try { return getComputedStyle(document.body).fontFamily || 'Inter, sans-serif'; } catch { return 'Inter, sans-serif'; }
}

// width of a piece of text at this size, letter-spacing included
function widthOf(text, size, fam) {
  const c = measurer();
  if (!c) return text.length * size * 0.62;
  c.font = `700 ${size}px ${fam}`;
  return c.measureText(text).width + text.length * size * 0.03;
}

// wrap one paragraph to `room` px; a word longer than the room is broken (like overflow-wrap: anywhere)
function wrap(text, room, size, fam) {
  const lines = [];
  let cur = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const test = cur ? `${cur} ${word}` : word;
    if (widthOf(test, size, fam) <= room) { cur = test; continue; }
    if (cur) lines.push(cur);
    cur = '';
    let piece = '';
    for (const ch of word) {
      if (piece && widthOf(piece + ch, size, fam) > room) { lines.push(piece); piece = ch; } else piece += ch;
    }
    cur = piece;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

/** { size, lines } for a lane title in a lane `h` px tall. */
export function laneLabelLayout(label, h) {
  const text = String(label || '');
  const room = Math.max(10, (h || 0) - PAD - 1);
  const fam = fontFamily();
  let best = null;
  for (let size = LANE_FONT_MAX; size >= LANE_FONT_MIN; size = +(size - 0.5).toFixed(1)) {
    const lines = text.split('\n').flatMap(p => wrap(p, room, size, fam));
    best = { size, lines };
    if (lines.length * size * LANE_LINE_H <= ACROSS) break;
  }
  return best;
}
