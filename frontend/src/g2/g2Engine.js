// g2Engine.js: every rounded element of the app is drawn with a real G2 corner (Figma
// "corner smoothing 60%", the math in g2Math.js), in every browser. No CSS corner-shape.
//
// How it paints, without changing layout or menus:
//   * the element's own background colour is switched off (the style rules are rewritten once
//     so each colour is also kept in --g2-bg; that is how its real colour is read, also on
//     hover, focus or in the dark theme);
//   * a small SVG with the G2 shape (fill = that colour, outline = the element's border) is
//     painted as the element's border-image, which covers the whole box under the content.
//     A border-image replaces the round native border, is not clipped and needs no
//     ::before / ::after, so children, menus that open outside the box, shadows and focus
//     rings keep working;
//   * pictures (img, video, canvas) get a clip-path with the same shape.
// It is redrawn when the size changes (ResizeObserver), when the mouse goes over / off a
// part of the page, on focus, on class changes and for new elements.
//
// Left as they are: pills and circles (the G2 curve of a full radius IS a round end),
// elements with a picture / gradient background, borders that differ per side, and shapes
// drawn by ::before / ::after (the engine can only paint real elements).
// Any element: class "g2-off" keeps it native.
import { g2Path } from './g2Math.js';

const MEDIA = new Set(['IMG', 'VIDEO', 'CANVAS', 'IFRAME', 'PICTURE']);
const KEYWORD = /^(inherit|initial|unset|revert|revert-layer|currentcolor)$/i;
const OWN_UI = '.pr-layer, .dnd-hand';      // live cursors move all the time; the drag copy is a snapshot
const MAX_DESC = 400;                       // re-read at most this many inner elements per event
const VARS = /--(?!g2-)[\w-]+\s*:/;          // an inline colour variable (not the engine's own --g2-*)

let started = false;
let candidateSel = '';                      // every selector that gives an element rounded corners
let rootVars = null;
const els = new Map();                      // element -> { key }
const dirty = new Set();
let raf = 0;
let ro = null, mo = null;
const urlCache = new Map();
let canvasCtx = null;

/* ---------------- colours ---------------- */
const colorCache = new Map();
function normColor(v) {
  v = String(v || '').trim();
  if (!v || v === 'transparent') return null;
  if (colorCache.has(v)) return colorCache.get(v);
  let out = v;
  try {
    // modern colour syntax (color-mix, color(srgb ...)) -> rgba the SVG understands everywhere
    if (!canvasCtx) canvasCtx = document.createElement('canvas').getContext('2d');
    canvasCtx.fillStyle = '#000';
    canvasCtx.fillStyle = v;
    out = canvasCtx.fillStyle;
  } catch { /* keep as is */ }
  if (/rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0\s*\)/.test(out)) out = null;
  if (colorCache.size > 500) colorCache.clear();
  colorCache.set(v, out);
  return out;
}

/* ---------------- style rules ---------------- */
function resolveVars(v, depth = 0) {
  if (depth > 6 || !v.includes('var(')) return v;
  return resolveVars(v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/g, (_, name, fb) =>
    rootVars.getPropertyValue(name).trim() || (fb || '').trim()), depth + 1);
}
const CORNERS = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'];
const seenRules = new WeakSet();
const selParts = new Set();

function splitSelectors(sel) {
  const out = []; let depth = 0, cur = '';
  for (const ch of sel) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && !depth) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function isRounded(st) {
  const short = st.getPropertyValue('border-radius');
  if (short && !/^0(px)?(\s+0(px)?)*$/.test(short.trim())) return true;
  return CORNERS.some(c => { const v = st.getPropertyValue(c); return v && !/^0(px)?(\s+0(px)?)?$/.test(v.trim()); });
}
function rewriteRule(rule) {
  const st = rule.style;
  if (!st || seenRules.has(rule)) return;
  seenRules.add(rule);
  // pseudo-element rules (::selection, ::placeholder, ::before ...) are never painted by the
  // engine: leave their colours alone. ::selection inherits --g2-bgp ("transparent") from a
  // painted input, so rewriting it made selected text show no highlight at all.
  const parts0 = splitSelectors(rule.selectorText || '');
  if (parts0.length && parts0.every(p => /::|:(selection|placeholder|marker)\b/.test(p))) return;
  // the background colour goes through --g2-bgp: switched off (transparent) only on painted elements
  const bc = st.getPropertyValue('background-color');
  if (bc && !KEYWORD.test(bc.trim()) && !bc.includes('--g2-bgp')) {
    const prio = st.getPropertyPriority('background-color');
    st.setProperty('--g2-bg', bc, prio);
    st.setProperty('background-color', `var(--g2-bgp, ${bc})`, prio);
  } else if (!bc) {
    // "background: var(--surface)": only the shorthand holds it
    const sh = st.getPropertyValue('background');
    if (sh && sh.includes('var(') && !sh.includes('--g2-bgp')) {
      const resolved = resolveVars(sh);
      if (!/gradient\(|url\(|image-set\(/.test(resolved) && !/\s/.test(sh.replace(/var\([^)]*\)/g, 'V').trim())) {
        const prio = st.getPropertyPriority('background');
        st.setProperty('--g2-bg', sh, prio);
        st.setProperty('background', `var(--g2-bgp, ${sh})`, prio);
      }
    }
  }
  const sel = rule.selectorText || '';
  if (sel && isRounded(st)) {
    for (const part of splitSelectors(sel)) {
      if (/::|:(before|after|first-line|first-letter|marker|placeholder|selection)\b/.test(part)) continue;
      selParts.add(part);
    }
  }
}
function walk(rules) {
  for (const r of rules) {
    if (r.cssRules && !r.style) { walk(r.cssRules); continue; }
    if (r.style) {
      rewriteRule(r);
      if (r.cssRules && r.cssRules.length) walk(r.cssRules);
    }
  }
}
function rewriteAll() {
  rootVars = getComputedStyle(document.documentElement);
  for (const sh of document.styleSheets) {
    if (sh.ownerNode && sh.ownerNode.hasAttribute && sh.ownerNode.hasAttribute('data-g2')) continue;
    let rules;
    try { rules = sh.cssRules; } catch { continue; }   // another site's stylesheet (fonts)
    if (rules) walk(rules);
  }
  const ok = [];
  for (const p of selParts) {
    try { document.querySelector(p); ok.push(p); } catch { /* a selector this browser does not know */ }
  }
  candidateSel = ok.join(',');
}

/* ---------------- one element ---------------- */
const px = v => parseFloat(v) || 0;
function radiusOf(v, w, h) {
  // "10px", "10px 8px" (elliptical: the smaller one), "50%"
  const parts = String(v).trim().split(/\s+/);
  const one = (p, basis) => (p.endsWith('%') ? (parseFloat(p) / 100) * basis : px(p));
  return parts.length > 1 ? Math.min(one(parts[0], w), one(parts[1], h)) : Math.min(one(parts[0], w), one(parts[0], h));
}
function svgUrl(w, h, radii, fill, bw, bc, bs, rings) {
  const key = `${w}|${h}|${radii.join(',')}|${fill}|${bw}|${bc}|${bs}|${rings}`;
  let url = urlCache.get(key);
  if (url) return url;
  let body = '';
  // under a solid, opaque border the fill stops at the border: two edges on the same line would
  // leave a faint halo of the fill colour around the outside
  const solidBorder = bw > 0 && bc && bs !== 'dashed' && bs !== 'dotted' && !/rgba\([^)]*,\s*0?\.\d+\s*\)/.test(bc);
  if (fill) {
    body += solidBorder
      ? `<path d='${g2Path(bw, bw, w - 2 * bw, h - 2 * bw, radii.map(r => Math.max(0, r - bw)))}' fill='${fill}'/>`
      : `<path d='${g2Path(0, 0, w, h, radii)}' fill='${fill}'/>`;
  }
  if (rings) body += rings;
  if (bw > 0 && bc) {
    if (bs === 'dashed' || bs === 'dotted') {
      const i = bw / 2;
      const dash = bs === 'dashed' ? ` stroke-dasharray='${Math.max(2, bw * 3)} ${Math.max(2, bw * 2)}'` : ` stroke-dasharray='0 ${bw * 2}' stroke-linecap='round'`;
      body += `<path d='${g2Path(i, i, w - bw, h - bw, radii.map(r => Math.max(0, r - i)))}' fill='none' stroke='${bc}' stroke-width='${bw}'${dash}/>`;
    } else {
      // the band between the outer shape and the inner one: its outer edge is exactly the fill's edge
      body += `<path d='${g2Path(0, 0, w, h, radii)} ${g2Path(bw, bw, w - 2 * bw, h - 2 * bw, radii.map(r => Math.max(0, r - bw)))}' fill='${bc}' fill-rule='evenodd'/>`;
    }
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`;
  url = `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}")`;
  if (urlCache.size > 800) urlCache.clear();
  urlCache.set(key, url);
  return url;
}

// read phase: what this element should look like now ({ off } = leave it native)
function plan(el) {
  if (!el.isConnected || el.closest(OWN_UI) || el.classList.contains('g2-off')) return { off: true };
  const w = el.offsetWidth, h = el.offsetHeight;
  if (!w || !h) return { keep: true };                // hidden for now: decide when it shows
  const cs = getComputedStyle(el);
  const radii = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map(v => radiusOf(v, w, h));
  if (radii.every(r => r < 0.5)) return { off: true };
  const half = Math.min(w, h) / 2;
  if (radii.every(r => r >= half - 0.5)) return { off: true };   // pill / circle: G2 of a full radius is round
  if (MEDIA.has(el.tagName)) return { clip: `path("${g2Path(0, 0, w, h, radii)}")` };
  if (cs.backgroundImage !== 'none') return { off: true };       // picture / gradient background
  if (el.style.backgroundColor || el.style.background) return { off: true };   // colour set on the element itself
  // borders: one ring when all four sides are the same
  const bws = [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].map(px);
  const bss = [cs.borderTopStyle, cs.borderRightStyle, cs.borderBottomStyle, cs.borderLeftStyle];
  const bcs = [cs.borderTopColor, cs.borderRightColor, cs.borderBottomColor, cs.borderLeftColor];
  const visible = bws.map((v, i) => (bss[i] === 'none' || bss[i] === 'hidden' ? 0 : v));
  const uniform = visible.every(v => Math.abs(v - visible[0]) < 0.01) && bss.every(s => s === bss[0]) && bcs.every(c => c === bcs[0]);
  if (!uniform && visible.some(v => v > 0)) return { off: true };
  const bw = visible[0];
  const bc = bw > 0 ? normColor(bcs[0]) : null;
  const fill = normColor(cs.getPropertyValue('--g2-bg'));
  // inset ring shadows (no blur, no offset: focus / selected rings) are drawn too, the
  // native ones would sit under the painted shape
  let rings = '';
  if (cs.boxShadow && cs.boxShadow.includes('inset')) {
    for (const s of cs.boxShadow.split(/,(?![^(]*\))/)) {
      if (!s.includes('inset')) continue;
      const nums = (s.match(/-?[\d.]+px/g) || []).map(px);
      const col = normColor((s.match(/(rgba?\([^)]*\)|#[0-9a-f]{3,8}|color\([^)]*\)|[a-z]+(?=\s|$))/i) || [])[0]);
      const [ox = 0, oy = 0, blur = 0, spread = 0] = nums;
      if (ox || oy || blur || !spread || !col) return { off: true };
      const o = bw, i = bw + spread;
      rings += `<path d='${g2Path(o, o, w - 2 * o, h - 2 * o, radii.map(r => Math.max(0, r - o)))} ${g2Path(i, i, w - 2 * i, h - 2 * i, radii.map(r => Math.max(0, r - i)))}' fill='${col}' fill-rule='evenodd'/>`;
    }
  }
  if (!fill && !(bw > 0 && bc) && !rings) return { off: true };   // nothing to draw
  return { paint: svgUrl(w, h, radii.map(r => Math.round(r * 100) / 100), fill, bw, bc, bw > 0 ? bss[0] : '', rings) };
}

// write phase
function apply(el, p) {
  const st = els.get(el) || {};
  if (p.keep) return;
  if (p.off) {
    if (st.mode === 'paint') {
      el.style.removeProperty('--g2-bgp');
      el.style.removeProperty('border-image');
    } else if (st.mode === 'clip') {
      el.style.removeProperty('clip-path');
    }
    st.mode = null; st.key = null;
  } else if (p.paint) {
    if (st.key !== p.paint) {
      el.style.setProperty('--g2-bgp', 'transparent');
      el.style.setProperty('border-image', `${p.paint} 0 fill / 0 / 0 stretch`);
      if (st.mode === 'clip') el.style.removeProperty('clip-path');
      st.mode = 'paint'; st.key = p.paint;
    }
  } else if (p.clip) {
    if (st.key !== p.clip) {
      el.style.setProperty('clip-path', p.clip);
      st.mode = 'clip'; st.key = p.clip;
    }
  }
  els.set(el, st);
}

/* ---------------- scheduling ---------------- */
function flush() {
  raf = 0;
  const list = [...dirty];
  dirty.clear();
  const plans = list.map(el => (el.isConnected ? plan(el) : null));   // all reads first...
  list.forEach((el, i) => {                                            // ...then all writes
    if (!plans[i]) { els.delete(el); ro && ro.unobserve(el); el.removeAttribute('data-g2'); return; }
    apply(el, plans[i]);
  });
  if (mo) mo.takeRecords();   // our own style writes are not page changes
}
function mark(el) {
  dirty.add(el);
  if (!raf) raf = requestAnimationFrame(flush);
}
function track(el) {
  if (els.has(el)) { mark(el); return; }
  els.set(el, {});
  el.setAttribute('data-g2', '');   // tracked (painted or not): found again on hover / class changes
  ro.observe(el);
  mark(el);
}
function adopt(root) {
  if (!candidateSel || root.nodeType !== 1) return;
  if (root.closest && root.closest(OWN_UI)) return;
  if (root.matches(candidateSel)) track(root);
  for (const el of root.querySelectorAll(candidateSel)) track(el);
}
// an element changed state: it and the painted elements inside it
function touch(el, depth = 1, scan = false) {
  if (!el || el.nodeType !== 1) return;
  if (els.has(el)) mark(el);
  else if (scan && candidateSel && el.matches(candidateSel)) track(el);
  if (depth > 0) {
    let k = 0;
    for (const d of el.querySelectorAll('[data-g2]')) { mark(d); if (++k >= MAX_DESC) break; }
    // a new class may round an element that was not tracked yet
    if (scan && candidateSel) for (const d of el.querySelectorAll(candidateSel)) { if (!els.has(d)) track(d); if (++k >= MAX_DESC * 2) break; }
  }
}
let lastTarget = null;
function onPointer(e) {
  // hover / press changes styles of the element, its parents and what is inside them
  if (e.type === 'pointerover' && e.target === lastTarget) return;
  lastTarget = e.target;
  let node = e.target, level = 0;
  while (node && node.nodeType === 1 && node !== document.body) {
    touch(node, level < 3 ? 1 : 0);
    node = node.parentElement;
    level++;
  }
}

/** Start once, at app start (main.jsx). Browsers that cannot register custom properties keep round corners. */
export function startG2Engine() {
  if (started || typeof document === 'undefined') return;
  if (typeof CSS === 'undefined' || typeof CSS.registerProperty !== 'function' || typeof ResizeObserver === 'undefined') return;
  started = true;
  try {
    // not inherited: a child never takes its parent's colour or switch
    CSS.registerProperty({ name: '--g2-bg', syntax: '*', inherits: false });
    CSS.registerProperty({ name: '--g2-bgp', syntax: '*', inherits: false });
  } catch { /* already registered (hot reload) */ }
  document.documentElement.classList.add('g2-on');
  rewriteAll();
  ro = new ResizeObserver(entries => { for (const en of entries) mark(en.target); });
  adopt(document.body);

  let restyle = 0;
  const reStyle = () => { clearTimeout(restyle); restyle = setTimeout(() => { rewriteAll(); adopt(document.body); for (const el of els.keys()) mark(el); }, 40); };
  mo = new MutationObserver(list => {
    for (const m of list) {
      const t = m.target;
      if (t === document.head || (t.parentNode === document.head) || t.nodeName === 'STYLE' || t.nodeName === 'LINK') {
        if (m.type === 'childList' || m.type === 'characterData') reStyle();
        continue;
      }
      if (t.nodeType !== 1) { if (t.parentElement) touch(t.parentElement, 0); continue; }
      if (t.closest && t.closest(OWN_UI)) continue;
      if (m.type === 'childList') {
        for (const nd of m.addedNodes) if (nd.nodeType === 1) adopt(nd);
        continue;
      }
      if (t === document.documentElement || t === document.body) { for (const el of els.keys()) mark(el); continue; }   // theme
      // a class / state change can restyle what is inside; an inline style change only itself
      // 2.2.14: an inline style with colour variables (the diagram's theme on .diagram-main) recolours
      // everything inside it: redraw all of it (not only the element), or shapes keep the old colour.
      // The old value counts too: taking the theme off (Standart) removes the variables.
      if (m.attributeName === 'style' && !els.has(t) && (VARS.test(t.getAttribute('style') || '') || VARS.test(m.oldValue || ''))) { for (const d of t.querySelectorAll('[data-g2]')) mark(d); continue; }
      if (m.attributeName === 'style') touch(t, 0); else touch(t, 1, true);
    }
  });
  mo.observe(document.documentElement, {
    subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true,
    attributeFilter: ['class', 'style', 'disabled', 'checked', 'open', 'hidden', 'aria-selected', 'aria-pressed', 'aria-expanded', 'aria-checked', 'data-state', 'data-theme']
  });
  for (const ev of ['pointerover', 'pointerout', 'pointerdown', 'pointerup', 'focusin', 'focusout']) {
    document.addEventListener(ev, onPointer, { capture: true, passive: true });
  }
  // a colour / border that was animating: draw its final value
  document.addEventListener('transitionend', e => { if (e.target && els.has(e.target)) mark(e.target); }, true);
  // fonts / late layout
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { for (const el of els.keys()) mark(el); });
}
