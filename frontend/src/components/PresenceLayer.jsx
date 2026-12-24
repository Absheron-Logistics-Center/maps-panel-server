// PresenceLayer.jsx — live cursors. Everyone on the same page sees the
// other people's mouse pointer with their name under it. Nothing else:
// your own pointer is never drawn.
//
// Positions are sent relative to the page's main area, so different screen
// sizes, scroll positions and diagram zoom levels still line up:
//   diagram canvas  → x and y in diagram units (mode "d"): the same spot of the
//                     diagram at any zoom, screen size or canvas size
//   lists / tables  → x as a fraction, y in pixels from the top (mode "p")
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { X, MessageCircle, MonitorPlay, Send, CornerDownRight } from 'lucide-react';
// 2.2.23: the message box in the new comment card's look
import './presenceWrite/presenceWrite.css';
import { getToken } from '../api/client.js';

const API_URL = import.meta.env.VITE_API_URL || '';
const SEND_MS = 50;

function findRoot() {
  const canvas = document.querySelector('.diagram-canvas');
  if (canvas) return { el: canvas, m: 'd', z: Number(canvas.getAttribute('data-zoom')) || 1 };
  const table = document.querySelector('.hs-table');
  if (table) return { el: table, m: 'p' };
  const wrap = document.querySelector('.home-wrap');
  if (wrap) return { el: wrap, m: 'p' };
  return { el: document.body, m: 'p' };
}

// Anchors: the pointer is also sent relative to the element under it, so it
// lands on the same thing on every screen even when layouts differ (screen
// width, a user seeing fewer sections or buttons than an admin).
//   [data-pr] / [data-sel] (a hub tile, a folder, a list item): fraction of the box
//   top bar left part: pixels from its left edge; right part: pixels from its right edge
const LANDMARKS = [
  ['.topbar .top-left', 'tl', 'L'],
  ['.topbar .top-right', 'tr', 'R'],
  ['.topbar', 'tb', 'F']
];
const TAGGED = '[data-pr], [data-sel], tr[data-key]';
// menus that open on top of the page (status list, folder ⋯ menu): NOT shown to the others either
const MENU = '.status-menu, .gm-menu, [role="menu"], [role="listbox"]';
// windows in the middle of the screen (rename, new folder, restore, ...): NOT shown to the others
// (a copy of someone's window on your screen looked like a live view); their pointer is hidden meanwhile
const DIALOG = '.pdf-modal-card, .rd-card, [role="dialog"]';
const POPUP = MENU;
function idOf(el) {
  if (el.hasAttribute('data-pr')) return `p:${el.getAttribute('data-pr')}`;
  if (el.hasAttribute('data-sel')) return `s:${el.getAttribute('data-sel')}`;
  return `k:${el.getAttribute('data-key')}`;
}
// in a gap (between rows, inside an open folder's empty space): the closest row or folder
function nearestTagged(x, y) {
  let best = null, bd = 220;
  document.querySelectorAll(TAGGED).forEach(el => {
    if (el.closest('.motion-ghost, .pr-layer')) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || x < r.left - 48 || x > r.right + 48) return;
    const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    if (d < bd) { bd = d; best = el; }
  });
  return best;
}
function anchorAt(x, y) {
  const el = document.elementFromPoint(x, y);
  if (!el || el.closest('.diagram-canvas')) return null;
  if (openDialog()) return { id: 'dlg', el: null, mode: 'F' };   // busy in a window: no pointer for the others
  const pop = openPopup();
  if (pop && pop.p.contains(el)) return { id: 'pop', el: pop.p, mode: 'F', ap: pop.owner ? foldersAround(pop.owner) : [] };
  const tagged = el.closest(TAGGED);
  if (tagged) return { id: idOf(tagged), el: tagged, mode: 'F', ap: foldersAround(tagged) };
  for (const [sel, id, mode] of LANDMARKS) {
    const a = el.closest(sel);
    if (a) return { id, el: a, mode };
  }
  const near = nearestTagged(x, y);
  if (near) return { id: idOf(near), el: near, mode: 'P', ap: foldersAround(near) };
  return null;
}
// A highlight + name tag that lives INSIDE the row/folder it marks, so it scrolls
// with it natively (a fixed overlay redrawn on scroll trailed behind on a fast scroll).
function Pinned({ host, children }) {
  useLayoutEffect(() => {
    if (!host) return undefined;
    const n = Number(host.dataset.prPins || 0);
    if (n === 0 && getComputedStyle(host).position === 'static') host.dataset.prPos = '1';
    host.dataset.prPins = String(n + 1);
    if (host.dataset.prPos) host.style.position = 'relative';
    return () => {
      const left = Number(host.dataset.prPins || 1) - 1;
      if (left > 0) { host.dataset.prPins = String(left); return; }
      delete host.dataset.prPins;
      if (host.dataset.prPos) { host.style.position = ''; delete host.dataset.prPos; }
    };
  }, [host]);
  if (!host || !host.isConnected) return null;
  return createPortal(<div className="pr-pin" aria-hidden="true">{children}</div>, host);
}
const stop = e => e.stopPropagation();

// a window or a menu open on this screen: nothing of it goes to the others, and the pointer hides meanwhile
// (the owner asked that no copy of someone's menu or window ever shows on another screen)
function openDialog() {
  for (const p of document.querySelectorAll(`${DIALOG}, ${MENU}`)) {
    if (p.closest('.pr-layer, .motion-ghost, .lw-backdrop')) continue;
    const r = p.getBoundingClientRect();
    if (r.width && r.height) return p;
  }
  return null;
}
// nothing is mirrored any more (see openDialog): no menu or window goes to the others
function openPopup() { return null; }
// what the open menu looks like, with the option under the pointer marked
function popupSnapshot(pop) {
  const clone = pop.p.cloneNode(true);
  const hov = [...pop.p.querySelectorAll(':hover')].pop();
  if (hov) {
    const i = [...pop.p.querySelectorAll('*')].indexOf(hov);
    const target = i >= 0 ? clone.querySelectorAll('*')[i] : null;
    (target?.closest('button, [role="option"], [role="menuitem"]') || target)?.classList.add('pr-hl');
  }
  // what is typed in the window's boxes (never passwords)
  const live = pop.p.querySelectorAll('input, textarea');
  const copies = clone.querySelectorAll('input, textarea');
  live.forEach((el, i) => {
    const c = copies[i];
    if (!c || (el.type && !['text', 'search', 'number', 'email', 'url', 'tel'].includes(el.type) && el.tagName === 'INPUT')) return;
    if (el.tagName === 'TEXTAREA') c.textContent = el.value; else c.setAttribute('value', el.value);
  });
  if (!pop.owner) {
    return { o: 'vp', dx: pop.r.left - window.innerWidth / 2, dy: pop.r.top - window.innerHeight / 2, w: pop.r.width, h: pop.r.height, html: clone.outerHTML.slice(0, 30000) };
  }
  const or = pop.owner.getBoundingClientRect();
  return { o: idOf(pop.owner), dx: pop.r.left - or.left, dy: pop.r.top - or.top, w: pop.r.width, h: pop.r.height, html: clone.outerHTML.slice(0, 30000) };
}

// Someone else's menu is drawn from plain markup only: no scripts, links, styles or events.
const SAFE_TAGS = new Set(['div', 'span', 'button', 'b', 'i', 'em', 'strong', 'small', 'ul', 'li', 'svg', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'g',
  'form', 'label', 'input', 'textarea', 'p', 'h1', 'h2', 'h3', 'h4', 'header', 'footer', 'section']);
const SAFE_ATTRS = new Set(['class', 'role', 'aria-selected', 'value', 'placeholder', 'type', 'disabled', 'checked', 'viewbox', 'width', 'height', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'd', 'cx', 'cy', 'r', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'points', 'rx', 'ry', 'xmlns']);
const safeCache = new Map();
function safeHtml(html) {
  if (safeCache.has(html)) return safeCache.get(html);
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const walk = (node) => {
    [...node.children].forEach(ch => {
      if (!SAFE_TAGS.has(ch.tagName.toLowerCase())) { ch.replaceWith(document.createTextNode(ch.textContent || '')); return; }
      [...ch.attributes].forEach(a => { if (!SAFE_ATTRS.has(a.name.toLowerCase())) ch.removeAttribute(a.name); });
      walk(ch);
    });
  };
  const root = doc.body.firstElementChild;
  walk(root);
  const out = root.innerHTML;
  if (safeCache.size > 50) safeCache.clear();
  safeCache.set(html, out);
  return out;
}
// The folders the pointer is inside (nearest first). Someone else may have them
// closed: then their folder lights up instead ("he is in here").
function foldersAround(el) {
  const out = [];
  let card = el.closest('.group-card');
  if (el.classList.contains('group-head')) card = card?.parentElement?.closest('.group-card');
  while (card && out.length < 6) {
    const head = card.querySelector(':scope > .group-head[data-sel]');
    if (head) out.push(`s:${head.getAttribute('data-sel')}`);
    card = card.parentElement?.closest('.group-card');
  }
  return out;
}
function anchorEl(id) {
  if (!id) return null;
  try {
    if (id.startsWith('p:')) return document.querySelector(`[data-pr="${CSS.escape(id.slice(2))}"]`);
    if (id.startsWith('s:')) return document.querySelector(`[data-sel="${CSS.escape(id.slice(2))}"]`);
    if (id.startsWith('k:')) return document.querySelector(`tr[data-key="${CSS.escape(id.slice(2))}"]`);
  } catch { return null; }
  const lm = LANDMARKS.find(l => l[1] === id);
  return lm ? document.querySelector(lm[0]) : null;
}

function pageLabel(page) {
  if (/^\/is-axislari\/hesabat/.test(page)) return 'İş axışları · hesabat';
  if (/^\/is-axislari\/./.test(page)) {
    const t = document.querySelector('.back-chip .label')?.textContent?.trim();
    return t ? `Diaqram: ${t}` : 'Diaqram';
  }
  if (page === '/is-axislari') return 'İş axışları';
  if (/^\/normativ-senedler\/hesabat/.test(page)) return 'Normativ sənədlər · hesabat';
  if (page === '/normativ-senedler') return 'Normativ sənədlər';
  if (/^\/sablonlar\/hesabat/.test(page)) return 'Şablonlar · hesabat';
  if (page === '/sablonlar') return 'Şablonlar';
  if (/^\/vezife-telimatlari\/hesabat/.test(page)) return 'Vəzifə təlimatları · hesabat';
  if (page === '/vezife-telimatlari') return 'Vəzifə təlimatları';
  return 'Əsas səhifə';
}

function textOn(hex) {
  const h = String(hex || '#000').replace('#', '');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 160 ? '#1f2937' : '#ffffff';
}

function cid() {
  try {
    let c = sessionStorage.getItem('presence-cid');
    if (!c) { c = 'c' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4); sessionStorage.setItem('presence-cid', c); }
    return c;
  } catch { return 'c' + Math.random().toString(36).slice(2, 14); }
}

const LiveWatch = lazy(() => import('./LiveWatch.jsx'));

// a phone / tablet: no mouse pointer, so touching and scrolling count as "here"
const IS_TOUCH = typeof window !== 'undefined' && !!window.matchMedia
  && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches;

export default function PresenceLayer({ page, me }) {
  const [enabled, setEnabled] = useState(false);
  const [roster, setRoster] = useState([]);
  const [cursors, setCursors] = useState({});        // cid -> { x, y, m, v, at }
  const [, setTick] = useState(0);                   // re-place cursors on scroll / resize
  const myCid = useMemo(cid, []);
  const pageRef = useRef(page);
  const last = useRef({ x: null, y: null, v: false });
  const sendState = useRef({ busy: false, pending: null, timer: null, lastAt: 0 });
  const popSent = useRef({ key: null, at: 0 });
  const [watch, setWatch] = useState(null);           // whose screen I am watching live
  const [watchedBy, setWatchedBy] = useState(null);   // { count, names } while someone watches mine
  const [asks, setAsks] = useState([]);               // [{ reqId, name, color }] people asking to watch my screen
  const canWatch = me && me.role !== 'viewer';
  // cursor messages: hover a name → "Mesaj yaz"; what arrives stays on screen until closed
  const [peer, setPeer] = useState(null);             // { cid, name, color, left, top, mode: menu | write | sent, text, err, busy }
  const [inbox, setInbox] = useState([]);             // messages people sent me
  const [replyFor, setReplyFor] = useState(null);     // { id, from, text, err, busy } my answer being typed
  const [replied, setReplied] = useState({});         // message id -> true once I answered it
  const [heldAt, setHeldAt] = useState({});           // sender cid -> { left, top }: bubbles stand still under the mouse
  const hoverRef = useRef(new Set());
  const sentRef = useRef(new Map());                  // my sent message id -> its text (shown above their answer)
  const peerTimer = useRef(0);

  /* ---------------- live view: record my page while someone watches it ---------------- */
  const rec = useRef({ stop: null, buf: [], timer: null, rrweb: null, starting: false });
  const stopRecording = useCallback(() => {
    const r = rec.current;
    try { r.stop?.(); } catch { /* ignore */ }
    r.stop = null; r.buf = []; clearTimeout(r.timer); r.timer = null;
  }, []);
  const flushRecording = useCallback(() => {
    const r = rec.current;
    r.timer = null;
    if (!r.buf.length || !r.stop) return;
    const events = r.buf.splice(0, r.buf.length);
    const token = getToken();
    fetch(`${API_URL}/api/presence/rr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ cid: myCid, events })
    }).then(res => { if (res.status === 410) stopRecording(); }).catch(() => {});
  }, [myCid, stopRecording]);
  const startRecording = useCallback(async (full) => {
    const r = rec.current;
    if (r.stop) { if (full) { try { r.rrweb.record.takeFullSnapshot(true); } catch { /* ignore */ } } return; }
    if (r.starting) return;
    r.starting = true;
    try {
      r.rrweb = r.rrweb || await import('rrweb');
      r.stop = r.rrweb.record({
        emit(e) {
          r.buf.push(e);
          if (!r.timer) r.timer = setTimeout(flushRecording, 16);   // 2.3.1: every 16 ms (one frame; was 25) so the watcher is closer behind
        },
        blockClass: 'pr-layer',
        blockSelector: '.pr-layer, .lw-backdrop, .pr-watched, .pr-pin, .pr-asks, .pr-msgs, .pr-peer',
        maskInputOptions: { password: true },
        // the pointer every 40 ms (rrweb's default holds it 500 ms, which made it lag and jump)
        // 2.3.1: scroll every 16 ms (was 50: the watcher saw the page jump while it scrolled)
        sampling: { mousemove: 16, mousemoveCallback: 16, scroll: 16, input: 'last', canvas: 8 },
        inlineStylesheet: true,
        // 2.3.1: canvases (the rulers) are sent as small pictures, 8 times a second at most, only when they change
        recordCanvas: true,
        dataURLOptions: { type: 'image/webp', quality: 0.7 },
        collectFonts: false
      }) || null;
    } catch (e) { console.warn('[live view]', e); }
    finally { r.starting = false; }
  }, [flushRecording]);
  useEffect(() => () => stopRecording(), [stopRecording]);

  // end the live view of everyone I let in (the notice's "Dayandır")
  const stopWatchers = useCallback(() => {
    setWatchedBy(null);
    const token = getToken();
    fetch(`${API_URL}/api/presence/watch/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ cid: myCid })
    }).catch(() => {});
  }, [myCid]);

  // my yes / no to someone who asked to watch my screen
  const answerAsk = useCallback((a, ok) => {
    setAsks(list => list.filter(x => x.reqId !== a.reqId));
    const token = getToken();
    fetch(`${API_URL}/api/presence/watch/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ cid: myCid, reqId: a.reqId, ok })
    }).catch(() => {});
  }, [myCid]);

  /* ---------------- cursor messages ---------------- */
  const postMsg = useCallback(async (to, text, replyTo) => {
    const token = getToken();
    const res = await fetch(`${API_URL}/api/presence/msg`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ cid: myCid, to, text, replyTo: replyTo || null })
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || 'Göndərilmədi');
    sentRef.current.set(d.id, text);
    if (sentRef.current.size > 200) sentRef.current.delete(sentRef.current.keys().next().value);
    return d.id;
  }, [myCid]);

  // hovering a name: a small menu under it (it stays put; the pointer itself keeps moving)
  const openPeer = useCallback((e, r) => {
    clearTimeout(peerTimer.current);
    const rect = e.currentTarget.getBoundingClientRect();
    // a message being written (or just sent) is never swapped for someone else's menu
    setPeer(p => (p && (p.cid === r.cid || p.mode !== 'menu'))
      ? p
      : { cid: r.cid, name: r.name, color: r.color, left: Math.min(rect.left, window.innerWidth - 300), top: Math.min(rect.bottom + 6, window.innerHeight - 190), mode: 'menu', text: '' });
  }, []);
  const leavePeer = useCallback(() => {
    clearTimeout(peerTimer.current);
    peerTimer.current = setTimeout(() => setPeer(p => (p && p.mode === 'menu' ? null : p)), 280);
  }, []);
  const keepPeer = useCallback(() => clearTimeout(peerTimer.current), []);
  const sendPeer = useCallback(async () => {
    const p = peer;
    if (!p || p.busy || !p.text.trim()) return;
    setPeer(x => x && { ...x, busy: true, err: '' });
    try {
      await postMsg(p.cid, p.text.trim());
      setPeer(x => x && { ...x, busy: false, mode: 'sent' });
      clearTimeout(peerTimer.current);
      peerTimer.current = setTimeout(() => setPeer(x => (x && x.mode === 'sent' ? null : x)), 1400);
    } catch (err) {
      setPeer(x => x && { ...x, busy: false, err: err.message });
    }
  }, [peer, postMsg]);

  const unhold = useCallback((from) => {
    if (hoverRef.current.has(from)) return;
    setHeldAt(h => { if (!h[from]) return h; const n = { ...h }; delete n[from]; return n; });
  }, []);
  const closeMsg = useCallback((m) => {
    setInbox(list => list.filter(x => x.id !== m.id));
    setReplyFor(r => (r && r.id === m.id ? null : r));
    hoverRef.current.delete(m.from);
    unhold(m.from);
  }, [unhold]);
  const sendReply = useCallback(async () => {
    const r = replyFor;
    if (!r || r.busy || !r.text.trim()) return;
    setReplyFor(x => x && { ...x, busy: true, err: '' });
    try {
      await postMsg(r.from, r.text.trim(), r.id);
      setReplied(d => ({ ...d, [r.id]: true }));
      setReplyFor(null);
      unhold(r.from);
    } catch (err) {
      setReplyFor(x => x && { ...x, busy: false, err: err.message });
    }
  }, [replyFor, postMsg, unhold]);

  // only on the own server (Vercel instances do not share memory)
  useEffect(() => {
    let off = false;
    fetch(`${API_URL}/api/system/version`, { cache: 'no-store' })
      .then(r => r.json()).then(v => { if (!off) setEnabled(v?.where === 'server'); })
      .catch(() => {});
    return () => { off = true; };
  }, []);

  /* ---------------- sending ---------------- */
  const post = useCallback((body) => {
    const st = sendState.current;
    if (st.busy) { st.pending = { ...(st.pending || {}), ...body }; return; }
    st.busy = true;
    st.lastAt = Date.now();
    const token = getToken();
    fetch(`${API_URL}/api/presence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ cid: myCid, ...body })
    }).catch(() => {}).finally(() => {
      st.busy = false;
      if (st.pending) { const p = st.pending; st.pending = null; post(p); }
    });
  }, [myCid]);

  const coords = useCallback((clientX, clientY) => {
    const { el, m, z } = findRoot();
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    if (m === 'd') return { x: Math.round((clientX - r.left) / z * 10) / 10, y: Math.round((clientY - r.top) / z * 10) / 10, m };
    const x = (clientX - r.left) / r.width;
    const y = m === 'f' ? (clientY - r.top) / r.height : (clientY - r.top);
    return { x, y, m };
  }, []);

  const sendCursor = useCallback((extra = {}) => {
    const l = last.current;
    const c = l.x == null ? null : coords(l.x, l.y);
    let anchor = {};
    if (c && l.v) {
      const a = anchorAt(l.x, l.y);
      const r = a?.el?.getBoundingClientRect();
      if (r && r.width && r.height) {
        const ax = a.mode === 'L' || a.mode === 'P' ? l.x - r.left : a.mode === 'R' ? r.right - l.x : (l.x - r.left) / r.width;
        const ay = a.mode === 'P' ? l.y - r.top : (l.y - r.top) / r.height;
        anchor = { a: a.id, am: a.mode, ax, ay, ap: a.ap || [] };
      } else {
        anchor = { a: a?.id === 'dlg' ? 'dlg' : null };
      }
    }
    // an open menu goes along when it changes (and now and then, for someone who just arrived)
    let popPart = {};
    const pop = openPopup();
    const snap = pop ? popupSnapshot(pop) : null;
    const key = snap ? `${snap.o}|${Math.round(snap.dx)}|${Math.round(snap.dy)}|${snap.html.length}|${snap.html.indexOf('pr-hl')}` : null;
    const ps = popSent.current;
    if (key !== ps.key || (key && Date.now() - ps.at > 2500)) {
      popPart = { pop: snap };
      ps.key = key; ps.at = Date.now();
    }
    const body = {
      page: pageRef.current,
      ...(c ? c : {}),
      ...anchor,
      ...popPart,
      v: !!(l.v && c),
      // tab in front, and a touch screen (no mouse): together they tell the others whether I am really here
      tab: !document.hidden,
      mob: IS_TOUCH,
      ...extra
    };
    const st = sendState.current;
    const wait = SEND_MS - (Date.now() - st.lastAt);
    if (wait > 0 && !extra.page) {
      clearTimeout(st.timer);
      st.queued = { ...(st.queued || {}), ...body };   // keep a menu change from an earlier, skipped send
      st.timer = setTimeout(() => { const q = st.queued; st.queued = null; post(q); }, wait);
      return;
    }
    const q = st.queued; st.queued = null; clearTimeout(st.timer);
    post({ ...(q || {}), ...body });
  }, [coords, post]);

  /* ---------------- receiving ---------------- */
  useEffect(() => {
    if (!enabled || !me) return;
    const token = getToken();
    if (!token) return;
    const url = `${API_URL}/api/presence/stream?token=${encodeURIComponent(token)}&cid=${myCid}&page=${encodeURIComponent(pageRef.current)}&title=${encodeURIComponent(pageLabel(pageRef.current))}`;
    const es = new EventSource(url);
    es.addEventListener('hello', e => { try { const h = JSON.parse(e.data); if (h.color) window.__mpMyColor = h.color; setRoster(h.roster || []); sendCursor({ page: pageRef.current, title: pageLabel(pageRef.current) }); } catch { /* ignore */ } });
    // pinned comments of a page changed somewhere: CommentsLayer reloads them
    // the developer changed Gemini's switches (1.9.21): AiHost asks for them again at once
    es.addEventListener('ai-features', () => { window.dispatchEvent(new Event('mp-ai-features')); });
    es.addEventListener('comments', e => {
      try { window.dispatchEvent(new CustomEvent('mp-comments', { detail: JSON.parse(e.data) })); } catch { /* ignore */ }
    });
    es.addEventListener('roster', e => { try { setRoster(JSON.parse(e.data) || []); } catch { /* ignore */ } });
    // live view
    es.addEventListener('watch', e => {
      try {
        const d = JSON.parse(e.data);
        setWatchedBy(d.count > 0 ? d : null);
        if (d.count > 0) startRecording(!!d.full); else stopRecording();
      } catch { /* ignore */ }
    });
    // someone (not the developer) asks to watch my screen: I decide
    es.addEventListener('watch-ask', e => { try { const d = JSON.parse(e.data); setAsks(a => [...a.filter(x => x.reqId !== d.reqId), d]); } catch { /* ignore */ } });
    es.addEventListener('watch-ask-cancel', e => { try { const d = JSON.parse(e.data); setAsks(a => a.filter(x => x.reqId !== d.reqId)); } catch { /* ignore */ } });
    // my request to watch someone was answered
    es.addEventListener('watch-answer', e => { try { window.dispatchEvent(new CustomEvent('mp-watch-answer', { detail: JSON.parse(e.data) })); } catch { /* ignore */ } });
    es.addEventListener('rr', e => { try { window.dispatchEvent(new CustomEvent('mp-rr', { detail: JSON.parse(e.data) })); } catch { /* ignore */ } });
    // 2.2.2: the developer published a new interface: the update checker looks at once
    es.addEventListener('ui-published', e => { try { window.dispatchEvent(new CustomEvent('mp-ui-published', { detail: JSON.parse(e.data) })); } catch { /* ignore */ } });
    es.addEventListener('saved', e => { try { window.dispatchEvent(new CustomEvent('mp-saved', { detail: JSON.parse(e.data) })); } catch { /* ignore */ } });
    es.addEventListener('rr-end', e => { try { window.dispatchEvent(new CustomEvent('mp-rr-end', { detail: JSON.parse(e.data) })); } catch { /* ignore */ } });
    // a message someone wrote me next to their pointer
    es.addEventListener('msg', e => {
      try {
        const d = JSON.parse(e.data);
        if (!d || !d.id) return;
        setInbox(list => (list.some(x => x.id === d.id) ? list : [...list, d].slice(-30)));
      } catch { /* ignore */ }
    });
    es.addEventListener('bye', e => {
      try { const { cid: c } = JSON.parse(e.data); setCursors(prev => { const n = { ...prev }; delete n[c]; return n; }); } catch { /* ignore */ }
    });
    es.addEventListener('cur', e => {
      try {
        const d = JSON.parse(e.data);
        setCursors(prev => ({
          ...prev,
          [d.cid]: {
            ...(prev[d.cid] || {}),
            ...(d.x != null ? { x: d.x, y: d.y, m: d.m, a: d.a || null, am: d.am, ax: d.ax, ay: d.ay, ap: Array.isArray(d.ap) ? d.ap : [] } : {}),
            ...('pop' in d ? { pop: d.pop } : {}),
            v: d.v,
            at: Date.now()
          }
        }));
      } catch { /* ignore */ }
    });
    return () => es.close();
  }, [enabled, me?.username, myCid, sendCursor, startRecording, stopRecording]);

  // page changed → tell the others, forget cursors of the old page
  useEffect(() => {
    pageRef.current = page;
    setCursors({});
    if (!enabled) return;
    const t = setTimeout(() => sendCursor({ page, title: pageLabel(page) }), 600); // diagram title appears after load
    return () => clearTimeout(t);
  }, [page, enabled, sendCursor]);

  /* ---------------- local input ---------------- */
  useEffect(() => {
    if (!enabled) return;
    const onMove = e => { last.current = { x: e.clientX, y: e.clientY, v: true }; sendCursor(); };
    const onLeave = e => { if (!e.relatedTarget) { last.current.v = false; sendCursor(); } };
    // at most once per frame: many scroll events per frame made scrolling stutter
    let scrollRaf = 0, scrollEnd = 0;
    const onScroll = () => {
      document.documentElement.classList.add('pr-scrolling');
      clearTimeout(scrollEnd);
      scrollEnd = setTimeout(() => document.documentElement.classList.remove('pr-scrolling'), 160);
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = 0;
        setTick(t => t + 1);
        if (last.current.v) sendCursor();
      });
    };
    const onResize = () => setTick(t => t + 1);
    const onVis = () => { if (document.hidden) last.current.v = false; sendCursor(); };
    // a touch screen: a touch or a key says "I am here"; while the page is in front a beat every 25 s
    const onTouch = () => sendCursor();
    const beat = IS_TOUCH ? setInterval(() => { if (!document.hidden) sendCursor(); }, 25000) : 0;
    window.addEventListener('touchstart', onTouch, { passive: true });
    window.addEventListener('keydown', onTouch);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseout', onLeave);
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseout', onLeave);
      window.removeEventListener('scroll', onScroll, { capture: true });
      if (scrollRaf) cancelAnimationFrame(scrollRaf);
      clearTimeout(scrollEnd);
      document.documentElement.classList.remove('pr-scrolling');
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('touchstart', onTouch);
      window.removeEventListener('keydown', onTouch);
      if (beat) clearInterval(beat);
    };
  }, [enabled, sendCursor]);

  // a menu opened or closed by a click or a key (no pointer move): tell the others right away
  useEffect(() => {
    if (!enabled) return;
    const check = () => setTimeout(() => {
      setTick(x => x + 1);                 // a folder opened or closed here: re-place everyone
      setTimeout(() => setTick(x => x + 1), 380);   // and again once its slide has finished
      const pop = openPopup();
      const now = pop ? 'open' : null;
      if ((popSent.current.key == null) !== (now == null)) sendCursor();
    }, 60);
    const t = setInterval(check, 800);
    window.addEventListener('pointerup', check, true);
    window.addEventListener('keyup', check, true);
    return () => { clearInterval(t); window.removeEventListener('pointerup', check, true); window.removeEventListener('keyup', check, true); };
  }, [enabled, sendCursor]);

  // fade idle cursors
  useEffect(() => {
    if (!enabled) return;
    const t = setInterval(() => setTick(x => x + 1), 1000);
    return () => clearInterval(t);
  }, [enabled]);

  if (!enabled) return null;

  // only other people: never your own pointer, not even from your other tab
  const others = roster.filter(r => r.cid !== myCid && r.username !== me?.username);
  const here = others.filter(r => r.page === page);
  const { el: rootEl, m: rootMode, z: rootZoom } = findRoot();
  const rr = rootEl.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  const now = Date.now();

  // where someone's open menu sits on this screen: next to the same row or folder
  // menus and windows sent by an older version are not shown
  function popRect() { return null; }

  function place(c) {
    if (c.x == null || c.a === 'dlg') return null;
    let left, top;
    const ar = c.a === 'pop' ? popRect(c) : anchorEl(c.a)?.getBoundingClientRect();
    let inside = null;
    if (ar && ar.width && ar.height && c.ax != null && c.ay != null) {
      left = c.am === 'L' || c.am === 'P' ? ar.left + c.ax : c.am === 'R' ? ar.right - c.ax : ar.left + c.ax * ar.width;
      top = c.am === 'P' ? ar.top + c.ay : ar.top + c.ay * ar.height;
    } else if (c.a) {
      // what they point at is inside a folder that is closed on this screen (or not shown here):
      // light up the nearest folder that is visible here, with their pointer on its head
      const head = (c.ap || []).map(anchorEl).find(h => h && h.getBoundingClientRect().height);
      if (!head) return null;
      const card = head.closest('.group-card') || head;
      const cr = card.getBoundingClientRect(), hr = head.getBoundingClientRect();
      left = hr.right - Math.min(150, hr.width * 0.3);
      top = hr.top + hr.height * 0.62;
      inside = { left: cr.left, top: cr.top, width: cr.width, height: cr.height, el: card };
    } else {
      // 'f' = an older version's canvas fractions: still placed on the canvas
      const onCanvas = rootMode === 'd' && (c.m === 'd' || c.m === 'f');
      if (!onCanvas && rootMode !== c.m && c.m) return null;
      if (c.m === 'd') {
        left = rr.left + c.x * (rootZoom || 1);
        top = rr.top + c.y * (rootZoom || 1);
      } else {
        left = rr.left + c.x * rr.width;
        top = c.m === 'f' ? rr.top + c.y * rr.height : rr.top + c.y;
      }
    }
    const pad = 10;
    const edge = left < pad || top < pad || left > vw - pad || top > vh - pad;
    return { left: Math.max(pad, Math.min(vw - pad, left)), top: Math.max(pad, Math.min(vh - pad, top)), edge, rawTop: top, inside };
  }

  // people who have a diagram open: on the list, its row (or its closed folder) lights up in their colour
  const inDiagram = page === '/is-axislari'
    ? others.filter(r => r.here).map(r => { const m = /^\/is-axislari\/(\d+)$/.exec(r.page || ''); return m ? { r, id: Number(m[1]) } : null; }).filter(Boolean)
    : [];
  function diagramBox(id) {
    const row = document.querySelector(`[data-sel="p:${id}"]`);
    if (row && row.getBoundingClientRect().height) return row;
    for (const gid of (window.__mpFoldersOf?.(id) || [])) {
      const head = document.querySelector(`[data-sel="g:${gid}"]`);
      if (head && head.getBoundingClientRect().height) return head.closest('.group-card') || head;
    }
    return null;
  }
  const tagsAt = new Map();   // two people in one diagram: their tags sit side by side

  // people on this page whose pointer cannot be drawn (mouse outside their window, other tab, a
  // window open, or not moved yet): a name tag at the top, so you still see that they are here
  const herePlaced = new Set(here.filter(r => { const c = cursors[r.cid]; return c && c.v && place(c); }).map(r => r.cid));
  // only people really here (tab in front, mouse on the page or a phone in use): an open tab alone is not enough
  const quiet = here.filter(r => !herePlaced.has(r.cid) && r.here);
  const onDiagram = /^\/is-axislari\/\d+$/.test(page || '');

  const layer = (
    <div className="pr-layer" aria-hidden="true">
      {quiet.length > 0 && (
        <div className="pr-here">
          {quiet.map(r => (
            <span
              key={`q${r.cid}`}
              className={`pr-tag pr-here-tag can-talk ${canWatch ? 'can-watch' : ''}`}
              style={{ '--pc': r.color, '--pf': textOn(r.color) }}
              onMouseDown={stop}
              onMouseEnter={e => openPeer(e, r)}
              onMouseLeave={leavePeer}
              onClick={canWatch ? (e) => { e.stopPropagation(); setWatch({ cid: r.cid, name: r.name, color: r.color }); } : (e) => { e.stopPropagation(); openPeer(e, r); }}
            >
              {r.name}<small>{r.mob ? 'telefondan baxır' : onDiagram ? 'bu diaqramdadır' : 'bu səhifədədir'}</small>
            </span>
          ))}
        </div>
      )}
      {inDiagram.map(({ r, id }) => {
        const host = diagramBox(id);
        if (!host) return null;
        const n = tagsAt.get(host) || 0;
        tagsAt.set(host, n + 1);
        return (
          <Pinned key={`d${r.cid}`} host={host}>
            <div className="pr-inside" style={{ '--pc': r.color }} />
            <span
              className={`pr-tag can-talk ${canWatch ? 'can-watch' : ''}`}
              style={{ top: -27 - n * 25, '--pc': r.color, '--pf': textOn(r.color) }}
              onMouseDown={stop}
              onMouseEnter={e => openPeer(e, r)}
              onMouseLeave={leavePeer}
              onClick={canWatch ? (e) => { e.stopPropagation(); setWatch({ cid: r.cid, name: r.name, color: r.color }); } : (e) => { e.stopPropagation(); openPeer(e, r); }}
            >
              {r.name}<small>diaqramı açıb</small>
            </span>
          </Pinned>
        );
      })}
      {here.map(r => {
        const c = cursors[r.cid];
        const pr = c?.pop ? popRect(c) : null;
        if (!pr) return null;
        return (
          <Fragment key={`m${r.cid}`}>
            <div className={`pr-pop ${pr.dialog ? 'dialog' : ''}`} style={{ left: pr.left, top: pr.top, width: pr.width, '--pc': r.color }}
              dangerouslySetInnerHTML={{ __html: safeHtml(c.pop.html) }} />
            {pr.dialog && (
              <span className="pr-tag" style={{ left: pr.left + pr.width - 6, top: pr.top - 27, '--pc': r.color, '--pf': textOn(r.color) }}>
                {r.name}<small>bu pəncərəni açıb</small>
              </span>
            )}
          </Fragment>
        );
      })}
      {here.map(r => {
        const c = cursors[r.cid];
        if (!c || !c.v) return null;
        const p = place(c);
        if (!p) return null;
        const idle = now - (c.at || 0) > 30000;
        const fg = textOn(r.color);
        if (p.inside) {
          const host = p.inside.el;
          const n = tagsAt.get(host) || 0;
          tagsAt.set(host, n + 1);
          return (
            <Pinned key={r.cid} host={host}>
              <div className="pr-inside" style={{ '--pc': r.color }} />
              <span
                className={`pr-tag can-talk ${canWatch ? 'can-watch' : ''}`}
                style={{ top: -27 - n * 25, '--pc': r.color, '--pf': fg }}
                onMouseDown={stop}
                onMouseEnter={e => openPeer(e, r)}
                onMouseLeave={leavePeer}
                onClick={canWatch ? (e) => { e.stopPropagation(); setWatch({ cid: r.cid, name: r.name, color: r.color }); } : (e) => { e.stopPropagation(); openPeer(e, r); }}
              >
                {r.name}<small>qovluğun içində</small>
              </span>
            </Pinned>
          );
        }
        return (
          <Fragment key={r.cid}>
            <div
              className={`pr-cursor ${p.edge ? 'edge' : ''} ${idle ? 'idle' : ''}`}
              style={{ transform: `translate(${p.left}px, ${p.top}px)`, '--pc': r.color, '--pf': fg }}
            >
              {/* the very same pointer as the live view (styles: .pr-arrow = .lw-stage .replayer-mouse) */}
              <i className="pr-arrow" />
              <span
                className={`pr-name can-talk ${canWatch ? 'can-watch' : ''}`}
                onMouseEnter={e => openPeer(e, r)}
                onMouseLeave={leavePeer}
                onClick={canWatch ? () => setWatch({ cid: r.cid, name: r.name, color: r.color }) : (e) => openPeer(e, r)}
              >{r.name}</span>
            </div>
          </Fragment>
        );
      })}

    </div>
  );

  // messages: next to the sender's pointer when it is on this page, otherwise stacked at the bottom right
  const hhmm = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('az', { hour: '2-digit', minute: '2-digit' }); };
  const bySender = new Map();
  for (const m of inbox) { if (!bySender.has(m.from)) bySender.set(m.from, []); bySender.get(m.from).push(m); }
  const atPointer = [];
  const stacked = [];
  for (const [from, list] of bySender) {
    const held = heldAt[from];
    const c = cursors[from];
    const onPage = here.some(r => r.cid === from);
    const p = !held && onPage && c && c.v ? place(c) : null;
    if (held) atPointer.push({ from, list, left: held.left, top: held.top });
    else if (p && !p.inside && !p.edge) atPointer.push({ from, list, left: Math.max(10, Math.min(vw - 330, p.left + 14)), top: Math.max(10, Math.min(vh - 200, p.top + 44)) });
    else stacked.push(...list);
  }
  const holdHere = (from, el) => {
    hoverRef.current.add(from);
    const r = el.getBoundingClientRect();
    setHeldAt(h => (h[from] ? h : { ...h, [from]: { left: r.left, top: r.top } }));
  };
  const letGo = (from) => {
    hoverRef.current.delete(from);
    if (replyFor && replyFor.from === from) return;
    unhold(from);
  };
  const msgCard = (m) => {
    const fg = textOn(m.color);
    const mine = m.replyTo ? sentRef.current.get(m.replyTo) : null;
    const writing = replyFor && replyFor.id === m.id;
    return (
      <div key={m.id} className="pr-msg" style={{ '--pc': m.color, '--pf': fg }} role="status">
        <div className="pr-msg-head">
          <span className="pr-msg-av">{String(m.name || '?').trim().charAt(0).toLocaleUpperCase('az')}</span>
          <b>{m.name}</b>
          {m.replyTo && <small>cavab verdi</small>}
          <time>{hhmm(m.at)}</time>
          <button type="button" className="pr-msg-x" onClick={() => closeMsg(m)} aria-label="Bağla" title="Bağla"><X size={14} /></button>
        </div>
        {mine && <div className="pr-msg-quote"><CornerDownRight size={12} />{mine}</div>}
        <div className="pr-msg-text">{m.text}</div>
        {writing ? (
          <div className="pr-msg-reply">
            <textarea
              autoFocus rows={2} maxLength={500} placeholder="Cavabınız..."
              value={replyFor.text}
              onChange={e => setReplyFor(x => x && { ...x, text: e.target.value })}
              onKeyDown={e => {
                e.stopPropagation();
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendReply(); }
                if (e.key === 'Escape') { setReplyFor(null); unhold(m.from); }
              }}
            />
            {replyFor.err && <div className="pr-msg-err">{replyFor.err}</div>}
            <div className="pr-msg-actions">
              <button type="button" className="pr-msg-ghost" onClick={() => { setReplyFor(null); unhold(m.from); }}>Ləğv et</button>
              <button type="button" className="pr-msg-send" disabled={replyFor.busy || !replyFor.text.trim()} onClick={sendReply}><Send size={13} />Göndər</button>
            </div>
          </div>
        ) : (
          <div className="pr-msg-actions">
            {replied[m.id] && <span className="pr-msg-done">Cavab göndərildi</span>}
            <button type="button" className="pr-msg-ghost" onClick={() => setReplyFor({ id: m.id, from: m.from, text: '', err: '' })}>Cavab yaz</button>
          </div>
        )}
      </div>
    );
  };

  // outside the (aria-hidden) cursor layer: real controls people must reach, also with a screen reader
  const notices = (
    <>
      {peer && (
        <div
          className={`pr-peer ${peer.mode}`}
          style={{ left: peer.left, top: peer.top, '--pc': peer.color, '--pf': textOn(peer.color) }}
          onMouseEnter={keepPeer}
          onMouseLeave={peer.mode === 'menu' ? leavePeer : undefined}
          onMouseDown={stop}
        >
          {peer.mode === 'menu' && (
            <>
              <button type="button" className="pr-peer-item" onClick={() => setPeer(p => p && { ...p, mode: 'write', text: '', err: '' })}>
                <MessageCircle size={15} />Mesaj yaz
              </button>
              {canWatch && (
                <button type="button" className="pr-peer-item" onClick={() => { setWatch({ cid: peer.cid, name: peer.name, color: peer.color }); setPeer(null); }}>
                  <MonitorPlay size={15} />Canlı bax
                </button>
              )}
            </>
          )}
          {peer.mode === 'write' && (
            <div className="pr-peer-write pw-b" role="dialog" aria-label={`${peer.name} üçün mesaj`}>
              {/* 2.2.23: the new comment card's look (design B): head, writing area, foot with Göndər */}
              <div className="pw-head">
                <span className="pr-msg-av">{String(peer.name || '?').trim().charAt(0).toLocaleUpperCase('az')}</span>
                <span className="pw-who"><b>{peer.name}</b><small>ekranında göstəriləcək</small></span>
                <button type="button" className="pr-msg-x pw-x" onClick={() => setPeer(null)} aria-label="Bağla" title="Bağla"><X size={15} /></button>
              </div>
              <div className="pw-body">
                <textarea
                  autoFocus rows={3} maxLength={500} placeholder="Mesajınızı yazın..."
                  value={peer.text}
                  onChange={e => setPeer(p => p && { ...p, text: e.target.value })}
                  onKeyDown={e => {
                    e.stopPropagation();
                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendPeer(); }
                    if (e.key === 'Escape') setPeer(null);
                  }}
                />
                {peer.err && <div className="pr-msg-err">{peer.err}</div>}
              </div>
              <div className="pw-foot">
                <span className="pw-count">{peer.text.length ? `${peer.text.length} / 500` : 'Enter: göndər'}</span>
                <button type="button" className="pw-send" disabled={peer.busy || !peer.text.trim()} onClick={sendPeer} title="Enter: göndər · Shift+Enter: yeni sətir"><Send size={13} />Göndər</button>
              </div>
            </div>
          )}
          {peer.mode === 'sent' && <div className="pr-peer-sent">Göndərildi</div>}
        </div>
      )}
      {atPointer.map(g => (
        <div
          key={`at${g.from}`}
          className="pr-msgs pr-msgs-at"
          style={{ left: g.left, top: g.top }}
          onMouseEnter={e => holdHere(g.from, e.currentTarget)}
          onMouseLeave={() => letGo(g.from)}
          onMouseDown={stop}
        >
          {g.list.map(msgCard)}
        </div>
      ))}
      {stacked.length > 0 && (
        <div className="pr-msgs pr-msgs-stack" onMouseDown={stop}>
          {stacked.map(msgCard)}
        </div>
      )}
      {/* only people I let in are named here; the developer watches silently */}
      {watchedBy?.names?.length > 0 && (
        <div className="pr-watched" role="status">
          <i />
          <span>Ekranınız canlı göstərilir</span>
          <b>{watchedBy.names.join(', ')} baxır</b>
          <button type="button" className="pr-watched-stop" onClick={stopWatchers} title="Canlı baxışı dayandır">Dayandır</button>
        </div>
      )}
      {asks.length > 0 && (
        <div className="pr-asks">
          {asks.map(a => (
            <div key={a.reqId} className="pr-ask" role="alertdialog" style={{ '--pc': a.color }}>
              <span className="pr-ask-av">{String(a.name || '?').trim().charAt(0).toLocaleUpperCase('az')}</span>
              <div className="pr-ask-txt">
                <b>{a.name}</b>
                <span>ekranınıza canlı baxmaq istəyir</span>
              </div>
              <button type="button" className="pr-ask-no" onClick={() => answerAsk(a, false)}>Rədd et</button>
              <button type="button" className="pr-ask-yes" onClick={() => answerAsk(a, true)}>İcazə ver</button>
            </div>
          ))}
        </div>
      )}
    </>
  );

  return createPortal(
    <>
      {layer}
      {notices}
      {watch && (
        <Suspense fallback={null}>
          <LiveWatch target={watch} myCid={myCid} onClose={() => setWatch(null)} />
        </Suspense>
      )}
    </>,
    document.body
  );
}
