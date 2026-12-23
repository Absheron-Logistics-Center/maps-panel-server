// uiVersions.js — every user moves to a new interface when THEY want,
// like a phone update. There is one server and one set of data; only the
// screens differ:
//
//   frontend/versions/<version>/   one built interface per installed version
//   frontend/dist/                 the build from before this system (fallback)
//   data/auth/ui-versions.json     { users: { <username>: { version, at } } }
//
// Which interface a browser gets is decided per request from the mp_ui
// cookie (set by the page from the user's record). A user with no record
// yet is pinned to the newest interface the first time they are seen, and
// stays on it until they press "Yenilə" in their own bell.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getFile, putFile } from './store.js';
import { compareVersions } from './updater.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
export const VERSIONS_DIR = path.join(ROOT, 'frontend', 'versions');
export const DIST_DIR = path.join(ROOT, 'frontend', 'dist');
const KEEP = 30;   // how far back the developer can look (each build ~50 MB with the fonts)
const RECORDS = () => `${(process.env.DATA_PATH || 'data').replace(/^\/|\/$/g, '')}/auth/ui-versions.json`;

const validVersion = v => /^\d+(\.\d+){0,3}([.-][a-z0-9]+)?$/i.test(String(v || ''));

function readInfo(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'ui-version.json'), 'utf8')); } catch { return null; }
}

/** installed interfaces, newest first: [{ version, date, notes, legacy? }] */
export function listUi() {
  const out = [];
  try {
    for (const name of fs.readdirSync(VERSIONS_DIR)) {
      const dir = path.join(VERSIONS_DIR, name);
      if (!validVersion(name) || !fs.existsSync(path.join(dir, 'index.html'))) continue;
      const info = readInfo(dir) || {};
      out.push({ version: name, date: info.date || null, notes: Array.isArray(info.notes) ? info.notes : [], builtAt: info.builtAt || null, draft: !!info.draft, instant: !!info.instant });
    }
  } catch { /* no versions yet */ }
  // the build in dist/ (made before this system, or by an older updater)
  const legacy = readInfo(DIST_DIR);
  if (fs.existsSync(path.join(DIST_DIR, 'index.html')) && legacy?.version && !out.some(v => v.version === legacy.version)) {
    out.push({ version: legacy.version, date: legacy.date || null, notes: legacy.notes || [], legacy: true });
  }
  return out.sort((a, b) => compareVersions(b.version, a.version));
}

/** the interfaces everyone may use: a newly installed one stays a TEST version (only the developer
 *  gets it) until the developer presses "Yayımla" in the update window */
export function publicUi() { return listUi().filter(v => !v.draft); }

/** mark an installed interface as test (draft) or published */
// instant (2.2.2): published with "Hamını dərhal yenilə": every open page moves to it at once,
// without the 60 s countdown (also a page that was editing)
export function setDraft(version, draft, { instant = false } = {}) {
  if (!validVersion(version)) return false;
  const file = path.join(VERSIONS_DIR, version, 'ui-version.json');
  const info = readInfo(path.join(VERSIONS_DIR, version));
  if (!info) return false;
  if (draft) info.draft = true; else { delete info.draft; info.publishedAt = new Date().toISOString(); if (instant) info.instant = true; else delete info.instant; }
  fs.writeFileSync(file, JSON.stringify(info, null, 2));
  return true;
}

/** a test version older than a released one is out of date: it counts as released (nobody
 *  should be asked to publish or cancel it any more). Run after a publish and at start. */
export function clearStaleDrafts() {
  const all = listUi();
  const newestPublic = all.find(v => !v.draft && !v.legacy);
  if (!newestPublic) return 0;
  let n = 0;
  for (const v of all) {
    if (v.draft && compareVersions(v.version, newestPublic.version) < 0 && setDraft(v.version, false)) n++;
  }
  return n;
}

export function enabled() {
  return process.env.SERVE_FRONTEND === '1' && !process.env.VERCEL;
}

/** index.html for a version (falls back to the newest one) */
export function indexFor(version) {
  const list = listUi();
  const hit = version && list.find(v => v.version === version);
  // no (known) version asked for: the newest PUBLISHED one, never a test version
  const pick = hit || publicUi()[0] || list[0];
  if (pick && !pick.legacy) return path.join(VERSIONS_DIR, pick.version, 'index.html');
  return path.join(DIST_DIR, 'index.html');
}

/* ---------------- per-user records ---------------- */
let cache = null, cacheAt = 0, chain = Promise.resolve();
async function readRecords() {
  if (cache && Date.now() - cacheAt < 10000) return cache;
  let doc = null;
  try { doc = (await getFile(RECORDS()))?.content || null; } catch { doc = cache; }
  cache = { users: doc?.users && typeof doc.users === 'object' ? doc.users : {} };
  cacheAt = Date.now();
  return cache;
}
function writeRecord(username, patch) {
  chain = chain.catch(() => {}).then(async () => {
    cacheAt = 0;
    const cur = await readRecords();
    cur.users[username] = { ...(cur.users[username] || {}), ...patch, at: new Date().toISOString() };
    await putFile(RECORDS(), { users: cur.users, updatedAt: new Date().toISOString() });
    cache = cur; cacheAt = Date.now();
  });
  return chain;
}

/** What this user runs and what is newer for them.
 *  always: everyone but the developer always updates by itself (no switch to turn off). */
export async function forUser(username, { always = false } = {}) {
  // everyone but the developer only ever sees published interfaces (not the test one)
  const list = always ? publicUi() : listUi();
  if (!list.length) return { enabled: false };
  const rec = (await readRecords()).users[username];
  let mine = rec?.version;
  if (!mine || !list.some(v => v.version === mine)) {
    // (a user somehow on a test version is moved back to the newest published one too)
    // first time seen, or their version was removed: pin to the newest
    mine = list[0].version;
    await writeRecord(username, { version: mine }).catch(() => {});
  }
  const newer = list.filter(v => compareVersions(v.version, mine) > 0);
  return {
    enabled: true,
    mine,
    // the developer looking at an older interface: where "Qayıt" goes back to
    previewFrom: !always && rec?.previewFrom && list.some(v => v.version === rec.previewFrom) ? rec.previewFrom : null,
    // the developer: every interface kept on the server, to look at an older one
    all: always ? undefined : list.filter(v => !v.legacy).map(v => ({ version: v.version, date: v.date, draft: !!v.draft })),
    auto: always,                      // everyone but the developer updates by itself (the developer's switch is gone)
    managed: always,                   // the screen shows no versions, updates come by themselves
    latest: list[0].version,
    newer: newer.map(v => ({ version: v.version, date: v.date, notes: v.notes, draft: !!v.draft, instant: !!v.instant }))
  };
}

export async function switchUser(username, version, { preview = false } = {}) {
  const list = listUi();
  if (!list.some(v => v.version === version)) {
    const e = new Error('Bu versiya serverdə yoxdur.'); e.status = 400; throw e;
  }
  // preview: only to look; remember where it came from so "Qayıt" goes back there.
  // An ordinary switch (also "Yenilə" in an old interface) ends the preview.
  let previewFrom = null;
  if (preview) {
    const rec = (await readRecords()).users[username];
    previewFrom = rec?.previewFrom || rec?.version || null;
    if (previewFrom === version) previewFrom = null;
  }
  await writeRecord(username, { version, previewFrom });
  return forUser(username);
}

/* ---------------- used by the installer ---------------- */
export function versionDir(version) { return path.join(VERSIONS_DIR, version); }

/** keep the newest KEEP builds (and any still in someone's record is fine to lose: they move to the newest) */
export function pruneUi() {
  const list = listUi().filter(v => !v.legacy);
  for (const v of list.slice(KEEP)) {
    try { fs.rmSync(path.join(VERSIONS_DIR, v.version), { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

export function removeUi(version) {
  if (!validVersion(version)) return;
  try { fs.rmSync(path.join(VERSIONS_DIR, version), { recursive: true, force: true }); } catch { /* ignore */ }
}

/** the user's own "update by itself" switch (off by default) */
export async function setAuto(username, auto) {
  await writeRecord(username, { auto: !!auto });
  return forUser(username);
}
