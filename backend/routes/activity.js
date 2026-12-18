// activity.js: who used the panel, when and for how long (developer only can read it).
//
//   POST /api/activity/beat     {page}  once a minute while a person is really using
//                                       the panel (tab in front, moved or typed in the
//                                       last 5 minutes). One minute of screen time.
//   POST /api/activity/logout           "Çıxış" pressed
//   (own server) routes/presence.js writes "open" when a person opens the panel (first tab)
//   and "close" when their last tab has been closed for 90 s
//   GET  /api/activity?days=7           developer: everything in the last N days (+ server clock check)
//   POST /api/activity/repair {hours, apply}  developer: fix records written by a wrong server clock
//
// Logins are written by routes/auth.js (logActivity). One small JSON per person per
// day: data/activity/<YYYY-MM-DD>__<username>.json (Baku time), so two people never write
// the same document. The developer is never recorded.
import { Router } from 'express';
import { getFile, putFile, listJson } from '../services/store.js';
import { clockInfo, clockOffset } from '../services/clock.js';
import { repairActivity } from '../services/activityRepair.js';

const router = Router();
const requireDev = (req, res, next) => (req.user?.dev ? next() : res.status(403).json({ error: 'Yalnız developer' }));
const MIN = 60000;
const SESSION_GAP = 6 * MIN;          // a pause longer than this starts a new sitting
const KEEP_EVENTS = 300;

// Azerbaijan is UTC+4 all year
const bakuDate = (ms = Date.now()) => new Date(ms + 4 * 3600000).toISOString().slice(0, 10);
const safe = (u) => String(u || '').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 60);
const DIR = () => `${(process.env.DATA_PATH || 'data').replace(/^\/|\/$/g, '')}/activity/`;
const docPath = (date, username) => `${DIR()}${date}__${safe(username)}.json`;

function sectionOf(page) {
  const p = String(page || '');
  if (/^\/is-axislari\/hesabat/.test(p)) return 'diagrams-hesabat';
  if (/^\/is-axislari\/./.test(p)) return 'diagram';
  if (p === '/is-axislari') return 'diagrams';
  for (const [path, key] of [['/normativ-senedler', 'pdfs'], ['/sablonlar', 'templates'], ['/vezife-telimatlari', 'jobs']]) {
    if (p === path) return key;
    if (p.startsWith(path + '/hesabat')) return `${key}-hesabat`;
  }
  return 'hub';
}

async function readDoc(date, user) {
  const r = await getFile(docPath(date, user.username)).catch(() => null);
  const d = r?.content && typeof r.content === 'object' ? r.content : null;
  return {
    date, username: user.username, minutes: 0, pages: {}, sessions: [], events: [], lastMinute: null,
    ...(d || {}),
    name: user.name || d?.name || user.username,
    role: user.role || d?.role || ''
  };
}
const writeDoc = (doc) => putFile(docPath(doc.date, doc.username), doc);

function clientInfo(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim().slice(0, 60);
  const ua = String(req.headers['user-agent'] || '');
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Brauzer';
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? (/(iPhone|iPad)/.test(ua) ? 'iOS' : 'macOS') : /Android/.test(ua) ? 'Android' : /Linux/.test(ua) ? 'Linux' : '';
  return { ip, device: [browser, os].filter(Boolean).join(', ') };
}

/** Write one login / logout line (never for the developer). Never throws. */
export async function logActivity(user, type, req) {
  try {
    if (!user || user.dev) return;
    const doc = await readDoc(bakuDate(), user);
    doc.events.push({ t: new Date().toISOString(), type, ...clientInfo(req) });
    if (doc.events.length > KEEP_EVENTS) doc.events = doc.events.slice(-KEEP_EVENTS);
    await writeDoc(doc);
  } catch (e) { console.warn('[activity]', e.message); }
}

router.post('/beat', async (req, res) => {
  try {
    if (req.user.dev) return res.status(204).end();
    const now = Date.now();
    const minute = Math.floor(now / MIN);
    const doc = await readDoc(bakuDate(now), req.user);
    if (doc.lastMinute === minute) return res.status(204).end();   // another tab already counted this minute
    doc.lastMinute = minute;
    doc.minutes += 1;
    const sec = sectionOf(req.body?.page);
    doc.pages[sec] = (doc.pages[sec] || 0) + 1;
    const last = doc.sessions[doc.sessions.length - 1];
    const iso = new Date(now).toISOString();
    if (last && now - Date.parse(last.end) <= SESSION_GAP) last.end = iso;
    else doc.sessions.push({ start: new Date(now - MIN).toISOString(), end: iso });
    await writeDoc(doc);
    res.status(204).end();
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/logout', async (req, res) => {
  await logActivity(req.user, 'logout', req);
  res.status(204).end();
});

router.get('/', requireDev, async (req, res) => {
  try {
    const days = Math.max(1, Math.min(90, Number(req.query.days) || 7));
    const from = bakuDate(Date.now() - (days - 1) * 86400000);
    const dir = DIR();
    const paths = (await listJson(dir))
      .filter(p => p.startsWith(dir) && p.slice(dir.length, dir.length + 10) >= from);
    const docs = [];
    for (let i = 0; i < paths.length; i += 25) {
      const part = await Promise.all(paths.slice(i, i + 25).map(p => getFile(p).then(r => r?.content).catch(() => null)));
      part.forEach(d => { if (d && typeof d === 'object' && d.username) docs.push(d); });
    }
    const people = new Map();
    for (const d of docs) {
      if (!people.has(d.username)) people.set(d.username, { username: d.username, name: d.name, role: d.role, days: [] });
      const p = people.get(d.username);
      p.name = d.name || p.name; p.role = d.role || p.role;
      p.days.push({ date: d.date, minutes: d.minutes || 0, pages: d.pages || {}, sessions: d.sessions || [], events: d.events || [] });
    }
    for (const p of people.values()) p.days.sort((a, b) => a.date.localeCompare(b.date));
    res.json({ from, to: bakuDate(), days, people: [...people.values()], clock: clockInfo() });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/**
 * POST /api/activity/repair {hours?, apply?}  developer: move the records written while the
 * server clock was wrong. hours defaults to the measured clock error. apply=false: only preview.
 */
router.post('/repair', requireDev, async (req, res) => {
  try {
    const h = Number(req.body?.hours);
    const shift = Number.isFinite(h) && h !== 0 ? Math.round(h * 3600000) : clockOffset();
    res.json(await repairActivity({ shift, apply: req.body?.apply === true }));
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

export default router;
