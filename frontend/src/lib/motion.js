// motion.js: the way rows and folders leave and arrive.
//   archive  -> fall():   a small lift, then it drops with real gravity and a slight tilt
//   restore  -> floatUp(): rises slowly like something lighter than air, with a soft sway
//   delete   -> trash():  draws itself in, goes out of focus and evaporates into a faint haze
//   arrive   -> dropIn() (into the archive: lands with a small bounce)
//               riseIn() (back in its folder: floats up into place and settles)
// The real element is never moved: a copy (ghost) flies on top of the page while
// the place it left closes smoothly (collapse), so the list never jumps.

const REDUCED = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function ghost(el) {
  const r = el.getBoundingClientRect();
  if (el.tagName === 'TR') return ghostRow(el, r);
  const c = el.cloneNode(true);
  c.classList.add('motion-ghost');
  Object.assign(c.style, {
    position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`,
    margin: '0', zIndex: '9000', pointerEvents: 'none', boxSizing: 'border-box', willChange: 'transform, opacity'
  });
  document.body.appendChild(c);
  return { c, r };
}

// a table row can't live outside its table: copy it into a one-row table of the same size
function ghostRow(tr, r) {
  const table = tr.closest('table');
  const t = document.createElement('table');
  t.className = table?.className || '';
  t.classList.add('motion-ghost');
  Object.assign(t.style, {
    position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`,
    margin: '0', zIndex: '9000', pointerEvents: 'none', tableLayout: 'fixed', borderCollapse: 'collapse',
    background: 'var(--surface, #fff)', willChange: 'transform, opacity'
  });
  const body = document.createElement('tbody');
  const row = tr.cloneNode(true);
  [...tr.children].forEach((td, i) => { if (row.children[i]) row.children[i].style.width = `${td.getBoundingClientRect().width}px`; });
  body.appendChild(row);
  t.appendChild(body);
  document.body.appendChild(t);
  return { c: t, r };
}

/** The place an element leaves closes softly (the rows below glide up). */
export function collapse(el, { duration = 520, delay = 0 } = {}) {
  if (!el || REDUCED()) return Promise.resolve();
  if (el.tagName === 'TR') {     // rows of a table: hide it; the rows below glide up with flip()
    el.style.visibility = 'hidden';
    return new Promise(res => setTimeout(res, delay + Math.min(duration, 260)));
  }
  const cs = getComputedStyle(el);
  const gap = parseFloat(getComputedStyle(el.parentElement || el).rowGap) || 0;
  const h = el.getBoundingClientRect().height;
  el.style.visibility = 'hidden';
  el.style.overflow = 'hidden';
  return el.animate([
    { height: `${h}px`, marginTop: cs.marginTop, marginBottom: cs.marginBottom, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, borderWidth: cs.borderWidth },
    { height: '0px', marginTop: `${-gap}px`, marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px', borderWidth: '0px' }
  ], { duration, delay, easing: 'cubic-bezier(.32,.72,.18,1)', fill: 'forwards' }).finished.catch(() => {});
}

/** The place for a new element opens softly (the rows below glide down). */
export function expand(el, { duration = 460, delay = 0 } = {}) {
  if (!el || REDUCED() || el.tagName === 'TR') return Promise.resolve();
  const h = el.getBoundingClientRect().height;
  const gap = parseFloat(getComputedStyle(el.parentElement || el).rowGap) || 0;
  return el.animate([
    { height: '0px', marginTop: `${-gap}px`, paddingTop: '0px', paddingBottom: '0px', overflow: 'hidden' },
    { height: `${h}px`, marginTop: '0px', overflow: 'hidden' }
  ], { duration, delay, easing: 'cubic-bezier(.32,.72,.18,1)', fill: 'backwards' }).finished.catch(() => {});
}

// sample a motion into keyframes (WAAPI interpolates linearly between them)
function sample(n, fn) {
  const out = [];
  for (let i = 0; i <= n; i++) out.push({ offset: i / n, ...fn(i / n) });
  return out;
}

/** Archive: lifts a little, then falls with gravity off the bottom of the screen. */
export function fall(el, { tilt = 3.5 } = {}) {
  if (!el || REDUCED()) return Promise.resolve();
  const { c, r } = ghost(el);
  const D = Math.max(240, window.innerHeight - r.top + 40);   // to below the screen
  const g = 0.0034;                                            // px per ms², feels like a real drop
  const T = Math.sqrt((2 * (D + 12)) / g);
  const lift = 170;
  const total = lift + T;
  const a = lift / total;
  const frames = [
    { offset: 0, transform: 'translate(0,0) rotate(0deg) scale(1)', opacity: 1, boxShadow: '0 1px 2px rgba(15,23,42,.06)', easing: 'cubic-bezier(.2,.8,.3,1)' },
    { offset: a, transform: 'translate(0,-12px) rotate(-.5deg) scale(1.012)', opacity: 1, boxShadow: '0 14px 30px rgba(15,23,42,.16)' },
    ...sample(16, (u) => {
      const t = u * T;
      const y = -12 + 0.5 * g * t * t;
      return {
        transform: `translate(${(u * 14).toFixed(1)}px,${y.toFixed(1)}px) rotate(${(u * tilt).toFixed(2)}deg) scale(1.012)`,
        opacity: u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3,
        boxShadow: '0 18px 36px rgba(15,23,42,.18)'
      };
    }).slice(1).map(f => ({ ...f, offset: a + f.offset * (1 - a) }))
  ];
  return c.animate(frames, { duration: total, easing: 'linear', fill: 'forwards' }).finished
    .catch(() => {}).then(() => c.remove());
}

/** Restore: rises slowly and floats away upwards with a gentle sway. */
export function floatUp(el) {
  if (!el || REDUCED()) return Promise.resolve();
  const { c, r } = ghost(el);
  const D = r.top + r.height + 60;                            // to above the screen
  const total = Math.min(1050, 620 + D * 0.3);
  // a balloon: starts slow, picks up, keeps a soft side-to-side drift
  const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2) * 0.35 + u * u * 0.65;
  const frames = sample(28, (u) => {
    const y = -D * ease(u);
    const sway = Math.sin(u * Math.PI * 2.2) * 9 * (1 - u * 0.4);
    const rot = Math.sin(u * Math.PI * 2.2 + 0.7) * 1.4;
    const s = 1 + Math.min(u * 6, 1) * 0.02;
    return {
      transform: `translate(${sway.toFixed(1)}px,${y.toFixed(1)}px) rotate(${rot.toFixed(2)}deg) scale(${s.toFixed(3)})`,
      opacity: u < 0.65 ? 1 : 1 - (u - 0.65) / 0.35,
      boxShadow: `0 ${(6 + u * 18).toFixed(0)}px ${(14 + u * 26).toFixed(0)}px rgba(15,23,42,${(0.08 + u * 0.08).toFixed(2)})`
    };
  });
  return c.animate(frames, { duration: total, easing: 'linear', fill: 'forwards' }).finished
    .catch(() => {}).then(() => c.remove());
}

/** Delete: the row draws itself in, softens out of focus and evaporates
 *  into a faint haze. Quiet and neutral: no colours, no particles. */
export function trash(el) {
  if (!el || REDUCED()) return Promise.resolve();
  const { c, r } = ghost(el);
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  c.style.transformOrigin = '50% 50%';
  c.style.overflow = 'hidden';
  // the words fade into the card's own surface while it draws in
  const veil = document.createElement('span');
  Object.assign(veil.style, { position: 'absolute', inset: '0', borderRadius: 'inherit', pointerEvents: 'none', background: '#eef2f6' });
  c.appendChild(veil);
  const T = 760;
  veil.animate([{ opacity: 0 }, { opacity: 0, offset: 0.2 }, { opacity: 0.9, offset: 0.6 }, { opacity: 1 }], { duration: T, fill: 'forwards' });
  const card = c.animate([
    { offset: 0, transform: 'scale(1)', filter: 'blur(0px)', opacity: 1, borderRadius: '14px', boxShadow: '0 1px 2px rgba(15,23,42,.06)', easing: 'cubic-bezier(.3,.6,.3,1)' },
    { offset: 0.2, transform: 'scale(.985)', filter: 'blur(0px)', opacity: 1, borderRadius: '14px', boxShadow: '0 0 0 rgba(15,23,42,0)', easing: 'cubic-bezier(.55,0,.35,1)' },
    { offset: 0.66, transform: 'scale(.82,.5)', filter: 'blur(3px)', opacity: 0.75, borderRadius: '40px', boxShadow: '0 0 0 rgba(15,23,42,0)', easing: 'cubic-bezier(.3,0,.2,1)' },
    { offset: 1, transform: 'translateY(-6px) scale(.9,.42)', filter: 'blur(12px)', opacity: 0, borderRadius: '40px', boxShadow: '0 0 0 rgba(15,23,42,0)' }
  ], { duration: T, fill: 'forwards' });
  // a faint haze where it was, drifting up as it goes
  const haze = document.createElement('span');
  const w = r.width * 0.7, h = Math.max(70, r.height * 1.2);
  Object.assign(haze.style, {
    position: 'fixed', left: `${cx - w / 2}px`, top: `${cy - h / 2}px`, width: `${w}px`, height: `${h}px`, borderRadius: '50%',
    background: 'radial-gradient(closest-side, rgba(148,163,184,.28), rgba(148,163,184,.12) 55%, rgba(148,163,184,0))',
    filter: 'blur(6px)', zIndex: '8999', pointerEvents: 'none', opacity: '0'
  });
  document.body.appendChild(haze);
  const mist = haze.animate([
    { transform: 'translateY(0) scale(.7)', opacity: 0 },
    { transform: 'translateY(-4px) scale(.95)', opacity: 1, offset: 0.35 },
    { transform: 'translateY(-16px) scale(1.25)', opacity: 0 }
  ], { duration: 820, delay: 300, easing: 'cubic-bezier(.25,.6,.3,1)', fill: 'forwards' });
  return Promise.all([
    card.finished.catch(() => {}).then(() => c.remove()),
    mist.finished.catch(() => {}).then(() => haze.remove())
  ]);
}

/** Arrives in the archive: falls in from above and lands with a small bounce. */
export function dropIn(el, { delay = 0 } = {}) {
  if (!el || REDUCED()) return Promise.resolve();
  expand(el, { delay, duration: 380 });
  return el.animate([
    { offset: 0, transform: 'translateY(-70px) rotate(-1.5deg)', opacity: 0, easing: 'cubic-bezier(.55,0,1,.45)' },
    { offset: 0.55, transform: 'translateY(0) rotate(0deg) scale(1.015,.94)', opacity: 1, easing: 'cubic-bezier(.2,.7,.3,1)' },
    { offset: 0.75, transform: 'translateY(-7px) scale(.995,1.01)', opacity: 1, easing: 'cubic-bezier(.5,0,.6,1)' },
    { offset: 0.9, transform: 'translateY(0) scale(1.005,.985)', opacity: 1 },
    { offset: 1, transform: 'translateY(0) scale(1)', opacity: 1 }
  ], { duration: 760, delay, fill: 'backwards' }).finished.catch(() => {});
}

/** Back in its folder: floats up into place from below and settles softly. */
export function riseIn(el, { delay = 0 } = {}) {
  if (!el || REDUCED()) return Promise.resolve();
  expand(el, { delay, duration: 360 });
  return el.animate([
    { offset: 0, transform: 'translate(6px,46px) rotate(.8deg) scale(.98)', opacity: 0, easing: 'cubic-bezier(.2,.7,.25,1)' },
    { offset: 0.6, transform: 'translate(-3px,-6px) rotate(-.5deg) scale(1.01)', opacity: 1, easing: 'cubic-bezier(.45,0,.55,1)' },
    { offset: 0.82, transform: 'translate(1.5px,2px) rotate(.2deg) scale(1)', opacity: 1, easing: 'cubic-bezier(.45,0,.55,1)' },
    { offset: 1, transform: 'translate(0,0) rotate(0) scale(1)', opacity: 1 }
  ], { duration: 820, delay, fill: 'backwards' }).finished.catch(() => {});
}

/* ------------------------------------------------------------------ */
/* Used by the pages                                                   */
/* ------------------------------------------------------------------ */

/** The element for a list item: a folder card, a diagram/document row, an archive row or a table row. */
export function itemEl(sel) {
  const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
  if (!el) return null;
  // folders carry data-sel on their head; the whole card leaves
  return el.classList?.contains('group-head') ? el.closest('.group-card') || el : el;
}

/**
 * Send an element away: 'fall' (archive), 'float' (restore) or 'trash' (delete).
 * done: resolves once the motion has played and its place has closed: then change the data.
 * undo(): puts it back if the change failed.
 */
export function leave(el, kind, { delay = 0 } = {}) {
  el = itemEl(el);
  if (!el || REDUCED()) return { done: Promise.resolve(), undo() {} };
  const fly = kind === 'float' ? floatUp : kind === 'trash' ? trash : fall;
  const closeAfter = kind === 'trash' ? 520 : 120;
  const done = new Promise((res) => setTimeout(() => {
    if (!el.isConnected) return res();
    fly(el);
    collapse(el, { delay: closeAfter, duration: kind === 'float' ? 480 : 520 }).then(res);
  }, delay));
  return {
    done,
    undo() {
      el.getAnimations?.().forEach(a => a.cancel());
      el.style.visibility = ''; el.style.overflow = '';
    }
  };
}

// Things that will appear soon (after the server answers): animate them the moment they show up.
const arrivals = [];
let watcher = null;
function checkArrivals() {
  const now = Date.now();
  for (let i = arrivals.length - 1; i >= 0; i--) {
    const a = arrivals[i];
    if (a.until < now) { arrivals.splice(i, 1); continue; }
    const el = document.querySelector(a.sel);
    if (!el) continue;
    arrivals.splice(i, 1);
    if (a.kind === 'rise') riseIn(el, { delay: a.delay }); else dropIn(el, { delay: a.delay });
  }
  if (!arrivals.length && watcher) { watcher.disconnect(); watcher = null; }
}
/** kind: 'drop' (lands in the archive) or 'rise' (back in its folder / table) */
export function expectArrival(sel, kind = 'drop', { delay = 0, within = 12000 } = {}) {
  if (REDUCED() || typeof MutationObserver === 'undefined') return;
  arrivals.push({ sel, kind, delay, until: Date.now() + within });
  if (!watcher) {
    watcher = new MutationObserver(checkArrivals);   // runs before the page is painted
    watcher.observe(document.body, { childList: true, subtree: true });
  }
}

/** Rows of a table glide to their new places: snapshot before the change, play() after it. */
export function flip(container, selector) {
  if (!container || REDUCED()) return { play() {} };
  const before = new Map();
  container.querySelectorAll(selector).forEach(el => before.set(el.dataset.key, el.getBoundingClientRect().top));
  return {
    play() {
      requestAnimationFrame(() => {
        container.querySelectorAll(selector).forEach(el => {
          const t0 = before.get(el.dataset.key);
          if (t0 == null) return;
          const dy = t0 - el.getBoundingClientRect().top;
          if (Math.abs(dy) < 1) return;
          el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }],
            { duration: 460, easing: 'cubic-bezier(.32,.72,.18,1)' });
        });
      });
    }
  };
}
