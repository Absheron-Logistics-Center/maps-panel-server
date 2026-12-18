// resolve.js: one Visio page → a flat list of items with page positions.
//
// Every reader (.vsdx, .vdx, binary .vsd) gives the same "sheet" objects. Here each sheet gets
// what it inherits from its master (cells, geometry, text, data), its place on the page through
// its group's transform, and its geometry normalised to 0..1 of its own box. Units stay Visio's:
// inches, y pointing up from the bottom of the page.

const n = (v, d = null) => {
  if (v == null || v === '') return d;
  const x = Number(v);
  return Number.isFinite(x) ? x : d;
};

export function cleanText(s) {
  if (s == null) return '';
  return String(s)
    .replace(/\uFFFC/g, '')                  // field placeholder
    .replace(/[\u2028\u2029\r\v]/g, '\n')    // Visio line / paragraph breaks
    .replace(/\u00AD/g, '')                  // soft hyphen
    .replace(/[ \t\u00A0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ---- 2D affine matrices: [a, b, c, d, e, f] → x' = a x + c y + e, y' = b x + d y + f
const I = [1, 0, 0, 1, 0, 0];
const mul = (m, k) => [
  m[0] * k[0] + m[2] * k[1], m[1] * k[0] + m[3] * k[1],
  m[0] * k[2] + m[2] * k[3], m[1] * k[2] + m[3] * k[3],
  m[0] * k[4] + m[2] * k[5] + m[4], m[1] * k[4] + m[3] * k[5] + m[5]
];
export const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

function localMatrix(pinX, pinY, locX, locY, angle, flipX, flipY) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const T1 = [1, 0, 0, 1, pinX, pinY];
  const R = [c, s, -s, c, 0, 0];
  const F = [flipX ? -1 : 1, 0, 0, flipY ? -1 : 1, 0, 0];
  const T2 = [1, 0, 0, 1, -locX, -locY];
  return mul(mul(mul(T1, R), F), T2);
}

// ---- geometry: rows normalised by the size of the sheet that wrote them
function normRows(geoms, w, h) {
  const W = w || 1, H = h || 1;
  const out = new Map();
  for (const g of geoms || []) {
    const sec = { ix: g.ix, del: !!g.del, cells: { ...(g.cells || {}) }, rows: new Map() };
    for (const [ix, r] of g.rows) {
      const c = r.cells || {};
      const rel = /^Rel/.test(r.t || '');
      const sx = v => (v == null ? null : rel ? n(v) : n(v) / W);
      const sy = v => (v == null ? null : rel ? n(v) : n(v) / H);
      const row = { t: r.t, del: !!r.del, cells: {} };
      const t = r.t || '';
      const xk = /Ellipse$|CubBez/.test(t) ? ['X', 'A', 'C'] : /Elliptical|QuadBez/.test(t) ? ['X', 'A'] : ['X'];
      const yk = /Ellipse$|CubBez/.test(t) ? ['Y', 'B', 'D'] : /Elliptical|QuadBez/.test(t) ? ['Y', 'B'] : ['Y'];
      for (const [k, v] of Object.entries(c)) {
        if (xk.includes(k)) row.cells[k] = sx(v);
        else if (yk.includes(k)) row.cells[k] = sy(v);
        else if (k === 'A' && r.t === 'ArcTo') row.cells[k] = n(v) / ((W + H) / 2);
        else row.cells[k] = v;
      }
      if (r.t === 'PolylineTo' && typeof c.A === 'string') row.poly = parsePolyline(c.A, W, H);
      sec.rows.set(ix, row);
    }
    out.set(g.ix, sec);
  }
  return out;
}

// POLYLINE(xType, yType, x1, y1, x2, y2, ...): type 0 = share of the width/height, 1 = inches
function parsePolyline(s, W, H) {
  const m = /POLYLINE\s*\(([^)]*)\)/i.exec(s);
  if (!m) return null;
  const v = m[1].split(',').map(x => Number(x.trim()));
  if (v.length < 4 || v.some(x => !Number.isFinite(x))) return null;
  const [xt, yt, ...pts] = v;
  const out = [];
  for (let i = 0; i + 1 < pts.length; i += 2) out.push([xt === 1 ? pts[i] / W : pts[i], yt === 1 ? pts[i + 1] / H : pts[i + 1]]);
  return out;
}

function mergeGeoms(base, own) {
  const out = new Map(base);
  for (const [ix, sec] of own) {
    const b = out.get(ix);
    if (!b) { out.set(ix, sec); continue; }
    const rows = new Map(b.rows);
    for (const [rix, r] of sec.rows) {
      const br = rows.get(rix);
      rows.set(rix, br ? { t: r.t || br.t, del: r.del, cells: { ...br.cells, ...r.cells }, poly: r.poly || br.poly } : r);
    }
    out.set(ix, { ix, del: sec.del, cells: { ...b.cells, ...sec.cells }, rows });
  }
  return [...out.values()]
    .filter(s => !s.del)
    .sort((a, b) => a.ix - b.ix)
    .map(s => ({
      noFill: s.cells.NoFill === '1' || s.cells.NoFill === 1 || s.cells.NoFill === true,
      noLine: s.cells.NoLine === '1' || s.cells.NoLine === 1 || s.cells.NoLine === true,
      noShow: s.cells.NoShow === '1' || s.cells.NoShow === 1 || s.cells.NoShow === true,
      rows: [...s.rows.entries()].filter(([, r]) => !r.del).sort((a, b) => a[0] - b[0]).map(([, r]) => ({ t: r.t, ...r.cells, poly: r.poly || null }))
    }))
    .filter(s => s.rows.length);
}

/**
 * doc: { masters: Map(id → { nameU, name, shapes: Map, top }) }
 * page: { width, height, sheets, connects }
 * → { width, height, items: [...], byId: Map, connects }
 */
export function resolvePage(doc, page) {
  const items = [];
  const byId = new Map();

  const visit = (sh, parent, parentM, inheritedMaster, depth) => {
    if (sh.del) return;
    const mid = sh.master != null ? String(sh.master) : inheritedMaster;
    const master = mid != null ? doc.masters?.get(String(mid)) : null;
    let ms = null;
    if (master) {
      if (sh.masterShape != null) ms = master.shapes.get(String(sh.masterShape)) || null;
      else if (sh.master != null) ms = master.top;
    }
    const cell = (k) => {
      const v = sh.cells[k];
      if (v != null && v !== '') return v;
      return ms ? ms.cells[k] : undefined;
    };
    const w = Math.abs(n(cell('Width'), 0));
    const h = Math.abs(n(cell('Height'), 0));
    const pinX = n(cell('PinX'), w / 2), pinY = n(cell('PinY'), h / 2);
    const locX = n(cell('LocPinX'), w / 2), locY = n(cell('LocPinY'), h / 2);
    const angle = n(cell('Angle'), 0);
    const flipX = n(cell('FlipX'), 0) === 1, flipY = n(cell('FlipY'), 0) === 1;
    const M = mul(parentM, localMatrix(pinX, pinY, locX, locY, angle, flipX, flipY));

    const corners = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => apply(M, x, y));
    const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
    const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };

    const bx = n(cell('BeginX')), by = n(cell('BeginY')), ex = n(cell('EndX')), ey = n(cell('EndY'));
    const is1D = bx != null && by != null && ex != null && ey != null && !sh.forced2D;
    const begin = is1D ? apply(parentM, bx, by) : null;
    const end = is1D ? apply(parentM, ex, ey) : null;

    const baseG = ms ? normRows(ms.geoms, Math.abs(n(ms.cells.Width, w)) || w, Math.abs(n(ms.cells.Height, h)) || h) : new Map();
    const geoms = mergeGeoms(baseG, normRows(sh.geoms, w, h));

    const rawText = sh.text != null ? sh.text : (ms?.text ?? null);
    const user = { ...(ms?.user || {}), ...(sh.user || {}) };
    const props = [];
    const seen = new Set();
    for (const p of [...(sh.props || []), ...(ms?.props || [])]) {
      const k = p.key || p.label;
      if (seen.has(k) && p.key !== 'comment') continue;
      seen.add(k);
      props.push(p);
    }

    const item = {
      id: String(sh.id),
      parentId: parent ? parent.id : null,
      depth,
      type: sh.type || 'Shape',
      name: sh.nameU || sh.name || '',
      masterName: master ? (master.nameU || master.name || '') : '',
      masterNameLocal: master ? (master.name || '') : '',
      text: cleanText(rawText),
      hideText: n(cell('HideText'), 0) === 1,
      w, h, box, M, angle,
      cx: apply(M, w / 2, h / 2)[0], cy: apply(M, w / 2, h / 2)[1],
      is1D, begin, end,
      geoms,
      fill: cell('FillForegnd') ?? null,
      fillPattern: n(cell('FillPattern'), 1),
      fillTrans: n(cell('FillForegndTrans'), 0),
      line: cell('LineColor') ?? null,
      linePattern: n(cell('LinePattern'), 1),
      lineWeight: n(cell('LineWeight'), 0.01),
      rounding: n(cell('Rounding'), 0),
      beginArrow: n(cell('BeginArrow'), 0),
      endArrow: n(cell('EndArrow'), 0),
      charColor: cell('Char.Color') ?? null,
      charSize: n(cell('Char.Size'), null),
      user, props,
      foreign: sh.type === 'Foreign',
      children: []
    };
    items.push(item);
    byId.set(item.id, item);
    if (parent) parent.children.push(item);
    for (const c of sh.children || []) visit(c, item, M, mid, depth + 1);
  };
  for (const s of page.sheets || []) visit(s, null, I, null, 0);
  return { width: page.width, height: page.height, items, byId, connects: page.connects || [] };
}

function arcThrough(a, m, b) {
  const d = 2 * (a[0] * (m[1] - b[1]) + m[0] * (b[1] - a[1]) + b[0] * (a[1] - m[1]));
  if (Math.abs(d) < 1e-9) return null;
  const sq = (p) => p[0] * p[0] + p[1] * p[1];
  const ux = (sq(a) * (m[1] - b[1]) + sq(m) * (b[1] - a[1]) + sq(b) * (a[1] - m[1])) / d;
  const uy = (sq(a) * (b[0] - m[0]) + sq(m) * (a[0] - b[0]) + sq(b) * (m[0] - a[0])) / d;
  const r = Math.hypot(a[0] - ux, a[1] - uy);
  const ang = (p) => Math.atan2(p[1] - uy, p[0] - ux);
  const t0 = ang(a), tm = ang(m);
  let t1 = ang(b);
  // go the way that passes the control point
  const norm = (t) => ((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const ccw = norm(tm - t0) < norm(t1 - t0);
  let sweep = ccw ? norm(t1 - t0) : -norm(t0 - t1);
  if (!sweep) sweep = 2 * Math.PI;
  const steps = Math.max(4, Math.min(32, Math.ceil(Math.abs(sweep) / 0.2)));
  const out = [];
  for (let i = 1; i <= steps; i++) { const t = t0 + (sweep * i) / steps; out.push([ux + r * Math.cos(t), uy + r * Math.sin(t)]); }
  void t1;
  return out;
}

/** The visible geometry of an item, as SVG path data in page inches (y up). */
export function itemPath(it) {
  const parts = [];
  for (const g of it.geoms) {
    if (g.noShow) continue;
    let d = '';
    let cur = [0, 0], start = null;
    const P = (x, y) => apply(it.M, x * it.w, y * it.h);
    const f = (p) => `${p[0].toFixed(4)} ${p[1].toFixed(4)}`;
    for (const r of g.rows) {
      const t = r.t || '';
      const X = n(r.X), Y = n(r.Y);
      if (t === 'MoveTo' || t === 'RelMoveTo') {
        if (X == null || Y == null) continue;
        cur = P(X, Y); start = cur; d += `M${f(cur)}`;
      } else if (t === 'LineTo' || t === 'RelLineTo' || t === 'SplineStart' || t === 'SplineKnot' || t === 'NURBSTo') {
        if (X == null || Y == null) continue;
        if (!start) { start = cur; d += `M${f(cur)}`; }
        cur = P(X, Y); d += `L${f(cur)}`;
      } else if (t === 'PolylineTo') {
        if (!start) { start = cur; d += `M${f(cur)}`; }
        for (const [px, py] of r.poly || []) { const p = P(px, py); d += `L${f(p)}`; }
        if (X != null && Y != null) { cur = P(X, Y); d += `L${f(cur)}`; }
      } else if (t === 'ArcTo') {
        if (X == null || Y == null) continue;
        if (!start) { start = cur; d += `M${f(cur)}`; }
        const end = P(X, Y);
        const bow = (n(r.A, 0) || 0) * ((it.w + it.h) / 2);
        if (Math.abs(bow) < 1e-6) d += `L${f(end)}`;
        else {
          const mx = (cur[0] + end[0]) / 2, my = (cur[1] + end[1]) / 2;
          const dx = end[0] - cur[0], dy = end[1] - cur[1];
          const len = Math.hypot(dx, dy) || 1;
          // Visio bow: positive bulges to the right of the travel direction (y up)
          const cxp = mx + (dy / len) * bow * 2, cyp = my - (dx / len) * bow * 2;
          d += `Q${f([cxp, cyp])} ${f(end)}`;
        }
        cur = end;
      } else if (t === 'EllipticalArcTo' || t === 'RelEllipticalArcTo') {
        if (X == null || Y == null) continue;
        if (!start) { start = cur; d += `M${f(cur)}`; }
        const end = P(X, Y);
        const A = n(r.A), B = n(r.B);
        if (A == null || B == null) d += `L${f(end)}`;
        else {
          // the arc through start, its control point and end, traced as short lines
          const pts = arcThrough(cur, P(A, B), end);
          d += pts ? pts.map(q => `L${f(q)}`).join('') : `L${f(end)}`;
        }
        cur = end;
      } else if (t === 'RelCubBezTo') {
        if (X == null || Y == null) continue;
        if (!start) { start = cur; d += `M${f(cur)}`; }
        const end = P(X, Y);
        const c1 = P(n(r.A, X), n(r.B, Y)), c2 = P(n(r.C, X), n(r.D, Y));
        d += `C${f(c1)} ${f(c2)} ${f(end)}`;
        cur = end;
      } else if (t === 'RelQuadBezTo') {
        if (X == null || Y == null) continue;
        if (!start) { start = cur; d += `M${f(cur)}`; }
        const end = P(X, Y);
        d += `Q${f(P(n(r.A, X), n(r.B, Y)))} ${f(end)}`;
        cur = end;
      } else if (t === 'Ellipse') {
        const cx = n(r.X), cy = n(r.Y), ax = n(r.A), ay = n(r.B), bx = n(r.C), byy = n(r.D);
        if ([cx, cy, ax, ay, bx, byy].some(v => v == null)) continue;
        const c = P(cx, cy), a = P(ax, ay), b = P(bx, byy);
        const ra = [a[0] - c[0], a[1] - c[1]], rb = [b[0] - c[0], b[1] - c[1]];
        const pt = (k) => [c[0] + ra[0] * Math.cos(k) + rb[0] * Math.sin(k), c[1] + ra[1] * Math.cos(k) + rb[1] * Math.sin(k)];
        d += `M${f(pt(0))}`;
        for (let i = 1; i <= 32; i++) d += `L${f(pt((i / 32) * Math.PI * 2))}`;
        d += 'Z';
      }
    }
    if (d) parts.push({ d, noFill: g.noFill, noLine: g.noLine });
  }
  return parts;
}
