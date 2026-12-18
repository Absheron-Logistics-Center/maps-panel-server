// xml.js: small helpers over the browser's DOMParser (namespace-blind: elements are matched
// by their local name, so Visio's default namespaces never get in the way).

export function parseXml(text) {
  const doc = new DOMParser().parseFromString(String(text || ''), 'application/xml');
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err) throw new Error('XML oxuna bilmədi');
  return doc.documentElement;
}

const nameOf = (el) => el.localName || String(el.nodeName || '').replace(/^.*:/, '');

/** Element children (optionally only those with this local name). */
export function kids(el, name) {
  const out = [];
  if (!el) return out;
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 1 && (!name || nameOf(n) === name)) out.push(n);
  }
  return out;
}
export const kid = (el, name) => kids(el, name)[0] || null;
export const local = nameOf;

/** Attribute by local name (r:id → "id" also matches when asked as "r:id"). */
export function attr(el, name) {
  if (!el) return null;
  const v = el.getAttribute(name);
  if (v != null && v !== '') return v;
  const want = name.replace(/^.*:/, '');
  const list = el.attributes || [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if ((a.localName || a.name.replace(/^.*:/, '')) === want) return a.value;
  }
  return null;
}

export const num = (v) => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Visible text of an element: <cp/>, <pp/>, <tp/> are formatting marks, fields keep their text. */
export function textOf(el) {
  if (!el) return '';
  let s = '';
  const walk = (n) => {
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3 || c.nodeType === 4) s += c.nodeValue;
      else if (c.nodeType === 1) walk(c);
    }
  };
  walk(el);
  return s;
}
