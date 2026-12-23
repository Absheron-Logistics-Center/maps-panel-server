// darkCss.js (1.9.31): Vite plugin that gives every app stylesheet its dark-mode twin.
// Most styles use the colour variables (--surface, --text-primary, ...), which theme-dark.css
// simply changes. Rules that still write a fixed light colour (background: #fff, a light
// border, dark text) get an extra rule after them, only for <html data-theme="dark">:
//   light backgrounds  -> the dark surfaces (tinted ones keep their hue, darkened)
//   dark text          -> light text (same hue)
//   light borders      -> the dark border
//   coloured shadows   -> black (1.9.32)
// The diagram area (.diagram-container, .diagram-canvas) is left out: it stays white like paper.
// Runs on the raw CSS before Vite's own CSS step, so new CSS is covered without extra work.
import postcss from 'postcss';

const DARK = 'html[data-theme="dark"]';
// the diagram's scroll area and drawing stay light (white paper)
// (unless the black diagram background is on: html[data-canvas="dark"], 1.9.32)
const KEEP_LIGHT = ['html:not([data-canvas="dark"]) .diagram-container', 'html:not([data-canvas="dark"]) .diagram-canvas'];
const SKIP_FILE = /[\\/](vendor|theme)[\\/]|node_modules/;

const NAMED = { white: [255, 255, 255, 1], black: [0, 0, 0, 1] };

function parseColor(s) {
  s = s.trim().toLowerCase();
  if (NAMED[s]) return NAMED[s];
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map(c => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
    return [...n, h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
  }
  m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (m) {
    let a = m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return [+m[1], +m[2], +m[3], a];
  }
  return null;
}

function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
const hsl = (h, s, l, a = 1) => {
  const v = `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
  return a < 1 ? `hsl(${v} / ${+a.toFixed(3)})` : `hsl(${v})`;
};

// what a fixed colour becomes in dark mode, for the given use; null = leave it
// 1.9.32: the dark look is neutral gray. The app's own blue-grays (hue 170-235, not fully
// saturated) count as gray, so nothing turns cyan; only real colours (green, amber, red,
// a strong info blue) keep their hue. Shadows and glows become plain black.
function darkOf(c, use) {
  const [h, s, l] = toHsl(c), a = c[3];
  if (a === 0) return null;
  const gray = s < 0.14;
  const bluish = h >= 170 && h <= 235 && s < 0.75;
  const neutral = gray || bluish;
  if (use === 'shadow') {
    if (l > 0.9) return `rgba(255, 255, 255, ${+(a * 0.25).toFixed(3)})`;
    return `rgba(0, 0, 0, ${+Math.min(0.7, Math.max(0.25, a * 2.5)).toFixed(3)})`;
  }
  if (use === 'bg') {
    if (a < 0.5) {
      if (l > 0.9) return `rgba(27, 27, 27, ${a})`;                       // light glass
      if (neutral) return `rgba(255, 255, 255, ${+Math.min(0.1, a * 0.8).toFixed(3)})`;  // blue tint -> faint white
      return l < 0.62 ? hsl(h, s * 0.8, 0.5, Math.min(0.18, a * 1.4)) : hsl(h, s * 0.6, 0.16, a);
    }
    if (neutral && l < 0.35) return '#2a2a2a';                            // dark blue-gray boxes (tooltips)
    if (l < 0.62) return null;                                            // strong colours: buttons, badges
    if (neutral) return l > 0.975 ? 'var(--surface)' : l > 0.93 ? 'var(--surface-soft)' : 'var(--bg-soft)';
    return hsl(h, Math.min(s, 0.55) * 0.7, 0.1 + (1 - l) * 0.55, a);
  }
  if (use === 'text') {
    if (neutral) return l < 0.3 ? 'var(--text-primary)' : l <= 0.5 ? 'var(--text-secondary)' : l < 0.72 ? 'var(--text-muted)' : null;
    if (l > 0.5) return null;
    return hsl(h, Math.min(1, s * 0.9), 0.9 - l * 0.55, a);
  }
  if (use === 'border') {
    if (a < 0.5 && neutral) return `rgba(255, 255, 255, ${+Math.min(0.14, a + 0.04).toFixed(3)})`;
    if (l < 0.66) return null;
    if (neutral) return 'var(--border)';
    return hsl(h, Math.min(s, 0.5) * 0.6, 0.2 + (1 - l) * 0.45, a);
  }
  return null;
}

const COLOR_TOKEN = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\bwhite\b/g;
const USE = {
  'background': 'bg', 'background-color': 'bg',
  'color': 'text',
  'border': 'border', 'border-color': 'border', 'border-top': 'border', 'border-bottom': 'border',
  'border-left': 'border', 'border-right': 'border', 'border-top-color': 'border',
  'border-bottom-color': 'border', 'border-left-color': 'border', 'border-right-color': 'border',
  'outline-color': 'border',
  'box-shadow': 'shadow', 'text-shadow': 'shadow'
};

function darkValue(prop, value) {
  const use = USE[prop];
  if (!use || /var\(|url\(/.test(value)) return null;
  if (/gradient/.test(value) && use !== 'bg') return null;
  let changed = false;
  const out = value.replace(COLOR_TOKEN, tok => {
    const c = parseColor(tok);
    if (!c) return tok;
    const d = darkOf(c, use);
    if (!d) return tok;
    changed = true;
    return d;
  });
  return changed ? out : null;
}

// ".a .b::before" -> ':where(html[data-theme="dark"]) .a .b:where(:not(<diagram area>))::before'
function darkSelector(sel) {
  sel = sel.trim();
  if (/^(html|:root)\b/.test(sel)) return sel.replace(/^(html|:root)/, DARK);
  if (/^body\b/.test(sel)) return `${DARK} ${sel}`;
  const pe = sel.search(/::|:(before|after|placeholder|selection|-webkit-[a-z-]+)\b/);
  const head = pe >= 0 ? sel.slice(0, pe) : sel;
  const tail = pe >= 0 ? sel.slice(pe) : '';
  const keep = KEEP_LIGHT.flatMap(k => [k, `${k} *`]).join(', ');
  // 1.9.32: :where() adds no weight, so the twin is exactly as strong as the original rule
  // and the CSS order decides as before (a later, more exact rule still wins)
  return `:where(${DARK}) ${head}:where(:not(${keep}))${tail}`;
}

function inKeyframes(node) {
  for (let p = node.parent; p; p = p.parent) if (p.type === 'atrule' && /keyframes|font-face/.test(p.name)) return true;
  return false;
}

export function darkTwin(css) {
  const root = postcss.parse(css);
  let n = 0;
  root.walkRules(rule => {
    if (inKeyframes(rule) || rule.selector.includes('data-theme')) return;
    const decls = [];
    rule.each(d => {
      if (d.type !== 'decl') return;
      const v = darkValue(d.prop.toLowerCase(), d.value);
      if (v) decls.push({ prop: d.prop, value: v, important: d.important });
    });
    if (!decls.length) return;
    const twin = postcss.rule({ selector: rule.selectors.map(darkSelector).join(',\n') });
    decls.forEach(d => twin.append(postcss.decl(d)));
    rule.after(twin);
    n++;
  });
  return { css: root.toString(), count: n };
}

export default function darkCss() {
  return {
    name: 'mp-dark-css',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0];
      if (!file.endsWith('.css') || SKIP_FILE.test(file)) return null;
      try { return { code: darkTwin(code).css, map: null }; }
      catch (e) { this.warn(`dark css: ${file}: ${e.message}`); return null; }
    }
  };
}
