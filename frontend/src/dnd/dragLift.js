// dragLift.js: the lifted look for list drag & drop (İş axışları, Normativ, Şablonlar, ...).
// The browser's faded drag picture is hidden; instead the real row is "taken in hand":
// a solid copy follows the pointer, and its own place shows a dashed gap until it is dropped.
// Only the look changes: the existing dragover / drop handlers keep doing the moving.
import './dnd.css';

// a 1×1 transparent picture, loaded early so the browser uses it at once
const EMPTY = typeof Image !== 'undefined' ? new Image() : null;
if (EMPTY) EMPTY.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

let cur = null;   // { el, hand, dx, dy, raf, x, y, ox, oy }

function place() {
  if (!cur) return;
  cur.raf = 0;
  cur.hand.style.transform = `translate3d(${cur.x - cur.dx + cur.ox}px, ${cur.y - cur.dy + cur.oy}px, 0) rotate(-0.6deg) scale(1.015)`;
}
function onMove(e) {
  if (!cur || (!e.clientX && !e.clientY)) return;
  cur.x = e.clientX; cur.y = e.clientY;
  if (!cur.raf) cur.raf = requestAnimationFrame(place);
}
function stripIds(node) {
  if (node.nodeType !== 1) return;
  for (const a of [...node.attributes]) {
    if (a.name === 'id' || a.name.startsWith('data-') || a.name === 'draggable') node.removeAttribute(a.name);
  }
  for (const c of node.children) stripIds(c);
}

/** Call from onDragStart with the row (or folder header) element being dragged. */
export function liftDrag(e, el) {
  endLift();
  if (!el || !e.dataTransfer) return;
  try { if (EMPTY) e.dataTransfer.setDragImage(EMPTY, 0, 0); } catch { /* old browsers keep their own picture */ }
  const r = el.getBoundingClientRect();
  const hand = el.cloneNode(true);
  stripIds(hand);
  hand.classList.add('dnd-hand');
  hand.setAttribute('aria-hidden', 'true');
  Object.assign(hand.style, { width: `${r.width}px`, height: `${r.height}px`, left: '0px', top: '0px', margin: '0' });
  cur = { el, hand, dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, raf: 0, ox: 0, oy: 0 };
  // the copy goes next to the original (same parent), so every rule that styles the row by
  // where it sits (".group-body .process-item", an open folder, ...) still applies: the copy
  // looks exactly like the row, same line breaks, nothing cut off
  (el.parentElement || document.body).appendChild(hand);
  // a parent with a transform would move a fixed box: measure once and correct for it
  hand.style.transform = 'none';
  const got = hand.getBoundingClientRect();
  cur.ox = -got.left; cur.oy = -got.top;
  place();
  document.body.classList.add('dnd-active');
  document.addEventListener('dragover', onMove, true);
  document.addEventListener('drag', onMove, true);
  document.addEventListener('dragend', endLift, true);
  document.addEventListener('drop', endLiftSoon, true);
  // the gap appears a moment later: changing the dragged element inside dragstart can cancel the drag
  const lifted = cur;
  setTimeout(() => { if (cur === lifted) { el.style.setProperty('--dnd-h', `${r.height}px`); el.classList.add('dnd-lifted'); } }, 0);
}
function endLiftSoon() { setTimeout(endLift, 0); }
export function endLift() {
  if (!cur) return;
  const { el, hand, raf } = cur;
  cur = null;
  if (raf) cancelAnimationFrame(raf);
  hand.remove();
  el.classList.remove('dnd-lifted');
  el.style.removeProperty('--dnd-h');
  document.body.classList.remove('dnd-active');
  document.removeEventListener('dragover', onMove, true);
  document.removeEventListener('drag', onMove, true);
  document.removeEventListener('dragend', endLift, true);
  document.removeEventListener('drop', endLiftSoon, true);
}
