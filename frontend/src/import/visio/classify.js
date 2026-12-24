// classify.js: what a Visio shape is in a process map.
//   role: 'lane' | 'container' | 'frame' | 'skip' | 'connector' | 'node' | 'text' | 'image' | 'group'
//   type (for nodes): one of the editor's shapes (pill, rect, diamond, ...)
// Master names are read first (the English "universal" name, plus common local names), then
// Visio's own shape categories (Swimlane, CFF Container, Phase...), and when a shape has no
// master its geometry decides (ellipse, diamond, parallelogram, hexagon...).

const base = (s) => String(s || '').toLowerCase().replace(/\.\d+$/, '').trim();

const TYPE_BY_NAME = [
  [/^(start\/end|terminator|start|end|stop|begin|başla|bitir|son|başlanğıc|начало|конец|начало\/конец|terminal|anfang\/ende|start\/ende)$/, 'pill'],
  [/(start|end|intermediate|boundary)? ?event$|^circle$|^ellipse$|^ring$/, 'pill'],
  [/^(on-page reference|reference)$/, 'circle'],
  [/^(decision|gateway|exclusive gateway|inclusive gateway|parallel gateway|condition|şərt|qərar|решение|entscheidung|karar|décision|decisión)/, 'diamond'],
  [/^(data|data \(io\)|input\/output|i\/o|data input|daten|данные|veri)$/, 'parallelogram'],
  [/^(predefined process|subprocess|sub-process|collapsed sub-process|alt proses|подпроцесс|unterprozess)$/, 'subprocess'],
  [/^manual input$/, 'manualinput'],
  [/^(multiple documents|multi-document)$/, 'documents'],
  [/^(document|sənəd|документ|dokument|belge)$/, 'document'],
  [/^preparation$/, 'preparation'],
  [/^delay$/, 'delay'],
  [/^manual operation$/, 'trapezoid'],
  [/^off-page reference$/, 'offpage'],
  [/^extract$/, 'extract'],
  [/^(merge|collate)$/, 'triangledown'],
  [/^direct data$/, 'directdata'],   // 2.2.9
  [/^(database|magnetic disk|data store)$/, 'database'],
  [/^internal storage$/, 'storage'],
  [/^card$/, 'card'],
  [/^paper tape$/, 'papertape'],
  [/^multiple process(es)?$/, 'processes'],
  [/^message to user$/, 'msgto'],
  [/^message from user$/, 'msgfrom'],
  [/^display$/, 'display'],
  [/^loop limit$/, 'looplimit'],
  [/^(stored data|external data)$/, 'roundright'],
  [/^(process|task|activity|step|rectangle|rounded rectangle|box|square|proses|addım|процесс|prozess|süreç|processus|proceso)$/, 'rect']
];

const LANE_NAME = /^(swimlane|swimlane \(vertical\)|functional band|band|lane|pool \/ lane|pool|kulvar|дорожка|schwimmbahn|zolaq)$/;
const FRAME_NAME = /^(cff container|cross-functional flowchart|cross functional flowchart)$/;
const SKIP_NAME = /^(phase|separator|phase list|swimlane list|cff list|legend|title block|scale|section header|sled|reverse|border|background|.*background.*|center gradient|tip pane|callout)$/;
const CONNECTOR_NAME = /connector|^line|arrow|verbinder|соединит|bağlay|ox$/;

export function nodeTypeFromName(it) {
  for (const nm of [base(it.masterName), base(it.masterNameLocal), base(it.name)]) {
    if (!nm) continue;
    for (const [re, t] of TYPE_BY_NAME) if (re.test(nm)) return t;
  }
  return null;
}

/** Shape from geometry (normalised 0..1, y up). */
export function nodeTypeFromGeometry(it) {
  const secs = it.geoms.filter(g => !g.noShow);
  if (!secs.length) return null;
  const rows = secs.flatMap(g => g.rows);
  if (rows.length === 1 && rows[0].t === 'Ellipse') return 'pill';
  const pts = [];
  let arcs = 0;
  const arcAt = { left: 0, right: 0, top: 0, bottom: 0 };
  let prev = null;
  for (const r of secs[0].rows) {
    const x = Number(r.X), y = Number(r.Y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const curved = (r.t === 'ArcTo' && Math.abs(Number(r.A) || 0) > 0.01) || /Elliptical|Bez|NURBS|Spline|Polyline/.test(r.t || '');
    if (curved && prev) {
      arcs++;
      const mx = (prev[0] + x) / 2, my = (prev[1] + y) / 2;
      if (mx < 0.25) arcAt.left++; else if (mx > 0.75) arcAt.right++;
      if (my < 0.25) arcAt.bottom++; else if (my > 0.75) arcAt.top++;
    }
    if (r.t === 'Ellipse') arcs += 4;
    const p = [x, y];
    if (!prev || Math.hypot(prev[0] - x, prev[1] - y) > 0.01) pts.push(p);
    prev = p;
  }
  if (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.02) pts.pop();
  const near = (p, q, tol = 0.12) => Math.hypot(p[0] - q[0], p[1] - q[1]) < tol;
  const all = (targets) => targets.every(t => pts.some(p => near(p, t)));
  if (arcs) {
    if (arcAt.left && arcAt.right) return 'pill';
    if (arcAt.bottom && !arcAt.top && !arcAt.left && !arcAt.right) return 'document';
    if (arcAt.right && !arcAt.left) return 'delay';
    if (arcAt.top && arcAt.bottom) return 'roundright';
    return 'rect';
  }
  if (pts.length === 4) {
    if (all([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]])) return 'diamond';
    if (all([[0, 0], [1, 0], [1, 1], [0, 1]])) return (it.rounding && it.rounding >= Math.min(it.w, it.h) * 0.4) ? 'pill' : 'rect';
    const top = pts.filter(p => p[1] > 0.9), bottom = pts.filter(p => p[1] < 0.1);
    if (top.length === 2 && bottom.length === 2) {
      const tw = Math.abs(top[0][0] - top[1][0]), bw = Math.abs(bottom[0][0] - bottom[1][0]);
      const tMin = Math.min(top[0][0], top[1][0]), bMin = Math.min(bottom[0][0], bottom[1][0]);
      if (Math.abs(tw - bw) < 0.1 && Math.abs(tMin - bMin) > 0.08) return 'parallelogram';
      if (Math.abs(tw - bw) >= 0.1) return 'trapezoid';
    }
    const ys = pts.map(p => p[1]).sort((a, b) => a - b);
    if (ys[0] < 0.05 && ys[1] < 0.05 && ys[2] > 0.6 && ys[3] > 0.95 && ys[2] < 0.95) return 'manualinput';
  }
  if (pts.length === 3) return 'triangledown';
  if (pts.length === 6) return 'preparation';
  return 'rect';
}

const cats = (it) => String(it.user?.msvShapeCategories || '').split(';').map(s => s.trim().toLowerCase()).filter(Boolean);
// a shape shows nothing but its text when it has no geometry, or neither its fill nor its line is drawn
const hasVisibleGeom = (it) => {
  const vis = it.geoms.filter(g => !g.noShow && !(g.noFill && g.noLine));
  if (!vis.length) return false;
  const noLine = it.linePattern === 0 || vis.every(g => g.noLine);
  const noFill = it.fillPattern === 0 || vis.every(g => g.noFill);
  return !(noLine && noFill);
};

/** First non-empty text inside a group (lane headers, container titles). */
export function innerText(it) {
  if (it.text) return it.text;
  for (const c of it.children || []) { const t = innerText(c); if (t) return t; }
  return '';
}

export function classify(it, { connected }) {
  const c = cats(it);
  const nm = base(it.masterName) || base(it.name);
  if (it.type === 'Guide') return { role: 'skip', why: 'guide' };
  // this panel's own Visio export: a lane row is a plain shape named "Panel: <lane>", its coloured
  // title rail "Panel adı: <lane>" (the lane's name is on the row, the rail is decoration)
  const own = String(it.name || it.nameU || '');
  if (!it.masterName && /^Panel: /.test(own)) return { role: 'lane', label: own.slice(7).trim() };
  if (!it.masterName && /^Panel adı: /.test(own)) return { role: 'skip', why: 'decor' };
  if (c.includes('swimlane') || LANE_NAME.test(nm)) return { role: 'lane' };
  if (c.includes('cff container') || FRAME_NAME.test(nm)) return { role: 'frame' };
  if (c.includes('phase') || c.includes('cff list') || /^(phase|separator|phase list|swimlane list|cff list)$/.test(nm)) return { role: 'skip', why: 'decor' };
  if (SKIP_NAME.test(nm)) return it.text ? { role: 'text' } : (it.type === 'Group' && innerText(it) ? { role: 'group' } : { role: 'skip', why: 'decor' });
  if (it.user?.msvStructureType && /container/i.test(it.user.msvStructureType) || c.includes('containerstyledefaults') || c.includes('container')) return { role: 'container' };
  if (it.is1D) return { role: 'connector' };
  if (it.foreign) return { role: 'image' };
  const byName = nodeTypeFromName(it);
  if (it.type === 'Group' && !it.masterName && !it.text) return { role: 'group' };
  // a group dropped from a stencil (Router, Mail server, ...) is one thing, not its parts
  // (a BPMN event is drawn as a group too, but its stencil name "End Event" is not its text)
  if (it.type === 'Group' && it.masterName) return { role: 'node', type: byName || 'rect', named: !/event$/.test(nm) };
  if (byName) return { role: 'node', type: byName };
  if (!hasVisibleGeom(it)) {
    if (it.type === 'Group' && it.children.length) return { role: 'group' };
    return it.text ? { role: 'text' } : { role: 'skip', why: 'empty' };
  }
  const t = nodeTypeFromGeometry(it) || 'rect';
  // a filled-less line drawing with no text and no arrows to it is decoration (brackets, rules)
  const filled = it.geoms.some(g => !g.noShow && !g.noFill) && it.fillPattern !== 0;
  if (!it.text && !connected && !filled) return { role: 'skip', why: 'decor' };
  return { role: 'node', type: t };
}

export const isConnectorName = (it) => CONNECTOR_NAME.test(base(it.masterName) || base(it.name));
