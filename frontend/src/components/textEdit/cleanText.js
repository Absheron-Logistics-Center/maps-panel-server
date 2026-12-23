// cleanText.js (2.1): a box's text when typing ends (not while typing, so the caret never jumps):
// at most one empty line between lines (3+ line breaks become 2), a run of spaces or tabs inside
// a line becomes one space, spaces at the ends of each line and of the whole text go.
export function cleanText(s) {
  return String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n').map(l => l.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+$/g, '')).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
