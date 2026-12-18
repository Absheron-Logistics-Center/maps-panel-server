// vsd.js: binary Visio drawings (.vsd, .vdw web drawings, .vst templates, .vss stencils),
// Visio 1 to Visio 2003 (file versions 1-6 and 11; Visio 2007-2016 also save .vsd as version 11).
//
// The file is an OLE compound document; its "VisioDocument" stream holds a tree of pointers
// to (often LZ77-compressed) streams of chunks. The record layouts and the walk through the tree
// follow libvisio (LibreOffice's Visio import, https://git.libreoffice.org/libvisio), whose
// source is under the Mozilla Public License 2.0; this file is a reduced JavaScript port of its
// VSDParser / VSD6Parser / VSD5Parser / VSDInternalStream and stays under the MPL 2.0.
// Only what a process map needs is read: pages, masters, shapes, groups, position and size,
// connector ends, geometry, line and fill, and text.
import * as XLSX from 'xlsx';

const CFB = XLSX.CFB || XLSX.default?.CFB;
const MINUS_ONE = 0xffffffff;

// chunk / stream types (libvisio VSDDocumentStructure.h)
const T = {
  TEXT: 0x0e, TRAILER: 0x14, PAGE: 0x15, COLORS: 0x16, FONT_LIST: 0x18, STYLES: 0x1a, STENCILS: 0x1d,
  STENCIL_PAGE: 0x1e, PAGES: 0x27, NAME_LIST: 0x2c, NAME: 0x2d, NAME_LIST2: 0x32, NAME2: 0x33,
  NAMEIDX123: 0x34, PAGE_SHEET: 0x46, SHAPE_GROUP: 0x47, SHAPE_SHAPE: 0x48, STYLE_SHEET: 0x4a,
  SHAPE_GUIDE: 0x4d, SHAPE_FOREIGN: 0x4e, SHAPE_LIST: 0x65, PROP_LIST: 0x68, CHAR_LIST: 0x69, PARA_LIST: 0x6a,
  TABS_LIST: 0x6b, GEOM_LIST: 0x6c, FIELD_LIST: 0x66, NAME_LIST_V5: 0x32,
  LINE: 0x85, FILL: 0x86, GEOMETRY: 0x89, MOVE_TO: 0x8a, LINE_TO: 0x8b, ARC_TO: 0x8c, ELLIPSE: 0x8f,
  ELLIPTICAL_ARC_TO: 0x90, PAGE_PROPS: 0x92, XFORM: 0x9b, XFORM_1D: 0x9d, MISC: 0xa4, SPLINE_START: 0xa5,
  SPLINE_KNOT: 0xa6, POLYLINE_TO: 0xc1, NURBS_TO: 0xc3, NAMEIDX: 0xc9, FONTFACES: 0xd8
};
const SHAPE_TYPES = new Set([T.SHAPE_GROUP, T.SHAPE_SHAPE, T.SHAPE_FOREIGN, T.SHAPE_GUIDE]);
const SHAPE_KIND = { [T.SHAPE_GROUP]: 'Group', [T.SHAPE_SHAPE]: 'Shape', [T.SHAPE_FOREIGN]: 'Foreign', [T.SHAPE_GUIDE]: 'Guide' };

class EOS extends Error {}

class Stream {
  constructor(bytes) { this.b = bytes; this.dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); this.pos = 0; }
  get size() { return this.b.length; }
  isEnd() { return this.pos >= this.b.length; }
  need(n) { if (this.pos + n > this.b.length) throw new EOS(); }
  seek(off, from = 'cur') {
    this.pos = from === 'set' ? off : from === 'end' ? this.b.length + off : this.pos + off;
    if (this.pos < 0) this.pos = 0;
    if (this.pos > this.b.length) this.pos = this.b.length;
  }
  u8() { this.need(1); return this.b[this.pos++]; }
  u16() { this.need(2); const v = this.dv.getUint16(this.pos, true); this.pos += 2; return v; }
  s16() { this.need(2); const v = this.dv.getInt16(this.pos, true); this.pos += 2; return v; }
  u32() { this.need(4); const v = this.dv.getUint32(this.pos, true); this.pos += 4; return v; }
  s32() { this.need(4); const v = this.dv.getInt32(this.pos, true); this.pos += 4; return v; }
  f64() { this.need(8); const v = this.dv.getFloat64(this.pos, true); this.pos += 8; return v; }
  read(n) { const k = Math.max(0, Math.min(n, this.b.length - this.pos)); const out = this.b.subarray(this.pos, this.pos + k); this.pos += k; return out; }
  remaining() { return this.b.length - this.pos; }
}

// LZ77 variant with a 4 KB ring buffer (libvisio VSDInternalStream)
function internalStream(src, offset, length, compressed) {
  const raw = src.subarray(offset, Math.min(src.length, offset + length));
  if (raw.length < 2) return new Stream(new Uint8Array(0));
  if (!compressed) return new Stream(raw);
  const out = [];
  const ring = new Uint8Array(4096);
  let pos = 0, i = 0;
  while (i < raw.length) {
    const flag = raw[i++];
    if (i > raw.length - 1) break;
    let mask = 1;
    for (let bit = 0; bit < 8 && i < raw.length; bit++) {
      if (flag & mask) {
        ring[pos & 4095] = raw[i++];
        out.push(ring[pos & 4095]);
        pos++;
      } else {
        if (i > raw.length - 2) break;
        const a1 = raw[i++], a2 = raw[i++];
        const len = (a2 & 15) + 3;
        let p = ((a2 & 0xf0) << 4) | a1;
        p = p > 4078 ? p - 4078 : p + 18;
        for (let j = 0; j < len; j++) {
          ring[(pos + j) & 4095] = ring[(p + j) & 4095];
          out.push(ring[(p + j) & 4095]);
        }
        pos += len;
      }
      mask <<= 1;
    }
  }
  return new Stream(Uint8Array.from(out));
}

const hex = (r, g, b) => '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');

/** The ANSI code page of an old (v5/v6) file, from its summary information. */
function codePageOf(cfb) {
  try {
    const e = CFB.find(cfb, '\u0005SummaryInformation');
    const b = e?.content;
    if (!b || b.length < 48) return null;
    const dv = new DataView(Uint8Array.from(b).buffer);
    const secOff = dv.getUint32(44, true);
    const count = dv.getUint32(secOff + 4, true);
    for (let i = 0; i < count && i < 64; i++) {
      const id = dv.getUint32(secOff + 8 + i * 8, true);
      const off = dv.getUint32(secOff + 12 + i * 8, true);
      if (id === 1 && dv.getUint32(secOff + off, true) === 2) return dv.getInt16(secOff + off + 4, true) & 0xffff;
    }
  } catch { /* no summary: the default code page is used */ }
  return null;
}

function decoderFor(cp) {
  const label = cp === 65001 ? 'utf-8' : cp ? `windows-${cp}` : 'windows-1252';
  try { return new TextDecoder(label); } catch { return new TextDecoder('windows-1252'); }
}

/** Read a binary Visio file (ArrayBuffer / Uint8Array). Returns the same shape as readVsdx. */
export function readVsd(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  let main = bytes;
  let cfb = null;
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
    if (!CFB) throw new Error('OLE oxuyucu yüklənmədi.');
    cfb = CFB.read(bytes, { type: 'array' });
    const e = CFB.find(cfb, 'VisioDocument');
    if (!e?.content) throw new Error('Faylda Visio sənədi tapılmadı (VisioDocument yoxdur).');
    main = Uint8Array.from(e.content);
  }
  const magic = 'Visio (TM) Drawing\r\n';
  for (let i = 0; i < magic.length; i++) if (main[i] !== magic.charCodeAt(i)) throw new Error('Bu fayl Visio rəsmi deyil.');
  const ver = main[0x1a];
  if (!((ver >= 1 && ver <= 6) || ver === 11)) throw new Error(`Bu Visio versiyası (${ver}) tanınmır.`);
  const v11 = ver === 11, v5 = ver <= 5;
  const ansi = decoderFor(cfb ? codePageOf(cfb) : null);
  const utf16 = new TextDecoder('utf-16le');

  // ---------------- collected result ----------------
  const pages = [];
  const masters = new Map();
  const names = new Map();           // nameId -> string
  const namesByLevel = new Map();    // level -> Map(elementId -> string)
  let colours = [];
  let curPage = null;                // page or master being filled
  let curShape = null;
  let shapeLevel = 0;
  let curGeom = null;
  let inStyles = false;
  let stencilsDone = false;
  let inStencils = false;
  let pendingShapeId = MINUS_ONE;
  const visited = new Set();
  let header = { type: 0, id: 0, list: 0, len: 0, level: 0, unknown: 0, trailer: 0 };

  const getUInt = (s) => (v5 ? s.s16() >>> 0 : s.u32());
  const getInt = (s) => (v5 ? s.s16() : s.s32());
  const colourAt = (i) => colours[i] || null;
  const nameFor = (id, level) => namesByLevel.get(level)?.get(id) || '';

  function levelChange(level) {
    if (level <= shapeLevel) { curShape = null; curGeom = null; shapeLevel = 0; }
  }

  function readPointer(s) {
    if (v5) {
      const type = s.u16() & 0xff, format = s.u16() & 0xff;
      s.seek(4);
      return { type, format, offset: s.u32(), length: s.u32() };
    }
    const type = s.u32(); s.seek(4);
    const offset = s.u32(), length = s.u32(), format = s.u16();
    return { type, format, offset, length };
  }

  function readPointerInfo(s, ptrType, shift) {
    if (v5) {
      const at = { [T.TRAILER]: 0x82, [T.PAGE]: 0x42, [T.FONT_LIST]: 0x2e, [T.STYLES]: 0x12, [T.STENCILS]: 0x1e, [T.SHAPE_FOREIGN]: 0x1e, [T.STENCIL_PAGE]: 0x36 }[ptrType]
        ?? (ptrType > 0x45 ? 0x1e : 0xa);
      s.seek(shift + at, 'set');
      return { listSize: 0, count: s.s16() };
    }
    s.seek(shift, 'set');
    const off = s.u32();
    s.seek(off + shift - 4, 'set');
    const listSize = s.u32();
    const count = s.s32();
    s.seek(4);
    return { listSize, count };
  }

  function chunkHeader(s) {
    let c = 0;
    while (!s.isEnd() && !c) c = s.u8();
    if (s.isEnd()) return false;
    s.seek(-1);
    const h = { type: 0, id: 0, list: 0, len: 0, level: 0, unknown: 0, trailer: 0 };
    if (v5) {
      h.type = getUInt(s); h.id = getUInt(s); h.level = s.u8(); h.unknown = s.u8();
      h.list = getUInt(s); h.len = s.u32();
      header = h;
      return true;
    }
    h.type = s.u32(); h.id = s.u32(); h.list = s.u32();
    if (v11) {
      if (h.list !== 0 || [0x71, 0x70, 0x6b, 0x6a, 0x69, 0x66, 0x65, 0x2c].includes(h.type)) h.trailer += 8;
      h.len = s.u32(); h.level = s.u16(); h.unknown = s.u8();
      if (h.list !== 0 || (h.level === 2 && h.unknown === 0x55) || (h.level === 2 && h.unknown === 0x54 && h.type === 0xaa)
        || (h.level === 3 && h.unknown !== 0x50 && h.unknown !== 0x54)) h.trailer += 4;
      if ([0x64, 0x65, 0x66, 0x69, 0x6a, 0x6b, 0x6f, 0x71, 0x92, 0xa9, 0xb4, 0xb6, 0xb9, 0xc7].includes(h.type) && h.trailer !== 12 && h.trailer !== 4) h.trailer += 4;
      if ([0x1f, 0xc9, 0x2d, 0xd1].includes(h.type)) h.trailer = 0;
    } else {
      if (h.list !== 0 || [0x76, 0x73, 0x72, 0x71, 0x70, 0x6f, 0x6e, 0x6d, 0x6c, 0x6b, 0x6a, 0x69, 0x68, 0x67, 0x66, 0x65, 0x64, 0x2c, 0xd].includes(h.type)) h.trailer += 8;
      h.len = s.u32(); h.level = s.u16(); h.unknown = s.u8();
      if (h.type === 0x1f || h.type === 0xc9) h.trailer = 0;
    }
    header = h;
    return true;
  }

  function handleStreams(s, ptrType, shift, level) {
    const order = [];
    const ptrs = new Map(), fonts = new Map(), nameLists = new Map(), nameIdx = new Map();
    try {
      const { listSize, count } = readPointerInfo(s, ptrType, shift);
      for (let i = 0; i < count; i++) {
        const p = readPointer(s);
        if (!p.type) continue;
        if (p.type === T.FONTFACES) fonts.set(i, p);
        else if (p.type === T.NAME_LIST2) nameLists.set(i, p);
        else if (p.type === T.NAMEIDX || p.type === T.NAMEIDX123) nameIdx.set(i, p);
        else ptrs.set(i, p);
      }
      const n = listSize <= 1 ? 0 : listSize;
      for (let i = 0; i < n; i++) order.push(s.u32());
    } catch (e) {
      if (!(e instanceof EOS)) throw e;
      order.length = 0; ptrs.clear(); fonts.clear(); nameLists.clear();
    }
    for (const [i, p] of nameLists) handleStream(p, i, level + 1);
    for (const [i, p] of nameIdx) handleStream(p, i, level + 1);
    for (const j of order) { const p = ptrs.get(j); if (p) { handleStream(p, j, level + 1); ptrs.delete(j); } }
    for (const [i, p] of [...ptrs.entries()].sort((a, b) => a[0] - b[0])) handleStream(p, i, level + 1);
  }

  function handleStream(ptr, idx, level) {
    header = { ...header, level, id: idx, type: ptr.type };
    levelChange(level);
    const compressed = (ptr.format & 2) === 2;
    const s = internalStream(main, ptr.offset, ptr.length, compressed);
    header.len = s.size;
    const shift = compressed ? 4 : 0;
    let page = null;
    switch (ptr.type) {
      case T.STYLES: inStyles = true; break;
      case T.PAGE:
        page = { id: String(idx), name: nameFor(idx, level + 1) || `Səhifə ${pages.length + 1}`, nameLocal: '', background: !(ptr.format & 1),
          width: 8.5, height: 11, flat: [], connects: [] };
        pages.push(page); curPage = page;
        break;
      case T.STENCILS:
        if (stencilsDone) return;
        inStencils = true;
        break;
      case T.STENCIL_PAGE:
        page = { id: String(idx), nameU: nameFor(idx, level + 1), name: nameFor(idx, level + 1), flat: [], width: 0, height: 0 };
        curPage = page;
        break;
      default:
        if (SHAPE_TYPES.has(ptr.type)) pendingShapeId = idx;
    }
    const fmt = ptr.format >> 4;
    if (fmt === 0x4 || fmt === 0x5 || fmt === 0x0) {
      // one blob: the stream is a single record of the pointer's type
      try {
        header.level = level + 1;
        s.seek(shift, 'set');
        header.len -= shift;
        levelChange(header.level);
        handleChunk(s);
      } catch (e) { if (!(e instanceof EOS)) throw e; }
      if (fmt === 0x5 && ptr.type !== T.COLORS && level < 256 && !visited.has(ptr.offset)) {
        visited.add(ptr.offset);
        handleStreams(s, ptr.type, shift, level + 1);
      }
    } else if (fmt === 0xd || fmt === 0xc || fmt === 0x8) {
      handleChunks(s, level + 1);
    }
    switch (ptr.type) {
      case T.STYLES: levelChange(0); inStyles = false; break;
      case T.PAGE: levelChange(0); curPage = null; break;
      case T.STENCILS: levelChange(0); inStencils = false; stencilsDone = true; break;
      case T.STENCIL_PAGE:
        levelChange(0);
        if (page) {
          const shapes = new Map(page.flat.map(x => [x.id, x]));
          masters.set(page.id, { id: page.id, nameU: page.nameU, name: page.name, shapes, top: page.flat[0] || null, flat: page.flat });
        }
        curPage = null;
        break;
      default: break;
    }
    void inStencils;
  }

  function handleChunks(s, level) {
    while (!s.isEnd()) {
      let ok;
      try { ok = chunkHeader(s); } catch (e) { if (e instanceof EOS) return; throw e; }
      if (!ok) return;
      header.level += level;
      const start = s.pos;
      levelChange(header.level);
      try { handleChunk(s); } catch (e) { if (!(e instanceof EOS)) throw e; }
      s.seek(start + header.len + header.trailer, 'set');
    }
  }

  // v5: a list chunk holds its records with a small table at its end
  function chunkRecords(s) {
    const saved = header;
    try { chunkRecordsIn(s); } finally { header = saved; }
  }
  function chunkRecordsIn(s) {
    const startPos = s.pos;
    const endPos = s.pos + header.len;
    s.seek(endPos - 4, 'set');
    const n = s.u16();
    const headerPos = endPos - 4 * (n + 1);
    if (headerPos <= startPos) return;
    let endOffset = s.u16();
    if (endOffset > headerPos - startPos) endOffset = headerPos - startPos;
    const recs = new Map();
    s.seek(headerPos, 'set');
    const lvl = header.level;
    for (let i = 0; i < n; i++) {
      const type = s.u16();
      const offset = s.u16();
      let tmp = offset;
      while (tmp % 4) tmp++;
      if (tmp < endOffset) {
        recs.set(tmp, { type, len: endOffset - tmp, level: lvl + 1, id: 0, list: 0, unknown: 0, trailer: 0 });
        endOffset = offset;
      }
    }
    let i = 0;
    for (const [off, h] of [...recs.entries()].sort((a, b) => a[0] - b[0])) {
      header = { ...h, id: i++ };
      s.seek(startPos + off, 'set');
      try { handleChunk(s); } catch (e) { if (!(e instanceof EOS)) throw e; }
    }
  }

  function startShape(s) {
    const id = header.id !== MINUS_ONE ? header.id : pendingShapeId;
    pendingShapeId = MINUS_ONE;
    shapeLevel = header.level;
    curGeom = null;
    let parent = 0, masterPage = MINUS_ONE, masterShape = MINUS_ONE;
    try {
      if (v5) {
        s.seek(2); parent = getUInt(s); s.seek(2); masterPage = getUInt(s); masterShape = getUInt(s);
      } else {
        s.seek(10); parent = s.u32(); s.seek(4); masterPage = s.u32(); s.seek(4); masterShape = s.u32();
      }
    } catch (e) { if (!(e instanceof EOS)) throw e; }
    if (!curPage || inStyles) { curShape = null; return; }
    curShape = {
      id: String(id), type: SHAPE_KIND[header.type] || 'Shape', nameU: '', name: '',
      parent: parent && parent !== MINUS_ONE ? String(parent) : null,
      master: masterPage !== MINUS_ONE ? String(masterPage) : null,
      masterShape: masterShape !== MINUS_ONE ? String(masterShape) : null,
      cells: {}, geoms: [], text: null, user: {}, props: [], children: []
    };
    curPage.flat.push(curShape);
  }

  function newGeom(s, withOrder) {
    if (!curShape) return;
    curGeom = { ix: curShape.geoms.length, cells: {}, rows: new Map() };
    curShape.geoms.push(curGeom);
    if (withOrder && header.trailer) {
      try {
        const sub = s.u32(), childLen = Math.min(s.u32(), s.remaining());
        s.seek(sub);
        curGeom.order = [];
        for (let i = 0; i < Math.floor(childLen / 4); i++) curGeom.order.push(s.u32());
      } catch (e) { if (!(e instanceof EOS)) throw e; }
    }
  }
  const row = (t, cells) => { if (curGeom) curGeom.rows.set(header.id, { t, cells }); };
  const dbl = (s) => { s.seek(1); return s.f64(); };

  function handleChunk(s) {
    const h = header;
    switch (h.type) {
      case T.SHAPE_GROUP: case T.SHAPE_SHAPE: case T.SHAPE_FOREIGN: case T.SHAPE_GUIDE:
        startShape(s); break;
      case T.PAGE_SHEET: case T.STYLE_SHEET:
        // the page's own sheet / a style: what follows is not a shape's
        curShape = null; curGeom = null; shapeLevel = h.level; break;
      case T.XFORM: {
        if (!curShape) break;
        const c = curShape.cells;
        c.PinX = dbl(s); c.PinY = dbl(s); c.Width = dbl(s); c.Height = dbl(s);
        c.LocPinX = dbl(s); c.LocPinY = dbl(s); c.Angle = dbl(s);
        c.FlipX = s.u8() ? 1 : 0; c.FlipY = s.u8() ? 1 : 0;
        break;
      }
      case T.XFORM_1D: {
        if (!curShape) break;
        const c = curShape.cells;
        c.BeginX = dbl(s); c.BeginY = dbl(s); c.EndX = dbl(s); c.EndY = dbl(s);
        break;
      }
      case T.LINE: {
        if (!curShape) break;
        const c = curShape.cells;
        c.LineWeight = dbl(s);
        if (v5) { const col = colourAt(s.u8()); if (col) c.LineColor = col; }
        else { s.seek(1); const r = s.u8(), g = s.u8(), b = s.u8(); s.u8(); c.LineColor = hex(r, g, b); }
        c.LinePattern = s.u8();
        c.Rounding = dbl(s);
        s.seek(1);
        c.BeginArrow = s.u8(); c.EndArrow = s.u8();
        break;
      }
      case T.FILL: {
        if (!curShape) break;
        const c = curShape.cells;
        if (v5) {
          const fg = colourAt(s.u8()); s.u8();
          c.FillPattern = s.u8();
          if (fg) c.FillForegnd = fg;
        } else {
          const fi = s.u8(); const fr = s.u8(), fgc = s.u8(), fb = s.u8(), fa = s.u8();
          const bi = s.u8(); const br = s.u8(), bgc = s.u8(), bb = s.u8(), ba = s.u8();
          let fg = (fr || fgc || fb || fa || br || bgc || bb || ba) ? hex(fr, fgc, fb) : colourAt(fi);
          void bi;
          c.FillPattern = s.u8();
          if (fg) c.FillForegnd = fg;
          if (fa) c.FillForegndTrans = fa / 255;
        }
        break;
      }
      case T.MISC: {
        if (!curShape) break;
        const f = s.u8();
        if (f & 0x20) curShape.cells.HideText = 1;
        break;
      }
      case T.TEXT: {
        if (!curShape) break;
        s.seek(8);
        const b = s.read(h.len - 8);
        let t = v11 ? utf16.decode(b.length % 2 ? b.subarray(0, b.length - 1) : b) : ansi.decode(b);
        // text ends at the first NUL; 0x1E marks a field whose value is not stored here
        t = t.split(String.fromCharCode(0))[0].split(String.fromCharCode(0x1e)).join('');
        curShape.text = t;
        break;
      }
      case T.GEOM_LIST:
        newGeom(s, !v5);
        if (v5) chunkRecords(s);
        break;
      case T.GEOMETRY: {
        if (!curShape) break;
        if (!curGeom) newGeom(s, false);
        const f = s.u8();
        curGeom.cells.NoFill = f & 1 ? '1' : '0';
        curGeom.cells.NoLine = f & 2 ? '1' : '0';
        curGeom.cells.NoShow = f & 4 ? '1' : '0';
        break;
      }
      case T.MOVE_TO: { const X = dbl(s), Y = dbl(s); row('MoveTo', { X, Y }); break; }
      case T.LINE_TO: { const X = dbl(s), Y = dbl(s); row('LineTo', { X, Y }); break; }
      case T.SPLINE_START: case T.SPLINE_KNOT: { const X = dbl(s), Y = dbl(s); row('LineTo', { X, Y }); break; }
      case T.NURBS_TO: { const X = dbl(s), Y = dbl(s); row('NURBSTo', { X, Y }); break; }
      case T.POLYLINE_TO: { const X = dbl(s), Y = dbl(s); row('LineTo', { X, Y }); break; }
      case T.ARC_TO: { const X = dbl(s), Y = dbl(s), A = dbl(s); row('ArcTo', { X, Y, A }); break; }
      case T.ELLIPSE: {
        const X = dbl(s), Y = dbl(s), A = dbl(s), B = dbl(s), C = dbl(s), D = dbl(s);
        row('Ellipse', { X, Y, A, B, C, D }); break;
      }
      case T.ELLIPTICAL_ARC_TO: {
        const X = dbl(s), Y = dbl(s), A = dbl(s), B = dbl(s), C = dbl(s), D = dbl(s);
        row('EllipticalArcTo', { X, Y, A, B, C, D }); break;
      }
      case T.PAGE_PROPS: {
        const w = Math.max(0, dbl(s)), hh = Math.max(0, dbl(s));
        if (curPage && !curShape && pages.includes(curPage)) { if (w) curPage.width = w; if (hh) curPage.height = hh; }
        break;
      }
      case T.COLORS: {
        s.seek(2); const n = s.u8(); s.seek(1);
        colours = [];
        for (let i = 0; i < n; i++) { const r = s.u8(), g = s.u8(), b = s.u8(); s.u8(); colours.push(hex(r, g, b)); }
        break;
      }
      case T.NAME2: {
        let t = '';
        if (v11) { s.seek(4); let c; while ((c = s.u16())) t += String.fromCharCode(c); }
        else { getInt(s); const b = []; let c; while ((c = s.u8())) b.push(c); t = ansi.decode(Uint8Array.from(b)); }
        names.set(h.id, t);
        break;
      }
      case T.NAMEIDX: {
        const m = new Map();
        if (v5) {
          let n = s.u16();
          n = Math.min(n, Math.floor(s.remaining() / 4));
          for (let i = 0; i < n; i++) { const nid = s.u16(), eid = s.u16(); if (names.has(nid)) m.set(eid, names.get(nid)); }
        } else {
          let n = s.u32();
          n = Math.min(n, Math.floor(s.remaining() / 13));
          for (let i = 0; i < n; i++) { const nid = s.u32(); s.u32(); const eid = s.u32(); s.seek(1); if (names.has(nid)) m.set(eid, names.get(nid)); }
        }
        namesByLevel.set(h.level, m);
        break;
      }
      case T.NAMEIDX123: {
        const m = new Map();
        const end = s.pos + h.len;
        while (!s.isEnd() && s.pos < end) { const nid = getUInt(s), eid = getUInt(s); if (names.has(nid)) m.set(eid, names.get(nid)); }
        namesByLevel.set(h.level, m);
        break;
      }
      case T.SHAPE_LIST: case T.CHAR_LIST: case T.PARA_LIST: case T.PROP_LIST: case T.FIELD_LIST: case T.TABS_LIST: case T.NAME_LIST2:
        if (v5) chunkRecords(s);
        break;
      default: break;
    }
  }

  // ---- walk ----
  const trailer = new Stream(main);
  trailer.seek(0x24, 'set');
  const tp = readPointer(trailer);
  const compressed = (tp.format & 2) === 2;
  const ts = internalStream(main, tp.offset, tp.length, compressed);
  // the stencils (masters) must be known before pages: libvisio reads everything twice; one
  // pass is enough here because inheritance is applied later, in resolve.js
  handleStreams(ts, T.TRAILER, compressed ? 4 : 0, 0);

  // ---- nest shapes by their parent group, order geometry rows ----
  const nest = (flat) => {
    const byId = new Map(flat.map(x => [x.id, x]));
    const tops = [];
    for (const sh of flat) {
      for (const g of sh.geoms) {
        if (g.order?.length) {
          const rows = new Map();
          g.order.forEach((id, i) => { const r = g.rows.get(id); if (r) rows.set(i + 1, r); });
          for (const [id, r] of g.rows) if (!g.order.includes(id)) rows.set(rows.size + 1, r);
          g.rows = rows;
        }
      }
      const p = sh.parent && sh.parent !== sh.id ? byId.get(sh.parent) : null;
      if (p) p.children.push(sh); else tops.push(sh);
    }
    return tops;
  };
  for (const m of masters.values()) { m.flat && nest(m.flat); }
  const outPages = pages.map(p => ({ id: p.id, name: p.name, nameLocal: '', background: p.background, width: p.width, height: p.height, sheets: nest(p.flat), connects: [] }));
  return { format: 'vsd', version: ver, pages: outPages, masters };
}
