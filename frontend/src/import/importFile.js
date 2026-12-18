// importFile.js: any file the "Diaqram yüklə" window accepts → the diagrams in it.
//   Visio .vsdx .vsdm .vstx .vstm .vssx .vssm .vsd .vdw .vst .vss .vdx .vtx .vsx
//   JSON from this panel (one diagram, or a whole folder export)
//   Excel from this panel (or its template)
// The type is decided by the file's first bytes, not only by its extension, so a renamed
// file is still read right.
import { continuedRuns, mergePages, compactLanes } from './mergePages.js';
import { readVsdx } from './visio/vsdx.js';
import { readVsd } from './visio/vsd.js';
import { readVdx } from './visio/vdx.js';
import { convertPage } from './toDiagram.js';
import { pageSvg } from './visio/preview.js';
import { importDiagramFromExcel } from '../components/excel.js';
import { importDiagramFromJson } from '../components/diagramExport.js';
import JSZip from 'jszip';

export const ACCEPT = '.vsdx,.vsdm,.vsd,.vdw,.vdx,.vstx,.vstm,.vst,.vtx,.vssx,.vssm,.vss,.vsx,.json,.xlsx,.xls';
export const FORMAT_HINT = 'Visio (.vsdx, .vsdm, .vsd, .vdw, .vdx, şablonlar), JSON və ya Excel';

const stem = (name) => String(name || '').replace(/\.[^.]+$/, '');

async function sniff(file) {
  const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const ext = (String(file.name).match(/\.([^.]+)$/) || [])[1]?.toLowerCase() || '';
  if (head[0] === 0x50 && head[1] === 0x4b) {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    if (zip.file('visio/document.xml') || Object.keys(zip.files).some(n => /^visio\//.test(n))) return 'vsdx';
    if (zip.file('xl/workbook.xml')) return 'excel';
    return 'zip';
  }
  if (head[0] === 0xd0 && head[1] === 0xcf) return /^(xls)$/.test(ext) ? 'excel' : 'vsd';
  const text = new TextDecoder('utf-8').decode(head).replace(/^\uFEFF/, '').trimStart();
  if (text.startsWith('{') || text.startsWith('[')) return 'json';
  if (text.startsWith('<')) return 'vdx';
  if (/^(vsd|vdw|vst|vss)$/.test(ext)) return 'vsd';
  return ext === 'json' ? 'json' : ext.startsWith('xls') ? 'excel' : 'unknown';
}

/**
 * → { kind, fileName, pages: [{ key, name, title, diagram, stats, warnings, notes, original }], warnings }
 * opts: { measure(node, text) → height, keepColors }
 */
// Visio's own placeholder in an empty title box: not a real title
const PLACEHOLDER_TITLE = /^(title|başlıq|başlıq daxil edin|заголовок|titel|titre|título)$/i;

export async function readImportFile(file, opts = {}) {
  const kind = await sniff(file);
  const fileName = file.name;
  if (kind === 'unknown' || kind === 'zip') throw new Error(`Bu fayl tanınmadı. Qəbul edilir: ${FORMAT_HINT}.`);

  if (kind === 'json') {
    const raw = JSON.parse(await file.text());
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.diagrams) ? raw.diagrams : null;
    if (list) {
      return {
        kind, fileName, warnings: [],
        pages: list.filter(d => d && typeof d === 'object').map((d, i) => ({
          key: `j${i}`, name: d.title || `Diaqram ${i + 1}`, title: d.title || `${stem(fileName)} ${i + 1}`,
          subtitle: d.subtitle || '',
          diagram: { width: d.width || 2200, height: d.height || 900, theme: d.theme, lanes: d.lanes || [], nodes: d.nodes || [], edges: d.edges || [] },
          stats: { nodes: (d.nodes || []).length, edges: (d.edges || []).length, lanes: (d.lanes || []).length },
          warnings: [], notes: []
        }))
      };
    }
    const d = await importDiagramFromJson(file);
    return { kind, fileName, warnings: [], pages: [{ key: 'j0', name: d.title, title: d.title, subtitle: d.subtitle || '', diagram: d, stats: { nodes: d.nodes.length, edges: d.edges.length, lanes: d.lanes.length }, warnings: [], notes: [] }] };
  }

  if (kind === 'excel') {
    const d = await importDiagramFromExcel(file);
    return { kind, fileName, warnings: [], pages: [{ key: 'x0', name: d.title, title: d.title, subtitle: d.subtitle || '', diagram: d, stats: { nodes: d.nodes.length, edges: d.edges.length, lanes: d.lanes.length }, warnings: [], notes: [] }] };
  }

  // ---- Visio ----
  let doc;
  if (kind === 'vsdx') doc = await readVsdx(await file.arrayBuffer());
  else if (kind === 'vdx') doc = readVdx(await file.text());
  else doc = readVsd(await file.arrayBuffer());

  const fgPages = doc.pages.filter(p => !p.background);
  const warnings = [];
  if (!fgPages.length) {
    if (doc.masters?.size) throw new Error('Bu fayl Visio trafaret kitabxanasıdır (yalnız formalar, səhifə yoxdur). Diaqramı olan .vsdx/.vsd faylı seçin.');
    throw new Error('Visio faylında səhifə yoxdur.');
  }
  const pages = [];
  for (const p of fgPages) {
    try {
      const r = convertPage(doc, p, opts);
      if (!r.diagram.nodes.length) { warnings.push(`"${p.name}" səhifəsində addım tapılmadı, atlandı.`); continue; }
      let original = '';
      try { original = pageSvg(doc, p); } catch { /* the preview is a nicety */ }
      const multi = fgPages.length > 1;
      pages.push({
        key: `p${p.id}`,
        name: p.nameLocal || p.name,
        title: (r.title && !PLACEHOLDER_TITLE.test(r.title.trim()) ? r.title : '') || (multi ? `${stem(fileName)}: ${p.nameLocal || p.name}` : stem(fileName)),
        subtitle: '',
        diagram: compactLanes(r.diagram),
        stats: r.stats,
        warnings: r.warnings,
        notes: r.notes,
        autoIds: r.autoIds || [],
        original
      });
    } catch (e) {
      warnings.push(`"${p.name}" səhifəsi oxunmadı: ${e.message}`);
    }
  }
  if (!pages.length) throw new Error(warnings[0] || 'Faylda diaqrama çevriləcək addım tapılmadı.');
  // pages that continue each other (empty "Başqa səhifəyə" markers at the cut) become one diagram
  const runs = pages.length > 1 ? continuedRuns(pages) : [[0]];
  const canJoin = runs.some(r => r.length > 1);
  const out = canJoin && opts.join !== false ? runs.map(r => mergePages(r.map(i => pages[i]))) : pages;
  return { kind, fileName, format: doc.format, version: doc.version, pages: out, warnings, canJoin, joined: canJoin && opts.join !== false };
}
