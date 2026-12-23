// theme.js: light / auto / dark look of the whole app (1.9.31).
// The choice is kept in this browser (localStorage 'mp-theme'): 'light', 'dark' or 'auto'.
// 'auto' follows the computer's own setting and changes with it while the page is open.
// The result is written on <html data-theme="light|dark">; theme-dark.css does the rest.
// Diagram drawing areas stay white in dark mode (their colours are made for paper).

const KEY = 'mp-theme';
// 1.9.32: in dark mode the diagram area can be white paper (default) or black; screen only,
// print / PDF / export draw their own picture and never use it
const CANVAS_KEY = 'mp-canvas';
const MODES = ['light', 'auto', 'dark'];
const subs = new Set();
let media = null;

export function getMode() {
  try { const m = localStorage.getItem(KEY); return MODES.includes(m) ? m : 'light'; } catch { return 'light'; }
}

function systemDark() {
  try { return !!window.matchMedia?.('(prefers-color-scheme: dark)').matches; } catch { return false; }
}

/** What is shown now: 'light' or 'dark'. */
export function shownTheme(mode = getMode()) {
  return mode === 'dark' || (mode === 'auto' && systemDark()) ? 'dark' : 'light';
}

export function getCanvas() {
  // 1.9.33: black is the default in dark mode; white paper only when chosen
  try { return localStorage.getItem(CANVAS_KEY) === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
}

// 1.9.40: while the look or the diagram background changes, colour fades are switched off for
// a moment, so everything changes at once (outlined boxes used to fade slowly from dark to white)
let switchTimer = 0;
function noFadesForAMoment(root) {
  root.classList.add('theme-switching');
  clearTimeout(switchTimer);
  // two frames after the change is painted, fades come back
  requestAnimationFrame(() => requestAnimationFrame(() => {
    switchTimer = setTimeout(() => root.classList.remove('theme-switching'), 30);
  }));
}

function apply() {
  const t = shownTheme();
  const root = document.documentElement;
  const cvNow = t === 'dark' && getCanvas() === 'dark' ? 'dark' : 'light';
  if (root.getAttribute('data-theme') !== t || root.getAttribute('data-canvas') !== cvNow) noFadesForAMoment(root);
  if (root.getAttribute('data-theme') !== t) root.setAttribute('data-theme', t);
  root.style.colorScheme = t;
  // the black diagram background exists only in dark mode
  const cv = t === 'dark' && getCanvas() === 'dark' ? 'dark' : 'light';
  if (root.getAttribute('data-canvas') !== cv) root.setAttribute('data-canvas', cv);
  subs.forEach(fn => { try { fn({ mode: getMode(), theme: t, canvas: getCanvas() }); } catch { /* ignore */ } });
}

export function setCanvas(c) {
  try { localStorage.setItem(CANVAS_KEY, c === 'dark' ? 'dark' : 'light'); } catch { /* ignore */ }
  apply();
}

export function setMode(mode) {
  if (!MODES.includes(mode)) return;
  try { localStorage.setItem(KEY, mode); } catch { /* ignore */ }
  apply();
}

export function subscribe(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}

/** Call once before the first render (main.jsx), so the page never flashes white. */
export function installTheme() {
  apply();
  try {
    media = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => { if (getMode() === 'auto') apply(); };
    media.addEventListener ? media.addEventListener('change', on) : media.addListener(on);
  } catch { /* old browser: no auto switching */ }
  // another tab changed the choice
  window.addEventListener('storage', e => { if (e.key === KEY || e.key === CANVAS_KEY) apply(); });
}

export const THEME_MODES = MODES;
