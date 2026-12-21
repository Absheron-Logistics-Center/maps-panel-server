// fileText.js: the text inside a stored file (PDF, Word, Excel), for Gemini (1.9.15).
//
// PDF: the pdf.js the panel already ships for the browser (frontend/public/vendor/pdfjs), loaded in
// Node with two small stand-ins for browser-only classes; text only, nothing is drawn.
// Word / Excel: zipText.js. Old .doc / .xls (binary) are not read.
// Results are kept in memory and in ai-brain/file-text/ (the AI's own folder, never packaged or
// pushed), keyed by the file's hash, so a file is read once.

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { docxText, xlsxText } from './zipText.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(__dirname, '../../..');
const PDFJS = path.join(APP, 'frontend', 'public', 'vendor', 'pdfjs');
const CACHE = path.join(path.resolve(APP, process.env.AI_BRAIN_DIR || 'ai-brain'), 'file-text');
const MAX_CHARS = 400000;

const mem = new Map();           // hash -> { text, pages, note }

let pdfjsP = null;
function loadPdfjs() {
  if (!pdfjsP) {
    pdfjsP = (async () => {
      if (!globalThis.DOMMatrix) {
        globalThis.DOMMatrix = class DOMMatrix {
          constructor(m) { const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = Array.isArray(m) ? m : []; Object.assign(this, { a, b, c, d, e, f }); }
          multiplySelf() { return this; } preMultiplySelf() { return this; } translate() { return this; }
          scale() { return this; } invertSelf() { return this; }
        };
      }
      if (!globalThis.Path2D) globalThis.Path2D = class Path2D { addPath() {} };
      if (!Promise.withResolvers) {
        Promise.withResolvers = function () { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
      }
      const lib = await import(pathToFileURL(path.join(PDFJS, 'pdf.min.mjs')).href);
      lib.GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(PDFJS, 'pdf.worker.min.mjs')).href;
      return lib;
    })().catch(e => { pdfjsP = null; throw e; });
  }
  return pdfjsP;
}

async function pdfText(buf) {
  const lib = await loadPdfjs();
  const task = lib.getDocument({
    data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: false, disableFontFace: true,
    standardFontDataUrl: pathToFileURL(PDFJS + path.sep + 'standard_fonts' + path.sep).href, verbosity: 0
  });
  const doc = await task.promise;
  const pages = [];
  try {
    for (let i = 1; i <= Math.min(doc.numPages, 300); i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      pages.push(tc.items.map(x => (x.str || '') + (x.hasEOL ? '\n' : '')).join('').replace(/[ \t]+\n/g, '\n').trim());
      try { page.cleanup?.(); } catch { /* ignore */ }
    }
  } finally { try { await task.destroy?.(); } catch { /* ignore */ } }
  return { pages, numPages: doc.numPages };
}

const extOf = name => (/\.([a-z0-9]+)$/i.exec(String(name || ''))?.[1] || '').toLowerCase();

/**
 * { text, pages, note } for a file's bytes. note explains an empty text (scanned PDF, old .doc …).
 */
export async function fileText(buf, filename) {
  if (!buf?.length) return { text: '', pages: 0, note: 'Fayl boşdur və ya tapılmadı.' };
  const hash = crypto.createHash('sha1').update(buf).digest('hex');
  if (mem.has(hash)) return mem.get(hash);
  const cacheFile = path.join(CACHE, `${hash}.json`);
  try {
    const got = JSON.parse(await fs.readFile(cacheFile, 'utf8'));
    mem.set(hash, got);
    return got;
  } catch { /* not read yet */ }

  const ext = extOf(filename) || (buf.subarray(0, 4).toString() === '%PDF' ? 'pdf' : '');
  let res;
  try {
    if (ext === 'pdf') {
      const { pages, numPages } = await pdfText(buf);
      const text = pages.map((t, i) => `[səhifə ${i + 1}]\n${t}`).join('\n\n');
      const empty = pages.every(t => !t.trim());
      res = { text: empty ? '' : text, pages: numPages, note: empty ? 'Bu PDF şəkil kimi skan edilib (mətn qatı yoxdur): mətni oxunmur.' : '' };
    } else if (ext === 'docx') {
      res = { text: docxText(buf), pages: 0, note: '' };
    } else if (ext === 'xlsx' || ext === 'xlsm') {
      res = { text: xlsxText(buf), pages: 0, note: '' };
    } else if (ext === 'doc' || ext === 'xls') {
      res = { text: '', pages: 0, note: `Köhnə .${ext} formatı oxunmur (yalnız .docx / .xlsx / PDF).` };
    } else {
      res = { text: '', pages: 0, note: 'Bu fayl növünün mətni oxunmur.' };
    }
  } catch (e) {
    console.warn('[aiRead] file text:', filename, e.message);
    return { text: '', pages: 0, note: `Faylın mətni oxuna bilmədi (${e.message}).` };
  }
  if (res.text.length > MAX_CHARS) res.text = res.text.slice(0, MAX_CHARS) + '\n… (qalanı kəsildi)';
  mem.set(hash, res);
  if (mem.size > 300) mem.delete(mem.keys().next().value);
  fs.mkdir(CACHE, { recursive: true }).then(() => fs.writeFile(cacheFile, JSON.stringify(res))).catch(() => {});
  return res;
}
