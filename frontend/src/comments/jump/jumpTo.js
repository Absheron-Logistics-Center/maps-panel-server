// jumpTo.js (1.9.33): from the "N açıq şərh" list to the comment itself.
// Opens the folders around its row when needed (window.__mpSel, set by the list pages),
// scrolls its pin into the middle of the screen (inside the diagram too) and lets the pin
// and its row glow in the writer's colour for 2 seconds.
import { findTagged } from '../anchors.js';

const GLOW_MS = 2000;

/** Where a comment sits, in words, for the list. */
export function placeOf(t) {
  const a = t.anchor || {};
  if (t.page === '*ai') return 'Gemini söhbəti';
  if (a.k === 'd') return 'Diaqramda';
  if (a.k === 'r') return 'Səhifədə';
  if (a.k === 'e') {
    const id = String(a.a || '');
    if (id.startsWith('s:')) return window.__mpSel?.label(id.slice(2)) || 'Siyahıda';
    if (id.startsWith('k:')) {
      const row = findTagged(id);
      const txt = row?.querySelector('td:nth-child(2)')?.textContent?.trim();
      return txt ? `Hesabat: ${txt.slice(0, 60)}` : 'Hesabat sətri';
    }
    if (id.startsWith('c:')) return 'Gemini söhbəti';
  }
  return 'Səhifədə';
}

function glow(el, color, cls) {
  if (!el) return;
  el.style.setProperty('--cm-glow', color);
  el.classList.remove(cls);
  void el.offsetWidth;            // restart the animation when the same one is picked again
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), GLOW_MS + 100);
}

/**
 * @param t      the thread
 * @param color  the writer's colour
 * @param getPin () => the pin's element (may appear only after its folder opens)
 */
export function jumpTo(t, color, getPin, onMissing) {
  const a = t.anchor || {};
  const id = a.k === 'e' ? String(a.a || '') : '';
  // a row inside a closed folder: open the folders first
  if (id.startsWith('s:')) window.__mpSel?.reveal(id.slice(2));
  // 1.9.35: a comment on a Gemini chat message: open the panel first
  const onChat = t.page === '*ai' || id.startsWith('c:');
  if (onChat) window.dispatchEvent(new Event('mp-ai-show'));
  const shown = el => !!el && el.isConnected && el.offsetWidth > 0 && el.offsetHeight > 0;
  let tries = 0;
  const go = () => {
    const pin = getPin();
    if (!shown(pin) && tries++ < (onChat ? 45 : 25)) { setTimeout(go, 60); return; }   // wait for the folder / panel
    const row = id ? findTagged(id) : null;
    // 1.9.35: never scroll to something that cannot be seen (a hidden row, a closed panel): tell the caller
    const target = shown(pin) ? pin : shown(row) ? row : null;
    if (!target) { onMissing?.(t); return; }
    target.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    setTimeout(() => {
      if (shown(pin)) glow(pin, color, 'cm-glow-pin');
      if (shown(row)) glow(row, color, 'cm-glow-row');
    }, 250);
  };
  go();
}
