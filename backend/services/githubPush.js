// githubPush.js: the developer's "GitHub-a göndər" button (own server only).
//
// Sends the whole project as it is on this server, code AND data/, to a GitHub
// repository branch as one new commit. It talks to the GitHub API directly
// (no git program needed on the server):
//   1. read the branch's last commit and its file list
//   2. compare every local file with it (same hash = unchanged, skipped)
//   3. upload only the changed / new files, make one commit, move the branch
// Files are never deleted on GitHub (data is never hard-deleted here either).
//
// Never sent: secrets (.env*, the token file), node_modules, build output,
// update packages and backups (same list as .gitignore), files over 50 MB.
// The token is kept in .mp-secrets/github.json (outside data/, never sent,
// never returned to the browser).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT } from './updater.js';

const SECRET_DIR = path.join(ROOT, '.mp-secrets');
const CONFIG = path.join(SECRET_DIR, 'github.json');
const LAST = path.join(ROOT, '.updates', 'github-last.json');
const API = process.env.GITHUB_API_URL || 'https://api.github.com';   // overridable for tests
const MAX_BYTES = 50 * 1024 * 1024;

const SKIP_DIRS = new Set([
  'node_modules', '.git', '.updates', 'updates', '.mp-secrets', 'ai-brain', 'dist',
  'frontend/dist', 'frontend/dist-next', 'frontend/dist-prev', 'frontend/versions', 'frontend/versions-next'
]);
const SKIP_FILE = [
  /(^|\/)\.env($|\.)/i, /\.log$/i, /\.tmp$/i, /(^|\/)\.DS_Store$/,
  /^data\/\.mongo-outbox\.json$/, /^data\/\.write-probe\.json$/, /^backend\/\.env$/
];

let running = null;            // the push in progress (one at a time)
let progress = null;           // { step, done, total }
let lastError = null;          // { at, error } of the last failed push

/* ---------- settings ---------- */
function readConfig() {
  try { return JSON.parse(fs.readFileSync(CONFIG, 'utf8')); } catch { return {}; }
}
function envConfig() {
  return {
    token: process.env.GITHUB_TOKEN || '',
    repo: process.env.GITHUB_REPO || '',
    branch: process.env.GITHUB_BRANCH || ''
  };
}
function config() {
  const f = readConfig(), e = envConfig();
  return { token: f.token || e.token, repo: f.repo || e.repo, branch: f.branch || e.branch || 'main' };
}
function cleanRepo(s) {
  return String(s || '').trim()
    .replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
}

export function githubInfo() {
  const c = config();
  let last = null;
  try { last = JSON.parse(fs.readFileSync(LAST, 'utf8')); } catch { /* never pushed */ }
  return { configured: !!(c.token && c.repo), repo: c.repo, branch: c.branch, hasToken: !!c.token, last, running: !!running, progress, lastError };
}

export function saveGithubConfig({ token, repo, branch }) {
  const cur = readConfig();
  const next = {
    token: token ? String(token).trim() : cur.token || '',
    repo: repo != null ? cleanRepo(repo) : cur.repo || '',
    branch: branch ? String(branch).trim() : cur.branch || 'main'
  };
  if (next.repo && !/^[\w.-]+\/[\w.-]+$/.test(next.repo)) {
    const e = new Error('Repo "istifadəçi/ad" kimi yazılmalıdır, məsələn Absheron-Logistics-Center/maps-panel-server'); e.status = 400; throw e;
  }
  fs.mkdirSync(SECRET_DIR, { recursive: true });
  fs.writeFileSync(CONFIG, JSON.stringify(next, null, 2));
  return githubInfo();
}

/* ---------- GitHub API ---------- */
async function gh(c, method, url, body) {
  if (typeof fetch !== 'function') throw new Error('Bu Node versiyasında fetch yoxdur (Node 18+ lazımdır).');
  const r = await fetch(API + url, {
    method,
    headers: {
      Authorization: `Bearer ${c.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'map-panel',
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  let j = null;
  try { j = text ? JSON.parse(text) : null; } catch { /* not json */ }
  if (!r.ok) {
    const msg = j?.message || text || r.statusText;
    // GitHub's "secondary rate limit" (too many writes too fast) is not a permission problem:
    // wait as long as GitHub says and go on (ghRetry)
    if ((r.status === 403 || r.status === 429) && /rate limit/i.test(msg)) {
      const ra = Number(r.headers.get('retry-after'));
      const reset = Number(r.headers.get('x-ratelimit-reset'));
      const wait = ra > 0 ? ra : reset > 0 ? Math.max(1, reset - Math.floor(Date.now() / 1000)) : 60;
      const e = new Error(`GitHub çox sorğu limiti: ${wait} saniyə sonra yenidən cəhd edin.`);
      e.rateLimited = true; e.wait = wait; e.status = 429; e.gh = r.status;
      throw e;
    }
    const e = new Error(
      r.status === 401 ? 'GitHub tokeni qəbul olunmadı (köhnəlib və ya səhvdir).'
        : r.status === 403 ? `GitHub icazə vermədi: ${msg}. Tokenin bu repoya "Contents: Read and write" icazəsi olmalıdır.`
          : r.status === 404 ? `Repo və ya branch tapılmadı (${c.repo} / ${c.branch}), ya da tokenin ona icazəsi yoxdur.`
            : `GitHub: ${msg}`
    );
    e.status = r.status === 409 || r.status === 422 ? 409 : 502;
    e.gh = r.status;
    throw e;
  }
  return j;
}

/* ---------- local files ---------- */
function walk(dir = ROOT, rel = '', out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${ent.name}` : ent.name;
    if (ent.isSymbolicLink()) continue;
    if (ent.isDirectory()) {
      if (SKIP_DIRS.has(r) || ent.name === 'node_modules' || ent.name === '.git') continue;
      walk(path.join(dir, ent.name), r, out);
    } else if (ent.isFile()) {
      if (SKIP_FILE.some(rx => rx.test(r))) continue;
      out.push(r);
    }
  }
  return out;
}
const blobSha = buf => crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** A GitHub call that waits out a rate limit (as long as GitHub asks, 30 s - 10 min) and tries again. */
async function ghRetry(c, method, url, body) {
  for (let attempt = 0; ; attempt++) {
    try { return await gh(c, method, url, body); }
    catch (e) {
      if (!e.rateLimited || attempt >= 5) throw e;
      const secs = Math.min(600, Math.max(30, e.wait || 60));
      const before = progress;
      for (let left = secs; left > 0; left -= 5) {
        progress = { ...(before || {}), step: `GitHub limiti: ${left} saniyə gözlənilir, sonra davam edir` };
        await sleep(Math.min(5, left) * 1000);
      }
      progress = before;
    }
  }
}

/** Text that can go straight into the tree request (no separate blob write): UTF-8 without NULs. */
function asText(buf) {
  if (buf.includes(0)) return null;
  const t = buf.toString('utf8');
  return Buffer.byteLength(t, 'utf8') === buf.length && !t.includes('\uFFFD') ? t : null;
}


/* ---------- the push ---------- */
async function pushOnce(c, message, who) {
  progress = { step: 'GitHub oxunur', done: 0, total: 0 };
  const ref = await ghRetry(c, 'GET', `/repos/${c.repo}/git/ref/heads/${encodeURIComponent(c.branch)}`);
  const parent = ref.object.sha;
  const commit = await ghRetry(c, 'GET', `/repos/${c.repo}/git/commits/${parent}`);
  const tree = await ghRetry(c, 'GET', `/repos/${c.repo}/git/trees/${commit.tree.sha}?recursive=1`);
  const remote = new Map((tree.tree || []).filter(t => t.type === 'blob').map(t => [t.path, t.sha]));

  progress = { step: 'Fayllar müqayisə olunur', done: 0, total: 0 };
  const files = walk();
  const changed = [], skipped = [];
  for (const f of files) {
    const abs = path.join(ROOT, f);
    const st = fs.statSync(abs);
    if (st.size > MAX_BYTES) { skipped.push(f); continue; }
    const buf = fs.readFileSync(abs);
    if (remote.get(f) !== blobSha(buf)) changed.push({ path: f, buf, mode: (st.mode & 0o111) ? '100755' : '100644' });
  }
  if (!changed.length) return { nothing: true, files: files.length, skipped };

  // GitHub limits how many writes come in a short time ("secondary rate limit"): text files go
  // INSIDE the tree requests (no write per file); only binary files are written one by one, slowly
  progress = { step: 'Fayllar göndərilir', done: 0, total: changed.length };
  const entries = [];
  for (const f of changed) {
    const t = asText(f.buf);
    if (t != null) { entries.push({ path: f.path, mode: f.mode, type: 'blob', content: t, size: f.buf.length }); continue; }
    const blob = await ghRetry(c, 'POST', `/repos/${c.repo}/git/blobs`, { content: f.buf.toString('base64'), encoding: 'base64' });
    entries.push({ path: f.path, mode: f.mode, type: 'blob', sha: blob.sha, size: 0 });
    progress = { ...progress, done: progress.done + 1 };
    await sleep(1000);
  }

  progress = { step: 'Commit yaradılır', done: changed.length, total: changed.length };
  let base = commit.tree.sha;
  // a few large tree requests (about 3 MB of text each) instead of one write per file
  for (let k = 0; k < entries.length;) {
    const part = [];
    let bytes = 0;
    while (k < entries.length && (part.length === 0 || (bytes + entries[k].size < 3e6 && part.length < 400))) {
      const { size, ...ent } = entries[k++];
      bytes += size; part.push(ent);
    }
    const t = await ghRetry(c, 'POST', `/repos/${c.repo}/git/trees`, { base_tree: base, tree: part });
    base = t.sha;
    progress = { ...progress, step: `Commit yaradılır (${k} / ${entries.length})` };
  }
  const msg = (message && String(message).trim()) || `Paneldən göndərildi: ${changed.length} fayl`;
  const made = await ghRetry(c, 'POST', `/repos/${c.repo}/git/commits`, {
    message: `${msg}\n\nMap-Panel server (${who || 'developer'}), ${new Date().toISOString()}`,
    tree: base,
    parents: [parent]
  });
  await ghRetry(c, 'PATCH', `/repos/${c.repo}/git/refs/heads/${encodeURIComponent(c.branch)}`, { sha: made.sha, force: false });
  return { commit: made.sha, url: `https://github.com/${c.repo}/commit/${made.sha}`, changed: changed.length, files: files.length, skipped };
}

export async function pushToGithub({ message, who }) {
  const c = config();
  if (!c.token || !c.repo) { const e = new Error('Əvvəlcə GitHub tokenini və reponu yazın.'); e.status = 400; throw e; }
  if (running) { const e = new Error('Göndərmə artıq gedir.'); e.status = 409; throw e; }
  lastError = null;
  running = (async () => {
    try {
      let out;
      try { out = await pushOnce(c, message, who); }
      catch (e) {
        // someone pushed to the branch meanwhile: read it again and retry once
        if (e.gh === 422 || e.gh === 409) out = await pushOnce(c, message, who);
        else throw e;
      }
      const last = { at: new Date().toISOString(), by: who || null, repo: c.repo, branch: c.branch, ...out };
      try { fs.mkdirSync(path.dirname(LAST), { recursive: true }); fs.writeFileSync(LAST, JSON.stringify(last, null, 2)); } catch { /* ignore */ }
      return last;
    } catch (e) {
      lastError = { at: new Date().toISOString(), error: e.message };
      throw e;
    } finally {
      running = null;
      progress = null;
    }
  })();
  return running;
}
