// listTyping.js (2.1): typing lists in a box's text, like a chat box.
//   "1. " (or "1) ")  a numbered list: Enter adds the next number
//   "* " or "- "      becomes "• ", a bullet list: Enter adds the next bullet
//   Enter on an empty list line ends the list (the marker goes away)
//   Shift+Enter / Alt+Enter: a new line (no saving)
// Plain Enter outside a list is left to the caller (it saves the text).

const NUM = /^(\s*)(\d+)([.)])\s+(.*)$/;
const BUL = /^(\s*)([•*-])\s+(.*)$/;

function lineAt(value, pos) {
  const start = value.lastIndexOf('\n', pos - 1) + 1;
  let end = value.indexOf('\n', pos);
  if (end < 0) end = value.length;
  return { start, end, text: value.slice(start, end) };
}

/** Put `value` in the box with the caret at `caret` (works with a React-controlled textarea). */
function apply(el, setValue, value, caret) {
  // write it into the box at once too, so a very fast next key already sees the new text
  try { el.value = value; el.setSelectionRange(caret, caret); } catch { /* gone */ }
  setValue(value);
  requestAnimationFrame(() => { try { el.setSelectionRange(caret, caret); } catch { /* gone */ } });
}

/**
 * Call from onKeyDown. Returns true when it took care of the key (the caller then does nothing).
 * setValue: the box's state setter.
 */
export function listKeyDown(e, setValue) {
  const el = e.currentTarget;
  if (!el || el.selectionStart !== el.selectionEnd) return false;
  const v = el.value, pos = el.selectionStart;

  // "* " / "- " at the start of a line becomes a bullet
  if (e.key === ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const ln = lineAt(v, pos);
    const before = v.slice(ln.start, pos);
    if (/^\s*[*-]$/.test(before)) {
      e.preventDefault();
      const indent = before.slice(0, -1);
      const next = v.slice(0, ln.start) + indent + '• ' + v.slice(pos);
      apply(el, setValue, next, ln.start + indent.length + 2);
      return true;
    }
    return false;
  }

  if (e.key !== 'Enter') return false;

  // Shift+Enter / Alt+Enter: just a new line
  if (e.shiftKey || e.altKey) {
    e.preventDefault();
    apply(el, setValue, v.slice(0, pos) + '\n' + v.slice(pos), pos + 1);
    return true;
  }
  if (e.ctrlKey || e.metaKey) return false;

  const ln = lineAt(v, pos);
  const num = ln.text.match(NUM), bul = !num && ln.text.match(BUL);
  if (!num && !bul) return false;
  e.preventDefault();
  const content = num ? num[4] : bul[3];
  if (!content.trim()) {
    // an empty item ends the list: the line keeps only its indent
    const indent = num ? num[1] : bul[1];
    apply(el, setValue, v.slice(0, ln.start) + indent + v.slice(ln.end), ln.start + indent.length);
    return true;
  }
  const marker = num ? `${num[1]}${Number(num[2]) + 1}${num[3]} ` : `${bul[1]}• `;
  apply(el, setValue, v.slice(0, pos) + '\n' + marker + v.slice(pos), pos + 1 + marker.length);
  return true;
}
