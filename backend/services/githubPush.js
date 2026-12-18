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
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function gh(c, method, url, body) {
  if (typeof fetch !== 'function') throw new Error('Bu Node versiyasında fetch yoxdur (Node 18+ lazımdır).');

  // GitHub can return a secondary rate-limit response even while the primary
  // API quota remains available. Honour Retry-After and back off before retrying.
  for (let attempt = 0; ; attempt++) {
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

    if (r.ok) return j;

    const msg = j?.message || text || r.statusText;
    const lower = String(msg).toLowerCase();
    const retryAfter = Number(r.headers.get('retry-after'));
    const resetAt = Number(r.headers.get('x-ratelimit-reset'));
    const primaryLimited = r.headers.get('x-ratelimit-remaining') === '0';
    const secondaryLimited = lower.includes('secondary rate limit') ||
      lower.includes('abuse detection') || lower.includes('rate limit');
    const retryableLimit = r.status === 429 || (r.status === 403 && (primaryLimited || secondaryLimited));

    if (retryableLimit && attempt < 5) {
      let waitMs = Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1000
        : primaryLimited && resetAt > 0
          ? Math.max(1000, resetAt * 1000 - Date.now() + 1000)
          : Math.min(60_000, 5000 * (2 ** attempt));
      await sleep(Math.min(waitMs, 120_000));
      continue;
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

async function pool(items, n, fn) {
  let i = 0;
  const workers = Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; await fn(items[k], k); }
  });
  await Promise.all(workers);
}

/* ---------- the push ---------- */
async function pushOnce(c, message, who) {
  progress = { step: 'GitHub oxunur', done: 0, total: 0 };
  const ref = await gh(c, 'GET', `/repos/${c.repo}/git/ref/heads/${encodeURIComponent(c.branch)}`);
  const parent = ref.object.sha;
  const commit = await gh(c, 'GET', `/repos/${c.repo}/git/commits/${parent}`);
  const tree = await gh(c, 'GET', `/repos/${c.repo}/git/trees/${commit.tree.sha}?recursive=1`);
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

  progress = { step: 'Fayllar hazırlanır', done: 0, total: changed.length };
  // Text files can be included directly in a Git Trees API request. This
  // avoids one POST /git/blobs request per source file. Binary files still
  // need blobs; send those one at a time to avoid GitHub abuse-rate limits.
  const entries = [];
  const binary = [];
  for (const f of changed) {
    const text = f.buf.toString('utf8');
    const isText = !f.buf.includes(0) && Buffer.from(text, 'utf8').equals(f.buf);
    if (isText) {
      entries.push({ path: f.path, mode: f.mode, type: 'blob', content: text });
    } else {
      binary.push(f);
    }
    progress = { ...progress, done: progress.done + 1 };
  }

  progress = { step: 'Fayllar göndərilir', done: 0, total: binary.length };
  for (const f of binary) {
    const blob = await gh(c, 'POST', `/repos/${c.repo}/git/blobs`, { content: f.buf.toString('base64'), encoding: 'base64' });
    entries.push({ path: f.path, mode: f.mode, type: 'blob', sha: blob.sha });
    progress = { ...progress, done: progress.done + 1 };
    // A small gap between content-creation requests reduces secondary limits.
    await sleep(1000);
  }

  progress = { step: 'Commit yaradılır', done: changed.length, total: changed.length };
  let base = commit.tree.sha;
  for (let k = 0; k < entries.length; k += 100) {
    const t = await gh(c, 'POST', `/repos/${c.repo}/git/trees`, { base_tree: base, tree: entries.slice(k, k + 100) });
    base = t.sha;
  }
  const msg = (message && String(message).trim()) || `Paneldən göndərildi: ${changed.length} fayl`;
  const made = await gh(c, 'POST', `/repos/${c.repo}/git/commits`, {
    message: `${msg}\n\nMap-Panel server (${who || 'developer'}), ${new Date().toISOString()}`,
    tree: base,
    parents: [parent]
  });
  await gh(c, 'PATCH', `/repos/${c.repo}/git/refs/heads/${encodeURIComponent(c.branch)}`, { sha: made.sha, force: false });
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
