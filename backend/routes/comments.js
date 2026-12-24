// Pinned comments (Figma-like): right click anywhere → "Şərh yaz". A comment is
// pinned to a spot of a page (a diagram point, a list row, a report row, an AI
// message) and has a thread of replies. Admins, editors and the developer see them
// (on pages they can open). An İstifadəçi (viewer) sees ONLY a comment that names them
// with @login (and can answer it there); they never see public comments and cannot start one.
// Stored in data/comments.json as { threads: [...] }.
import { Router } from 'express';
import { getFile, putFile } from '../services/store.js';
import { broadcastAll } from './presence.js';
import { readAccounts, DEV_USERNAME, cleanName } from '../services/accounts.js';
import { BUILTIN_USERS } from './auth.js';

const router = Router();
const dataPath = () => (process.env.DATA_PATH || 'data').replace(/^\/|\/$/g, '');
const filePath = () => `${dataPath()}/comments.json`;
const MAX_TEXT = 2000;
const MAX_THREADS = 5000;

// one write at a time, so two comments sent together are both kept
let chain = Promise.resolve();
function update(fn) {
  const run = chain.then(async () => {
    const f = await getFile(filePath());
    const data = f && f.content && Array.isArray(f.content.threads) ? f.content : { threads: [] };
    const out = await fn(data);
    await putFile(filePath(), data);
    return out;
  });
  chain = run.catch(() => {});
  return run;
}
async function readAll() {
  const f = await getFile(filePath());
  return f && f.content && Array.isArray(f.content.threads) ? f.content.threads : [];
}

// which section a page belongs to (an İstifadəçi only sees the sections ticked for them)
function sectionOf(page) {
  const m = /^\/(is-axislari|normativ-senedler|sablonlar|vezife-telimatlari)(\/hesabat)?/.exec(page || '');
  if (!m) return null;
  const kind = { 'is-axislari': 'diagrams', 'normativ-senedler': 'pdfs', sablonlar: 'templates', 'vezife-telimatlari': 'jobs' }[m[1]];
  return { kind, report: !!m[2] };
}
function canOpen(user, page) {
  if (!user) return false;
  if (page === '*ai') return user.role === 'admin' || !!user.dev;
  const a = user.access;
  if (!a) return true;
  const s = sectionOf(page);
  if (!s) return true;
  return a.includes(s.kind) || (s.report && a.includes(`${s.kind}-hesabat`));
}
const isBoss = u => !!u.dev || u.role === 'admin' || u.role === 'superadmin';

// people a comment can be addressed to with @login: every account that is switched on,
// İstifadəçi (viewer) accounts too (that is the only way they get a comment).
// The developer is never listed for others.
async function people(viewer) {
  const acc = await readAccounts();
  const list = [];
  for (const u of acc.users || []) {
    if (u.disabled || u.username === DEV_USERNAME) continue;
    list.push({ username: u.username, name: u.name || u.username, role: u.role });
  }
  for (const b of BUILTIN_USERS) {
    if (acc.builtins?.[b.username]?.disabled) continue;
    if (list.some(x => x.username === b.username)) continue;
    list.push({ username: b.username, name: acc.builtins?.[b.username]?.name || b.name || b.username, role: b.role });
  }
  return list.filter(x => x.username !== viewer?.username);
}
// "@kenan" in a text → known logins (any case), each once
async function mentionsIn(text, viewer) {
  const tags = [...String(text || '').matchAll(/@([a-z0-9._-]{2,32})/gi)].map(m => m[1].toLowerCase().replace(/[._-]+$/, ''));
  if (!tags.length) return [];
  const known = await people(null);
  const out = [];
  for (const t of tags) {
    const hit = known.find(p => p.username.toLowerCase() === t);
    if (hit && hit.username !== viewer.username && !out.includes(hit.username)) out.push(hit.username);
  }
  return out;
}
// a comment with @names is private: only its writer and the people named see it
// (and the developer, who sees every comment, @names or not)
// an İstifadəçi (viewer) only ever sees comments that name them
// exported for Gemini (services/aiRead): it reads only the comments the asking user may see
export const sees = (user, t) => {
  if (!canOpen(user, t.page)) return false;
  if (user.dev) return true;
  if (user.role === 'viewer') return !!(t.to && t.to.includes(user.username));
  return !t.to || !t.to.length || t.by === user.username || t.to.includes(user.username);
};
const clean = t => String(t || '').replace(/\r/g, '').trim().slice(0, MAX_TEXT);
const newId = p => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
function cleanAnchor(a) {
  if (!a || typeof a !== 'object') return null;
  const num = v => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 10000) / 10000 : 0);
  if (a.k === 'd') return { k: 'd', x: num(a.x), y: num(a.y) };
  if (a.k === 'e' && typeof a.a === 'string' && a.a.length < 200) return { k: 'e', a: a.a, ax: num(a.ax), ay: num(a.ay) };
  if (a.k === 'r') return { k: 'r', x: num(a.x), y: num(a.y) };
  return null;
}
function tell(page) { try { broadcastAll('comments', { page }); } catch { /* ignore */ } }

// GET /api/comments?page=/is-axislari/12 → the threads of that page (and of the AI panel)
router.get('/', async (req, res, next) => {
  try {
    const pages = String(req.query.page || '').split(',').filter(Boolean).slice(0, 4);
    const all = await readAll();
    // 2.2.16: names saved with a stray dot above "i" are shown clean
    const clean = t => ({ ...t, name: cleanName(t.name), replies: (t.replies || []).map(r => ({ ...r, name: cleanName(r.name) })) });
    res.json({ threads: all.filter(t => pages.includes(t.page) && sees(req.user, t)).map(clean) });
  } catch (e) { next(e); }
});

// GET /api/comments/people → who can be named with @login
router.get('/people', async (req, res, next) => {
  try {
    if (!req.user || req.user.role === 'viewer') return res.json({ people: [] });
    res.json({ people: await people(req.user) });
  } catch (e) { next(e); }
});

// POST /api/comments { page, anchor, text, color } → a new pinned thread
// (@login in the text: only the writer and the people named see it)
router.post('/', async (req, res, next) => {
  try {
    const page = String(req.body?.page || '').slice(0, 200);
    const anchor = cleanAnchor(req.body?.anchor);
    const text = clean(req.body?.text);
    if (!page || !anchor) return res.status(400).json({ error: 'Yer düz deyil' });
    if (!text) return res.status(400).json({ error: 'Şərh boşdur' });
    if (!canOpen(req.user, page)) return res.status(403).json({ error: 'Bu bölməyə icazəniz yoxdur' });
    if (req.user.role === 'viewer') return res.status(403).json({ error: 'Şərhi ancaq adminlər başlaya bilər' });
    const t = {
      id: newId('t'), page, anchor,
      by: req.user.username, name: req.user.name || req.user.username,
      color: /^#[0-9a-f]{6}$/i.test(req.body?.color || '') ? req.body.color : null,
      text, at: new Date().toISOString(), replies: [], solved: false,
      to: await mentionsIn(text, req.user)
    };
    await update(d => {
      d.threads.push(t);
      if (d.threads.length > MAX_THREADS) d.threads.splice(0, d.threads.length - MAX_THREADS);
    });
    tell(page);
    res.status(201).json(t);
  } catch (e) { next(e); }
});

// POST /api/comments/:id/reply { text }
router.post('/:id/reply', async (req, res, next) => {
  try {
    const text = clean(req.body?.text);
    if (!text) return res.status(400).json({ error: 'Cavab boşdur' });
    const named = await mentionsIn(text, req.user);
    const out = await update(d => {
      const t = d.threads.find(x => x.id === req.params.id);
      if (!t || !sees(req.user, t)) return null;
      // a private comment: people named in a reply join it
      if (t.to && t.to.length) for (const n of named) if (n !== t.by && !t.to.includes(n)) t.to.push(n);
      t.replies = t.replies || [];
      t.replies.push({ id: newId('r'), by: req.user.username, name: req.user.name || req.user.username, color: /^#[0-9a-f]{6}$/i.test(req.body?.color || '') ? req.body.color : null, text, at: new Date().toISOString() });
      if (t.replies.length > 300) t.replies.splice(0, t.replies.length - 300);
      return t;
    });
    if (!out) return res.status(404).json({ error: 'Şərh tapılmadı' });
    tell(out.page);
    res.json(out);
  } catch (e) { next(e); }
});

// PATCH /api/comments/:id { solved, anchor } → mark solved / open again, or move the pin
router.patch('/:id', async (req, res, next) => {
  try {
    const out = await update(d => {
      const t = d.threads.find(x => x.id === req.params.id);
      if (!t || !sees(req.user, t)) return null;
      if (typeof req.body?.solved === 'boolean') {
        t.solved = req.body.solved;
        t.solvedBy = t.solved ? (req.user.name || req.user.username) : undefined;
        t.solvedAt = t.solved ? new Date().toISOString() : undefined;
      }
      if (req.body?.anchor && (t.by === req.user.username || isBoss(req.user))) {
        const a = cleanAnchor(req.body.anchor);
        if (a) t.anchor = a;
      }
      return t;
    });
    if (!out) return res.status(404).json({ error: 'Şərh tapılmadı' });
    tell(out.page);
    res.json(out);
  } catch (e) { next(e); }
});

// DELETE /api/comments/:id (the whole thread) or /:id/reply/:rid (one reply): the author or an admin
router.delete('/:id', async (req, res, next) => {
  try {
    let denied = false;
    const out = await update(d => {
      const i = d.threads.findIndex(x => x.id === req.params.id);
      if (i < 0) return null;
      const t = d.threads[i];
      if (!sees(req.user, t)) return null;
      if (t.by !== req.user.username && !isBoss(req.user)) { denied = true; return null; }
      d.threads.splice(i, 1);
      return t;
    });
    if (denied) return res.status(403).json({ error: 'Yalnız yazan silə bilər' });
    if (!out) return res.status(404).json({ error: 'Şərh tapılmadı' });
    tell(out.page);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
router.delete('/:id/reply/:rid', async (req, res, next) => {
  try {
    let denied = false;
    const out = await update(d => {
      const t = d.threads.find(x => x.id === req.params.id);
      const r = t?.replies?.find(x => x.id === req.params.rid);
      if (!t || !r || !sees(req.user, t)) return null;
      if (r.by !== req.user.username && !isBoss(req.user)) { denied = true; return null; }
      t.replies = t.replies.filter(x => x.id !== r.id);
      return t;
    });
    if (denied) return res.status(403).json({ error: 'Yalnız yazan silə bilər' });
    if (!out) return res.status(404).json({ error: 'Tapılmadı' });
    tell(out.page);
    res.json(out);
  } catch (e) { next(e); }
});

export default router;
