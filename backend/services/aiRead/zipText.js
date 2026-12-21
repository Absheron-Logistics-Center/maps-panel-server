// zipText.js: text out of Word (.docx) and Excel (.xlsx) files, with no extra packages (1.9.15).
// Both are zip files of XML; Node's own zlib unpacks them.

import zlib from 'node:zlib';

/** name -> Buffer for the entries we ask for (central directory read, so data descriptors are fine) */
function unzip(buf, want) {
  const out = new Map();
  // end of central directory: last 22..65557 bytes
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('zip deyil');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let k = 0; k < count && p + 46 <= buf.length; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    p += 46 + nlen + xlen + clen;
    if (!want(name)) continue;
    if (buf.readUInt32LE(local) !== 0x04034b50) continue;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + csize);
    try {
      out.set(name, method === 0 ? Buffer.from(raw) : method === 8 ? zlib.inflateRawSync(raw) : null);
    } catch { /* a broken entry is skipped */ }
  }
  return out;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e] ?? m));

/** Word: paragraphs as lines, table cells separated by " | " */
export function docxText(buf) {
  const files = unzip(buf, n => /^word\/(document|header\d*|footer\d*|footnotes)\.xml$/.test(n));
  const order = ['word/document.xml', ...[...files.keys()].filter(n => n !== 'word/document.xml')];
  const parts = [];
  for (const n of order) {
    const xml = files.get(n)?.toString('utf8');
    if (!xml) continue;
    const text = xml
      .replace(/<w:tab\/>/g, '\t')
      .replace(/<w:br[^>]*\/>/g, '\n')
      .replace(/<\/w:tc>/g, ' | ')
      .replace(/<\/w:tr>/g, '\n')
      .replace(/<\/w:p>/g, '\n')
      .replace(/<w:delText[^>]*>[\s\S]*?<\/w:delText>/g, '')
      .replace(/<[^>]+>/g, '');
    parts.push(unxml(text).replace(/[ \t]*\|\s*\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim());
  }
  return parts.filter(Boolean).join('\n\n');
}

/** Excel: each sheet as rows of "A | B | C" */
export function xlsxText(buf, { maxRows = 2000 } = {}) {
  const files = unzip(buf, n => n === 'xl/sharedStrings.xml' || n === 'xl/workbook.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n) || n === 'xl/_rels/workbook.xml.rels');
  const shared = [];
  const ss = files.get('xl/sharedStrings.xml')?.toString('utf8') || '';
  for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    shared.push(unxml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')));
  }
  // sheet names in workbook order
  const wb = files.get('xl/workbook.xml')?.toString('utf8') || '';
  const rels = files.get('xl/_rels/workbook.xml.rels')?.toString('utf8') || '';
  // attributes come in any order (Excel, LibreOffice, openpyxl write them differently)
  const attr = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
  const target = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map(m => [attr(m[0], 'Id'), String(attr(m[0], 'Target') || '').replace(/^\/?(xl\/)?/, 'xl/')]));
  const sheets = [...wb.matchAll(/<sheet\b[^>]*>/g)].map(m => ({ name: unxml(attr(m[0], 'name') || ''), file: target.get(attr(m[0], 'r:id')) })).filter(x => x.file);
  const list = sheets.length ? sheets : [...files.keys()].filter(n => /worksheets\/sheet\d+/.test(n)).map((f, i) => ({ name: `Vərəq ${i + 1}`, file: f }));
  const out = [];
  for (const sh of list) {
    const xml = files.get(sh.file)?.toString('utf8');
    if (!xml) continue;
    const rows = [];
    for (const r of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [];
      for (const c of r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1], body = c[2] || '';
        const t = /t="(\w+)"/.exec(attrs)?.[1];
        let v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
        if (t === 's' && v != null) v = shared[Number(v)];
        else if (t === 'inlineStr') v = [...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('');
        if (v != null && v !== '') cells.push(unxml(String(v)).trim());
      }
      if (cells.length) rows.push(cells.join(' | '));
      if (rows.length >= maxRows) { rows.push('… (qalan sətirlər kəsildi)'); break; }
    }
    if (rows.length) out.push(`[${sh.name}]\n${rows.join('\n')}`);
  }
  return out.join('\n\n');
}
