// streamSpec.js: reads a diagram out of Gemini's answer WHILE it is being written (1.8.39).
//
// The server streams the model's raw JSON text ("delta" events). Every time more text arrives this
// finds the first create_diagram / generate_diagram action and returns what is already complete in
// it: the title, the folder, and each lane, step and arrow whose object has been closed. A step
// written halfway is not returned until its "}" arrives, so the live view never shows a broken box.

const ACTION = /"type"\s*:\s*"(create_diagram|generate_diagram)"/;

function strAt(s, key) {
  const m = s.match(new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`));
  if (!m) return null;
  try { return JSON.parse(`"${m[1]}"`); } catch { return m[1]; }
}
function numAt(s, key) {
  const m = s.match(new RegExp(`"${key}"\\s*:\\s*(-?\\d+)`));
  return m ? Number(m[1]) : null;
}

/** The finished items of the array that follows "key": [ ... — strings or objects. */
function itemsOf(s, key) {
  const m = new RegExp(`"${key}"\\s*:\\s*\\[`).exec(s);
  if (!m) return [];
  const out = [];
  let i = m.index + m[0].length;
  let depth = 0, inStr = false, esc = false, start = -1, strStart = -1;
  for (; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') {
        inStr = false;
        if (depth === 0 && strStart >= 0) {        // a plain string item ("Müştəri")
          try { out.push(JSON.parse(s.slice(strStart, i + 1))); } catch { /* skip */ }
          strStart = -1;
        }
      }
      continue;
    }
    if (c === '"') { inStr = true; if (depth === 0) strStart = i; continue; }
    if (c === '{' || c === '[') { if (depth === 0) start = i; depth++; continue; }
    if (c === '}' || c === ']') {
      if (depth === 0) break;                      // the array itself ended
      depth--;
      if (depth === 0 && start >= 0) {
        try { out.push(JSON.parse(s.slice(start, i + 1))); } catch { /* a broken item is skipped */ }
        start = -1;
      }
    }
  }
  return out;
}

/** { found, kind, title, subtitle, groupId, groupName, groupNo, lanes, nodes, edges } */
export function readLiveSpec(raw) {
  const text = String(raw || '');
  const m = ACTION.exec(text);
  if (!m) return { found: false, lanes: [], nodes: [], edges: [] };
  // the action object starts at the "{" before its "type"
  const open = text.lastIndexOf('{', m.index);
  const s = text.slice(open >= 0 ? open : m.index);
  return {
    found: true,
    kind: m[1],
    title: strAt(s, 'title'),
    subtitle: strAt(s, 'subtitle'),
    groupId: numAt(s, 'groupId'),
    groupName: strAt(s, 'groupName') || strAt(s, 'folder'),
    groupNo: strAt(s, 'groupNo'),
    lanes: itemsOf(s, 'lanes'),
    nodes: itemsOf(s, 'nodes'),
    edges: itemsOf(s, 'edges')
  };
}
