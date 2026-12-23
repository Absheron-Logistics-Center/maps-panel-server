// CommentsLayer.jsx: pinned comments (like Figma). Right click anywhere on a page →
// "Şərh yaz": the comment is pinned to that spot (a diagram point, a list row, a
// report row, an AI message) and moves with it when you scroll or zoom. A pin on a
// row inside a closed folder, or in the closed AI panel, hides with it.
// Click a pin: the thread opens (replies, "Həll olundu", delete).
// Admins, editors and the developer see and write comments. An İstifadəçi (viewer) only sees
// a comment that names them (@login) and can answer it; they cannot start one (the server
// sends them nothing else).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCirclePlus, MessageCircle, Check, Trash2, X, Send, Eye, EyeOff, RotateCcw, Lock, Users } from 'lucide-react';
import { anchorFromPoint, hostFor } from './anchors.js';
import { listComments, addComment, replyComment, patchComment, deleteComment, deleteReply, listPeople } from './api.js';
import MentionBox, { mentionsOf } from './MentionBox.jsx';
// 1.9.33: "N açıq şərh" opens a list and jumps to the comment
import OpenList from './jump/OpenList.jsx';
import { jumpTo } from './jump/jumpTo.js';
import './comments.css';

const COLORS = ['#3a7894', '#D4537E', '#1D9E75', '#534AB7', '#BA7517', '#185FA5', '#993C1D', '#0F6E56'];
function colorFor(name) {
  let h = 0;
  for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}
function textOn(hex) {
  const h = String(hex || '#000').replace('#', '');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 160 ? '#1f2937' : '#ffffff';
}
const initial = n => String(n || '?').trim().charAt(0).toLocaleUpperCase('az');
function when(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date().toDateString() === d.toDateString();
  const hm = d.toLocaleTimeString('az', { hour: '2-digit', minute: '2-digit' });
  return today ? hm : `${d.toLocaleDateString('az', { day: '2-digit', month: '2-digit' })} ${hm}`;
}
function readHidden() { try { return localStorage.getItem('cm-hidden') === '1'; } catch { return false; } }
function saveHidden(v) { try { localStorage.setItem('cm-hidden', v ? '1' : '0'); } catch { /* ignore */ } }

// a host element must be positioned for the absolute pin inside it
function ensurePositioned(el) {
  if (!el || el.dataset.cmPos) return;
  if (getComputedStyle(el).position === 'static') { el.style.position = 'relative'; el.dataset.cmPos = '1'; }
  else el.dataset.cmPos = '0';
}

export default function CommentsLayer({ page, me }) {
  const [threads, setThreads] = useState([]);
  const [hidden, setHidden] = useState(readHidden);
  // the page's top bar (when it has one): the comment controls go into its right side
  const [navDock, setNavDock] = useState(null);
  const [navHost, setNavHost] = useState(null);
  useEffect(() => {
    let raf = 0;
    const find = () => { raf = 0; // section pages keep a slot for it on the left (their middle holds the section switch)
      const tr = document.querySelector('.topbar:not(.is-hidden) .hb-comments') || document.querySelector('.topbar:not(.is-hidden) .top-right'); setNavDock(d => (d === tr ? d : tr)); };
    const mo = new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(find); });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    find();
    return () => { mo.disconnect(); cancelAnimationFrame(raf); };
  }, []);
  useEffect(() => {
    if (!navDock) { setNavHost(null); return undefined; }
    const h = document.createElement('span');
    h.className = 'cm-nav-host';
    navDock.insertBefore(h, navDock.firstChild);
    setNavHost(h);
    return () => { h.remove(); };
  }, [navDock]);
  const [showSolved, setShowSolved] = useState(false);
  const [ctx, setCtx] = useState(null);       // right-click menu { x, y, spot }
  const [draft, setDraft] = useState(null);   // a new comment being written { page, anchor, text, err, busy }
  const [openId, setOpenId] = useState(null); // thread whose card is open
  const [reply, setReply] = useState({ text: '', err: '', busy: false });
  const [cardAt, setCardAt] = useState(null); // { left, top } of the open card
  const [, setTick] = useState(0);
  const [people, setPeople] = useState([]);   // who can be named with @login
  const [moving, setMoving] = useState(null);  // a pin being dragged to a new spot { id, x, y, color, label }
  const justMoved = useRef(false);
  const pinEls = useRef({});
  const [listOpen, setListOpen] = useState(false);   // 1.9.33: the open comments popup
  const [missingId, setMissingId] = useState(null);   // 1.9.35: a comment whose spot cannot be shown now
  const countEl = useRef(null);
  const cardRef = useRef(null);
  const pageRef = useRef(page);
  pageRef.current = page;
  const myColor = () => window.__mpMyColor || colorFor(me?.name || me?.username);
  const boss = !!me?.dev || me?.role === 'admin' || me?.role === 'superadmin';
  const viewer = me?.role === 'viewer';

  /* ---------- load ---------- */
  const load = useCallback(async () => {
    try { setThreads(await listComments([pageRef.current, '*ai'])); } catch { /* offline: keep what is shown */ }
  }, []);
  useEffect(() => { setThreads([]); setOpenId(null); setDraft(null); setCtx(null); load(); }, [page, load]);
  useEffect(() => { if (!viewer) listPeople().then(setPeople).catch(() => {}); }, [viewer]);
  useEffect(() => {
    const onChange = e => { const p = e.detail?.page; if (!p || p === pageRef.current || p === '*ai') load(); };
    window.addEventListener('mp-comments', onChange);
    const poll = setInterval(() => { if (!document.hidden) load(); }, 45000);
    return () => { window.removeEventListener('mp-comments', onChange); clearInterval(poll); };
  }, [load]);

  /* ---------- the page changes under the pins (folder opened, AI panel shut, zoom) → draw again ---------- */
  useEffect(() => {
    let t = 0;
    const bump = () => { if (!t) t = setTimeout(() => { t = 0; setTick(n => n + 1); }, 120); };
    const mo = new MutationObserver(list => {
      for (const m of list) {
        const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        if (el && el.closest && el.closest('.pr-layer, .cm-card, .cm-at, .dnd-hand')) continue;
        bump(); return;
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-zoom', 'aria-hidden', 'hidden'] });
    window.addEventListener('resize', bump);
    return () => { mo.disconnect(); window.removeEventListener('resize', bump); clearTimeout(t); };
  }, []);

  /* ---------- right click → "Şərh yaz" (not for İstifadəçi accounts) ---------- */
  useEffect(() => {
    if (viewer) return undefined;
    const onCtx = e => {
      if (e.defaultPrevented || e.shiftKey) return;   // Shift + right click: the browser's own menu
      const t = e.target;
      if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], .cm-card, .cm-ctx')) return;
      const spot = anchorFromPoint(e.clientX, e.clientY, pageRef.current);
      if (!spot) return;
      e.preventDefault();
      setCtx({ x: e.clientX, y: e.clientY, spot });
    };
    // "Şərh yaz" from the diagram's own right-click menu (edit mode)
    const onNew = e => {
      const { x, y } = e.detail || {};
      setTimeout(() => {
        const spot = anchorFromPoint(x, y, pageRef.current);
        if (spot) { setOpenId(null); setDraft({ ...spot, text: '', err: '', busy: false }); }
      }, 0);
    };
    window.addEventListener('contextmenu', onCtx);
    window.addEventListener('mp-comment-new', onNew);
    return () => { window.removeEventListener('contextmenu', onCtx); window.removeEventListener('mp-comment-new', onNew); };
  }, [viewer]);
  useEffect(() => {
    if (!ctx) return undefined;
    const close = e => { if (!e.target.closest?.('.cm-ctx')) setCtx(null); };
    const key = e => { if (e.key === 'Escape') setCtx(null); };
    const scroll = () => setCtx(null);
    document.addEventListener('mousedown', close, true);
    document.addEventListener('keydown', key);
    window.addEventListener('scroll', scroll, true);
    return () => { document.removeEventListener('mousedown', close, true); document.removeEventListener('keydown', key); window.removeEventListener('scroll', scroll, true); };
  }, [ctx]);

  /* ---------- the open card follows its pin ---------- */
  const cardFor = draft ? '__draft' : openId;
  useLayoutEffect(() => {
    if (!cardFor) { setCardAt(null); return undefined; }
    let raf = 0;
    const tick = () => {
      const pin = pinEls.current[cardFor];
      if (!pin || !pin.isConnected) { setCardAt(a => (a === null ? a : null)); raf = requestAnimationFrame(tick); return; }
      const r = pin.getBoundingClientRect();
      const W = 320, vw = window.innerWidth, vh = window.innerHeight;
      const h = cardRef.current ? cardRef.current.offsetHeight : 200;
      let left = r.right + 10;
      if (left + W > vw - 10) left = Math.max(10, r.left - W - 10);
      let top = Math.max(10, Math.min(r.top - 6, vh - h - 10));
      setCardAt(a => (a && Math.abs(a.left - left) < 0.5 && Math.abs(a.top - top) < 0.5 ? a : { left, top }));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [cardFor]);
  // close the card: Esc, or a click outside it and its pin
  useEffect(() => {
    if (!cardFor) return undefined;
    const down = e => {
      if (e.target.closest?.('.cm-card, .cm-pin, .cm-ctx')) return;
      setOpenId(null);
      setDraft(d => (d && d.text.trim() ? d : null));   // a started comment is not thrown away by a stray click
    };
    const key = e => { if (e.key === 'Escape') { setOpenId(null); setDraft(null); } };
    document.addEventListener('mousedown', down, true);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down, true); document.removeEventListener('keydown', key); };
  }, [cardFor]);
  useEffect(() => { setReply({ text: '', err: '', busy: false }); }, [openId]);

  /* ---------- actions ---------- */
  const startDraft = () => {
    if (!ctx) return;
    setDraft({ ...ctx.spot, text: '', err: '', busy: false });
    setOpenId(null);
    setCtx(null);
    if (hidden) { setHidden(false); saveHidden(false); }
  };
  const sendDraft = async () => {
    const d = draft;
    if (!d || d.busy || !d.text.trim()) return;
    setDraft(x => x && { ...x, busy: true, err: '' });
    try {
      const t = await addComment({ page: d.page, anchor: d.anchor, text: d.text.trim(), color: myColor() });
      setThreads(list => [...list.filter(x => x.id !== t.id), t]);
      setDraft(null);
      setOpenId(t.id);
    } catch (err) { setDraft(x => x && { ...x, busy: false, err: err.message }); }
  };
  const swap = t => setThreads(list => list.map(x => (x.id === t.id ? t : x)));
  const sendReply = async (t) => {
    if (reply.busy || !reply.text.trim()) return;
    setReply(r => ({ ...r, busy: true, err: '' }));
    try { swap(await replyComment(t.id, reply.text.trim(), myColor())); setReply({ text: '', err: '', busy: false }); }
    catch (err) { setReply(r => ({ ...r, busy: false, err: err.message })); }
  };
  const toggleSolved = async (t) => {
    try {
      const n = await patchComment(t.id, { solved: !t.solved });
      swap(n);
      if (n.solved && !showSolved) setOpenId(null);
    } catch (err) { setReply(r => ({ ...r, err: err.message })); }
  };
  const removeThread = async (t) => {
    if (!window.confirm('Bu şərh və bütün cavabları silinsin?')) return;
    try { await deleteComment(t.id); setThreads(list => list.filter(x => x.id !== t.id)); setOpenId(null); }
    catch (err) { setReply(r => ({ ...r, err: err.message })); }
  };
  const removeReply = async (t, r) => {
    try { swap(await deleteReply(t.id, r.id)); } catch (err) { setReply(x => ({ ...x, err: err.message })); }
  };

  /* ---------- drag a pin to a new spot (its writer, admins; a new comment before it is sent) ---------- */
  const canMove = t => !t || t.by === me?.username || boss;
  const startMove = (e, t, look) => {
    if (e.button !== 0 || !canMove(t)) return;
    e.stopPropagation();
    e.preventDefault();
    const pin = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY;
    const offX = sx - pin.left, offY = sy - pin.bottom;   // the pin's tip (bottom left) is the spot
    let moved = false;
    const id = t ? t.id : '__draft';
    const move = ev => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
      moved = true;
      document.body.classList.add('cm-moving');
      setMoving({ id, x: ev.clientX - offX, y: ev.clientY - offY, ...look });
    };
    const up = ev => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      document.body.classList.remove('cm-moving');
      if (!moved) return;
      justMoved.current = true;
      setTimeout(() => { justMoved.current = false; }, 0);
      // measured while the pin is still hidden, so the spot under it is the page, not the pin
      const spot = anchorFromPoint(ev.clientX - offX + 1, ev.clientY - offY - 1, pageRef.current);
      setMoving(null);
      if (!spot) return;
      if (!t) { setDraft(d => d && { ...d, page: d.page === spot.page ? d.page : spot.page, anchor: spot.anchor }); return; }
      if (spot.page !== t.page) return;   // a pin stays on its own page (or in the AI panel)
      setThreads(list => list.map(x => (x.id === t.id ? { ...x, anchor: spot.anchor } : x)));
      patchComment(t.id, { anchor: spot.anchor }).then(swap).catch(() => load());
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  /* ---------- draw ---------- */
  const onThisPage = threads.filter(t => t.page === page || t.page === '*ai');
  const openCount = onThisPage.filter(t => !t.solved).length;
  // 1.9.33: click the count: one open comment, go to it; more, a list to pick from
  const openOnes = onThisPage.filter(t => !t.solved);
  const colorOfThread = t => t.color || colorFor(t.name);
  function goTo(t) {
    setListOpen(false);
    if (hidden) { setHidden(false); saveHidden(false); }
    setMissingId(null);
    // its spot cannot be shown: the list opens with this comment and a note, instead of an empty jump
    jumpTo(t, colorOfThread(t), () => pinEls.current[t.id], m => { setMissingId(m.id); setListOpen(true); });
  }
  function onCountClick(e) {
    countEl.current = e.currentTarget;
    if (!openOnes.length) return;
    if (listOpen) { setListOpen(false); return; }
    if (openOnes.length === 1) goTo(openOnes[0]);
    else { setMissingId(null); setListOpen(true); }
  }
  const toggleHidden = () => { const v = !hidden; setHidden(v); saveHidden(v); if (v) setOpenId(null); };
  const solvedCount = onThisPage.length - openCount;
  const shown = hidden ? [] : onThisPage.filter(t => !t.solved || showSolved || t.id === openId);
  const pins = [];
  for (const t of shown) {
    const h = hostFor(t.anchor);
    if (!h) continue;
    ensurePositioned(h.el);
    const color = t.color || colorFor(t.name);
    const count = 1 + (t.replies?.length || 0);
    pins.push(createPortal(
      <div className="cm-at" style={{ left: h.left, top: h.top }}>
        <button
          type="button"
          ref={el => { if (el) pinEls.current[t.id] = el; else delete pinEls.current[t.id]; }}
          className={`cm-pin ${t.solved ? 'solved' : ''} ${openId === t.id ? 'on' : ''} ${canMove(t) ? 'movable' : ''}`}
          style={{ '--pc': color, '--pf': textOn(color), zoom: h.zoom !== 1 ? 1 / h.zoom : undefined, visibility: moving?.id === t.id ? 'hidden' : undefined }}
          onMouseDown={e => { e.stopPropagation(); startMove(e, t, { color, label: t.solved ? '✓' : initial(t.name) }); }}
          onClick={e => { e.stopPropagation(); if (justMoved.current) return; setDraft(null); setOpenId(id => (id === t.id ? null : t.id)); }}
          onDoubleClick={e => e.stopPropagation()}
          title={`${t.name}: ${t.text.slice(0, 80)}${canMove(t) ? ' · sürükləyib yerini dəyişin' : ''}`}
          aria-label={`Şərh: ${t.name}`}
        >
          {t.solved ? <Check size={13} strokeWidth={3} /> : initial(t.name)}
          {count > 1 && <span className="cm-count">{count}</span>}
          {t.to?.length > 0 && <Lock size={10} strokeWidth={3} className="cm-lock" aria-label="Şəxsi" />}
        </button>
      </div>,
      h.el,
      `cm-${t.id}`
    ));
  }
  let draftPin = null;
  if (draft) {
    const h = hostFor(draft.anchor);
    if (h) {
      ensurePositioned(h.el);
      const c = myColor();
      draftPin = createPortal(
        <div className="cm-at" style={{ left: h.left, top: h.top }}>
          <span
            ref={el => { if (el) pinEls.current.__draft = el; else delete pinEls.current.__draft; }}
            className="cm-pin draft movable"
            style={{ '--pc': c, '--pf': textOn(c), zoom: h.zoom !== 1 ? 1 / h.zoom : undefined, visibility: moving?.id === '__draft' ? 'hidden' : undefined }}
            onMouseDown={e => startMove(e, null, { color: c, label: '+' })}
          ><MessageCirclePlus size={13} /></span>
        </div>,
        h.el,
        'cm-draft'
      );
    }
  }

  const open = openId ? threads.find(t => t.id === openId) : null;
  const canDel = x => x.by === me?.username || boss;
  const person = (name, color, at, extra) => {
    const c = color || colorFor(name);
    return (
      <div className="cm-who">
        <span className="cm-av" style={{ background: c, color: textOn(c) }}>{initial(name)}</span>
        <b>{name}</b>
        <time>{when(at)}</time>
        {extra}
      </div>
    );
  };

  // under the box: who will see this comment
  const whoSees = (named) => (
    named.length
      ? <div className="cm-who-sees private"><Lock size={12} />Yalnız siz və {named.map(p => `@${p.username}`).join(', ')} görəcək</div>
      : <div className="cm-who-sees"><Users size={12} />Adminlər görəcək · İstifadəçiyə və ya bir nəfərə yazmaq üçün @ yazın</div>
  );
  const nameOf = u => (u === me?.username ? 'siz' : `@${u}`);
  // "@kenan" in a comment shows as a tag
  const withTags = (text) => String(text).split(/(@[\w.-]{2,32})/g).map((part, i) => {
    if (!part.startsWith('@')) return part;
    const u = part.slice(1).toLowerCase().replace(/[._-]+$/, '');
    const known = u === me?.username?.toLowerCase() || people.some(p => p.username.toLowerCase() === u);
    return known ? <span key={i} className="cm-tag">{part}</span> : part;
  });

  return (
    <>
      {pins}
      {draftPin}
      {createPortal(
        <>
          {moving && (
            <span className="cm-pin cm-pin-ghost" style={{ left: moving.x, top: moving.y, '--pc': moving.color, '--pf': textOn(moving.color) }}>{moving.label}</span>
          )}
          {ctx && (
            <div className="cm-ctx" style={{ left: Math.min(ctx.x + 2, window.innerWidth - 180), top: Math.min(ctx.y + 2, window.innerHeight - 60) }} role="menu" onContextMenu={e => e.preventDefault()}>
              <button type="button" role="menuitem" onClick={startDraft}><MessageCirclePlus size={15} />Şərh yaz</button>
            </div>
          )}

          {draft && cardAt && (
            <div ref={cardRef} className="cm-card" style={{ left: cardAt.left, top: cardAt.top }} role="dialog" aria-label="Yeni şərh" onMouseDown={e => e.stopPropagation()}>
              <div className="cm-card-head">
                {person(me?.name || me?.username, myColor(), new Date().toISOString())}
                <button type="button" className="cm-ib" onClick={() => setDraft(null)} title="Bağla" aria-label="Bağla"><X size={15} /></button>
              </div>
              <MentionBox
                autoFocus rows={3} placeholder="Şərhinizi yazın... (@ ilə kimə)"
                value={draft.text} people={people}
                onChange={v => setDraft(d => d && { ...d, text: v })}
                onSubmit={sendDraft}
                onEscape={() => setDraft(null)}
              />
              {whoSees(mentionsOf(draft.text, people))}
              {draft.err && <div className="cm-err">{draft.err}</div>}
              <div className="cm-actions">
                <span className="cm-hint">Enter: göndər · Shift+Enter: yeni sətir</span>
                <button type="button" className="cm-send" disabled={draft.busy || !draft.text.trim()} onClick={sendDraft}><Send size={13} />Göndər</button>
              </div>
            </div>
          )}

          {open && !draft && cardAt && (
            <div ref={cardRef} className={`cm-card ${open.solved ? 'is-solved' : ''}`} style={{ left: cardAt.left, top: cardAt.top }} role="dialog" aria-label="Şərh" onMouseDown={e => e.stopPropagation()}>
              <div className="cm-card-head">
                <span className="cm-card-title"><MessageCircle size={14} />Şərh</span>
                {!viewer && <button type="button" className={`cm-ib ${open.solved ? 'on' : ''}`} onClick={() => toggleSolved(open)} title={open.solved ? 'Yenidən aç' : 'Həll olundu'} aria-label={open.solved ? 'Yenidən aç' : 'Həll olundu'}>
                  {open.solved ? <RotateCcw size={15} /> : <Check size={15} />}
                </button>}
                {canDel(open) && <button type="button" className="cm-ib" onClick={() => removeThread(open)} title="Sil" aria-label="Sil"><Trash2 size={15} /></button>}
                <button type="button" className="cm-ib" onClick={() => setOpenId(null)} title="Bağla" aria-label="Bağla"><X size={15} /></button>
              </div>
              {open.to?.length > 0 && (
                <div className="cm-private"><Lock size={12} />Yalnız {nameOf(open.by)} və {open.to.map(nameOf).join(', ')} görür</div>
              )}
              {open.solved && <div className="cm-solved"><Check size={13} />Həll olundu{open.solvedBy ? ` · ${open.solvedBy}` : ''}</div>}
              <div className="cm-thread">
                <div className="cm-item">
                  {person(open.name, open.color, open.at)}
                  <div className="cm-text">{withTags(open.text)}</div>
                </div>
                {(open.replies || []).map(r => (
                  <div className="cm-item" key={r.id}>
                    {person(r.name, r.color, r.at, canDel(r) && (
                      <button type="button" className="cm-ib small" onClick={() => removeReply(open, r)} title="Cavabı sil" aria-label="Cavabı sil"><Trash2 size={13} /></button>
                    ))}
                    <div className="cm-text">{withTags(r.text)}</div>
                  </div>
                ))}
              </div>
              <div className="cm-reply">
                <MentionBox
                  rows={1} placeholder="Cavab yaz..."
                  value={reply.text} people={people}
                  onChange={v => setReply(r => ({ ...r, text: v }))}
                  onSubmit={() => sendReply(open)}
                  onEscape={() => setOpenId(null)}
                />
                <button type="button" className="cm-send icon" disabled={reply.busy || !reply.text.trim()} onClick={() => sendReply(open)} title="Göndər" aria-label="Göndər"><Send size={14} /></button>
              </div>
              {reply.err && <div className="cm-err">{reply.err}</div>}
            </div>
          )}

          {onThisPage.length > 0 && !navHost && (
            <div className="cm-bar" role="group" aria-label="Şərhlər">
              <MessageCircle size={14} />
              <button type="button" className="cm-nav-count" onClick={onCountClick} aria-expanded={listOpen}>{openCount} açıq şərh</button>
              <button type="button" onClick={toggleHidden}>
                {hidden ? <><Eye size={13} />Göstər</> : <><EyeOff size={13} />Gizlət</>}
              </button>
              {solvedCount > 0 && !hidden && (
                <button type="button" className={showSolved ? 'on' : ''} onClick={() => setShowSolved(v => !v)}>
                  <Check size={13} />{showSolved ? 'Həll olunanları gizlət' : `Həll olunanlar (${solvedCount})`}
                </button>
              )}
            </div>
          )}
          {listOpen && openOnes.length > 0 && (
            <OpenList threads={openOnes} colorOf={colorOfThread} textOn={textOn} initial={initial} when={when}
              missingId={missingId} anchorEl={countEl.current} onPick={goTo} onClose={() => { setListOpen(false); setMissingId(null); }} />
          )}
        </>,
        document.body
      )}
      {/* on a page with a top bar the same controls sit in it, as its 30 px buttons */}
      {onThisPage.length > 0 && navHost && createPortal(
        <div className="cm-nav" role="group" aria-label="Şərhlər">
          <span className="cm-nav-box">
          <button type="button" className="cm-nav-count" data-live="comments-list" onClick={onCountClick} aria-expanded={listOpen}
            title={`${openCount} açıq şərh${solvedCount ? `, ${solvedCount} həll olunub` : ''}. ${openCount > 1 ? 'Siyahını açmaq' : 'Şərhə keçmək'} üçün basın`}>
            <MessageCircle size={15} />{openCount} açıq şərh
          </button>
          <button type="button" className={`cm-nav-btn ${hidden ? 'on' : ''}`} onClick={toggleHidden}
            title={hidden ? 'Şərhləri göstər' : 'Şərhləri gizlət'} aria-label={hidden ? 'Şərhləri göstər' : 'Şərhləri gizlət'}>
            {hidden ? <Eye size={15} /> : <EyeOff size={15} />}
          </button>
          {solvedCount > 0 && !hidden && (
            <button type="button" className={`cm-nav-btn wide ${showSolved ? 'on' : ''}`} onClick={() => setShowSolved(v => !v)}
              title={showSolved ? 'Həll olunanları gizlət' : 'Həll olunanları göstər'}>
              <Check size={15} />{solvedCount}
            </button>
          )}
          </span>
          <span className="cm-nav-sep" aria-hidden="true" />
        </div>,
        navHost
      )}
    </>
  );
}
