// groupHesabat.js: download the İş axışları hesabatı of ONE folder (and its
// subfolders) instead of the whole table: as Excel (same columns as the full
// hesabat export, so it imports back the same way) or as a Word document.
//
// One line per diagram the folder really has, in the order İş axışları shows them
// (the same count as on the screen):
//   - the hesabat row linked to that diagram, or else
//   - a hesabat row with the same name that is not linked to anything, or else
//   - a line made from the diagram itself (name, number, status), when the hesabat has none.
// Rows of the hesabat that only share the "Struktur adı" but are not diagrams in
// the folder (planned work, not drawn yet) are not included.
import JSZip from 'jszip';
import { api } from '../api/client.js';
import { exportSheetToExcel } from './sheetsExcel.js';
import { PROCESS_STATUS_META } from './Status.jsx';

const fold = (v) => String(v ?? '').trim().toLocaleLowerCase('az').replace(/\s+/g, ' ');

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}
function safeName(s) {
  return String(s || 'hesabat').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80);
}

/**
 * folders:    the folder and every subfolder (objects with id, name)
 * diagrams:   the diagrams to list, already in screen order (objects with id, title, subtitle, status, groupId)
 * t, tByText: interface labels (renamed statuses and column names stay renamed)
 */
export async function loadGroupHesabat({ folders, diagrams, t, tByText }) {
  const res = await api.listSheets('diagrams');
  const all = res?.items || [];
  const byLink = new Map();
  all.forEach(r => { if (r.itemId != null && !byLink.has(Number(r.itemId))) byLink.set(Number(r.itemId), r); });
  const unlinkedByTitle = new Map();
  all.forEach(r => {
    if (r.itemId != null) return;
    const k = fold(r.title);
    if (!k) return;
    if (!unlinkedByTitle.has(k)) unlinkedByTitle.set(k, []);
    unlinkedByTitle.get(k).push(r);
  });
  const folderName = new Map(folders.map(f => [Number(f.id), f.name]));
  const rows = diagrams.map(d => {
    const linked = byLink.get(Number(d.id));
    if (linked) return linked;
    const same = unlinkedByTitle.get(fold(d.title));
    if (same?.length) return same.shift();
    return {
      title: d.title || '',
      strukturAdi: folderName.get(Number(d.groupId)) || '',
      subtitle: d.subtitle || '',
      status: d.status || null,
      date: d.updatedAt || d.createdAt || null,
      itemId: d.id
    };
  });
  const homeTitle = new Map(diagrams.map(d => [Number(d.id), d.title || '']));
  const statusLabel = (k) => (PROCESS_STATUS_META[k] ? t(PROCESS_STATUS_META[k].id, PROCESS_STATUS_META[k].default) : '');
  const L = (s) => (tByText ? tByText(s) : s);
  return { rows, homeTitle, statusLabel, L };
}

/**
 * 2.3.2: the report downloaded from the İş axışları main screen (selected items, or a folder's
 * download button) is made ONLY from what the cards show: the screen number (1.1, 1.2 ...), name,
 * folder, number (code) and status. Nothing is taken from the İş axışların hesabatı table: that
 * table is kept on its own and may differ.
 * diagrams: already in screen order; numberOf(d) gives the number shown on its card.
 */
export function loadScreenReport({ folders, diagrams, numberOf, t, tByText }) {
  const folderName = new Map(folders.map(f => [Number(f.id), f.name]));
  const rows = diagrams.map(d => ({
    no: numberOf ? numberOf(d) : '',
    title: d.title || '',
    strukturAdi: folderName.get(Number(d.groupId)) || '',
    subtitle: d.subtitle || '',
    status: d.status || null
  }));
  const statusLabel = (k) => (PROCESS_STATUS_META[k] ? t(PROCESS_STATUS_META[k].id, PROCESS_STATUS_META[k].default) : '');
  const L = (s) => (tByText ? tByText(s) : s);
  return { rows, statusLabel, L, screen: true };
}

export async function downloadGroupHesabatExcel(group, data) {
  const { rows, homeTitle, statusLabel, L } = data;
  const columns = data.screen ? [
    { label: '№', get: (r) => r.no },
    { label: L('İş axışının adı'), get: (r) => r.title || '' },
    { label: L('Struktur adı'), get: (r) => r.strukturAdi || '' },
    { label: L('İş axışının nömrəsi'), get: (r) => r.subtitle || '' },
    { label: L('Status'), get: (r) => (r.status ? statusLabel(r.status) : '') }
  ] : [
    { label: '№', get: (_r, i) => i + 1 },
    { label: L('İş axışının adı'), get: (r) => r.title || '' },
    { label: L('Struktur adı'), get: (r) => r.strukturAdi || '' },
    { label: L('İş axışının nömrəsi'), get: (r) => r.subtitle || '' },
    { label: L('Status'), get: (r) => (r.status ? statusLabel(r.status) : '') },
    { label: L('Tarix'), get: (r) => fmtDate(r.date) },
    { label: 'Əlaqəli element (əsas səhifə)', get: (r) => (r.itemId != null ? homeTitle.get(Number(r.itemId)) || '' : '') }
  ];
  await exportSheetToExcel({
    fileTitle: `${group.name} - hesabat`,
    sheetName: group.name,
    items: rows,
    columns
  });
}

/* ------------------------------ Word ------------------------------ */
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// XML 1.0 forbids most control characters; a stray one would make Word refuse the file
const clean = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

function run(text, { bold = false, size = 19, color = null } = {}) {
  const lines = clean(text).split(/\r?\n/);
  const rPr = `<w:rPr>${bold ? '<w:b/><w:bCs/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr>`;
  return lines.map((l, i) => `${i ? '<w:r><w:br/></w:r>' : ''}<w:r>${rPr}<w:t xml:space="preserve">${esc(l)}</w:t></w:r>`).join('');
}
function para(text, opt = {}, pOpt = {}) {
  const jc = pOpt.align ? `<w:jc w:val="${pOpt.align}"/>` : '';
  const sp = `<w:spacing w:before="${pOpt.before || 0}" w:after="${pOpt.after || 0}"/>`;
  return `<w:p><w:pPr>${sp}${jc}</w:pPr>${run(text, opt)}</w:p>`;
}
function cell(text, width, { head = false, align = null } = {}) {
  const shade = head ? '<w:shd w:val="clear" w:color="auto" w:fill="EAF1F8"/>' : '';
  return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${shade}<w:vAlign w:val="center"/></w:tcPr>` +
    para(text === '' || text == null ? '—' : text, head ? { bold: true, size: 19, color: '1F4E78' } : { size: 19 }, { align }) +
    '</w:tc>';
}

export async function downloadGroupHesabatWord(group, data) {
  const { rows, statusLabel, L } = data;
  // A4 landscape, 1.27 cm margins: 16838 - 2 * 720 = 15398 twips of table
  const cols = data.screen ? [
    { label: '№', w: 900, get: (r) => String(r.no || ''), align: 'center' },
    { label: L('İş axışının adı'), w: 6400, get: (r) => r.title },
    { label: L('Struktur adı'), w: 3300, get: (r) => r.strukturAdi },
    { label: L('İş axışının nömrəsi'), w: 2798, get: (r) => r.subtitle },
    { label: L('Status'), w: 2000, get: (r) => (r.status ? statusLabel(r.status) : '') }
  ] : [
    { label: '№', w: 620, get: (_r, i) => String(i + 1), align: 'center' },
    { label: L('İş axışının adı'), w: 5600, get: (r) => r.title },
    { label: L('Struktur adı'), w: 3000, get: (r) => r.strukturAdi },
    { label: L('İş axışının nömrəsi'), w: 2700, get: (r) => r.subtitle },
    { label: L('Status'), w: 2000, get: (r) => (r.status ? statusLabel(r.status) : '') },
    { label: L('Tarix'), w: 1478, get: (r) => fmtDate(r.date), align: 'center' }
  ];
  const border = (n) => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="B7C6D9"/>`;
  const grid = cols.map(c => `<w:gridCol w:w="${c.w}"/>`).join('');
  const headRow = `<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${cols.map(c => cell(c.label, c.w, { head: true, align: c.align })).join('')}</w:tr>`;
  const bodyRows = rows.map((r, i) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cols.map(c => cell(c.get(r, i) || '', c.w, { align: c.align })).join('')}</w:tr>`).join('');
  const table = rows.length
    ? `<w:tbl><w:tblPr><w:tblW w:w="15398" w:type="dxa"/><w:tblLayout w:type="fixed"/>` +
      `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders>` +
      `<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>` +
      `</w:tblPr><w:tblGrid>${grid}</w:tblGrid>${headRow}${bodyRows}</w:tbl>`
    : para('Bu qovluq üçün hesabatda sətir yoxdur.', { size: 20, color: '6B7280' });

  const today = fmtDate(new Date().toISOString());
  const body =
    para(`${group.name}`, { bold: true, size: 32, color: '1F4E78' }, { after: 60 }) +
    para(`${data.screen ? 'İş axışları' : 'İş axışların hesabatı'} · ${rows.length} sətir · ${today}`, { size: 20, color: '6B7280' }, { after: 240 }) +
    table +
    '<w:p/>' +
    '<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>' +
    '<w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr>';

  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const zip = new JSZip();
  zip.file('[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '</Types>');
  zip.file('_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    '</Relationships>');
  zip.file('docProps/core.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    `<dc:title>${esc(clean(group.name))} - hesabat</dc:title><dc:creator>Abşeron Logistika Mərkəzi</dc:creator>` +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created>` +
    '</cp:coreProperties>');
  zip.file('word/_rels/document.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>');
  zip.file('word/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}>` +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/>' +
    '<w:sz w:val="19"/><w:szCs w:val="19"/><w:lang w:val="az-Latn-AZ"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="252" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    '</w:styles>');
  zip.file('word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}</w:body></w:document>`);

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    compression: 'DEFLATE'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName(group.name)} - hesabat.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
