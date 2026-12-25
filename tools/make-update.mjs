// Makes an update package for the "Sistem yeniləməsi" window.
//
//   node tools/make-update.mjs 1.2.0 "Birinci yenilik" "İkinci yenilik"
//
// → updates/map-panel-1.2.0.zip  (code only: backend/, frontend/ source, api/,
//   root config files + update.json with the version and notes). Upload it in
//   the panel: Sistem yeniləməsi → faylı seç → Quraşdır.
// Never packed: data/, .env*, node_modules, frontend/dist, logs, .git, .updates.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [version, ...notes] = process.argv.slice(2);
if (!version || !/^\d+\.\d+(\.\d+)?/.test(version)) {
  console.error('İstifadə: node tools/make-update.mjs <versiya> "yenilik 1" "yenilik 2" ...');
  process.exit(1);
}

const SKIP_DIR = new Set(['node_modules', '.git', 'dist', 'dist-next', 'dist-prev', 'dist-broken', '.updates', 'data', 'restore', 'updates', 'ai-brain']);
const ROOT_FILES = ['package.json', 'package-lock.json', 'vercel.json', '.gitignore', 'README.md', 'DEPLOY-MAPS-PANEL.md', 'DATA-LAYOUT.md', 'UPDATES.md'];
const files = [];
function walk(rel) {
  const full = path.join(ROOT, rel);
  for (const e of fs.readdirSync(full, { withFileTypes: true })) {
    const r = path.posix.join(rel, e.name);
    if (e.isDirectory()) { if (!SKIP_DIR.has(e.name) && r !== 'backend/backend') walk(r); continue; }
    if (/^\.env/i.test(e.name) || /\.log$/i.test(e.name)) continue;
    files.push(r);
  }
}
['backend', 'frontend', 'api'].forEach(d => fs.existsSync(path.join(ROOT, d)) && walk(d));
ROOT_FILES.forEach(f => fs.existsSync(path.join(ROOT, f)) && files.push(f));

const manifest = { version, date: new Date().toISOString().slice(0, 10), notes };
// files the update deletes on the server (comma list in MP_REMOVE, paths from the app's root)
if (process.env.MP_REMOVE) manifest.remove = process.env.MP_REMOVE.split(',').map(s => s.trim()).filter(Boolean);
fs.writeFileSync(path.join(ROOT, 'version.json'), JSON.stringify({ version, date: manifest.date, notes }, null, 2) + '\n');
files.push('version.json');

/* ---- tiny zip writer ---- */
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = b => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const parts = [], central = [];
let offset = 0;
function add(name, data) {
  const nameBuf = Buffer.from(name, 'utf8');
  const deflated = zlib.deflateRawSync(data, { level: 9 });
  const useDeflate = deflated.length < data.length;
  const body = useDeflate ? deflated : data;
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x800, 6);
  local.writeUInt16LE(useDeflate ? 8 : 0, 8); local.writeUInt32LE(0, 10);
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
  parts.push(local, nameBuf, body);
  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0x800, 8);
  cd.writeUInt16LE(useDeflate ? 8 : 0, 10); cd.writeUInt32LE(0, 12); cd.writeUInt32LE(crc, 16);
  cd.writeUInt32LE(body.length, 20); cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(nameBuf.length, 28);
  cd.writeUInt32LE(offset, 42);
  central.push(cd, nameBuf);
  offset += 30 + nameBuf.length + body.length;
}
add('update.json', Buffer.from(JSON.stringify(manifest, null, 2)));
for (const f of files) add(f, fs.readFileSync(path.join(ROOT, f)));
const cdBuf = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length + 1, 8); end.writeUInt16LE(files.length + 1, 10);
end.writeUInt32LE(cdBuf.length, 12); end.writeUInt32LE(offset, 16);
const outDir = path.join(ROOT, 'updates');
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, `map-panel-${version}.zip`);
fs.writeFileSync(out, Buffer.concat([...parts, cdBuf, end]));
console.log(`${path.relative(ROOT, out)}: ${files.length} fayl, ${(fs.statSync(out).size / 1024 / 1024).toFixed(2)} MB`);
