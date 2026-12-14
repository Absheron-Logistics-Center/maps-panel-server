// g2Corners.js: every rounded corner of the app becomes a real G2 (curvature-continuous)
// corner, matching Figma's "corner smoothing 60%".
//
// How: Figma's 60% corner with radius R starts 1.6·R from the corner, bends from zero
// curvature up to an arc of radius R and back to zero. The browser can draw exactly this
// family of curves itself (`corner-shape: superellipse(K)`; K > 1 has zero curvature where it
// meets the straight edge, so the join is G2). Fitted to Figma's path (see g2/README.md and g2/fit-g2.py):
// radius × 1.6 and K = 1.82 stay within ~1% of R of Figma's curve (0.12 px on a 12 px corner).
//
// This script rewrites the app's style rules once (and any style loaded later): each rounded
// rule gets its radius × 1.6 and that corner shape. Because the browser draws the corner,
// borders, shadows, hover / focus states and menus that open outside an element all keep
// working, and nothing runs per element (lists stay fast).
//
// Left alone: pills and circles (≥ 100 px or %: Figma has no room to smooth those, they stay
// round), and the diagram itself (boxes, lanes, arrow labels), so the editor, print and Word/PDF
// pictures keep matching.
//
// Safari and Firefox (no corner-shape yet): the same rules get `--corner-shape` instead, and the
// vendored hyperellipse polyfill draws the very same superellipse math (clip-path / SVG layers,
// borders, shadows, hover and focus kept). In those browsers a few row containers that open menus
// over the next rows (folder rows, diagram rows, report table) stay round: the polyfill's layer
// would keep those menus under the next row. Elements whose ::before / ::after the app already
// uses also stay round there (the polyfill needs them).
import { registerHyperellipse } from './vendor/hyperellipse.js';

export const G2_SCALE = 1.6;   // Figma 60% smoothing: the curve starts 1.6 × radius from the corner
export const G2_K = 1.82;      // superellipse(K) fitted to Figma's 60% corner
const SHAPE = `superellipse(${G2_K})`;
const PILL_PX = 100;           // this big (or %): a pill or a circle, stays round
const SKIP_SEL = /\.node\b|\.diagram-canvas|\.lane|\.edge-label|\.ports?\b|\.conn-|\.cam-thumb|::-webkit-scrollbar|\.g2-off/;
const CORNERS = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'];

// fallback only: containers whose menus / popups must float over the following rows
const POPUP_HOSTS = /\.group-head|\.group-card|\.process-item|\.diagram-row|\.archive-|\.hs-table|\.hs-cell|\.hs-row|\.topbar|\.aip\b|\.aip-|\.modal|\.wn-|\.pr-|\.cm-pin|\.dnd-/;
const done = new WeakSet();
let mode = 'native';            // native | fallback
let pseudoBases = new Set();    // selectors whose ::before / ::after the app draws itself
let poly = null;
let rootVars = null;

export function g2Supported() {
  try { return typeof CSS !== 'undefined' && CSS.supports('corner-shape', SHAPE); } catch { return false; }
}

// a radius value with the :root custom properties filled in (tokens like --r-lg)
function resolveVars(v, depth = 0) {
  if (depth > 6 || !v.includes('var(')) return v;
  return resolveVars(v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/g, (_, name, fb) => {
    const val = rootVars.getPropertyValue(name).trim();
    return val || (fb || '').trim() || '0px';
  }), depth + 1);
}
// how big a single corner value is: { px } for plain lengths, { pct } / { pill } for round ones
function measure(part) {
  const v = resolveVars(part).trim();
  if (!v || v === '0' || /^0(px|rem|em)?$/.test(v)) return { zero: true };
  if (v.includes('%')) return { round: true };
  const m = /^(-?[\d.]+)(px|rem|em)$/.exec(v);
  if (m) {
    const n = parseFloat(m[1]) * (m[2] === 'px' ? 1 : 16);
    return n >= PILL_PX ? { round: true } : n <= 0 ? { zero: true } : { px: n };
  }
  // calc(...) and other expressions: look for a huge number (pill) or a %
  const nums = (v.match(/[\d.]+(?=px)/g) || []).map(Number);
  if (nums.some(n => n >= PILL_PX)) return { round: true };
  return { expr: true };
}
function scaled(part) {
  const m = measure(part);
  if (m.zero || m.round) return null;
  if (m.px != null) return `${Math.round(m.px * G2_SCALE * 100) / 100}px`;
  return `calc((${part}) * ${G2_SCALE})`;
}

function fixRule(rule) {
  const st = rule.style;
  if (!st || done.has(rule)) return;
  done.add(rule);
  const sel = rule.selectorText || '';
  if (SKIP_SEL.test(sel)) return;
  // "border-radius: var(--r-lg)": with var() only the shorthand holds the value, so fill the
  // tokens in first (they never change) and let the browser split it into the four corners
  const short = st.getPropertyValue('border-radius');
  if (short && short.includes('var(') && !CORNERS.some(c => st.getPropertyValue(c))) {
    st.setProperty('border-radius', resolveVars(short), st.getPropertyPriority('border-radius'));
  }
  if (!CORNERS.some(c => st.getPropertyValue(c))) return;
  if (st.getPropertyValue('corner-shape') || st.getPropertyValue('--corner-shape')) return;   // a rule that chose its own shape
  if (mode === 'fallback' && (POPUP_HOSTS.test(sel) || sel.split(',').some(p => pseudoBases.has(baseOf(p))))) return;
  let smooth = false, round = false;
  for (const c of CORNERS) {
    const v = st.getPropertyValue(c);
    if (!v) continue;
    const prio = st.getPropertyPriority(c);
    // "12px" or "12px 8px" (elliptical): every length of the corner
    const parts = v.split(/\s+(?![^(]*\))/);
    const ms = parts.map(measure);
    if (ms.some(x => x.round)) { round = true; continue; }
    if (ms.every(x => x.zero)) continue;
    const out = parts.map(p => scaled(p) || '0px');
    st.setProperty(c, out.join(' '), prio);
    smooth = true;
  }
  const prop = mode === 'native' ? 'corner-shape' : '--corner-shape';
  if (smooth) st.setProperty(prop, SHAPE);
  // pills / circles stay round even when a broader rule made the element smooth
  else if (round) st.setProperty(prop, 'round');
}

// ".a .b:hover::before" -> ".a .b"
function baseOf(part) {
  return part.trim().replace(/::?(before|after)\b.*$/, '').replace(/(:[\w-]+(\([^)]*\))?)+$/, '').trim();
}
function collectPseudo(rules) {
  for (const r of rules) {
    if (r.cssRules && !r.style) { collectPseudo(r.cssRules); continue; }
    const sel = r.selectorText || '';
    if (/::?(before|after)\b/.test(sel)) {
      for (const part of sel.split(',')) if (/::?(before|after)\b/.test(part)) pseudoBases.add(baseOf(part));
    }
  }
}
function walk(rules) {
  for (const r of rules) {
    if (r.cssRules && !r.style) { walk(r.cssRules); continue; }   // @media, @supports, @layer
    if (r.style && r.selectorText) {
      fixRule(r);
      if (r.cssRules && r.cssRules.length) walk(r.cssRules);       // nested rules
    }
  }
}
function fixSheet(sheet) {
  let rules;
  try { rules = sheet.cssRules; } catch { return; }   // another site's stylesheet (fonts): not ours
  if (rules) walk(rules);
}
function fixAll() {
  rootVars = getComputedStyle(document.documentElement);
  if (mode === 'fallback') {
    pseudoBases = new Set();
    for (const sh of document.styleSheets) { try { collectPseudo(sh.cssRules); } catch { /* not ours */ } }
  }
  for (const sh of document.styleSheets) fixSheet(sh);
  if (mode === 'fallback') {
    if (!poly) poly = registerHyperellipse({ pendingRadiusScale: 1, force: true });
    else poly.refresh();
  }
}

/** Start once, at app start. Styles that arrive later (a page loaded on demand) are done as they come. */
export function startG2Corners() {
  if (typeof document === 'undefined' || window.__g2On) return;
  // localStorage "g2-fallback" = "1": the Safari / Firefox path in Chrome too (to check it)
  let force = false;
  try { force = localStorage.getItem('g2-fallback') === '1'; } catch { /* ignore */ }
  mode = g2Supported() && !force ? 'native' : 'fallback';
  window.__g2On = mode;
  document.documentElement.style.setProperty('--g2-scale', String(G2_SCALE));
  document.documentElement.classList.add('g2-corners');
  fixAll();
  let t = 0;
  const later = () => { clearTimeout(t); t = setTimeout(fixAll, 30); };
  // the polyfill's own <style> tags change all the time: they are not new app styles
  const ours = n => { const el = n && (n.nodeType === 1 ? n : n.parentElement); return !!el?.hasAttribute?.('data-hyperellipse'); };
  new MutationObserver(list => {
    for (const m of list) {
      if (ours(m.target)) continue;
      for (const n of m.addedNodes) {
        if (ours(n)) continue;
        if (n.nodeName === 'STYLE') later();
        else if (n.nodeName === 'LINK') { n.addEventListener('load', later, { once: true }); later(); }
      }
      // Vite (dev) rewrites a <style> in place
      if (m.type === 'characterData' || (m.target && m.target.nodeName === 'STYLE')) later();
    }
  }).observe(document.head, { childList: true, subtree: true, characterData: true });
}
