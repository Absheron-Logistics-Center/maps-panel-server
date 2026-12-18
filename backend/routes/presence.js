// routes/presence.js — live cursors: who is on which page and where their
// mouse is, Figma-style. Works on the own server (one process holds every
// connection). On Vercel each request can land on a different instance, so
// the panel does not start it there.
//
//   GET  /api/presence/stream?token=…&cid=…   Server-Sent Events
//        event: hello   { cid, color, roster }
//        event: roster  [ { cid, username, name, color, page, title } ]   who is online, where
//        event: cur     { cid, x, y, m, v }                               a cursor moved
//        event: bye     { cid }
//   POST /api/presence   { cid, page, title, x, y, m, v }
//
// Live view (like TeamViewer, watch only): someone opens another person's screen.
//   POST /api/presence/watch { cid, target, on }   start / stop watching
//        → the watched person gets  event: watch { count, names, full }  and, while
//          count > 0, records their page with rrweb and sends it:
//   POST /api/presence/rr    { cid, events }        → watchers get  event: rr { from, events }
//        when the watched person leaves:  event: rr-end { from }
// Permission (since 1.6.14):
//   the developer watches anyone at once and silently: no question, no notice;
//   anyone else must be let in: the watched person gets  event: watch-ask { reqId, name, color }
//   and answers POST /api/presence/watch/answer { cid, reqId, ok }; the watcher gets
//   event: watch-answer { target, ok, reason }  (reason: rejected | timeout | gone | stopped).
//   POST /api/presence/watch/stop { cid }: the watched person ends it (everyone named on their notice).
//   The notice on the watched screen names everyone who watches, except the developer.
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { isDisabled } from '../services/accounts.js';
import { logActivity } from './activity.js';

const router = Router();
const clients = new Map(); // cid -> { res, username, name, color, page, title, last }
const watching = new Map(); // watched cid -> Set of watcher cids
const asking = new Map();   // reqId -> { watcher, target, timer }   waiting for the watched person's yes/no
const ASK_MS = 60 * 1000;

const COLORS = ['#F7CF5B', '#6B7A99', '#7DD3FC', '#F7900A', '#4CAF6A', '#E0218A', '#1A73E8', '#8B5CF6', '#14B8A6', '#EF4444'];
function colorFor(username) {
  let h = 0;
  for (const c of String(username)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

const validCid = c => /^[a-z0-9-]{6,40}$/i.test(String(c || ''));

// Fəaliyyət: "panelə girdi" when a person opens the panel (their first open tab) and "paneldən çıxdı"
// when their last tab closes. A reload or a page change reconnects within seconds: wait 90 s before
// calling it leaving. Never for the developer (logActivity skips them).
const tabsOf = new Map();   // username -> { n, user, info, timer }
const LEAVE_MS = Number(process.env.MP_LEAVE_MS) || 90 * 1000;
function reqInfo(req) {
  return { headers: { 'user-agent': req.headers['user-agent'], 'x-forwarded-for': req.headers['x-forwarded-for'] }, socket: { remoteAddress: req.socket?.remoteAddress } };
}
function tabOpened(user, req) {
  const k = user.username;
  const t = tabsOf.get(k);
  if (t) { t.n += 1; if (t.timer) { clearTimeout(t.timer); t.timer = null; } return; }   // already here, or came back after a reload
  tabsOf.set(k, { n: 1, user, info: reqInfo(req), timer: null });
  logActivity(user, 'open', reqInfo(req));
}
function tabClosed(user) {
  const t = tabsOf.get(user.username);
  if (!t) return;
  t.n = Math.max(0, t.n - 1);
  if (t.n > 0 || t.timer) return;
  t.timer = setTimeout(() => {
    const cur = tabsOf.get(user.username);
    if (!cur || cur.n > 0) return;
    tabsOf.delete(user.username);
    logActivity(cur.user, 'close', cur.info);
  }, LEAVE_MS);
  t.timer.unref?.();
}

function write(res, event, data) {
  if (res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

// Who may see whose cursor:
//   the developer's cursor is seen by nobody but the developer;
//   an İstifadəçi (viewer) does not see admins' or editors' cursors either, only other İstifadəçis.
function canSee(viewer, other) {
  if (other.dev && !viewer.dev) return false;
  if (viewer.role === 'viewer' && other.role !== 'viewer') return false;
  return true;
}
function roster(viewer) {
  return [...clients.entries()]
    .filter(([, c]) => !viewer || canSee(viewer, c))
    .map(([cid, c]) => ({
      cid, username: c.username, name: c.name, color: c.color, page: c.page, title: c.title, since: c.since,
      // really there: their tab is in front and their mouse is on the page (a phone: they touched it lately)
      here: !!c.here, mob: !!c.mob
    }));
}
// tell the watched person who is watching (the developer is never named, only counted);
// full: a new watcher needs the whole page once
function tellWatched(target, full = false) {
  const t = clients.get(target);
  if (!t) return;
  const set = watching.get(target) || new Set();
  const ws = [...set].map(w => clients.get(w)).filter(Boolean);
  // count = everyone (the page must be recorded); names = those the person is told about (never the developer)
  write(t.res, 'watch', { count: ws.length, names: [...new Set(ws.filter(w => !w.dev).map(w => w.name))], full });
}
function stopWatching(watcherCid) {
  for (const [target, set] of watching) {
    if (set.delete(watcherCid)) {
      if (!set.size) watching.delete(target);
      tellWatched(target);
    }
  }
}

// A diagram was saved: everyone else's open copy of it reloads (see Diagram.jsx)
export function announceSaved(info) {
  for (const [id, c] of clients) {
    if (id === info.cid) continue;
    write(c.res, 'saved', { id: info.id, by: info.by, name: info.name });
  }
}

// something everyone may need to reload (pinned comments of a page): one small event to all
export function broadcastAll(event, data) {
  for (const c of clients.values()) write(c.res, event, data);
}

let rosterTimer = null;
function broadcastRoster() {
  // many joins/leaves at once (a restart) → one message
  if (rosterTimer) return;
  rosterTimer = setTimeout(() => {
    rosterTimer = null;
    for (const c of clients.values()) write(c.res, 'roster', roster(c));
  }, 120);
}

export async function presenceStream(req, res) {
  const token = String(req.query.token || '');
  const cid = String(req.query.cid || '');
  let user;
  try { user = jwt.verify(token, process.env.JWT_SECRET || 'absheron-secret'); }
  catch { return res.status(401).json({ error: 'Unauthorized' }); }
  if (!validCid(cid)) return res.status(400).json({ error: 'cid' });
  if (await isDisabled(user.username, !!user.builtin).catch(() => false)) return res.status(401).json({ error: 'Hesab deaktiv edilib' });

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  // live view and cursors must arrive at once: no waiting to fill packets
  try { req.socket?.setNoDelay?.(true); } catch { /* ignore */ }
  res.write('retry: 2000\n\n');

  const old = clients.get(cid);
  if (old) { try { old.res.end(); } catch { /* ignore */ } }
  const c = {
    res, username: user.username, name: user.name || user.username, color: colorFor(user.username),
    role: user.role, dev: !!user.dev,
    page: String(req.query.page || ''), title: String(req.query.title || '').slice(0, 120), since: Date.now(), last: Date.now()
  };
  clients.set(cid, c);
  if (!old) tabOpened({ username: user.username, name: user.name, role: user.role, dev: !!user.dev }, req);
  write(res, 'hello', { cid, color: c.color, roster: roster(c) });
  broadcastRoster();

  const ping = setInterval(() => { if (!res.writableEnded) res.write(': ping\n\n'); }, 20000);
  req.on('close', () => {
    clearInterval(ping);
    if (clients.get(cid)?.res === res) {
      clients.delete(cid);
      tabClosed({ username: c.username });
      stopWatching(cid);
      // questions this person was asked or was asking end too
      for (const [id, a] of asking) {
        if (a.target === cid || a.watcher === cid) {
          clearTimeout(a.timer); asking.delete(id);
          if (a.target === cid) { const w = clients.get(a.watcher); if (w) write(w.res, 'watch-answer', { target: cid, ok: false, reason: 'gone' }); }
          else { const t = clients.get(a.target); if (t) write(t.res, 'watch-ask-cancel', { reqId: id }); }
        }
      }
      const ws = watching.get(cid);
      if (ws) {
        for (const w of ws) { const wc = clients.get(w); if (wc) write(wc.res, 'rr-end', { from: cid }); }
        watching.delete(cid);
      }
      for (const o of clients.values()) if (canSee(o, c)) write(o.res, 'bye', { cid });
      broadcastRoster();
    }
  });
}

const num = v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10000) / 10000 : null);
const px = v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
// a menu someone has open (status list, folder ⋯ menu): drawn read-only on the others' screens
function cleanPop(p) {
  if (p === null) return null;
  if (!p || typeof p !== 'object' || typeof p.o !== 'string' || p.o.length > 80) return undefined;
  if (typeof p.html !== 'string' || p.html.length > 30000) return undefined;
  return { o: p.o, dx: px(p.dx), dy: px(p.dy), w: px(p.w), h: px(p.h), html: p.html };
}

router.post('/', (req, res) => {
  const b = req.body || {};
  const c = clients.get(String(b.cid || ''));
  if (!c || c.username !== req.user.username) return res.status(204).end();
  c.last = Date.now();
  // present = tab in front AND (mouse on the page, or a touch screen that is being used)
  const mob = b.mob === true;
  const here = b.tab !== false && (b.v !== false || mob);
  if (here !== !!c.here || mob !== !!c.mob) { c.here = here; c.mob = mob; broadcastRoster(); }
  const page = typeof b.page === 'string' ? b.page.slice(0, 200) : c.page;
  const title = typeof b.title === 'string' ? b.title.slice(0, 120) : c.title;
  if (page !== c.page || title !== c.title) {
    c.page = page; c.title = title;
    broadcastRoster();
  }
  const msg = {
    cid: b.cid,
    x: b.m === 'd' ? px(b.x) : num(b.x), y: b.m === 'd' ? px(b.y) : num(b.y),
    // f = both axes are fractions of the page area, p = x fraction + y pixels,
    // d = diagram units on the diagram canvas (the same spot at any zoom)
    m: b.m === 'f' || b.m === 'd' ? b.m : 'p',
    v: b.v !== false,
    tab: b.tab !== false, mob: b.mob === true,
    // the element under the pointer (see PresenceLayer.jsx), so it lands on the same thing on every screen
    a: typeof b.a === 'string' && b.a.length <= 80 ? b.a : null,
    // L/R: pixels from the element's left/right edge; P: pixels from its top-left (a nearby element); F: fractions
    am: ['L', 'R', 'P'].includes(b.am) ? b.am : 'F',
    ax: ['L', 'R', 'P'].includes(b.am) ? px(b.ax) : num(b.ax),
    ay: b.am === 'P' ? px(b.ay) : num(b.ay),
    // the folders around it (nearest first), for screens where that folder is closed
    ap: Array.isArray(b.ap) ? b.ap.filter(x => typeof x === 'string' && x.length <= 80).slice(0, 6) : []
  };
  if ('pop' in b) { const pop = cleanPop(b.pop); if (pop !== undefined) msg.pop = pop; }
  for (const [cid, o] of clients) {
    if (cid !== b.cid && o.page === c.page && canSee(o, c)) write(o.res, 'cur', msg);
  }
  res.status(204).end();
});

// drop connections that went silent (laptop closed without a clean close)
setInterval(() => {
  const now = Date.now();
  for (const [cid, c] of clients) {
    if (now - c.last > 10 * 60 * 1000 && c.res.writableEnded) clients.delete(cid);
  }
}, 60000).unref();
// a phone that sent nothing for a minute (screen off, put away) is no longer "here"
setInterval(() => {
  const now = Date.now();
  let changed = false;
  for (const c of clients.values()) if (c.here && c.mob && now - c.last > 60000) { c.here = false; changed = true; }
  if (changed) broadcastRoster();
}, 15000).unref();

export default router;

/* Messages from a cursor: hover someone's name, "Mesaj yaz", and the text shows next to your
 * cursor on their screen until they close it; they can answer ("Cavab yaz").
 *   POST /msg { cid, to, text, replyTo? }  →  event 'msg' { id, from, name, color, text, replyTo, at } to `to`
 * Anyone may write to a person whose cursor they can see; anyone who got a message may answer it. */
const messages = new Map();   // id -> { from, to, at } (the newest 500, to allow answers)
router.post('/msg', (req, res) => {
  const { cid, to, text, replyTo } = req.body || {};
  const me = clients.get(String(cid || ''));
  if (!me || me.username !== req.user.username) return res.status(409).json({ error: 'Canlı bağlantı yoxdur, səhifəni yeniləyin' });
  const t = clients.get(String(to || ''));
  if (!t) return res.status(404).json({ error: 'Bu adam artıq paneldə deyil' });
  const body = String(text || '').replace(/\r/g, '').trim().slice(0, 500);
  if (!body) return res.status(400).json({ error: 'Mesaj boşdur' });
  const orig = replyTo ? messages.get(String(replyTo)) : null;
  const isReply = !!(orig && orig.to === String(cid) && orig.from === String(to));
  if (!isReply && (!canSee(me, t) || t.username === me.username)) return res.status(403).json({ error: 'Bu adama yazmaq olmur' });
  const id = `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  messages.set(id, { from: String(cid), to: String(to), at: Date.now() });
  if (messages.size > 500) messages.delete(messages.keys().next().value);
  write(t.res, 'msg', { id, from: String(cid), name: me.name, color: me.color, text: body, replyTo: isReply ? String(replyTo) : null, at: new Date().toISOString() });
  res.json({ ok: true, id });
});

router.post('/watch', (req, res) => {
  const { cid, target, on } = req.body || {};
  const me = clients.get(String(cid || ''));
  if (!me || me.username !== req.user.username) return res.status(409).json({ error: 'Canlı bağlantı yoxdur, səhifəni yeniləyin' });
  if (!on) {
    const set = watching.get(String(target || ''));
    if (set?.delete(cid)) { if (!set.size) watching.delete(target); tellWatched(target); }
    // still waiting for a yes/no: take the question back
    for (const [id, q] of asking) {
      if (q.watcher === cid && q.target === String(target || '')) {
        clearTimeout(q.timer); asking.delete(id);
        const t = clients.get(q.target); if (t) write(t.res, 'watch-ask-cancel', { reqId: id });
      }
    }
    return res.status(204).end();
  }
  const t = clients.get(String(target || ''));
  if (!t) return res.status(404).json({ error: 'Bu adam artıq paneldə deyil' });
  if (me.role === 'viewer' || !canSee(me, t) || t.username === me.username) return res.status(403).json({ error: 'Bu ekrana baxmağa icazə yoxdur' });
  // the developer: at once, silently
  if (me.dev) {
    if (!watching.has(target)) watching.set(target, new Set());
    watching.get(target).add(cid);
    tellWatched(target, true);
    return res.json({ ok: true, name: t.name, color: t.color, page: t.page });
  }
  // everyone else: the watched person decides
  for (const [id, q] of asking) if (q.watcher === cid && q.target === target) { clearTimeout(q.timer); asking.delete(id); }
  const reqId = Math.random().toString(36).slice(2, 12);
  const timer = setTimeout(() => {
    if (!asking.delete(reqId)) return;
    const w = clients.get(cid); if (w) write(w.res, 'watch-answer', { target, ok: false, reason: 'timeout' });
    const tt = clients.get(target); if (tt) write(tt.res, 'watch-ask-cancel', { reqId });
  }, ASK_MS);
  timer.unref?.();
  asking.set(reqId, { watcher: cid, target, timer });
  write(t.res, 'watch-ask', { reqId, name: me.name, color: me.color });
  res.json({ ok: true, pending: true, name: t.name, color: t.color, page: t.page });
});

// the watched person stops everyone they let in ("Dayandır" on their notice); the developer is not affected
router.post('/watch/stop', (req, res) => {
  const { cid } = req.body || {};
  const me = clients.get(String(cid || ''));
  if (!me || me.username !== req.user.username) return res.status(404).end();
  const set = watching.get(String(cid));
  if (set) {
    for (const w of [...set]) {
      const wc = clients.get(w);
      if (wc?.dev) continue;
      set.delete(w);
      if (wc) write(wc.res, 'watch-answer', { target: String(cid), ok: false, reason: 'stopped' });
    }
    if (!set.size) watching.delete(String(cid));
    tellWatched(String(cid));
  }
  res.status(204).end();
});

// the watched person's yes / no
router.post('/watch/answer', (req, res) => {
  const { cid, reqId, ok } = req.body || {};
  const me = clients.get(String(cid || ''));
  const q = asking.get(String(reqId || ''));
  if (!me || me.username !== req.user.username || !q || q.target !== String(cid)) return res.status(404).json({ error: 'Sorğu artıq yoxdur' });
  clearTimeout(q.timer); asking.delete(String(reqId));
  const w = clients.get(q.watcher);
  if (!w) return res.status(204).end();
  if (ok) {
    if (!watching.has(q.target)) watching.set(q.target, new Set());
    watching.get(q.target).add(q.watcher);
    tellWatched(q.target, true);
  }
  write(w.res, 'watch-answer', { target: q.target, ok: !!ok, reason: ok ? null : 'rejected' });
  res.status(204).end();
});

router.post('/rr', (req, res) => {
  const { cid, events } = req.body || {};
  const me = clients.get(String(cid || ''));
  if (!me || me.username !== req.user.username || !Array.isArray(events)) return res.status(204).end();
  const set = watching.get(cid);
  if (!set?.size) return res.status(410).end();             // nobody is watching any more: stop recording
  for (const w of set) { const wc = clients.get(w); if (wc) write(wc.res, 'rr', { from: cid, events }); }
  res.status(204).end();
});
