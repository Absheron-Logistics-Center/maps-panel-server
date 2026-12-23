// selfcheck/checks.js
// Everything the self-check looks at after a new version is installed. It only READS: it never
// saves, moves or deletes anything. Each check gives { status: 'ok' | 'warn' | 'fail', detail }.
//
//   Server      every main page of the server answers (diagrams, reports, settings, AI, ...)
//   per diagram it opens; every box is drawn right; every arrow starts and ends on its boxes;
//               every lane title fits; Çap et (whole sheet, cut into pages, portrait) is built;
//               the Word picture, the Excel file and the JSON file are built
//
// A check that throws (like "printParts is not defined") is a failure with that message.
import { api } from '../api/client.js';
import { templatesApi } from '../api/templatesClient.js';
import { jobsApi } from '../api/jobsClient.js';
import { pdfsApi } from '../api/pdfsClient.js';
import { aiApi } from '../api/aiClient.js';
import { systemApi } from '../api/systemClient.js';
import { nodeView, SHAPES } from '../components/nodeStyle.js';
import { allEdgePoints, endpointOffsets, effectiveVia, stalePaths, anchor } from '../components/DiagramCanvas.jsx';
import { buildDiagramSvg, buildPrintHtml } from '../components/diagramExport.js';
import { buildPrintPages } from '../components/printDiagramSvg.js';
import { laneLabelLayout, LANE_FONT_MIN, LANE_FONT_MAX } from '../components/laneLabelLayout.js';
import { diagramWorkbookBytes } from '../components/excel.js';

const ok = (detail = '') => ({ status: 'ok', detail });
const warn = (detail) => ({ status: 'warn', detail });
const fail = (detail) => ({ status: 'fail', detail });
const finite = (...v) => v.every(n => typeof n === 'number' && Number.isFinite(n));

/* ---------------- server ---------------- */
const SERVER = [
  ['Sağlamlıq', () => api.getHealth()],
  ['Hesabım', () => api.me()],
  ['İş axışları siyahısı', () => api.listProcesses()],
  ['Parametrlər', () => api.getSettings()],
  ['Yazılar (labels)', () => api.getLabels()],
  ['Hesabat: iş axışları', () => api.listSheets('diagrams')],
  ['Hesabat: şablonlar', () => api.listSheets('templates')],
  ['Hesabat: vəzifə təlimatları', () => api.listSheets('jobs')],
  ['Şablonlar', () => templatesApi.list()],
  ['Vəzifə təlimatları', () => jobsApi.list()],
  ['Normativ sənədlər (PDF)', () => pdfsApi.list()],
  ['Hesablar', () => api.listUsers()],
  ['Fəaliyyət', () => api.activity(1)],
  ['İnterfeys versiyası', () => systemApi.myUi()],
  ['Yeniləmə pəncərəsi', () => systemApi.overview()],
  ['AI: öyrənmə qovluğu', () => aiApi.learn()],
  ['AI: limitlər', () => aiApi.limits()],
  ['AI: söhbətlər', () => aiApi.chats()]
];

export function serverChecks() {
  return SERVER.map(([name, call]) => ({
    group: 'Server', name,
    run: async () => {
      const t = performance.now();
      const r = await call();
      const ms = Math.round(performance.now() - t);
      if (r == null) return fail('boş cavab');
      return ms > 8000 ? warn(`yavaş: ${ms} ms`) : ok(`${ms} ms`);
    }
  }));
}

/* ---------------- one diagram ---------------- */
// is a point on the border of a box (with a little room)?
function onBorder(p, n, tol = 3) {
  const x0 = n.x, y0 = n.y, x1 = n.x + n.w, y1 = n.y + n.h;
  const inOuter = p.x >= x0 - tol && p.x <= x1 + tol && p.y >= y0 - tol && p.y <= y1 + tol;
  const inInner = p.x > x0 + tol && p.x < x1 - tol && p.y > y0 + tol && p.y < y1 - tol;
  return inOuter && !inInner;
}
// does a straight piece of an arrow go through the inside of a box?
function crossesBox(a, b, n) {
  const pad = 4;
  const x0 = n.x + pad, y0 = n.y + pad, x1 = n.x + n.w - pad, y1 = n.y + n.h - pad;
  if (x1 <= x0 || y1 <= y0) return false;
  if (a.y === b.y) return a.y > y0 && a.y < y1 && Math.max(a.x, b.x) > x0 && Math.min(a.x, b.x) < x1;
  if (a.x === b.x) return a.x > x0 && a.x < x1 && Math.max(a.y, b.y) > y0 && Math.min(a.y, b.y) < y1;
  return false;
}
const noNaN = (s) => !/NaN|undefined|Infinity/.test(s);

/** the checks of one loaded diagram */
export function diagramChecks(d, label) {
  const g = label;
  const out = [];
  const nodes = d.nodes || [], lanes = d.lanes || [], edges = d.edges || [];
  const byId = new Map(nodes.map(n => [String(n.id), n]));
  const nm = id => (String(id ?? '').trim() ? String(id).trim() : '(nömrəsiz)');

  out.push({ group: g, name: 'Açılır', run: () => (Array.isArray(d.nodes) && Array.isArray(d.lanes) ? ok(`${nodes.length} fiqur, ${edges.length} ox, ${lanes.length} panel`) : fail('fiqur və ya panel siyahısı yoxdur')) });

  // boxes
  const seen = new Set();
  nodes.forEach(n => {
    out.push({
      group: g, name: `Fiqur ${nm(n.id)}`,
      run: () => {
        if (seen.has(String(n.id))) return fail('bu nömrə iki dəfə var');
        seen.add(String(n.id));
        if (!finite(n.x, n.y, n.w, n.h)) return fail('yeri və ya ölçüsü rəqəm deyil');
        if (n.w <= 0 || n.h <= 0) return fail('ölçüsü sıfırdır');
        const v = nodeView(n);
        if (n.type && !SHAPES.includes(n.type) && n.type !== 'stroke' && n.type !== 'dashed') return warn(`naməlum forma "${n.type}", ${v.shape} kimi çəkilir`);
        if (!String(n.text || '').trim()) return warn('mətni boşdur');
        return ok(v.shape);
      }
    });
  });

  // arrows, routed exactly as the canvas does
  let pts = null, offs = null, routeErr = null;
  try {
    const stale = stalePaths(d);
    offs = endpointOffsets(d);
    pts = allEdgePoints(d, (e, i, a, b) => effectiveVia(e, a, b) || stale[i] || null, offs);
  } catch (e) { routeErr = e; }
  // an arrow end is right when it is the editor's own attach point of that side (slanted shapes:
  // on the slanted edge), or anywhere on the box's edge (a nearly level line is drawn straight)
  const near = (p, q) => q && Math.hypot(p.x - q.x, p.y - q.y) <= 2.5;
  // 1.9.48: a nearly level arrow is made straight by sliding its end along the shape's own
  // (slanted / curved) edge: that end is right when it is the attach point at its own height
  const slid = (p, n, side) => {
    const across = side === 'left' || side === 'right' ? p.y - (n.y + n.h / 2) : p.x - (n.x + n.w / 2);
    return near(p, anchor(n, side, across));
  };
  edges.forEach((e, i) => {
    out.push({
      group: g, name: `Ox ${nm(e.from)} → ${nm(e.to)}`,
      run: () => {
        if (routeErr) throw routeErr;
        const a = byId.get(String(e.from)), b = byId.get(String(e.to));
        if (!a || !b) return warn(`${nm(!a ? e.from : e.to)} nömrəli fiqur yoxdur, ox çəkilmir`);
        const p = pts[i];
        if (!p || p.length < 2) return fail('xətt qurulmadı');
        if (!p.every(q => finite(q.x, q.y))) return fail('xəttin nöqtəsi rəqəm deyil');
        const o = offs?.[i] || { fromOff: 0, toOff: 0 };
        const p0 = p[0], p1 = p[p.length - 1];
        if (!near(p0, anchor(a, e.s || 'right', o.fromOff)) && !slid(p0, a, e.s || 'right') && !onBorder(p0, a)) return fail(`fiqur ${nm(a.id)}-in kənarından başlamır`);
        if (!near(p1, anchor(b, e.e || 'left', o.toOff)) && !slid(p1, b, e.e || 'left') && !onBorder(p1, b)) return fail(`fiqur ${nm(b.id)}-in kənarında bitmir`);
        // a tiny sideways step between two parallel pieces (looks like a glitch)
        for (let k = 1; k + 2 < p.length; k++) {
          const len = Math.hypot(p[k + 1].x - p[k].x, p[k + 1].y - p[k].y);
          if (len > 0 && len < 6) {
            const par = (u, v, w, z) => (u.x === v.x && w.x === z.x) || (u.y === v.y && w.y === z.y);
            if (par(p[k - 1], p[k], p[k + 1], p[k + 2])) {
              const at = p.map(q => `${Math.round(q.x)},${Math.round(q.y)}`).join(' → ');
              return warn(`xəttdə ${Math.round(len)} px-lik kiçik pillə var (${at})`);
            }
          }
        }
        for (let k = 0; k + 1 < p.length; k++) {
          const hit = nodes.find(n => n !== a && n !== b && crossesBox(p[k], p[k + 1], n));
          if (hit) return warn(`fiqur ${nm(hit.id)}-in üstündən keçir`);
        }
        return ok(`${p.length - 1} hissə`);
      }
    });
  });

  // lane titles
  lanes.forEach((l, i) => {
    out.push({
      group: g, name: `Panel "${String(l.label || i + 1).replace(/\s+/g, ' ').slice(0, 40)}"`,
      run: () => {
        if (!finite(l.y, l.h) || l.h <= 0) return fail('hündürlüyü düzgün deyil');
        const r = laneLabelLayout(l.label, l.h);
        if (!r || !r.lines.length) return fail('adı yerləşdirilmədi');
        if (r.size < LANE_FONT_MIN || r.size > LANE_FONT_MAX) return fail(`yazı ölçüsü ${r.size}`);
        return r.size === LANE_FONT_MIN && r.lines.length * r.size * 1.3 > 48 ? warn('ad panelə tam sığmır') : ok(`${r.size}px, ${r.lines.length} sətir`);
      }
    });
  });

  // outputs
  out.push({ group: g, name: 'Çap et: bütöv (albom)', run: () => { const h = buildPrintHtml(d, { orientation: 'landscape', split: false }); return h.includes('<svg') && noNaN(h) ? ok() : fail('səhifə düzgün qurulmadı'); } });
  out.push({ group: g, name: 'Çap et: səhifələrə böl (albom)', run: () => { const r = buildPrintPages(d, { orientation: 'landscape', split: true }); if (!r.pages.length) return fail('səhifə yoxdur'); if (!r.pages.every(s => s.includes('<svg') && noNaN(s))) return fail('səhifə düzgün qurulmadı'); return ok(`${r.pages.length} səhifə`); } });
  out.push({ group: g, name: 'Çap et: portret', run: () => { const h = buildPrintHtml(d, { orientation: 'portrait', split: true }); return h.includes('<svg') && noNaN(h) ? ok() : fail('səhifə düzgün qurulmadı'); } });
  out.push({ group: g, name: 'Word / PDF şəkli', run: () => { const { svg } = buildDiagramSvg(d); return svg.includes('<svg') && noNaN(svg) ? ok() : fail('şəkil düzgün qurulmadı'); } });
  out.push({ group: g, name: 'Excel faylı', run: () => { const b = diagramWorkbookBytes(d); return b && b.byteLength > 1000 ? ok(`${Math.round(b.byteLength / 1024)} KB`) : fail('fayl boşdur'); } });
  out.push({ group: g, name: 'JSON faylı', run: () => { const j = JSON.parse(JSON.stringify(d)); return (j.nodes || []).length === nodes.length ? ok() : fail('məlumat itir'); } });
  return out;
}
