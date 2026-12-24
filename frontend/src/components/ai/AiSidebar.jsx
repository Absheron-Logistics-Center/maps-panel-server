// AiSidebar.jsx
// The ALM-AI panel. It is deliberately dumb about the app: the parent (Home /
// Diagram / Hesabat) supplies a live `context` snapshot and a `runActions`
// executor, so the same panel works on every screen without knowing how each
// stores its state. Optional `snapshot()` (Diagram) returns a picture of the
// open diagram so the model can SEE it, not just read its JSON.
//
// What it does:
//   • streams the answer as it is written (with the model's reasoning, if any)
//   • attachments: pick, drag & drop or Ctrl+V — images, screenshots, PDFs
//     (every page), Word, Excel, CSV, text
//   • model picker (live list from the server) + "deep thinking" switch
//   • automatic failover when a model is rate-limited — shown, never blocking
//   • questions with clickable options (single or multi choice)
//   • proposed actions → confirm popup (nothing changes without approval)
//   • chat history, copy, edit & resend, regenerate, stop
//   • resizable / expandable panel

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import feel from '../../feel/feel.js';
import { ArrowUp, Square, Paperclip, Camera, Brain, ChevronDown, Check, Copy, RotateCcw, History, SquarePen, Maximize2, Minimize2, FileText, FileSpreadsheet, X, Gauge, Trash2, AlertCircle, ChevronRight, Pencil, Search, RefreshCw, Eye, ListTree, Zap, ImagePlus, Cpu, ScanEye, GraduationCap, BookOpen, Plus, Stethoscope, PanelRight, AppWindow, ArrowDownToLine, ExternalLink, AudioLines, MessageSquare, FileInput, Route, Combine, FolderInput, Circle } from 'lucide-react';
// 1.9.36: the app's own loader in place of the spinning circle
import Loader2 from '../loader/MpLoader.jsx';
import { aiApi, peekReply } from '../../api/aiClient.js';
import AiActionPopup from './AiActionPopup.jsx';
import VoiceMode from './voice/VoiceMode.jsx';
import { startWake, wakeEnabled, setWakeEnabled, onWakeSetting, wakeSupported } from './voice/wakeWord.js';
import { earcon } from './voice/earcons.js';
import { FILE_ACTIONS, runFileActions, listSection } from './fileActions.js';
import { openPage } from './pageNav.js';
import { matchQuick, matchPhrase, setQuickExtras } from './quick/quickCommands.js';
import { matchAction, answerAsk } from './quick/quickActions.js';
import { matchUi } from './quick/quickUi.js';
import { matchInfo } from './quick/quickInfo.js';
import { canList, canHesabat } from '../../access.js';
import AiMarkdown from './AiMarkdown.jsx';
import { describeAction } from './aiActions.js';
import { buildFromSpec } from './aiBuild.js';
import { buildByPages } from './pageBuild.js';
import { GeminiMark } from './AiButton.jsx';
import { liveBus, liveOn, liveBusy, livePoint, LIVE_KEY } from './live/liveBus.js';
import { pointSteps } from './live/pointTargets.js';
import { folderNamedIn, folderByName, folderNumberIn } from './folderMatch.js';
import { buildDiagramSvg } from '../diagramExport.js';
import {
  ACCEPT, processFile, toWireMessages, slimForStorage, formatBytes, isSupported, svgToAttachment,
  recordSourceUse
} from './aiAttachments.js';
import './ai.css';

/* ------------------------------------------------------------------ */
/* storage (per browser; never required for the panel to work)         */
/* ------------------------------------------------------------------ */
const LS = {
  chats: 'alm-ai-chats-v2',
  active: 'alm-ai-active-v2',
  model: 'alm-ai-model-v2',
  deep: 'alm-ai-deep',
  width: 'alm-ai-width',
  win: 'alm-ai-window',
  check: 'alm-ai-autocheck'
};

const DIAGRAM_ACTIONS = new Set(['create_diagram', 'generate_diagram']);
// after edits on an open diagram: the model sees what its edits really drew, and fixes it (1.8.29)
const RESULT_PROMPT = '[Nəticə yoxlaması] Təsdiqlənən dəyişikliklər diaqrama tətbiq olundu. Əlavədəki şəkil diaqramın İNDİKİ ' +
  'real görünüşüdür (context də yenidir). İstifadəçinin istədiyi ilə müqayisə et: yeni və dəyişən addımlar düzgün paneldə və ' +
  'düzgün yerdədirmi, oxlar düzgün addımlara gedirmi, ox qutunun içindən keçirmi, oxlar üst-üstə düşürmü, dolaşıq yer varmı. ' +
  'Problem varsa YALNIZ düzəliş əməliyyatlarını ver (lazımsa tidy_edges) və bir cümlə ilə nəyi düzəltdiyini yaz. ' +
  'Hər şey qaydasındadırsa actions boş qalsın və qısa, mehriban bir cümlə ilə nə etdiyini təsdiqlə. "ask" istifadə etmə.';
const EDIT_ACTIONS = new Set(['add_node', 'update_node', 'delete_node', 'add_edge', 'delete_edge', 'add_lane', 'delete_lane', 'generate_diagram', 'relayout']);
// 1.9.46: the picture look-back after edits only when the drawing's steps, arrows or layout change;
// panels added or removed and text edits need no picture (it took a minute for nothing)
const LOOK_ACTIONS = new Set(['add_node', 'delete_node', 'add_edge', 'delete_edge', 'generate_diagram', 'relayout']);
// words about the drawing itself: the model gets the picture with the message, not only the data
const LOOK_WORDS = /\box(lar|u|un|a)?\b|qarış|dolaş|səliqə|yerləş|üst-üstə|arrow|mess|layout|görün|bax\b|yanlış yer|düzəlt/i;
const CHECK_PROMPT = '[Avtomatik yoxlama] Əlavədəki şəkil sənin təklif etdiyin diaqramın proqramda REAL görünüşüdür. ' +
  'Onu orijinal sənədlə (əvvəlki əlavələr) diqqətlə müqayisə et: addımlar və nömrələr, panellər, sütun/sıra mövqeyi, ' +
  'forma, stil/rəng (tünd dolu / ağ çərçivəli / ikiqat xətt), oxların istiqaməti və tərəfləri, kəsik xətlər, etiketlər, ' +
  'üst-üstə düşən və ya qarışıq xətlər. Fərq varsa düzəldilmiş TAM action-u qaytar, yoxdursa eyni action-u qaytar.';

/* ---------- "this diagram already exists" ---------- */
function normTitle(t) {
  return String(t || '').toLocaleLowerCase('az').replace(/[“”"'«»()\[\].,:;!?/\\_–—-]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function titleSimilarity(a, b) {
  const x = normTitle(a), y = normTitle(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.length > 12 && (x.includes(y) || y.includes(x))) return 0.9;
  const A = new Set(x.split(' ')), B = new Set(y.split(' '));
  let common = 0;
  A.forEach(w => { if (B.has(w)) common++; });
  return (2 * common) / (A.size + B.size);
}
/** Diagrams in the list (or archive) whose title matches a create_diagram. */
export function findDuplicates(actions, ctx) {
  const create = (actions || []).find(a => a.type === 'create_diagram');
  if (!create || !ctx) return [];
  // the model already handles it (archives / restores the old one)
  const handled = new Set((actions || [])
    .filter(a => a.type === 'archive_diagram' || a.type === 'delete_diagram' || a.type === 'unarchive_diagram')
    .map(a => String(a.processId)));
  const groups = new Map((ctx.groups || []).map(g => [String(g.id), g.name]));
  // only diagrams in use count: an archived (or deleted) diagram is gone from the list, so the new
  // one is built as if it never existed (1.9.6)
  const pool = (ctx.processes || []).map(p => ({ ...p, archived: false, groupName: groups.get(String(p.groupId)) || '' }));
  // a same-named diagram in ANOTHER folder does not stop the build (the admin named where it goes);
  // only one already in the target folder is asked about
  const target = create.groupId != null ? String(create.groupId) : null;
  return pool
    .filter(p => target == null || String(p.groupId) === target)
    .map(p => ({ ...p, score: titleSimilarity(create.title, p.title) }))
    .filter(p => p.score >= 0.82 && !handled.has(String(p.id)))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

/* ---------- "no text left behind" ---------- */
const normWords = t => String(t || '').toLocaleLowerCase('az')
  .replace(/[“”"'«»()\[\].,:;!?/\\_–—•\uf0b7-]+/g, ' ').split(/\s+/).filter(w => w.length >= 3);
/** Lines of the PDF's text layer that don't appear anywhere in the diagram. */
export function missingTextLines(history, action) {
  const src = [...history].reverse().find(m => m.role === 'user' && !m.auto && m.attachments?.some(a => a.kind === 'pdf'));
  const pdf = src?.attachments?.find(a => a.kind === 'pdf');
  const pages = pdf?.pages || [];
  if (!pages.length) return null;
  if (action?.diagram?.nodes) action = { ...action, ...action.diagram };
  const hay = new Set(normWords([
    action.title, action.subtitle,
    ...(action.lanes || []).map(l => (typeof l === 'string' ? l : l?.label)),
    ...(action.nodes || []).flatMap(n => [n.text, ...(n.general || []), ...(n.risks || [])]),
    ...(action.edges || []).map(e => e.label)
  ].join(' ')));
  const missing = [];
  for (const p of pages) {
    for (const raw of String(p.text || '').split('\n')) {
      const line = raw.trim();
      if (line.length < 6 || /^səhifə\s*\d+$/i.test(line) || /^\d+(\.\d+)*$/.test(line)) continue;
      const words = normWords(line);
      if (words.length < 2) continue;
      const found = words.filter(w => hay.has(w)).length;
      if (found / words.length < 0.7 && !missing.includes(line)) missing.push(line);
    }
  }
  return missing.slice(0, 40);
}

/** Picture of what a create/generate_diagram action will really look like. */
export async function previewOfAction(a, { name = 'yoxlama.png', source = 'preview' } = {}) {
  const built = buildFromSpec(a);
  const { svg, width, height } = buildDiagramSvg({ ...built, title: a.title || '' });
  return svgToAttachment(svg, { width, height, name, source });
}
function lsGet(key, fallback = null) {
  try { const v = localStorage.getItem(key); return v == null ? fallback : v; } catch { return fallback; }
}
function lsSet(key, value) {
  try { localStorage.setItem(key, value); return true; } catch { return false; }
}
function loadChats() {
  try { const a = JSON.parse(lsGet(LS.chats, '[]')); return Array.isArray(a) ? a : []; } catch { return []; }
}
function saveChats(chats) {
  let list = chats.slice(0, 40);
  for (let tries = 0; tries < 6; tries++) {
    if (lsSet(LS.chats, JSON.stringify(list))) return;
    list = list.slice(0, Math.max(1, Math.floor(list.length / 2)));   // quota — drop oldest
  }
}
function slimMessage(m) {
  const out = { ...m };
  delete out.streaming;
  if (m.attachments) out.attachments = m.attachments.map(slimForStorage);
  return out;
}

let idSeq = 0;
const uid = p => `${p}-${Date.now().toString(36)}-${(idSeq++).toString(36)}`;

/* ------------------------------------------------------------------ */

function viewLabel(ctx) {
  if (!ctx) return '';
  if (ctx.view === 'diagram') return ctx.diagram?.title ? `Diaqram · ${ctx.diagram.title}` : 'Diaqram';
  if (ctx.view === 'list') return 'İş axışları';
  if (ctx.view === 'hesabat') return 'Hesabat';
  if (ctx.view === 'other') return 'Ümumi söhbət';
  return ctx.view || '';
}

// Tarixçə: today / yesterday / earlier
function groupChatsByDay(list) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const today = start.getTime(), yesterday = today - 86400000;
  const groups = [{ label: 'Bu gün', items: [] }, { label: 'Dünən', items: [] }, { label: 'Əvvəl', items: [] }];
  for (const c of list) {
    const v = c.updatedAt || c.createdAt || 0;
    const t = typeof v === 'number' ? v : (Date.parse(v) || Number(v) || 0);   // saved as ms or as a date string
    groups[t >= today ? 0 : t >= yesterday ? 1 : 2].items.push(c);
  }
  return groups.filter(g => g.items.length);
}

function timeAgo(ts) {
  if (!ts) return '';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'indicə';
  if (s < 3600) return `${Math.floor(s / 60)} dəq əvvəl`;
  if (s < 86400) return `${Math.floor(s / 3600)} saat əvvəl`;
  return new Date(ts).toLocaleDateString('az-AZ', { day: 'numeric', month: 'short' });
}

function shortModel(id) {
  if (!id) return 'Model';
  if (id === 'auto') return 'Avtomatik';
  const m = String(id).split(':').slice(1).join(':') || id;
  return m.replace(/^models\//, '').replace(/^meta-llama\//, '').replace(/:free$/, '');
}

function actionsSummary(m) {
  if (!m.actions?.length) return '';
  const types = {};
  m.actions.forEach(a => { types[a.type] = (types[a.type] || 0) + 1; });
  const list = Object.entries(types).map(([t, n]) => (n > 1 ? `${t} ×${n}` : t)).join(', ');
  const state = m.actionsState === 'done' ? 'icra edildi' : m.actionsState === 'cancelled' ? 'ləğv edildi' : 'gözləyir';
  return `\n\n[Təklif etdiyin əməliyyatlar: ${list} — ${state}]`;
}

/* ================================================================== */

export default function AiSidebar({ open, onClose, context, runActions, suggestions = [], snapshot, pageKey, onBusyChange, features }) {
  // 1.9.20: the developer's switches. works(k): the feature runs; shown(k): admins see its button.
  // A hidden but working feature runs in the background (Canlı / Dərin on, model Avtomatik …).
  const F = features || {};
  const works = k => F[k] !== false;
  const shown = k => works(k) && F.show?.[k] !== false;
  const [chats, setChats] = useState(loadChats);
  const [chatId, setChatId] = useState(() => {
    const id = lsGet(LS.active);
    return id && loadChats().some(c => c.id === id) ? id : uid('chat');
  });
  const [messages, setMessages] = useState(() => {
    const id = lsGet(LS.active);
    return loadChats().find(c => c.id === id)?.messages || [];
  });

  const [input, setInput] = useState('');
  const [draft, setDraft] = useState([]);           // attachments in the composer
  const [busy, setBusy] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [tick, setTick] = useState(0);

  const [catalog, setCatalog] = useState(null);     // /api/ai/models
  const [catalogErr, setCatalogErr] = useState('');
  const [model, setModel] = useState(() => lsGet(LS.model, 'auto'));
  const [deep, setDeep] = useState(() => lsGet(LS.deep) === '1');
  // "Canlı": watch Gemini build diagrams live with its own cursor (live/LiveStage.jsx)
  const [live, setLive] = useState(() => liveOn());
  useEffect(() => { try { localStorage.setItem(LIVE_KEY, live ? '1' : '0'); } catch { /* private mode */ } if (!live) liveBus.emit('close'); }, [live]);
  const liveRef = useRef(live);
  // "Səs": hands-free voice chat (voice/VoiceMode.jsx); Gemini answers short and spoken while it is on
  // false | 'panel' (the mic button) | 'popup' (opened by "Hey Gemini" over the page)
  const [voice, setVoice] = useState(false);
  const voiceRef = useRef(false);
  voiceRef.current = voice;
  // "Hey Gemini" (voice/wakeWord.js): on by default, can be switched off per browser
  const [wakeOn, setWakeOn] = useState(() => wakeEnabled());
  useEffect(() => onWakeSetting(() => setWakeOn(wakeEnabled())), []);
  // the Gemini button pressed while the "Hey Gemini" ring is showing: the ring closes (1.9.16)
  const openSeen = useRef(open);
  useEffect(() => {
    if (openSeen.current === open) return;
    openSeen.current = open;
    if (voiceRef.current === 'popup') { earcon('end'); wakeRest.current = null; setVoice(false); }
  }, [open]);
  const wakeRest = useRef(null);       // what was said after "Hey Gemini"
  useEffect(() => {
    if (!wakeOn || voice || !wakeSupported() || F.wake === false || F.gemini === false) return undefined;
    return startWake(
      (rest) => {
        wakeRest.current = rest;
        setVoice('popup');
      },
      () => {}                           // refused microphone: wakeWord.js listens again after the next click
    );
  }, [wakeOn, voice, F.wake, F.gemini]); // eslint-disable-line react-hooks/exhaustive-deps
  liveRef.current = live;
  const msgsRef = useRef(null);
  const [autoCheck, setAutoCheck] = useState(() => lsGet(LS.check, '1') === '1');
  const [limits, setLimits] = useState(null);

  const [panel, setPanel] = useState(null);         // 'history' | 'learn' | 'usage' | null (= the chat)
  const [chatQuery, setChatQuery] = useState('');
  const [modelMenu, setModelMenu] = useState(false);
  // How the panel sits: 'dock' = along the right side (as before), 'float' = a
  // window you can move by its title bar and resize from any edge or corner,
  // 'max' = the whole screen. Pull the window to the left or top edge of the
  // screen to make it full size, to the right edge to dock it again.
  const [mode, setMode] = useState('dock');
  const expanded = mode !== 'dock';
  const [geom, setGeom] = useState(() => {
    try {
      const g = JSON.parse(lsGet(LS.win, '') || 'null');
      if (g && g.w >= 380 && g.h >= 320) return g;
    } catch { /* ignore */ }
    const w = Math.min(900, window.innerWidth - 80), h = Math.min(680, window.innerHeight - 80);
    return { x: Math.round((window.innerWidth - w) / 2), y: Math.round((window.innerHeight - h) / 2), w, h };
  });
  const [snap, setSnap] = useState(null);           // 'max' | 'dock' | null while a window is dragged to an edge
  const fitGeom = g => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const w = Math.max(380, Math.min(g.w, vw - 16)), h = Math.max(320, Math.min(g.h, vh - 16));
    return { w, h, x: Math.max(8 - w + 120, Math.min(g.x, vw - 120)), y: Math.max(0, Math.min(g.y, vh - 48)) };
  };
  const saveGeom = g => { lsSet(LS.win, JSON.stringify(g)); return g; };
  useEffect(() => {
    if (mode !== 'float') return undefined;
    const fit = () => setGeom(g => onScreen(g));
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  // A window position saved earlier (another screen size, dragged half off the edge) could put the
  // window out of sight: it looked as if the panel had closed. It always opens fully on screen.
  const onScreen = g => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const w = Math.max(380, Math.min(g?.w || 900, vw - 16)), h = Math.max(320, Math.min(g?.h || 680, vh - 16));
    const x = Number.isFinite(g?.x) ? Math.min(Math.max(8, g.x), vw - w - 8) : Math.round((vw - w) / 2);
    const y = Number.isFinite(g?.y) ? Math.min(Math.max(8, g.y), vh - h - 8) : Math.round((vh - h) / 2);
    return { x: Math.max(8, x), y: Math.max(8, y), w, h };
  };
  function toggleWindow() {
    if (mode === 'dock') setGeom(g => onScreen(g));
    setMode(m => (m === 'dock' ? 'float' : 'dock'));
  }
  function startWindowMove(e) {
    if (mode === 'dock' || e.button !== 0 || e.target.closest('button, input, a')) return;
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY;
    let g0 = geom;
    if (mode === 'max') {
      // pulling a full-size window off the top: it becomes a window under the pointer again
      const w = geom.w;
      g0 = { ...geom, x: Math.round(sx - w * (sx / window.innerWidth)), y: 0 };
    }
    let moved = false, cur = g0, sn = null;
    const move = ev => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
      if (!moved) { moved = true; if (mode === 'max') setMode('float'); document.body.classList.add('aip-moving'); }
      cur = fitGeom({ ...g0, x: g0.x + ev.clientX - sx, y: g0.y + ev.clientY - sy });
      setGeom(cur);
      sn = ev.clientX <= 6 || ev.clientY <= 2 ? 'max' : ev.clientX >= window.innerWidth - 6 ? 'dock' : null;
      setSnap(sn);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('aip-moving');
      setSnap(null);
      if (!moved) return;
      if (sn === 'max') { setGeom(saveGeom(g0)); setMode('max'); return; }   // its window size is kept for later
      if (sn === 'dock') { setMode('dock'); return; }
      saveGeom(cur);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  function startWindowResize(e, edge) {
    if (mode !== 'float' || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const sx = e.clientX, sy = e.clientY, g0 = geom;
    let cur = g0;
    const move = ev => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      let { x, y, w, h } = g0;
      if (edge.includes('e')) w = g0.w + dx;
      if (edge.includes('s')) h = g0.h + dy;
      if (edge.includes('w')) { w = g0.w - dx; x = g0.x + dx; }
      if (edge.includes('n')) { h = g0.h - dy; y = g0.y + dy; }
      if (w < 380) { if (edge.includes('w')) x -= 380 - w; w = 380; }
      if (h < 320) { if (edge.includes('n')) y -= 320 - h; h = 320; }
      cur = { x, y: Math.max(0, y), w, h };
      setGeom(cur);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('aip-resizing-win');
      saveGeom(cur);
    };
    document.body.classList.add('aip-resizing-win');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  const [width, setWidth] = useState(() => {
    const w = parseInt(lsGet(LS.width, '480'), 10);
    return Number.isFinite(w) ? w : 480;
  });
  const [dragOver, setDragOver] = useState(false);
  const [preview, setPreview] = useState(null);
  const [pending, setPending] = useState(null);     // { actions, ctx, msgId }
  const [toast, setToast] = useState('');
  const [ctxLabel, setCtxLabel] = useState('');

  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const fileRef = useRef(null);
  const abortRef = useRef(null);
  const stickRef = useRef(true);
  const dragDepth = useRef(0);
  const skipSaveRef = useRef(false);   // just opened from history — don't bump it
  const saveTimer = useRef(null);
  const [serverOk, setServerOk] = useState(true);

  /* ---------- lifecycle ---------- */
  // Chat history lives on the server (data/ai/) — same on every PC. The local
  // copy is only a cache for when the server can't be reached.
  async function syncChats() {
    try {
      const list = await aiApi.chats();
      if (!Array.isArray(list)) return;
      setChats(prev => {
        const local = new Map(prev.map(c => [c.id, c]));
        const merged = list.map(c => {
          const l = local.get(c.id);
          // keep cached messages only if they are not older than the server's
          return l && l.messages && (l.updatedAt || 0) >= (c.updatedAt || 0) ? { ...c, messages: l.messages } : c;
        });
        // chats made here that never reached the server (offline) stay listed
        prev.forEach(c => { if (!list.some(x => x.id === c.id) && c.unsynced) merged.push(c); });
        saveChats(merged);
        return merged;
      });
      setServerOk(true);
    } catch {
      setServerOk(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    try { setCtxLabel(viewLabel(context?.())); } catch { setCtxLabel(''); }
    if (!catalog) refreshCatalog(false);
    syncChats();
    // active chat opened on another PC / after a refresh: pull its messages
    if (!messages.length && chatId) {
      aiApi.getChat(chatId).then(c => {
        if (c?.messages?.length) { skipSaveRef.current = true; setMessages(m => (m.length ? m : c.messages)); }
      }).catch(() => {});
    }
    setTimeout(() => inputRef.current?.focus(), 120);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // the AI button shows a spinner while an answer runs in the background
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);

  // moved to another section: the header shows where you are now
  useEffect(() => {
    try { setCtxLabel(viewLabel(context?.())); } catch { setCtxLabel(''); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKey]);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setTick(x => x + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  // persist the active chat (slimmed) whenever it settles
  useEffect(() => {
    if (busy) return;
    lsSet(LS.active, chatId);
    if (!messages.length) return;
    if (skipSaveRef.current) { skipSaveRef.current = false; return; }
    setChats(prev => {
      const existing = prev.find(c => c.id === chatId);
      const firstUser = messages.find(m => m.role === 'user');
      const titled = messages.find(m => m.role === 'assistant' && m.title)?.title;
      const chat = {
        id: chatId,
        title: existing?.title || titled || (firstUser?.content || firstUser?.attachments?.[0]?.name || 'Yeni söhbət').slice(0, 60),
        view: existing?.view || ctxLabel,
        updatedAt: Date.now(),
        messages: messages.slice(-200).map(slimMessage)
      };
      if (titled && existing && existing.title !== titled && !existing.titleLocked) chat.title = titled;
      let tin = 0, tout = 0;
      messages.forEach(m => { if (m.meta) { tin += m.meta.tokensIn || 0; tout += m.meta.tokensOut || 0; } });
      chat.tokensIn = tin;
      chat.tokensOut = tout;
      chat.createdBy = existing?.createdBy || null;
      chat.unsynced = true;
      const next = [chat, ...prev.filter(c => c.id !== chatId)];
      saveChats(next);
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        aiApi.saveChat(chat.id, { title: chat.title, view: chat.view, messages: chat.messages })
          .then(meta => {
            setServerOk(true);
            setChats(cur => {
              const upd = cur.map(c => (c.id === chat.id ? { ...c, ...meta, messages: c.messages, unsynced: false } : c));
              saveChats(upd);
              return upd;
            });
          })
          .catch(() => setServerOk(false));
      }, 500);
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, busy, chatId]);

  // keep scrolled to the bottom unless the admin scrolled up to read
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, busy, open]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  // autosize the textarea
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 220) + 'px';
  }, [input, open]);

  async function refreshCatalog(fresh) {
    setCatalogErr('');
    try {
      const c = await aiApi.models(fresh);
      setCatalog(c);
      if (c?.enabled) {
        const all = (c.groups || []).flatMap(g => g.models.map(m => `${g.provider}:${m.id}`));
        setModel(cur => (cur === 'auto' || (cur && all.includes(cur)) ? cur : 'auto'));
      }
    } catch (e) {
      setCatalogErr(e.message || 'Model siyahısı alınmadı');
    }
  }

  async function refreshLimits() {
    try { setLimits(await aiApi.limits()); } catch { setLimits(null); }
  }

  useEffect(() => { if (model) lsSet(LS.model, model); }, [model]);
  useEffect(() => { lsSet(LS.deep, deep ? '1' : '0'); }, [deep]);
  // switched off: off; hidden but working: always on
  useEffect(() => {
    if (!features) return;
    if (panel && !shown(panel)) setPanel(null);          // a hidden section that was open closes
    if (!works('live')) setLive(false); else if (!shown('live')) setLive(true);
    if (!works('deep')) setDeep(false); else if (!shown('deep')) setDeep(true);
  }, [features, panel]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { lsSet(LS.check, autoCheck ? '1' : '0'); }, [autoCheck]);
  useEffect(() => { msgsRef.current = messages; }, [messages]);

  const modelInfo = useMemo(() => {
    if (model === 'auto') return { id: 'auto', label: 'Avtomatik', auto: true };
    if (!catalog?.groups || !model) return null;
    const [prov, ...rest] = model.split(':');
    const id = rest.join(':');
    const g = catalog.groups.find(x => x.provider === prov);
    const m = g?.models.find(x => x.id === id);
    return m ? { ...m, provider: prov, providerLabel: g.label } : { id, label: id, provider: prov, providerLabel: g?.label || prov };
  }, [catalog, model]);

  /* ---------- attachments ---------- */
  const addFiles = useCallback(async (files, { pasted = false } = {}) => {
    const list = Array.from(files || []);
    if (!list.length) return;
    for (const file of list) {
      if (!isSupported(file)) { setToast(`"${file.name}" dəstəklənmir`); continue; }
      const tempId = uid('tmp');
      setDraft(d => [...d, { id: tempId, name: file.name || 'şəkil', kind: 'loading', progress: 'Hazırlanır…' }]);
      try {
        const att = await processFile(file, {
          pasted,
          onProgress: p => setDraft(d => d.map(x => (x.id === tempId ? { ...x, progress: p } : x)))
        });
        // the original file is kept on the server: the chat card downloads it again any time
        if (!pasted) {
          setDraft(d => d.map(x => (x.id === tempId ? { ...x, progress: 'Serverdə saxlanılır…' } : x)));
          try { const saved = await aiApi.saveOutput(file, file.name, null); if (saved?.hash) att.stored = saved.hash; } catch { /* the file still works in this chat */ }
        }
        setDraft(d => d.map(x => (x.id === tempId ? att : x)));
      } catch (e) {
        setDraft(d => d.filter(x => x.id !== tempId));
        setToast(e.message || 'Fayl oxunmadı');
      }
    }
    inputRef.current?.focus();
  }, []);

  async function addSnapshot() {
    if (!snapshot) return;
    const tempId = uid('tmp');
    setDraft(d => [...d, { id: tempId, name: 'diaqram.png', kind: 'loading', progress: 'Diaqramın şəkli çəkilir…' }]);
    try {
      const att = await snapshot();
      setDraft(d => d.map(x => (x.id === tempId ? att : x)));
    } catch (e) {
      setDraft(d => d.filter(x => x.id !== tempId));
      setToast(e.message || 'Diaqramın şəkli alınmadı');
    }
  }

  function onPaste(e) {
    if (!works('attach')) return;
    const files = Array.from(e.clipboardData?.files || []);
    if (files.length) {
      e.preventDefault();
      addFiles(files, { pasted: true });
    }
  }

  function onDragEnter(e) {
    if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
    e.preventDefault();
    dragDepth.current += 1;
    setDragOver(true);
  }
  function onDragLeave(e) {
    if (!dragOver) return;
    e.preventDefault();
    dragDepth.current -= 1;
    if (dragDepth.current <= 0) { dragDepth.current = 0; setDragOver(false); }
  }
  function onDrop(e) {
    if (!works('attach')) { e.preventDefault(); return; }
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault();
    dragDepth.current = 0;
    setDragOver(false);
    addFiles(e.dataTransfer.files);
  }

  /* ---------- conversation ---------- */
  const patch = (id, fn) => setMessages(ms => ms.map(m => (m.id === id ? { ...m, ...(typeof fn === 'function' ? fn(m) : fn) } : m)));

  function buildWire(history) {
    // Fold action results (system lines) into the next user turn so the model
    // knows what actually happened.
    const merged = [];
    let notes = [];
    for (const m of history) {
      if (m.role === 'system') { notes.push(m.content); continue; }
      if (m.role === 'user') {
        let prefix = notes.length ? `[Sistem qeydi: ${notes.join(' | ')}]\n\n` : '';
        notes = [];
        // the same file again → tell the model, so it asks before duplicating
        for (const a of m.attachments || []) {
          if (!a.hash || m.auto) continue;
          const earlier = merged.some(x => x.role === 'user' && x.attachments?.some(b => b.hash === a.hash));
          const uses = (a.usedBefore || []).filter(u => u.title);
          if (uses.length) {
            prefix += `[Qeyd: "${a.name}" faylı əvvəl də göndərilib — ondan "${uses[0].title}" diaqramı yaradılıb (${new Date(uses[0].at).toLocaleDateString('az-AZ')}).]\n`;
          } else if (earlier) {
            prefix += `[Qeyd: "${a.name}" faylı bu söhbətdə artıq göndərilib.]\n`;
          }
        }
        merged.push({ ...m, content: prefix + (m.content || (m.attachments?.length ? 'Əlavəyə bax.' : '')) });
      } else if (m.role === 'assistant' && !m.error) {
        // The version under review goes back in full, so the check turn can
        // correct it instead of rebuilding from scratch.
        const full = m.actionsState === 'checking' && m.actions?.length
          ? `\n\n[Yoxlanılan action-ların tam JSON-u]\n${JSON.stringify(m.actions)}`
          : '';
        const body = [m.content || '', m.ask ? `\n\n[Sualın: ${m.ask.text} — variantlar: ${(m.ask.options || []).join(' / ')}]` : '', actionsSummary(m), full].join('');
        merged.push({ ...m, content: body || '…' });
      }
    }
    const provider = !model || model === 'auto' ? 'auto' : model.split(':')[0];
    return toWireMessages(merged, { provider, maxBytes: catalog?.maxRequestBytes || 4 * 1024 * 1024 });
  }

  // Every proposed batch goes through here: a create_diagram whose title
  // already exists stops at a question instead of opening the popup.
  // the folder the admin named in plain words wins over the one the model picked
  function withNamedFolder(actions, history, ctx) {
    const said = [...(history || [])].reverse().find(m => m.role === 'user' && !m.auto)?.content || '';
    // the folder said by name, or by the number the admin sees on the list ("4 qrupa"): the
    // model must not swap it for a folder whose internal id happens to be 4
    // a pasted link ".../is-axislari/172" means diagram 172 itself (the id in the link)
    const link = String(said).match(/\/is-axislari\/(\d+)/);
    if (link) {
      const lid = Number(link[1]);
      const one = new Set(['archive_diagram', 'delete_diagram', 'rename_diagram', 'move_diagram', 'open_diagram', 'export_diagram', 'unarchive_diagram']);
      actions = actions.map(a => (one.has(a.type) ? { ...a, processId: lid, processNo: undefined } : a));
    }
    const g = folderNamedIn(said, ctx?.groups || []) || folderNumberIn(said, ctx?.groups || []);
    if (!g) return actions;
    const into = new Set(['create_diagram', 'move_diagram', 'merge_diagrams', 'export_folder']);
    return actions.map(a => (into.has(a.type) && String(a.groupId) !== String(g.id) && a.groupRef == null
      ? { ...a, groupId: Number(g.id), groupName: g.name }
      : a));
  }

  function offerActions(actions, ctx, msgId) {
    if (!actions?.length) return;
    // opening a page is just moving the screen: done at once, the rest is offered as before (1.9.22)
    const opens = actions.filter(a => a.type === 'open_page');
    if (opens.length) {
      const rest = actions.filter(a => a.type !== 'open_page');
      (async () => {
        // "Canlı": the cursor goes to the section's button in the top menu and clicks it first
        if (liveRef.current) { try { await livePoint(opens.flatMap(a => pointSteps(a, ctx))); } catch { /* opens anyway */ } }
        const names = opens.map(a => openPage(a)).filter(Boolean);
        setMessages(m => [...m, { id: uid('s'), role: 'system', at: Date.now(),
          content: names.length ? `Açıldı: ${names.join(', ')}.` : 'Belə səhifə yoxdur.' }]);
        if (!rest.length) patch(msgId, { actionsState: 'done', actionsRan: opens.length });
      })();
      if (!rest.length) return;
      actions = rest;
    }
    const dupes = findDuplicates(actions, ctx);
    if (dupes.length) {
      patch(msgId, { dupes, actionsState: 'dupe' });
      return;
    }
    // live view still showing the steps: the confirm window waits until it has shown everything
    // (or "Sona keç" / its close button), so it does not cover the diagram being built
    if (liveRef.current && liveBusy()) {
      const off = liveBus.subscribe(type => {
        if (type === 'shown' || type === 'stageClosed') { off(); setPending({ actions, ctx, msgId }); }
        else if (type === 'close' || type === 'turn') off();     // new chat / next message: this offer is gone
      });
      return;
    }
    setPending({ actions, ctx, msgId });
  }

  function resolveDupe(m, choice, target) {
    let ctx = null;
    try { ctx = context(); } catch { /* ignore */ }
    const create = m.actions.find(a => a.type === 'create_diagram');
    const rest = m.actions.filter(a => a !== create);
    let actions;
    if (choice === 'replace') {
      actions = [{ type: 'archive_diagram', processId: target.id }, { ...create, groupId: create.groupId ?? target.groupId }, ...rest];
    } else if (choice === 'rename') {
      const base = create.title || 'Yeni diaqram';
      actions = [{ ...create, title: `${base} (yeni)` }, ...rest];
    } else if (choice === 'open') {
      actions = [{ type: 'open_diagram', processId: target.id }];
    } else if (choice === 'restore') {
      actions = [{ type: 'unarchive_diagram', processId: target.id }];
    } else {
      patch(m.id, { actionsState: 'cancelled', dupes: null });
      return;
    }
    patch(m.id, { actions, dupes: null, actionsState: 'pending' });
    setPending({ actions, ctx, msgId: m.id });
  }

  async function runTurn(history, opts = {}) {
    const asstId = uid('a');
    const placeholder = { id: asstId, role: 'assistant', content: '', streaming: true, thought: '', failovers: [], at: Date.now() };
    setMessages([...history, placeholder]);
    setBusy(true);
    setStartedAt(Date.now());
    stickRef.current = true;

    const ctl = new AbortController();
    abortRef.current = ctl;
    let raw = '';
    let ctx = null;

    try {
      ctx = context();
      if (voiceRef.current && ctx) ctx = { ...ctx, voice: true };
      const wire = buildWire(history);
      if (liveRef.current && !opts.isCheck && !opts.resultCheck) {
        // the folder the admin named (by name or list number): the live cursor goes there first
        const said = [...history].reverse().find(m => m.role === 'user' && !m.auto)?.content || '';
        const f = folderNamedIn(said, ctx?.groups || []) || folderNumberIn(said, ctx?.groups || []);
        liveBus.emit('turn', { folder: f ? { id: f.id, name: f.name } : null });
      }
      const res = await aiApi.chatStream(wire, ctx, {
        model: shown('model') ? (model || 'auto') : 'auto',
        // 1.9.46: the result look-back is a quick glance, never deep thinking
        thinking: deep && !opts.resultCheck ? 'high' : 'low',
        signal: ctl.signal,
        onDelta: t => { raw += t; patch(asstId, { content: peekReply(raw) }); if (liveRef.current && !opts.isCheck && !opts.resultCheck) liveBus.emit('raw', raw); },
        onThought: t => patch(asstId, m => ({ thought: (m.thought || '') + t })),
        onReset: () => { raw = ''; patch(asstId, { content: '' }); if (liveRef.current) liveBus.emit('reset'); },
        chatId,
        onStatus: s => {
          if (s.type === 'failover') patch(asstId, m => ({ failovers: [...(m.failovers || []), s] }));
          // everything the progress card shows (AiProgress): which diagrams were read, which parts are written
          if (s.type === 'read') patch(asstId, m => ({
            status: `${s.kind ? 'Oxunur' : 'Diaqram oxunur'}: ${s.no ? `${s.no} ` : ''}${s.title || ''}`.trim(),
            // read_data (1.9.15) sends the same id twice: first without a title, then with it
            reads: (m.reads || []).some(r => String(r.id) === String(s.id))
              ? (s.title ? m.reads.map(r => (String(r.id) === String(s.id) ? { ...r, title: s.title } : r)) : m.reads)
              : [...(m.reads || []), { id: s.id, no: s.no || null, title: s.title, kind: s.kind || null }],
            progress: { ...(m.progress || {}), phase: 'read' }
          }));
          if (s.type === 'phase' && s.phase === 'plan-done') patch(asstId, m => ({ progress: { ...(m.progress || {}), planDone: true } }));
          if (s.type === 'write') patch(asstId, m => {
            const pr = { ...(m.progress || {}), phase: 'write', planDone: true };
            if (s.id === 'frame') pr.frame = s.ready ? 'done' : 'writing';
            else if (s.id === 'abbr') pr.abbr = 'writing';
            else {
              const items = [...(pr.items || [])];
              const k = items.findIndex(x => String(x.id) === String(s.id));
              const it = { id: s.id, no: s.no || null, title: s.title || '', state: s.ready ? 'done' : 'writing', ready: !!s.ready };
              if (k >= 0) items[k] = { ...items[k], ...it }; else items.push(it);
              pr.items = items; pr.total = s.total || items.length;
            }
            return { progress: pr, status: s.id === 'frame' ? '1-4-cü maddələr və cədvəllər yazılır' : s.id === 'abbr' ? 'Qısaltmalar yoxlanılır' : `İş axını izahı: ${s.no || ''} ${s.title || ''}`.trim() };
          });
          if (s.type === 'written') patch(asstId, m => {
            const pr = { ...(m.progress || {}) };
            if (s.id === 'frame') pr.frame = 'done';
            else if (s.id === 'abbr') pr.abbr = 'done';
            else pr.items = (pr.items || []).map(x => (String(x.id) === String(s.id) ? { ...x, state: 'done', fallback: !s.ok } : x));
            return { progress: pr };
          });
          if (s.type === 'retry') patch(asstId, { status: s.reason === 'lint' ? 'Özünü yoxlayır: səhv yer/id tapıldı, düzəldilir…' : 'Cavab düzgün formatda yenidən yazılır…' });
        }
      });

      if (liveRef.current && !opts.isCheck && !opts.resultCheck) {
        // the live view also gets the final answer, so nothing written at the very end is missed
        const fin = (res.actions || []).find(a => a.type === 'create_diagram' || a.type === 'generate_diagram');
        if (fin && !fin.diagram) liveBus.emit('raw', JSON.stringify({ actions: [fin] }));
        // built from an attached file: the diagram is ready, the live view draws it step by step
        else if (fin?.diagram?.nodes?.length) liveBus.emit('ready', { diagram: fin.diagram, title: fin.title, groupId: fin.groupId });
        liveBus.emit('end');
      }
      const reply = res.reply || (res.actions?.length ? 'Aşağıdakı əməliyyatları təklif edirəm.' : (res.ask ? '' : '…'));
      let actions = withNamedFolder(res.actions || [], history, ctx);
      // A check turn that "forgot" the actions keeps the ones it was checking.
      if (opts.isCheck && !actions.length && opts.fallbackActions?.length) actions = opts.fallbackActions;
      const final = {
        ...placeholder,
        content: reply,
        streaming: false,
        thought: undefined,
        ask: res.ask || null,
        actions,
        actionsState: actions.length ? 'pending' : null,
        attachmentNotes: res.attachmentNotes || null,
        title: res.title || null,
        meta: res.meta || null,
        lesson: res.meta?.lessonSaved || null,
        isCheck: !!opts.isCheck,
        resultCheck: !!opts.resultCheck
      };
      patch(asstId, m => ({ ...final, thought: m.thought }));
      if (!opts.isCheck) feel.play('receive');
      if (res.meta?.usage) setLimits(l => (l ? { ...l, usage: res.meta.usage } : l));

      // The model built a diagram from a document → show it what that diagram
      // really looks like and let it correct itself before the admin sees it.
      const diagram = actions.find(a => DIAGRAM_ACTIONS.has(a.type));
      const fromDocument = history.some(m => m.role === 'user' && !m.auto
        && m.attachments?.some(a => a.kind === 'pdf' || (a.kind === 'image' && a.source !== 'preview')));

      // a process map PDF of several pages: built page by page (each page from its own picture
      // and text, checked against it), then joined — one answer for all pages drops pages
      const pdf = diagram?.type === 'create_diagram' && !opts.isCheck
        ? [...history].reverse().find(m => m.role === 'user' && !m.auto && m.attachments?.some(a => a.kind === 'pdf'))
          ?.attachments.find(a => a.kind === 'pdf')
        : null;
      if (pdf && (pdf.pages || []).filter(p => p.image).length >= 2 && !ctl.signal.aborted) {
        patch(asstId, { actionsState: 'checking', pageStatus: 'Sənəd səhifə-səhifə qurulur…' });
        let joined = null;
        try {
          joined = await buildByPages({
            pdf, first: diagram, ctx, model: shown('model') ? (model || 'auto') : 'auto', thinking: deep ? 'high' : 'low',
            signal: ctl.signal, chatId, maxBytes: catalog?.maxRequestBytes,
            onStatus: t => patch(asstId, { pageStatus: t }),
            onPage: ev => patch(asstId, m => {
              const pages = [...(m.pageProg?.pages || Array.from({ length: ev.n }, () => ({ state: 'wait' })))];
              if (ev.phase === 'join') return { pageProg: { pages, joining: true } };
              pages[ev.k - 1] = { state: ev.phase, steps: ev.steps ?? pages[ev.k - 1]?.steps };
              return { pageProg: { pages, joining: false } };
            }),
            preview: a => previewOfAction(a),
            onLive: liveRef.current ? (type, data) => liveBus.emit(type, data) : undefined
          });
        } catch (err) { console.warn('[ai] page build failed', err); }
        if (joined && liveRef.current) liveBus.emit('final', { diagram: joined.diagram });
        if (joined) {
          const n = joined.diagram.nodes.length, ed = joined.diagram.edges.length, ln = joined.diagram.lanes.length;
          actions = actions.map(a => (a === diagram ? joined : a));
          const note = `\n\nSənəd ${joined.pagesBuilt} səhifə kimi ayrı-ayrı quruldu, hər səhifə öz şəkli ilə yoxlandı və birləşdirildi: ${n} addım, ${ed} ox, ${ln} panel.`;
          patch(asstId, { actions, actionsState: 'pending', pageStatus: null, pageProg: null, content: reply + note });
          offerActions(actions, ctx, asstId);
          return { ...final, actions, content: reply + note };
        }
        patch(asstId, { actionsState: 'pending', pageStatus: null, pageProg: null });
      }
      if (diagram && fromDocument && autoCheck && !opts.isCheck && !ctl.signal.aborted) {
        let shot = null;
        try { shot = await previewOfAction(diagram); } catch (err) { console.warn('[ai] preview failed', err); }
        if (shot) {
          patch(asstId, { actionsState: 'checking' });
          abortRef.current = null;
          const miss = missingTextLines(history, diagram);
          // step numbers must be real document numbers (30, 30.1, A.2) — never "30_m"
          const badIds = (diagram.nodes || []).map(n => String(n.id ?? '')).filter(id => id && !/^(\d+|[A-Z])(\.\d+)*$/i.test(id));
          const textNote = miss == null ? ''
            : miss.length
              ? `\n\n[Mətn yoxlaması: sənəddə olub diaqramda TAPILMAYAN sətirlər — hamısını yerinə əlavə et (node mətni, ox etiketi, panel adı və ya data bloku), heç birini buraxma:\n- ${miss.join('\n- ')}]`
              : '\n\n[Mətn yoxlaması: sənəddəki bütün sətirlər diaqramda var.]';
          const idNote = badIds.length
            ? `\n\n[Nömrə yoxlaması: bu id-lər sənəddə ola bilməz — PDF-in mətn qatından düzgün nömrəni tap və düzəlt: ${badIds.join(', ')}]`
            : '';
          const checkMsg = { id: uid('u'), role: 'user', auto: true, content: CHECK_PROMPT + textNote + idNote, attachments: [shot], missing: miss, at: Date.now() };
          const checked = await runTurn([...history, { ...final, actionsState: 'checking' }, checkMsg], {
            isCheck: true, fallbackActions: actions
          });
          patch(asstId, { actionsState: checked ? 'checked' : 'pending' });
          if (!checked) offerActions(actions, ctx, asstId);
          return final;
        }
      }
      if (actions.length) offerActions(actions, ctx, asstId);
      return final;
    } catch (e) {
      if (ctl.signal.aborted) {
        patch(asstId, m => ({ streaming: false, stopped: true, content: m.content || peekReply(raw) }));
      } else {
        patch(asstId, m => ({ streaming: false, error: e.message || 'AI cavab vermədi', content: m.content || '' }));
        feel.signal('error');
      }
    } finally {
      if (abortRef.current === ctl) abortRef.current = null;
      if (!opts.isCheck) setBusy(false);
    }
    return null;
  }

  function send(textArg, opts = {}) {
    if (busy) return;
    // Clicking a suggestion / answer option sends just that text; whatever is
    // in the composer stays there for the next message.
    const fromComposer = textArg === undefined;
    const ready = fromComposer ? draft.filter(a => a.kind !== 'loading') : [];
    if (fromComposer && draft.some(a => a.kind === 'loading')) { setToast('Fayllar hələ hazırlanır…'); return; }
    const content = String(textArg ?? input).trim();
    if (!content && !ready.length) return;
    const userMsg = { id: uid('u'), role: 'user', content, attachments: ready.length ? ready : undefined, at: Date.now() };
    if (fromComposer) { setInput(''); setDraft([]); }
    // 1.9.24 / 1.9.25: commands are done here at once, without Gemini (quick/): pages, the panel, folders and
    // diagrams, statuses, the open window, the page's buttons, the search box … anything else goes on to Gemini
    if (!ready.length && works('quick') && !waitingImport.current) {
      if (quickRoute(content, userMsg, !!opts.voice)) { feel.play('send'); return; }
    }
    // "the arrows are a mess": the model gets the picture of the open diagram with the message
    if (snapshot && LOOK_WORDS.test(content) && !ready.some(a => a.kind === 'image')) {
      feel.play('send');
      snapshot().then(att => runTurn([...messages, { ...userMsg, attachments: [...ready, { ...att, source: 'preview' }] }]),
        () => runTurn([...messages, userMsg]));
      return;
    }
    feel.play('send');
    // a Visio file (or diagram export): converted exactly in the browser, built without a redraw
    if (ready.some(a => a.kind === 'diagramfile' && a.pages?.length)) { importDiagramFiles([...messages, userMsg], ready); return; }
    // the answer to "which folder?" for a converted file waiting to be built
    if (waitingImport.current && content) {
      let ctx = null; try { ctx = context(); } catch { /* ignore */ }
      const gs = ctx?.groups || [];
      const g = gs.find(x => x.path === content) || folderNamedIn(content, gs) || folderNumberIn(content, gs)
        || gs.find(x => String(x.no) === content.trim()) || folderByName(content, gs);
      if (g) { offerImport([...messages, userMsg], waitingImport.current, g, ctx); waitingImport.current = null; return; }
    }
    runTurn([...messages, userMsg]);
  }

  /* ---------- quick commands (1.9.24, 1.9.25) ---------- */
  const quickAsk = useRef(null);            // a question the quick layer asked ("Adı nə olsun?"): the next message answers it
  const sectionData = useRef({ sec: null, data: null, at: 0 });
  const SECTION_OF = { pdfs: 'pdfs', templates: 'templates', jobs: 'jobs' };
  function refreshSection(force = false) {
    const sec = SECTION_OF[sectionHere()];
    if (!sec) return;
    const c = sectionData.current;
    if (!force && c.sec === sec && Date.now() - c.at < 15000) return;
    listSection(sec).then(data => { sectionData.current = { sec, data, at: Date.now() }; }).catch(() => { /* Gemini still works */ });
  }
  // the section page's folders and files are kept ready, so a command needs no waiting
  useEffect(() => {
    if (!open) return undefined;
    refreshSection(true);
    const again = () => setTimeout(() => refreshSection(true), 400);
    window.addEventListener('mp-files-changed', again);
    window.addEventListener('popstate', again);
    return () => { window.removeEventListener('mp-files-changed', again); window.removeEventListener('popstate', again); };
  }, [open]);
  // the developer's own words and sentences (developer page, "Sürətli əmrlər")
  useEffect(() => {
    if (!open) return undefined;
    const load = () => aiApi.quickWords?.().then(x => setQuickExtras(x || {})).catch(() => { /* the built-in words still work */ });
    load();
    // the developer saved new words (this browser at once; others when the switches broadcast comes)
    window.addEventListener('mp-quick-words', load);
    window.addEventListener('mp-ai-features', load);
    return () => { window.removeEventListener('mp-quick-words', load); window.removeEventListener('mp-ai-features', load); };
  }, [open]);

  function quickEnv() {
    let ctx = null;
    try { ctx = context(); } catch { /* no page context */ }
    const sec = SECTION_OF[sectionHere()] || null;
    const c = sectionData.current;
    refreshSection();
    return { ctx, section: sec, sectionData: c.sec === sec ? c.data : null, isAdmin: ctx?.role ? ctx.role === 'admin' : true };
  }
  /** true when the message was a quick command (done, asked or answered here) */
  function quickRoute(content, userMsg, voice) {
    let text = content;
    const env = quickEnv();
    if (quickMemo.current.lastGroup && Date.now() - quickMemo.current.at < 5 * 60000) env.lastGroup = quickMemo.current.lastGroup;
    // localStorage "mp-quick-debug" = "1": the console shows which layer took the message (or why none did)
    const dbg = (() => { try { return localStorage.getItem('mp-quick-debug') === '1'; } catch { return false; } })();
    const log = (stage, r) => { if (dbg) console.info('[Sürətli əmr]', stage, JSON.stringify(text), r ? r : '-'); return r; };
    if (dbg) console.info('[Sürətli əmr] səhifə:', env.ctx?.view, '| bölmə:', env.section, '| bölmə datası:', !!env.sectionData, '| admin:', env.isAdmin);
    // 1. the answer to the quick layer's own question; a whole new command wins over being an answer
    if (quickAsk.current) {
      const a = quickAsk.current;
      quickAsk.current = null;
      const fresh = matchQuick(content, { here: sectionHere() }) || matchUi(content, { stage: 'buttons' }) || matchInfo(content, { ...env, rawText: content })
        || (() => { const r = matchAction(content, env); return r && !r.ask ? r : null; })();
      const full = fresh ? null : answerAsk(a, content);
      if (full) text = full;
    }
    // 2. a sentence the developer tied to a command
    const ph = matchPhrase(text);
    if (ph) text = ph;
    // 2b. several commands in one sentence: "1-ci qovluğu aç, sonra 4-cü iş axışını aç"
    const parts = splitChain(text);
    if (parts.length > 1) {
      const plan = planChain(parts, env);
      log('bir neçə əmr', plan ? plan.steps.map(s2 => s2.reply) : null);
      if (plan) { runChain(plan, userMsg, env); return true; }
    }
    // 3. the open window (rename, a comment …)
    let u = log('pəncərə', matchUi(text, { stage: 'dialog' }));
    if (u) { quickUiReply(u, userMsg); return true; }
    // 4. the page's own buttons by their words ("baxış", "təqdimat", "oxlar") before page names
    u = log('düymələr', matchUi(text, { stage: 'buttons' }));
    if (u) { quickUiReply(u, userMsg); return true; }
    // 5. questions answered from the page's own data ("neçə diaqram var", "saat neçədir", "salam"), before page names
    const inf = log('cavab', matchInfo(text, { ...env, rawText: text }));
    if (inf) { quickUiReply(inf, userMsg); return true; }
    // 6. pages and the panel itself
    const q = log('səhifə / panel', matchQuick(text, { here: sectionHere() }));
    if (q) { runQuick(q, userMsg); return true; }
    // 6b. folders, diagrams, files, statuses, steps, arrows …
    const act = log('əməliyyat', matchAction(text, env));
    if (act) { remember(lastGroupFrom(act.actions, env)); runQuickAction(act, userMsg, env); return true; }
    // 7. the search box, anything visible by its name
    u = log('ekran', matchUi(text, { stage: 'page' }));
    if (u) { quickUiReply(u, userMsg); return true; }
    // 7. voice only does quick commands (developer switch): no waiting for Gemini
    if (voice && works('voiceQuick')) {
      setMessages(m => [...m, userMsg, { id: uid('a'), role: 'assistant', quick: true, at: Date.now(),
        content: 'Bunu sürətli əmr kimi başa düşmədim. Məsələn: "normativ sənədləri aç", "hüquq qovluğunu aç", "3.2-ni təsdiqlənmiş et".' }]);
      return true;
    }
    return false;
  }
  function quickUiReply(u, userMsg) {
    if (u.ask) quickAsk.current = u.ask;
    setMessages(m => [...m, userMsg, { id: uid('a'), role: 'assistant', content: u.reply, quick: true, at: Date.now() }]);
    if (u.run) Promise.resolve().then(() => u.run()).catch(e => setToast(`Alınmadı: ${e.message || e}`));
  }
  function runQuickAction(r, userMsg, env) {
    const id = uid('a');
    if (r.ask) quickAsk.current = r.ask;
    const msg = { id, role: 'assistant', content: r.reply, quick: true, at: Date.now() };
    if (r.actions?.length) Object.assign(msg, { actions: r.actions, actionsState: r.confirm ? 'pending' : 'running' });
    setMessages(m => [...m, userMsg, msg]);
    if (!r.actions?.length) return;
    if (r.confirm) { setPending({ actions: r.actions, ctx: env.ctx, msgId: id }); return; }
    setTimeout(() => confirmActions(r.actions, { msgId: id, ctx: env.ctx }), 0);
  }
  function sectionHere() {
    const first = String(window.location.pathname || '').replace(APP_BASE_PATH, '').split('/').filter(Boolean)[0] || '';
    return { 'is-axislari': 'diagrams', 'normativ-senedler': 'pdfs', sablonlar: 'templates', 'vezife-telimatlari': 'jobs' }[first] || 'home';
  }
  function runQuick(q, userMsg) {
    if (q.id === 'newChat') { newChat(); return; }
    const { reply, run } = quickPlan(q);
    setMessages(m => [...m, userMsg, { id: uid('a'), role: 'assistant', content: reply, quick: true, at: Date.now() }]);
    run?.();
  }
  /** what a page / panel command says and does (without adding it to the chat) */
  function quickPlan(q) {
    let reply = q.reply || '';
    let run = null;
    if (q.kind === 'page') {
      const allowed = q.section === 'home' || (q.hesabat ? canHesabat(q.section) : canList(q.section));
      reply = allowed ? `${q.label} açılır.` : `${q.label}: bu bölməyə icazəniz yoxdur.`;
      if (allowed) {
        run = async () => {
          const a = { type: 'open_page', page: q.page, hesabat: q.hesabat };
          if (liveRef.current) { try { await livePoint(pointSteps(a, null)); } catch { /* opens anyway */ } }
          openPage(a);
        };
      }
    } else if (q.id === 'newChat') run = () => newChat();
    else if (q.id === 'liveOn' || q.id === 'liveOff') {
      if (!shown('live')) reply = 'Canlı düyməsi söndürülüb.'; else run = () => setLive(q.id === 'liveOn');
    } else if (q.id === 'deepOn' || q.id === 'deepOff') {
      if (!shown('deep')) reply = 'Dərin düyməsi söndürülüb.'; else run = () => setDeep(q.id === 'deepOn');
    } else if (q.id === 'close') run = () => setTimeout(() => onClose(), 600);
    // 1.9.27: the panel's own sections, stop, voice, "Hey Gemini"
    else if (q.id === 'history' || q.id === 'learn' || q.id === 'usage') {
      if (!shown(q.id)) reply = 'Bu bölmə söndürülüb.'; else run = () => setPanel(q.id);
    } else if (q.id === 'chat') run = () => setPanel(null);
    else if (q.id === 'stop') run = () => stop();
    else if (q.id === 'voice') { if (!works('voice')) reply = 'Səsli söhbət söndürülüb.'; else run = () => setVoice('panel'); }
    else if (q.id === 'wakeOn' || q.id === 'wakeOff') {
      if (!works('wake') || !wakeSupported()) reply = '"Hey Gemini" bu brauzerdə və ya ayarlarda söndürülüb.'; else run = () => setWakeEnabled(q.id === 'wakeOn');
    }
    return { reply, run };
  }

  /* ---------- several commands in one sentence (1.9.28): "1-ci qovluğu aç, sonra 1.4-ü aç" ---------- */
  const quickMemo = useRef({ lastGroup: null, at: 0 });     // the folder the last command was about ("4-cü iş axışı" = in it)
  function lastGroupFrom(actions, env) {
    const gs = env.ctx?.groups || [], ps = env.ctx?.processes || [];
    for (const a of [...(actions || [])].reverse()) {
      if (a.groupId != null) { const g = gs.find(x => String(x.id) === String(a.groupId)); if (g) return String(g.no); }
      if (a.processId != null) { const p = ps.find(x => String(x.id) === String(a.processId)); if (p?.groupNo) return String(p.groupNo); }
      if (a.processNo) return String(a.processNo).split('.').slice(0, -1).join('.') || null;
    }
    return null;
  }
  function remember(no) { if (no) quickMemo.current = { lastGroup: no, at: Date.now() }; }
  function splitChain(text) {
    const t = String(text || '');
    if (/"[^"]*[,;][^"]*"/.test(t)) return [t];
    const SEP = /\s*(?:[,;]|\.\s+|\b(?:sonra|ondan sonra|daha sonra|və sonra|sonrada|ardınca|ardından|sonra da|then|and then|after that|после этого|потом|затем)\b)\s*/i;
    let parts = t.split(SEP).map(x => x.trim()).filter(Boolean);
    if (parts.length < 2) parts = t.split(/\s+(?:və|həm də|and|и)\s+/i).map(x => x.trim()).filter(Boolean);
    return parts.length >= 2 && parts.length <= 6 ? parts : [t];
  }
  /** every part must be a quick command; otherwise the sentence is understood whole (or by Gemini) */
  function planChain(parts, env) {
    const steps = [];
    let last = env.lastGroup;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const e = { ...env, lastGroup: last };
      const q = matchQuick(p, { here: sectionHere() });
      if (q) { steps.push({ q, reply: quickPlan(q).reply }); continue; }
      const a = matchAction(p, e);
      if (a?.actions?.length && !a.ask) {
        if (a.confirm && i < parts.length - 1) return null;            // a confirm card only as the last step
        steps.push({ a, reply: a.reply }); last = lastGroupFrom(a.actions, env) || last; continue;
      }
      const u = matchUi(p, { stage: 'buttons' }) || matchUi(p, { stage: 'page' });
      if (u?.run) { steps.push({ u, reply: u.reply }); continue; }
      return null;
    }
    return { steps, last };
  }
  async function runChain(plan, userMsg, env) {
    const id = uid('a');
    setMessages(m => [...m, userMsg, { id, role: 'assistant', quick: true, at: Date.now(), content: plan.steps.map((s2, i) => `${i + 1}. ${s2.reply}`).join('\n') }]);
    remember(plan.last);
    for (const st of plan.steps) {
      try {
        if (st.q) { const { run } = quickPlan(st.q); await run?.(); }
        else if (st.u) await st.u.run();
        else if (st.a.confirm) {
          const sid = uid('a');
          setMessages(m => [...m, { id: sid, role: 'assistant', quick: true, at: Date.now(), content: st.a.reply, actions: st.a.actions, actionsState: 'pending' }]);
          setPending({ actions: st.a.actions, ctx: env.ctx, msgId: sid });
          return;
        } else await confirmActions(st.a.actions, { msgId: null, ctx: env.ctx });
      } catch (e) { setToast(`Alınmadı: ${e.message || e}`); return; }
      await new Promise(r => setTimeout(r, 350));                       // let the page draw the step first
    }
  }

  /* ---------- Visio / diagram files: built straight from the converter ---------- */
  const waitingImport = useRef(null);
  function importDiagramFiles(history, atts) {
    let ctx = null; try { ctx = context(); } catch { /* ignore */ }
    const said = history[history.length - 1]?.content || '';
    const files = atts.filter(a => a.kind === 'diagramfile' && a.pages?.length);
    const folder = folderNamedIn(said, ctx?.groups || []) || folderNumberIn(said, ctx?.groups || []);
    // on a diagram page without a named folder, the new diagram goes next to the open one
    const here = ctx?.view === 'diagram' ? { id: ctx.diagram?.groupId ?? null, name: null } : null;
    if (folder || (here && here.id != null)) { offerImport(history, files, folder || here, ctx); return; }
    // which folder? (folders whose names share the most words with the diagram's title first)
    const title = files[0].pages[0].title || '';
    const tw = new Set(String(title).toLocaleLowerCase('az').split(/\s+/).filter(w => w.length > 3));
    const ranked = [...(ctx?.groups || [])]
      .map(g => ({ g, s: String(g.name).toLocaleLowerCase('az').split(/\s+/).filter(w => tw.has(w)).length }))
      .sort((a, b) => b.s - a.s).slice(0, 6).map(x => x.g.path || x.g.name);
    waitingImport.current = files;
    const total = files.reduce((n, f) => n + f.pages.reduce((m, p) => m + p.stats.nodes, 0), 0);
    setMessages([...history, {
      id: uid('a'), role: 'assistant', at: Date.now(),
      content: `Fayl birbaşa çevrildi: ${total} addım. Diaqramı hansı qovluqda qurum?`,
      ask: { text: 'Hansı qovluqda qurulsun?', options: ranked }
    }]);
  }
  function offerImport(history, files, folder, ctx) {
    const actions = files.flatMap(f => f.pages.map(p => ({
      type: 'create_diagram', title: p.title, subtitle: p.subtitle || '',
      groupId: folder.id != null ? Number(folder.id) : null, ...(folder.name ? { groupName: folder.name } : {}),
      diagram: p.diagram
    })));
    const parts = files.flatMap(f => f.pages.map(p => `• ${p.title}: ${p.stats.nodes} addım, ${p.stats.edges} ox, ${p.stats.lanes} panel${p.merged > 1 ? ` (${p.merged} Visio səhifəsi birləşdirildi)` : ''}`));
    // "Canlı": the converted diagram is drawn step by step before the confirm window (1.9.8)
    if (liveRef.current && actions[0]?.diagram?.nodes?.length) {
      liveBus.emit('turn', { folder: folder?.id != null ? { id: folder.id, name: folder.name || '' } : null });
      liveBus.emit('ready', { diagram: actions[0].diagram, title: actions[0].title, groupId: actions[0].groupId });
      liveBus.emit('end');
    }
    const id = uid('a');
    setMessages([...history, {
      id, role: 'assistant', at: Date.now(),
      content: `Fayl Visio çeviricisi ilə dəqiq çevrildi (mətnlər və nömrələr fayldakı kimi${folder.name ? `, qovluq: ${folder.name}` : ''}):\n${parts.join('\n')}`,
      actions, actionsState: 'pending'
    }]);
    offerActions(actions, ctx, id);
  }

  function stop() {
    abortRef.current?.abort();
  }

  function regenerate() {
    if (busy) return;
    let idx = -1;
    messages.forEach((m, i) => { if (m.role === 'user') idx = i; });
    if (idx < 0) return;
    runTurn(messages.slice(0, idx + 1));
  }

  function editMessage(id) {
    if (busy) return;
    const idx = messages.findIndex(m => m.id === id);
    if (idx < 0) return;
    const m = messages[idx];
    setInput(m.content || '');
    setDraft((m.attachments || []).filter(a => !a.stale));
    setMessages(messages.slice(0, idx));
    if ((m.attachments || []).some(a => a.stale)) setToast('Köhnə söhbətin faylları yenidən əlavə edilməlidir');
    setTimeout(() => inputRef.current?.focus(), 30);
  }

  function newChat() {
    liveBus.emit('close');
    if (busy) stop();
    setChatId(uid('chat'));
    setMessages([]);
    setInput('');
    setDraft([]);
    setPending(null);
    setPanel(null);
    setTimeout(() => inputRef.current?.focus(), 30);
  }

  function openChat(c) {
    if (busy) return;
    skipSaveRef.current = true;
    setChatId(c.id);
    setMessages(c.messages || []);
    setPending(null);
    setPanel(null);
    // always take the server copy — it may have been continued on another PC
    aiApi.getChat(c.id).then(full => {
      if (full?.messages) { skipSaveRef.current = true; setMessages(full.messages); }
    }).catch(() => { if (!c.messages) setToast('Söhbət yüklənmədi'); });
  }

  function deleteChat(id) {
    setChats(prev => {
      const next = prev.filter(c => c.id !== id);
      saveChats(next);
      return next;
    });
    aiApi.deleteChat(id).catch(() => {});   // hidden on the server, the file is kept
    if (id === chatId) newChat();
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); setToast('Kopyalandı'); }
    catch { setToast('Kopyalanmadı'); }
  }

  /* ---------- actions ---------- */
  async function confirmActions(actions, forced = null) {
    liveBus.emit('close');
    const msgId = forced ? forced.msgId : pending?.msgId;
    // proposed on another screen? run them only there, never on this one
    let here = null;
    try { here = context(); } catch { /* ignore */ }
    const from = forced ? forced.ctx : pending?.ctx;
    // Word documents are built in the browser from the template, they do not touch the screen
    // Word documents and file actions (Normativ Sənədlər, Şablonlar, Vəzifə Təlimatları) do not touch the screen
    const onlyWord = actions.length > 0 && actions.every(a => a.type === 'create_word_doc' || FILE_ACTIONS.has(a.type));
    if (!onlyWord && from?.view && here && (from.view !== here.view
      || (from.view === 'diagram' && String(from.diagram?.id) !== String(here.diagram?.id))
      || (from.view === 'hesabat' && from.kind !== here.kind))) {
      setPending(null);
      setMessages(m => [...m, {
        id: uid('s'), role: 'system', error: true, at: Date.now(),
        content: `Bu əməliyyatlar "${viewLabel(from)}" səhifəsi üçündür. Həmin səhifəyə qayıdın və "Bax və təsdiq et" ilə yenidən açın.`
      }]);
      return;
    }
    setPending(null);
    setBusy(true);
    let lookBack = null;
    try {
      const madeFiles = [];
      const wordActs = actions.filter(a => a.type === 'create_word_doc');
      const fileActs = actions.filter(a => FILE_ACTIONS.has(a.type));
      const restActs = actions.filter(a => a.type !== 'create_word_doc' && !FILE_ACTIONS.has(a.type));
      // "Canlı": the cursor first goes to what a person would click, clicks it, then the action runs
      if (liveRef.current && restActs.length) {
        try { await livePoint(restActs.flatMap(a => pointSteps(a, here))); } catch { /* the action still runs */ }
      }
      let results = restActs.length ? await runActions(restActs) : [];
      results = Array.isArray(results) ? results : [results];
      if (fileActs.length) {
        // the chat's attached files, newest first (file_add takes one of them)
        const atts = [...(msgsRef.current || messages)].reverse().flatMap(x => (x.role === 'user' ? x.attachments || [] : []));
        results = [...results, ...(await runFileActions(fileActs, { features: F, attachments: atts }))];
      }
      if (wordActs.length) {
        const { runWordActions } = await import('./aiWord.js');
        results = [...results, ...(await runWordActions(wordActs, {
          onStatus: t => setToast(t),
          // keep each made document on the server: the chat shows it as a card that downloads again on any PC
          onFile: async r => {
            setToast('Fayl serverdə saxlanılır…');
            try {
              const saved = await aiApi.saveOutput(r.blob, r.fileName, chatId);
              madeFiles.push({ hash: saved.hash, name: saved.name || r.fileName, size: saved.size || r.blob.size, flows: r.flows || 0 });
            } catch {
              madeFiles.push({ hash: null, name: r.fileName, size: r.blob.size, flows: r.flows || 0, notSaved: true });
            }
          }
        }))];
      }
      // a line may carry the diagram it made: { text, open: { id, title } } -> an "open" button
      const raw = (Array.isArray(results) ? results : [results]).filter(Boolean);
      const opens = raw.filter(r => r && typeof r === 'object' && r.open?.id != null).map(r => r.open);
      const lines = raw.map(r => (r && typeof r === 'object' ? r.text : r)).filter(Boolean);
      if (msgId) patch(msgId, { actionsState: 'done', actionsRan: actions.length });
      // remember which files built which diagram, so sending one again is noticed
      const built = actions.filter(a => DIAGRAM_ACTIONS.has(a.type));
      if (built.length) {
        const idx = messages.findIndex(x => x.id === msgId);
        const src = messages.slice(0, idx < 0 ? messages.length : idx).reverse()
          .find(x => x.role === 'user' && !x.auto && x.attachments?.length);
        let title = built[0].title;
        if (!title) { try { title = context()?.diagram?.title; } catch { /* ignore */ } }
        (src?.attachments || []).forEach(a => recordSourceUse(a, title || 'diaqram'));
      }
      const sysMsg = { id: uid('s'), role: 'system', content: lines.length ? lines.join('\n') : 'Əməliyyat tamamlandı.', at: Date.now(), ...(madeFiles.length ? { files: madeFiles } : {}), ...(opens.length ? { opens } : {}) };
      setMessages(m => [...m, sysMsg]);
      // edits on the open diagram: look at what they really drew (once; not after a look-back's own fixes)
      const src = (msgsRef.current || []).find(x => x.id === msgId);
      if (snapshot && autoCheck && here?.view === 'diagram' && !src?.resultCheck && !src?.quick && restActs.some(a => LOOK_ACTIONS.has(a.type))) {
        lookBack = { sysMsg, msgId, ran: actions.length };
      }
    } catch (e) {
      setMessages(m => [...m, { id: uid('s'), role: 'system', error: true, content: 'Xəta: ' + (e.message || e), at: Date.now() }]);
    } finally {
      setBusy(false);
    }
    if (lookBack) {
      // let the page draw the change first, then picture it
      await new Promise(r => setTimeout(r, 250));
      let shot = null;
      try { shot = await snapshot(); } catch { /* no picture: skip the look-back */ }
      if (shot) {
        const base = (msgsRef.current || []).filter(x => x.id !== lookBack.sysMsg.id)
          .map(x => (x.id === lookBack.msgId ? { ...x, actionsState: 'done', actionsRan: lookBack.ran } : x));
        const checkMsg = { id: uid('u'), role: 'user', auto: true, content: RESULT_PROMPT, attachments: [{ ...shot, source: 'preview' }], at: Date.now() };
        await runTurn([...base, lookBack.sysMsg, checkMsg], { resultCheck: true });
      }
    }
  }

  function cancelActions() {
    liveBus.emit('close');
    const msgId = pending?.msgId;
    setPending(null);
    if (msgId) patch(msgId, { actionsState: 'cancelled' });
  }

  function reviewActions(m) {
    let ctx = null;
    try { ctx = context(); } catch { /* ignore */ }
    setPending({ actions: m.actions, ctx, msgId: m.id });
  }

  /* ---------- resize ---------- */
  function startResize(e) {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const move = ev => {
      const w = Math.max(380, Math.min(window.innerWidth - 80, startW + (startX - ev.clientX)));
      setWidth(w);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('aip-resizing');
      setWidth(w => { lsSet(LS.width, String(Math.round(w))); return w; });
    };
    document.body.classList.add('aip-resizing');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // "Hey Gemini" card: lives outside the panel, so it works with the panel closed (voice/VoiceMode.jsx)
  const popupEl = voice === 'popup' ? (
    <VoiceMode
      key="voice-pop"
      popup
      messages={messages} busy={busy} pending={pending}
      onSend={text => send(text, { voice: true })}
      onConfirm={() => { if (pending) confirmActions(pending.actions); }}
      onCancel={cancelActions}
      onClose={() => { wakeRest.current = null; setVoice(false); }}
      firstText={wakeRest.current}
      speakOn={works('speak')}
    />
  ) : null;

  if (!open) return <>{popupEl}</>;

  const empty = messages.length === 0;
  const lastAssistantIdx = (() => { let k = -1; messages.forEach((m, i) => { if (m.role === 'assistant') k = i; }); return k; })();
  const lastUserIdx = (() => { let k = -1; messages.forEach((m, i) => { if (m.role === 'user') k = i; }); return k; })();
  const panelWidth = width;
  const panelStyle = mode === 'dock' ? { width: panelWidth }
    : mode === 'max' ? undefined
      : { left: geom.x, top: geom.y, width: geom.w, height: geom.h };
  const elapsed = busy && startedAt ? Math.max(0, Math.round((Date.now() - startedAt) / 1000)) : 0;
  void tick;
  const notConfigured = catalog && !catalog.enabled;

  return (
    <>
      {popupEl}
      <aside
        className={`aip ${expanded ? 'expanded' : ''} aip-${mode}`}
        style={panelStyle}
        onPaste={onPaste}
        onDragEnter={onDragEnter}
        onDragOver={e => { if (dragOver) e.preventDefault(); }}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onKeyDown={e => {
          if (e.key === 'Escape') {
            if (modelMenu) setModelMenu(false);
            else if (preview) setPreview(null);
            else if (panel) setPanel(null);
            else if (busy) stop();
            else onClose();
          }
        }}
      >
        {mode === 'dock' && <div className="aip-resize" onPointerDown={startResize} title="Eni dəyiş" />}

        {/* ---------- header ---------- */}
        {/* design C (1.8.33): the tabs are an icon rail on the left; the open tab fills the panel */}
        <nav className="aip-rail" aria-label="Gemini bölmələri">
          <span className="aip-mark"><GeminiMark size={17} /></span>
          <button className="aip-rail-btn" title="Yeni söhbət" aria-label="Yeni söhbət" onClick={() => { newChat(); setPanel(null); }}>
            <SquarePen size={17} />
          </button>
          <i className="aip-rail-sep" aria-hidden="true" />
          {[[null, 'Söhbət', MessageSquare], ['history', 'Tarixçə', History], ['learn', 'Öyrəndikləri', GraduationCap], ['usage', 'Model və istifadə', Gauge]].filter(([k]) => !k || shown(k)).map(([k, label, Icon]) => (
            <button key={label} className={`aip-rail-btn ${panel === k ? 'on' : ''}`} title={label} aria-label={label}
              onClick={() => { setPanel(k); if (k === 'usage') refreshLimits(); }}>
              <Icon size={17} />
            </button>
          ))}
          {/* window: side panel <-> separate window <-> full screen */}
          <div className="aip-rail-bottom">
            {mode === 'dock' ? (
              <button className="aip-rail-btn" title="Ayrı pəncərə: sürüşdürün, ölçüsünü dəyişin" aria-label="Ayrı pəncərə" onClick={toggleWindow}>
                <AppWindow size={17} />
              </button>
            ) : (
              <>
                <button className="aip-rail-btn" title={mode === 'max' ? 'Pəncərə ölçüsünə qaytar' : 'Tam ekran'} aria-label="Ölçü"
                  onClick={() => setMode(m => (m === 'max' ? 'float' : 'max'))}>
                  {mode === 'max' ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
                </button>
                <button className="aip-rail-btn" title="Sağ tərəfə bərkit" aria-label="Sağ tərəfə bərkit" onClick={() => setMode('dock')}>
                  <PanelRight size={17} />
                </button>
              </>
            )}
          </div>
        </nav>
        <div className="aip-main">
          {/* "Səs": the voice chat covers the chat column (voice/VoiceMode.jsx) */}
          {voice === 'panel' && (
            <VoiceMode
              messages={messages} busy={busy} pending={pending}
              onSend={text => send(text, { voice: true })}
              onConfirm={() => { if (pending) confirmActions(pending.actions); }}
              onCancel={cancelActions}
              onClose={() => setVoice(false)}
              wakeOn={wakeOn}
              onWakeToggle={shown('wake') ? setWakeEnabled : undefined}
              speakOn={works('speak')}
              showMute={shown('speak')}
            />
          )}

        <header
          className="aip-head"
          onPointerDown={startWindowMove}
          onDoubleClick={e => { if (mode !== 'dock' && !e.target.closest('button')) setMode(m => (m === 'max' ? 'float' : 'max')); }}
          title={mode === 'float' ? 'Tutub sürüşdürün; ekranın soluna və ya yuxarısına çəksəniz tam ekran olur, sağına çəksəniz yana bərkiyir' : undefined}
        >
          <div className="aip-brand">
            <div className="aip-brand-text">
              <strong>{panel === 'history' ? 'Tarixçə' : panel === 'learn' ? 'Öyrəndikləri' : panel === 'usage' ? 'Model və istifadə' : 'Gemini'}</strong>
              {!panel && ctxLabel && <span title={ctxLabel}>{ctxLabel}</span>}
              {panel === 'history' && <span>{chats.length} söhbət</span>}
            </div>
          </div>
          <div className="aip-head-tools">
            <button className="aip-ib" title="Bağla (Esc)" onClick={onClose}><X size={17} /></button>
          </div>
        </header>

        {/* ---------- drawers ---------- */}
        {panel === 'history' && (
          <div className="aip-drawer tab">
            <div className="aip-hist-top">
              <label className="aip-hist-search">
                <Search size={14} />
                <input value={chatQuery} onChange={e => setChatQuery(e.target.value)} placeholder="Söhbət axtar" />
              </label>
              <button className="aip-hist-new" onClick={() => { newChat(); setPanel(null); }}><Plus size={14} /> Yeni</button>
            </div>
            {!serverOk && (
              <div className="aip-warn"><AlertCircle size={14} /><span>Serverə qoşulmaq olmadı — yalnız bu kompüterdəki söhbətlər göstərilir.</span></div>
            )}
            {chats.length === 0 && <div className="aip-drawer-empty">Hələ söhbət yoxdur.</div>}
            {groupChatsByDay(chats.filter(c => !chatQuery.trim()
              || String(c.title || 'Söhbət').toLocaleLowerCase('az').includes(chatQuery.trim().toLocaleLowerCase('az')))).map(g => (
              <div key={g.label} className="aip-hist-group">
                <div className="aip-hist-day">{g.label}</div>
                {g.items.map(c => (
                  <div key={c.id} className={`aip-hist-card ${c.id === chatId ? 'on' : ''}`} onClick={() => { openChat(c); setPanel(null); }}>
                    <div className="aip-chatrow-main">
                      <div className="aip-chatrow-title">{c.title || 'Söhbət'}</div>
                      <div className="aip-chatrow-sub">
                        {[c.view, c.updatedBy || c.createdBy, timeAgo(c.updatedAt),
                          (c.tokensIn || c.tokensOut) ? `${((c.tokensIn || 0) + (c.tokensOut || 0)).toLocaleString()} token` : null
                        ].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <button className="aip-ib sm" title="Sil" onClick={e => { e.stopPropagation(); deleteChat(c.id); }}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {panel === 'learn' && <LearnPanel onToast={setToast} />}

        {panel === 'usage' && (
          <UsagePanel limits={limits} catalog={catalog} model={model} onRefresh={() => { refreshLimits(); refreshCatalog(true); }}
            autoCheck={autoCheck} setAutoCheck={setAutoCheck} />
        )}

        {/* ---------- messages ---------- */}
        <div className={`aip-chatpane ${panel ? 'hidden' : ''}`}>
        <div
          className="aip-scroll"
          ref={scrollRef}
          onScroll={e => {
            const el = e.currentTarget;
            stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
        >
          {empty ? (
            <Welcome
              suggestions={suggestions}
              onPick={s => send(s)}
              canSnapshot={!!snapshot && shown('snapshot')}
              onAttach={shown('attach') ? () => fileRef.current?.click() : null}
              onPrefill={t => { setInput(t); setTimeout(() => { const el = inputRef.current; if (el) { el.focus(); el.setSelectionRange(0, 1); } }, 0); }}
              onSnapshot={addSnapshot}
              notConfigured={notConfigured}
            />
          ) : (
            <div className="aip-thread">
              {/* each message has a data-cm tag: a pinned comment can sit on it (comments/anchors.js) */}
              {messages.map((m, i) => <div key={m.id} className="aip-cm" data-cm={`ai:${m.id}`}>{((m, i) => {
                if (m.role === 'user') {
                  return (
                    <UserMessage key={m.id} m={m} onToast={setToast} canEdit={!busy && i === lastUserIdx}
                      onEdit={() => editMessage(m.id)} onPreview={setPreview} onCopy={() => copyText(m.content)} />
                  );
                }
                if (m.role === 'system') {
                  return (
                    <div key={m.id} className={`aip-sys ${m.error ? 'err' : ''}`}>
                      <span className="aip-sys-icon">{m.error ? <AlertCircle size={13} /> : <Check size={13} />}</span>
                      <div className="aip-sys-text">
                        {m.content}
                        {m.files?.length > 0 && (
                          <div className="aip-files">
                            {m.files.map((f, k) => <MadeFile key={f.hash || k} f={f} onToast={setToast} />)}
                          </div>
                        )}
                        {m.opens?.length > 0 && (
                          <div className="aip-opens">
                            {m.opens.map(o => (
                              <button key={o.id} className="aip-open-btn" onClick={() => openDiagramPage(o.id)} title={o.title || ''}>
                                <ExternalLink size={13} /><span>Diaqramı aç{m.opens.length > 1 && o.title ? `: ${o.title}` : ''}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }
                return (
                  <AssistantMessage
                    key={m.id}
                    m={m}
                    isLast={i === lastAssistantIdx}
                    busy={busy}
                    elapsed={elapsed}
                    hadAttachments={!!messages[i - 1]?.attachments?.some(a => a.source !== 'preview')}
                    lookingBack={!!messages[i - 1]?.auto && messages[i - 1]?.attachments?.some(a => a.source === 'preview')}
                    onCopy={() => copyText(m.content)}
                    onRegenerate={regenerate}
                    onAnswer={send}
                    onReview={() => reviewActions(m)}
                    onDupe={(choice, target) => resolveDupe(m, choice, target)}
                    context={pending?.ctx}
                  />
                );
              })(m, i)}</div>)}
            </div>
          )}
        </div>

        {/* ---------- composer ---------- */}
        <footer className="aip-composer">
          {draft.length > 0 && (
            <div className="aip-drafts">
              {draft.map(a => (
                <AttachmentChip key={a.id} a={a} onRemove={() => setDraft(d => d.filter(x => x.id !== a.id))}
                  onPreview={() => a.kind !== 'loading' && setPreview(a)} />
              ))}
            </div>
          )}
          <div className={`aip-box ${busy ? 'busy' : ''}`}>
            <textarea
              ref={inputRef}
              rows={1}
              placeholder={draft.length ? 'Fayl haqqında nə soruşmaq istəyirsiniz?' : 'Sual verin, tapşırıq yazın və ya fayl əlavə edin…'}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  if (!busy) send();
                }
              }}
            />
            <div className="aip-box-bar">
              <div className="aip-box-left">
                {shown('attach') && (
                  <button className="aip-tool" title="Fayl əlavə et (PDF, şəkil, Word, Excel…)" onClick={() => fileRef.current?.click()}>
                    <Paperclip size={16} />
                  </button>
                )}
                {snapshot && shown('snapshot') && (
                  <button className="aip-tool" title="Açıq diaqramın şəklini əlavə et — AI onu görsün" onClick={addSnapshot}>
                    <Camera size={16} />
                  </button>
                )}
                {shown('live') && (
                <button className={`aip-tool toggle ${live ? 'on' : ''}`} onClick={() => setLive(v => !v)}
                  title="Canlı: Gemini diaqramı qurarkən onun kursorunu ekranda görün, addım-addım">
                  <Eye size={15} /><span>Canlı</span>
                </button>
                )}
                {shown('deep') && (
                <button className={`aip-tool toggle ${deep ? 'on' : ''}`} onClick={() => setDeep(v => !v)}
                  title="Dərin düşünmə: mürəkkəb sənədlər və böyük diaqramlar üçün daha diqqətli, bir az yavaş">
                  <Brain size={15} /><span>Dərin</span>
                </button>
                )}
                {shown('model') && <div className="aip-model-wrap">
                  <button className={`aip-tool model ${modelMenu ? 'on' : ''}`} onClick={() => setModelMenu(v => !v)}
                    title="Modeli dəyiş">
                    <Cpu size={14} />
                    <span className="aip-model-name">{modelInfo ? (modelInfo.label || shortModel(model)) : (catalogErr ? 'Model ?' : '…')}</span>
                    <ChevronDown size={13} />
                  </button>
                  {modelMenu && (
                    <ModelMenu
                      catalog={catalog}
                      error={catalogErr}
                      value={model}
                      onPick={v => { setModel(v); setModelMenu(false); }}
                      onRefresh={() => refreshCatalog(true)}
                      onClose={() => setModelMenu(false)}
                    />
                  )}
                </div>}
              </div>
              {/* 2.2.20 (design A): one round button. Empty box: the audio button (starts / ends the voice chat);
                  as soon as there is text or a file: send. The mic beside the model is gone. */}
              {busy && !pending ? (
                <button className="aip-send stop" onClick={stop} title="Dayandır (Esc)"><Square size={13} fill="currentColor" /></button>
              ) : shown('voice') && !input.trim() && !draft.length ? (
                <button className={`aip-send audio ${voice ? 'on' : ''}`} data-sound="off" onClick={() => setVoice(v => (v ? false : 'panel'))} aria-pressed={!!voice}
                  title={voice ? 'Səsli söhbəti bitir' : 'Səsli söhbət: danışın, Gemini səslə cavab versin'}>
                  <AudioLines size={17} />
                </button>
              ) : (
                <button className="aip-send" data-sound="off" onClick={() => send()} title="Göndər (Enter)"
                  disabled={busy || (!input.trim() && !draft.length) || draft.some(a => a.kind === 'loading')}>
                  <ArrowUp size={17} />
                </button>
              )}
            </div>
          </div>
          <input ref={fileRef} type="file" multiple accept={ACCEPT} hidden
            onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
        </footer>
        </div>
        </div>

        {dragOver && (
          <div className="aip-dropzone">
            <div className="aip-dropzone-inner">
              <ImagePlus size={28} />
              <strong>Faylı buraya buraxın</strong>
              <span>PDF, şəkil, ekran görüntüsü, Word, Excel, CSV, mətn</span>
            </div>
          </div>
        )}

        {toast && <div className="aip-toast">{toast}</div>}
      </aside>
      {snap && <div className={`aip-snap ${snap}`} aria-hidden="true" />}
      {/* resize grips: a frame of their own on top of the window, so the rounded
          corners of the window do not cut off the corner grips */}
      {mode === 'float' && (
        <div className="aip-win-frame" style={{ left: geom.x, top: geom.y, width: geom.w, height: geom.h }} aria-hidden="true">
          {['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map(ed => (
            <div key={ed} className={`aip-win-edge ${ed}`} onPointerDown={ev => startWindowResize(ev, ed)} />
          ))}
        </div>
      )}

      {preview && <Preview a={preview} onClose={() => setPreview(null)} />}

      {pending && (
        <AiActionPopup
          actions={pending.actions}
          context={pending.ctx}
          onCancel={cancelActions}
          onConfirm={confirmActions}
        />
      )}
    </>
  );
}

/* ================================================================== */
/* pieces                                                              */
/* ================================================================== */

function Welcome({ suggestions, onPick, onPrefill, canSnapshot, onAttach, onSnapshot, notConfigured }) {
  // design B: big quick-work cards; the page's own suggestions stay below them
  const tiles = [
    ...(onAttach ? [
      { icon: FileText, title: 'PDF-dən qur', sub: 'hər səhifə yoxlanılır', run: onAttach },
      { icon: FileInput, title: 'Visio faylı', sub: 'dəqiq çevrilir', run: onAttach }
    ] : []),
    ...(canSnapshot
      ? [
        { icon: Eye, title: 'Diaqramı göstər', sub: 'AI açıq diaqramı görsün', run: onSnapshot },
        { icon: Route, title: 'Oxları düzəlt', sub: 'açıq diaqramda', run: () => onPick('Oxları səliqəyə sal') }
      ]
      : [
        { icon: Combine, title: 'Birləşdir', sub: 'iki diaqram bir', run: () => onPrefill('… və … diaqramlarını birləşdir') },
        { icon: FolderInput, title: 'Köçür / ad dəyiş', sub: 'başqa qovluğa', run: () => onPrefill('… diaqramını … qrupa köçür') }
      ])
  ];
  return (
    <div className="aip-welcome b">
      <div className="aip-welcome-mark"><GeminiMark size={24} /></div>
      <h2>Nə üzərində işləyək?</h2>
      <p>Yazın, fayl göndərin, mən edim</p>
      {notConfigured && (
        <div className="aip-warn">
          <AlertCircle size={14} />
          <span>AI açarı təyin edilməyib. Serverdə <code>GEMINI_API_KEY</code> əlavə edin.</span>
        </div>
      )}
      <div className="aip-tiles">
        {tiles.map(t => (
          <button key={t.title} className="aip-tile" onClick={t.run}>
            <t.icon size={18} />
            <strong>{t.title}</strong>
            <em>{t.sub}</em>
          </button>
        ))}
      </div>
      {suggestions.length > 0 && (
        <div className="aip-sugg">
          <div className="aip-sugg-h">Təkliflər</div>
          {suggestions.map((s, i) => (
            <button key={i} className="aip-sugg-item" onClick={() => onPick(s)}>
              <Zap size={13} /><span>{s}</span><ChevronRight size={14} className="aip-sugg-go" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function AttachmentChip({ a, onRemove, onPreview, compact, onToast }) {
  if (a.kind === 'loading') {
    return (
      <div className="aip-chip loading">
        <span className="aip-chip-thumb"><Loader2 size={15} className="aip-spin" /></span>
        <span className="aip-chip-meta"><b>{a.name}</b><i>{a.progress}</i></span>
      </div>
    );
  }
  const Icon = a.kind === 'pdf' ? FileText : a.kind === 'text' && /xls|csv/.test(a.ext || a.name) ? FileSpreadsheet : FileText;
  const sub = a.kind === 'pdf'
    ? `PDF · ${a.pageCount || a.pages?.length || '?'} səh.`
    : a.kind === 'image'
      ? (a.source === 'diagram' ? 'Diaqram şəkli' : a.source === 'paste' ? 'Ekran görüntüsü' : 'Şəkil')
      : a.kind === 'diagramfile'
        ? `${a.format === 'json' ? 'JSON' : 'Visio'} · ${(a.pages || []).reduce((s, p) => s + (p.stats?.nodes || 0), 0) || '?'} addım`
        : (a.ext || 'fayl').toUpperCase();
  return (
    <div className={`aip-chip ${compact ? 'compact' : ''} ${a.stale ? 'stale' : ''}`} onClick={onPreview} title={a.previewError || a.name}>
      <span className="aip-chip-thumb">
        {a.thumb ? <img src={a.thumb} alt="" /> : <Icon size={16} />}
      </span>
      <span className="aip-chip-meta">
        <b>{a.name}</b>
        <i>{sub}{a.size ? ` · ${formatBytes(a.size)}` : ''}</i>
        {a.usedBefore?.length > 0 && !compact && (
          <i className="aip-chip-used" title={a.usedBefore.map(u => u.title).join(', ')}>
            Əvvəl istifadə olunub: {a.usedBefore[0].title}
          </i>
        )}
      </span>
      {a.stored && !onRemove && (
        <button className="aip-chip-dl" onClick={e => { e.stopPropagation(); downloadStored(a, onToast); }} title="Faylı yüklə">
          <ArrowDownToLine size={13} />
        </button>
      )}
      {onRemove && (
        <button className="aip-chip-x" onClick={e => { e.stopPropagation(); onRemove(); }} title="Götür"><X size={12} /></button>
      )}
    </div>
  );
}

function UserMessage({ m, canEdit, onEdit, onPreview, onCopy, onToast }) {
  if (m.auto) {
    const shot = m.attachments?.[0];
    return (
      <div className="aip-autocheck">
        {shot?.thumb && (
          <button className="aip-autocheck-thumb" onClick={() => onPreview(shot)} title="Böyüt">
            <img src={shot.thumb} alt="" />
          </button>
        )}
        <div className="aip-autocheck-text">
          <b><ScanEye size={13} /> Avtomatik yoxlama</b>
          <span>{shot?.source === 'preview' && String(m.content || '').startsWith('[Nəticə yoxlaması]')
            ? 'Dəyişiklikdən sonra diaqramın görünüşü AI-yə göstərildi: düzgün çəkildiyini yoxlayır.'
            : 'Qurulacaq diaqramın real görünüşü AI-yə göstərildi: orijinal sənədlə müqayisə edir.'}</span>
          {Array.isArray(m.missing) && (
            <span className={m.missing.length ? 'aip-autocheck-miss' : 'aip-autocheck-ok'}>
              {m.missing.length ? `${m.missing.length} sətir mətn diaqramda tapılmadı — AI-yə əlavə etməsi tapşırıldı` : 'Sənəddəki bütün mətn diaqramda var'}
            </span>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="aip-user">
      {m.attachments?.length > 0 && (
        <div className="aip-user-atts">
          {m.attachments.map(a => <AttachmentChip key={a.id} a={a} compact onPreview={() => onPreview(a)} onToast={onToast} />)}
        </div>
      )}
      {m.content && <div className="aip-user-bubble">{m.content}</div>}
      <div className="aip-msg-tools right">
        {m.content && <button className="aip-ib xs" title="Kopyala" onClick={onCopy}><Copy size={13} /></button>}
        {canEdit && <button className="aip-ib xs" title="Redaktə et və yenidən göndər" onClick={onEdit}><Pencil size={13} /></button>}
      </div>
    </div>
  );
}

/* Opens a diagram the way the address bar does (App listens to popstate and reads the URL). */
const APP_BASE = (import.meta.env.BASE_URL || '/').replace(/\/ui\/[^/]+\/?$/, '').replace(/\/+$/, '');
const APP_BASE_PATH = APP_BASE.replace(/^https?:\/\/[^/]+/, '');
function openDiagramPage(id) {
  try {
    window.history.pushState({}, '', `${APP_BASE}/is-axislari/${encodeURIComponent(id)}${window.location.search}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  } catch { window.location.href = `${APP_BASE}/is-axislari/${encodeURIComponent(id)}`; }
}

/* A file the admin attached: the original is kept on the server, so it downloads again later. */
async function downloadStored(a, onToast) {
  try {
    const blob = await aiApi.output(a.stored);
    const { downloadBlob } = await import('./aiWord.js');
    downloadBlob(blob, a.name);
  } catch (e) { onToast?.(e.message || 'Fayl yüklənmədi'); }
}

/* A Word file ALM-AI made: kept on the server, so it downloads again from any PC, any time. */
function MadeFile({ f, onToast }) {
  const [busy, setBusy] = useState(false);
  const size = f.size ? (f.size > 1048576 ? `${(f.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(f.size / 1024))} KB`) : '';
  async function download() {
    if (!f.hash || busy) return;
    setBusy(true);
    try {
      const blob = await aiApi.output(f.hash);
      const { downloadBlob } = await import('./aiWord.js');
      downloadBlob(blob, f.name);
    } catch (e) { onToast?.(e.message || 'Fayl yüklənmədi'); }
    finally { setBusy(false); }
  }
  return (
    <button className={`aip-file ${f.hash ? '' : 'off'}`} onClick={download} disabled={!f.hash || busy}
      title={f.hash ? 'Yenidən yüklə' : 'Bu fayl serverdə saxlanmadı'}>
      <span className="ic"><FileText size={18} /></span>
      <span className="txt">
        <b>{f.name}</b>
        <em>{[size, f.flows ? `${f.flows} iş axını` : null, f.hash ? 'serverdə saxlanılıb' : 'serverdə saxlanmadı'].filter(Boolean).join(' · ')}</em>
      </span>
      <span className="dl">{busy ? <Loader2 size={15} className="aip-spin" /> : <ArrowDownToLine size={15} />}</span>
    </button>
  );
}

/* Progress card while ALM-AI works (and a short summary after): steps with ticks, a bar, and every
   İş axını with its Home number and state. The model's own thinking stays one click away ("Ətraflı"). */
function AiProgress({ m, streaming, elapsed, thoughtOpen, setThoughtOpen }) {
  const pr = m.progress || {};
  const reads = m.reads || [];
  const items = pr.items || [];
  const total = pr.total || items.length;
  const done = items.filter(x => x.state === 'done').length;
  const wordJob = items.length > 0 || pr.frame;
  const label = x => `${x.no ? `${x.no} ` : ''}${x.title || ''}`.trim() || 'İş axını';
  const steps = [];
  const readWord = reads.some(r => r.kind) ? (reads.length ? 'Oxundu' : 'Oxunur') : (reads.length ? 'Diaqramlar oxundu' : 'Diaqramlar oxunur');
  steps.push({ key: 'read', title: reads.length ? `${readWord} (${reads.length})` : readWord, state: reads.length ? (pr.phase === 'read' && !pr.planDone && streaming ? 'active' : 'done') : (streaming ? 'active' : 'done'), show: reads.length > 0 || wordJob });
  // the document plan is a Word step only: reading a diagram or two for another job is not a document
  steps.push({ key: 'plan', title: 'Sənədin planı (başlıq, cədvəllər)', state: pr.planDone || !streaming ? 'done' : (reads.length ? 'active' : 'wait'), show: !!wordJob });
  if (wordJob || (streaming && pr.planDone)) {
    steps.push({ key: 'frame', title: '1-4-cü maddələr və cədvəllər (giriş, çıxış, qeydlər, monitorinq)', state: pr.frame === 'done' || (!streaming && pr.frame) ? 'done' : pr.frame ? 'active' : 'wait', show: true });
    steps.push({ key: 'flows', title: `5-ci maddə: iş axınlarının izahı${total ? ` (${done}/${total})` : ''}`, state: total && done >= total ? 'done' : items.length ? 'active' : 'wait', show: true });
    if (pr.abbr) steps.push({ key: 'abbr', title: 'Qısaltmaların yoxlanması (4.2)', state: pr.abbr === 'done' || !streaming ? 'done' : 'active', show: true });
  }
  const shown = steps.filter(x => x.show);
  // rough share of the work: reading 10 %, plan 30 %, then the written parts
  const parts = total + (pr.frame ? 1 : 0);
  const partsDone = done + (pr.frame === 'done' ? 1 : 0);
  const pct = !streaming ? 100 : Math.round(Math.min(98, (reads.length ? 10 : 3) + (pr.planDone ? 30 : 0) + (parts ? (partsDone / parts) * 58 : 0)));
  const head = !streaming ? 'Hazırdır'
    : shown.find(x => x.state === 'active')?.title || (m.content ? 'Cavab yazılır' : 'Düşünür');
  return (
    <div className={`aip-prog ${streaming ? 'live' : 'done'}`}>
      <div className="aip-prog-head">
        {streaming ? <Loader2 size={14} className="aip-spin" /> : <Check size={14} />}
        <span className="aip-prog-title">{head}</span>
        {streaming && <span className="aip-elapsed">{elapsed}s</span>}
      </div>
      <div className="aip-prog-bar"><i style={{ width: `${pct}%` }} /></div>
      {shown.length > 0 && (
        <ol className="aip-prog-steps">
          {shown.map(st => (
            <li key={st.key} className={st.state}>
              <span className="dot">{st.state === 'done' ? <Check size={11} /> : st.state === 'active' ? <Loader2 size={11} className="aip-spin" /> : null}</span>
              <span>{st.title}</span>
            </li>
          ))}
        </ol>
      )}
      {(items.length > 0 || reads.length > 0) && (
        <div className="aip-prog-chips">
          {(items.length ? items : reads.map(r => ({ ...r, no: r.no || m.meta?.numbers?.[r.id], state: 'read' }))).map(x => (
            <span key={x.id} className={`aip-chip ${x.state}${x.fallback ? ' warn' : ''}`} title={`${label(x)}${x.ready ? ' · əvvəlcədən hazır idi' : ''}${x.fallback ? ' · diaqramdan sadə mətnlə yazıldı' : ''}`}>
              {x.state === 'done' ? <Check size={11} /> : x.state === 'writing' ? <Loader2 size={11} className="aip-spin" /> : <BookOpen size={11} />}
              {x.no && <b>{x.no}</b>}
              <span className="t">{x.title}</span>
            </span>
          ))}
        </div>
      )}
      {m.thought && (
        <div className="aip-prog-more">
          <button className="aip-link" onClick={() => setThoughtOpen(v => !v)}>
            <Brain size={12} /> Ətraflı <ChevronDown size={12} style={{ transform: thoughtOpen ? 'rotate(180deg)' : 'none' }} />
          </button>
          {thoughtOpen && <div className="aip-thought-body"><AiMarkdown text={m.thought} /></div>}
        </div>
      )}
    </div>
  );
}

function AssistantMessage({ m, isLast, busy, elapsed, hadAttachments, lookingBack, onCopy, onRegenerate, onAnswer, onReview, onDupe, context }) {
  const [thoughtOpen, setThoughtOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [picked, setPicked] = useState([]);
  const streaming = !!m.streaming;
  const waiting = streaming && !m.content;

  const lastThought = useMemo(() => {
    const t = String(m.thought || '').trim();
    if (!t) return '';
    const head = t.split('\n').filter(l => /^\*\*.+\*\*$/.test(l.trim())).pop();
    return (head || t.split('\n').pop() || '').replace(/\*\*/g, '').slice(0, 120);
  }, [m.thought]);

  return (
    <div className={`aip-asst ${m.error ? 'has-error' : ''}`}>
      <div className="aip-asst-avatar"><GeminiMark size={14} /></div>
      <div className="aip-asst-body">
        {(m.progress || m.reads?.length) && (streaming || m.progress?.items?.length) ? (
          <AiProgress m={m} streaming={streaming} elapsed={elapsed} thoughtOpen={thoughtOpen} setThoughtOpen={setThoughtOpen} />
        ) : (m.thought || waiting) && (
          <div className={`aip-thought ${thoughtOpen ? 'open' : ''}`}>
            <button className="aip-thought-head" onClick={() => m.thought && setThoughtOpen(v => !v)}>
              {streaming ? <Loader2 size={13} className="aip-spin" /> : <Brain size={13} />}
              <span className="aip-thought-label">
                {waiting
                  ? (m.status || lastThought || (lookingBack ? 'Nəticə yoxlanılır…' : hadAttachments ? 'Sənəd oxunur…' : 'Düşünürəm…'))
                  : (streaming ? 'Yazır…' : 'Düşüncə prosesi')}
              </span>
              {streaming && <span className="aip-elapsed">{elapsed}s</span>}
              {m.thought && <ChevronDown size={13} className="aip-thought-caret" />}
            </button>
            {thoughtOpen && m.thought && <div className="aip-thought-body"><AiMarkdown text={m.thought} /></div>}
          </div>
        )}

        {m.content && (
          <div className={`aip-asst-content ${streaming ? 'streaming' : ''}`}>
            <AiMarkdown text={m.content} />
          </div>
        )}

        {m.stopped && <div className="aip-note">Dayandırıldı.</div>}

        {((m.reads?.length > 0 && !m.progress?.items?.length) || m.meta?.examples?.length > 0) && !streaming && (
          <div className="aip-refs">
            <BookOpen size={12} />
            <span>
              {m.reads?.length > 0 && !m.progress?.items?.length && <>Oxudu: {m.reads.map(r => `${r.no || m.meta?.numbers?.[r.id] || ''} ${r.title || ''}`.trim()).join(', ')}. </>}
              {m.meta?.examples?.length > 0 && <>Nümunə götürdü: {m.meta.examples.map(e => e.title).join(', ')}.</>}
            </span>
          </div>
        )}
        {m.lesson && (
          <div className="aip-lesson"><GraduationCap size={13} /><span>Yadda saxladı: {m.lesson}</span></div>
        )}

        {m.error && (
          <div className="aip-error">
            <AlertCircle size={14} />
            <div>
              <div className="aip-error-text">{m.error}</div>
              {isLast && !busy && (
                <div className="aip-error-links">
                  <button className="aip-link" onClick={onRegenerate}><RotateCcw size={12} /> Yenidən cəhd et</button>
                  <DiagButton />
                </div>
              )}
            </div>
          </div>
        )}

        {m.attachmentNotes && (
          <div className={`aip-notes ${notesOpen ? 'open' : ''}`}>
            <button className="aip-notes-head" onClick={() => setNotesOpen(v => !v)}>
              <ListTree size={13} /><span>Sənəddən oxunanlar</span>
              <ChevronDown size={13} className="aip-thought-caret" />
            </button>
            {notesOpen && <div className="aip-notes-body"><AiMarkdown text={m.attachmentNotes} /></div>}
          </div>
        )}

        {m.ask && (
          <div className="aip-ask">
            <div className="aip-ask-q">{m.ask.text}</div>
            {m.ask.options?.length > 0 && (
              <div className="aip-ask-opts">
                {m.ask.options.map((opt, k) => {
                  const on = picked.includes(opt);
                  return (
                    <button
                      key={k}
                      className={`aip-opt ${on ? 'on' : ''}`}
                      disabled={busy || !isLast}
                      onClick={() => {
                        if (m.ask.multi) setPicked(p => (on ? p.filter(x => x !== opt) : [...p, opt]));
                        else onAnswer(opt);
                      }}
                    >
                      {m.ask.multi && <span className="aip-opt-box">{on && <Check size={11} />}</span>}
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}
            {m.ask.multi && isLast && (
              <button className="aip-ask-send" disabled={busy || !picked.length} onClick={() => onAnswer(picked.join(', '))}>
                Seçilənləri göndər ({picked.length})
              </button>
            )}
            {isLast && <div className="aip-ask-hint">və ya öz cavabınızı aşağıda yazın</div>}
          </div>
        )}

        {m.dupes?.length > 0 && m.actionsState === 'dupe' && (
          <DupeCard m={m} busy={busy} onChoose={onDupe} />
        )}

        {m.actions?.length > 0 && m.actionsState !== 'dupe' && (
          <ActionsCard m={m} context={context} onReview={onReview} busy={busy} />
        )}

        {!streaming && !m.error && (m.content || m.ask) && (
          <div className="aip-msg-tools">
            <button className="aip-ib xs" title="Kopyala" onClick={onCopy}><Copy size={13} /></button>
            {isLast && !busy && !m.quick && <button className="aip-ib xs" title="Yenidən yarat" onClick={onRegenerate}><RotateCcw size={13} /></button>}
            {m.quick && <span className="aip-meta" title="Bu əmri panel özü başa düşdü: Gemini çağırılmadı">sürətli əmr · AI işlədilmədi · 0 token</span>}
            {m.meta?.model && (
              <span className="aip-meta" title={(m.meta.attempts || []).map(a => `${a.provider}:${a.model} ${a.ok ? '✓' : '✗ ' + (a.error || '')}`).join('\n')}>
                {shortModel(`${m.meta.provider}:${m.meta.model}`)}
                {(m.meta.attempts || []).length > 1 ? ' · avtomatik seçildi' : ''}
                {m.meta.tokensIn ? ` · ${(m.meta.tokensIn + (m.meta.tokensOut || 0)).toLocaleString()} token` : ''}
                {m.meta.truncated ? ' · yarımçıq' : ''}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function DupeCard({ m, busy, onChoose }) {
  const t = m.dupes[0];
  const create = m.actions.find(a => a.type === 'create_diagram');
  return (
    <div className="aip-ask aip-dupe">
      <div className="aip-ask-q">
        <AlertCircle size={14} /> Bu diaqram artıq var
      </div>
      <div className="aip-dupe-list">
        {m.dupes.map(d => (
          <div key={d.id} className="aip-dupe-row">
            <b>{d.title}</b>
            <span>{d.archived ? 'Arxivdə' : (d.groupName ? `Qovluq: ${d.groupName}` : 'Siyahıda')} · #{d.id}</span>
          </div>
        ))}
      </div>
      <div className="aip-dupe-q">“{create?.title}” yaradılmazdan əvvəl seçin — nə edək?</div>
      <div className="aip-ask-opts">
        {!t.archived && <button className="aip-opt" disabled={busy} onClick={() => onChoose('replace', t)}>Köhnəsini arxivlə, yenisini qur</button>}
        {t.archived && <button className="aip-opt" disabled={busy} onClick={() => onChoose('restore', t)}>Arxivdən bərpa et</button>}
        <button className="aip-opt" disabled={busy} onClick={() => onChoose('rename', t)}>Yeni adla ayrıca qur</button>
        {!t.archived && <button className="aip-opt" disabled={busy} onClick={() => onChoose('open', t)}>Mövcudu aç</button>}
        <button className="aip-opt" disabled={busy} onClick={() => onChoose('cancel', t)}>Heç nə etmə</button>
      </div>
      <div className="aip-ask-hint">Köhnə diaqram heç vaxt silinmir — yalnız arxivə köçür.</div>
    </div>
  );
}

/* Card B: a document built page by page — a bar and one line per page (built, checked, waiting) */
function PageProgress({ prog }) {
  const pages = prog.pages || [];
  const done = pages.filter(p => p.state === 'done').length;
  const line = (p, i) => {
    const n = i + 1;
    if (p.state === 'done') return { cls: 'ok', icon: <Check size={13} />, text: `Səhifə ${n} qurulub, yoxlanılıb${p.steps ? ` · ${p.steps} addım` : ''}` };
    if (p.state === 'check') return { cls: 'on', icon: <Loader2 size={13} className="aip-spin" />, text: `Səhifə ${n} şəkli ilə yoxlanılır…` };
    if (p.state === 'build') return { cls: 'on', icon: <Loader2 size={13} className="aip-spin" />, text: `Səhifə ${n} qurulur…` };
    return { cls: 'wait', icon: <Circle size={13} />, text: `Səhifə ${n}` };
  };
  return (
    <div className="aip-pp">
      <div className="aip-pp-head">
        <strong>{prog.joining ? 'Səhifələr birləşdirilir…' : 'Sənəd səhifə-səhifə qurulur'}</strong>
        <span>{done}/{pages.length}</span>
      </div>
      <div className="aip-pp-bar"><i style={{ width: `${pages.length ? Math.round((done / pages.length) * 100) : 0}%` }} /></div>
      {pages.map((p, i) => { const l = line(p, i); return <div key={i} className={`aip-pp-row ${l.cls}`}>{l.icon}<span>{l.text}</span></div>; })}
    </div>
  );
}

function ActionsCard({ m, onReview, busy }) {
  if (m.actionsState === 'checking' && m.pageProg?.pages?.length) return <PageProgress prog={m.pageProg} />;
  const items = m.actions.slice(0, 4).map(a => {
    try { return describeAction(a, null).title; } catch { return a.type; }
  });
  const state = m.actionsState;
  return (
    <div className={`aip-acts ${state || ''}`}>
      <div className="aip-acts-head">
        <span className="aip-acts-icon">{state === 'done' ? <Check size={14} /> : state === 'checking' ? <Loader2 size={14} className="aip-spin" /> : <Zap size={14} />}</span>
        <span className="aip-acts-title">
          {state === 'done' ? `${m.actionsRan || m.actions.length} əməliyyat icra edildi`
            : state === 'cancelled' ? `${m.actions.length} əməliyyat ləğv edildi`
            : state === 'checking' ? (m.pageStatus || 'Nəticə yoxlanılır…')
            : state === 'checked' ? 'İlk variant — yoxlanılıb, düzəldilmiş versiya aşağıdadır'
            : `${m.actions.length} əməliyyat təsdiq gözləyir`}
        </span>
      </div>
      <ul className="aip-acts-list">
        {items.map((t, i) => <li key={i}>{t}</li>)}
        {m.actions.length > 4 && <li className="more">… və daha {m.actions.length - 4}</li>}
      </ul>
      {state !== 'done' && state !== 'checking' && state !== 'checked' && (
        <button className="aip-acts-btn" onClick={onReview} disabled={busy}>
          <Eye size={13} /> {state === 'cancelled' || state === 'checked' ? 'Bu variantı aç' : 'Bax və təsdiq et'}
        </button>
      )}
    </div>
  );
}

function ModelMenu({ catalog, error, value, onPick, onRefresh, onClose }) {
  const [q, setQ] = useState('');
  const ref = useRef(null);
  useEffect(() => {
    const h = e => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    setTimeout(() => document.addEventListener('mousedown', h), 0);
    return () => document.removeEventListener('mousedown', h);
  }, [onClose]);

  const groups = (catalog?.groups || []).map(g => ({
    ...g,
    models: g.models.filter(m => !q || `${m.label} ${m.id}`.toLowerCase().includes(q.toLowerCase()))
  })).filter(g => g.models.length);
  const total = (catalog?.groups || []).reduce((n, g) => n + g.models.length, 0);

  return (
    <div className="aip-menu" ref={ref}>
      <div className="aip-menu-head">
        <span>Model</span>
        <button className="aip-ib xs" title="Siyahını yenilə" onClick={onRefresh}><RefreshCw size={13} /></button>
      </div>
      {total > 8 && (
        <div className="aip-menu-search">
          <Search size={13} />
          <input autoFocus placeholder="Model axtar…" value={q} onChange={e => setQ(e.target.value)} />
        </div>
      )}
      <div className="aip-menu-list">
        {catalog?.enabled && !q && (
          <div className="aip-menu-group">
            <button className={`aip-menu-item ${value === 'auto' ? 'on' : ''}`} onClick={() => onPick('auto')}>
              <span className="aip-menu-item-main">
                <span className="aip-menu-item-name">Avtomatik</span>
                <span className="aip-menu-badges">
                  <i className="def">tövsiyə</i>
                  <i>cavab verməyən model ötürülür</i>
                </span>
              </span>
              {value === 'auto' && <Check size={14} />}
            </button>
          </div>
        )}
        {error && <div className="aip-menu-empty">{error}</div>}
        {!catalog && !error && <div className="aip-menu-empty"><Loader2 size={14} className="aip-spin" /> Yüklənir…</div>}
        {catalog && !catalog.enabled && <div className="aip-menu-empty">Heç bir AI açarı təyin edilməyib.</div>}
        {groups.map(g => (
          <div key={g.provider} className="aip-menu-group">
            <div className="aip-menu-group-label">{g.label}</div>
            {g.models.map(m => {
              const id = `${g.provider}:${m.id}`;
              const on = id === value;
              const isDefault = id === catalog.autoFirst;
              return (
                <button key={id} className={`aip-menu-item ${on ? 'on' : ''}`} onClick={() => onPick(id)}>
                  <span className="aip-menu-item-main">
                    <span className="aip-menu-item-name">{m.label || m.id}</span>
                    <span className="aip-menu-badges">
                      {isDefault && <i className="dim">avtomatikdə birinci</i>}
                      {m.vision && <i>görür</i>}
                      {m.pdf && <i>PDF</i>}
                      {m.thinking && <i>düşünür</i>}
                      {m.context ? <i className="dim">{m.context >= 1e6 ? `${Math.round(m.context / 1e6)}M` : `${Math.round(m.context / 1000)}K`}</i> : null}
                    </span>
                  </span>
                  {on && <Check size={14} />}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="aip-menu-foot">Avtomatik: bir model cavab verməsə, səssizcə növbətisi sınanır — Gemini, Groq, OpenRouter.</div>
    </div>
  );
}

function UsagePanel({ limits, catalog, model, onRefresh, autoCheck, setAutoCheck }) {
  // saved counters (data/ai/usage.json) — same on every PC, survive restarts
  const st = limits?.stored;
  const td = st?.today, tot = st?.total;
  const tk = b => ((b?.tokensIn || 0) + (b?.tokensOut || 0)).toLocaleString();
  const top = Object.entries(st?.byModel || {}).sort((a, b) => (b[1].requests || 0) - (a[1].requests || 0)).slice(0, 5);
  const users = Object.entries(st?.byUser || {}).sort((a, b) => (b[1].requests || 0) - (a[1].requests || 0)).slice(0, 5);
  return (
    <div className="aip-drawer tab">
      <div className="aip-drawer-head">
        <span>Bu kompüter və server</span>
        <button className="aip-link" onClick={onRefresh}><RefreshCw size={12} /> Yenilə</button>
      </div>
      {!limits ? (
        <div className="aip-drawer-empty"><Loader2 size={14} className="aip-spin" /> Yüklənir…</div>
      ) : !limits.enabled ? (
        <div className="aip-warn"><AlertCircle size={14} /><span>AI açarı yoxdur. Serverdə <code>GEMINI_API_KEY</code> əlavə edin.</span></div>
      ) : (
        <>
          <div className="aip-stats">
            <div><b>{td?.requests ?? 0}</b><span>bu gün sorğu</span></div>
            <div><b>{tk(td)}</b><span>bu gün token</span></div>
            <div><b>{tot?.requests ?? 0}</b><span>cəmi sorğu</span></div>
            <div><b>{tk(tot)}</b><span>cəmi token</span></div>
          </div>
          <label className="aip-check">
            <input type="checkbox" checked={autoCheck} onChange={e => setAutoCheck(e.target.checked)} />
            <span>
              <b>Avtomatik yoxlama</b>
              <em>Sənəddən diaqram qurulanda AI nəticənin şəklinə baxıb orijinalla müqayisə edir və səhvləri təsdiqdən əvvəl düzəldir.</em>
            </span>
          </label>
          <div className="aip-kvs">
            <div className="aip-kv"><span>Seçilmiş model</span><b>{shortModel(model) || '—'}</b></div>
            <div className="aip-kv"><span>Standart</span><b>{shortModel(catalog?.defaultModel) || '—'}</b></div>
            <div className="aip-kv"><span>Server</span><b>{catalog?.where === 'vercel' ? 'Vercel (əlavə ≤ 4MB)' : 'Öz server'}</b></div>
          </div>
          {top.length > 0 && (
            <div className="aip-bymodel">
              <div className="aip-bymodel-h">Modellər</div>
              {top.map(([k, v]) => <div key={k}><span>{shortModel(k)}</span><b>{v.requests} · {tk(v)} token</b></div>)}
            </div>
          )}
          {users.length > 0 && (
            <div className="aip-bymodel">
              <div className="aip-bymodel-h">İstifadəçilər</div>
              {users.map(([k, v]) => <div key={k}><span>{k}</span><b>{v.requests} · {tk(v)} token</b></div>)}
            </div>
          )}
          <div className="aip-provs">
            {limits.providers.map(p => (
              <span key={p.name} className={`aip-prov ${p.configured ? 'on' : ''}`}>
                {p.label}{p.configured ? '' : ' — açar yoxdur'}
              </span>
            ))}
          </div>
          <div className="aip-drawer-note">{limits.usageNote}</div>
        </>
      )}
    </div>
  );
}

function Preview({ a, onClose }) {
  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  let body;
  if (a.kind === 'image') {
    const src = a.data ? `data:${a.mime};base64,${a.data}` : a.thumb;
    body = src ? <img className="aip-pv-img" src={src} alt={a.name} /> : <div className="aip-pv-empty">Önizləmə yoxdur</div>;
  } else if (a.kind === 'pdf') {
    const pages = a.pages || [];
    body = (
      <div className="aip-pv-pages">
        {a.previewError && <div className="aip-warn"><AlertCircle size={14} /><span>{a.previewError}</span></div>}
        {pages.map(p => (
          <figure key={p.n} className="aip-pv-page">
            {p.image ? <img src={`data:image/jpeg;base64,${p.image}`} alt={`Səhifə ${p.n}`} />
              : p.thumb ? <img src={p.thumb} alt={`Səhifə ${p.n}`} />
              : <pre className="aip-pv-text">{p.text || '(mətn yoxdur)'}</pre>}
            <figcaption>Səhifə {p.n}</figcaption>
          </figure>
        ))}
        {!pages.length && !a.previewError && <div className="aip-pv-empty">Önizləmə yoxdur</div>}
      </div>
    );
  } else {
    body = <pre className="aip-pv-text">{a.text || '(məzmun saxlanılmayıb)'}</pre>;
  }
  return (
    <div className="aip-pv" onClick={onClose}>
      <div className="aip-pv-card" onClick={e => e.stopPropagation()}>
        <div className="aip-pv-head">
          <b>{a.name}</b>
          <span>{a.kind === 'pdf' ? `${a.pageCount || a.pages?.length || '?'} səhifə` : formatBytes(a.size)}</span>
          <button className="aip-ib" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="aip-pv-body">{body}</div>
      </div>
    </div>
  );
}


/* What ALM-AI learned on its own (data/ai/knowledge.json) + rules the admins
   taught it (lessons.json) + its log. */
function LearnPanel({ onToast }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const load = () => aiApi.learn().then(setData).catch(() => setData({ error: true }));
  useEffect(() => { load(); }, []);
  async function learnNow() {
    setBusy(true);
    try { await aiApi.learnNow(); await load(); onToast('Yenidən öyrəndi'); }
    catch (e) { onToast(e.message || 'Alınmadı'); }
    finally { setBusy(false); }
  }
  async function add() {
    const t = text.trim();
    if (t.length < 8) return;
    try { await aiApi.addLesson(t); setText(''); await load(); onToast('Qayda əlavə edildi'); } catch (e) { onToast(e.message); }
  }
  async function remove(id) {
    try { await aiApi.removeLesson(id); await load(); } catch (e) { onToast(e.message); }
  }
  return (
    <div className="aip-drawer tab">
      <div className="aip-drawer-head">
        <span>Öyrəndikləri</span>
        <button className="aip-link" onClick={learnNow} disabled={busy}>
          {busy ? <Loader2 size={12} className="aip-spin" /> : <RefreshCw size={12} />} İndi öyrən
        </button>
      </div>
      {!data ? (
        <div className="aip-drawer-empty"><Loader2 size={14} className="aip-spin" /> Yüklənir…</div>
      ) : data.error ? (
        <div className="aip-warn"><AlertCircle size={14} /><span>Məlumat alınmadı.</span></div>
      ) : (
        <>
          <div className="aip-learn-sub">
            {data.stats ? `${data.stats.diagrams} diaqram · ${data.stats.nodes} addım · ${data.stats.edges} ox` : 'Hələ öyrənməyib'}
            {data.learnedAt ? ` · ${timeAgo(data.learnedAt)}` : ''}
            {data.background ? ' · arxa fonda 24/7 işləyir' : ' · tələb olunanda öyrənir'}
          </div>
          {data.brain?.enabled && (
            <div className="aip-learn-brain">
              <div className="aip-learn-h">AI-nin öz qovluğu (24/7)</div>
              <div className="aip-learn-sub">
                {`${data.brain.diagrams} diaqram oxunub · ${data.brain.ready} iş axını izahı hazır`}
                {data.brain.framesTotal ? ` · ${data.brain.framesReady}/${data.brain.framesTotal} qovluğun 1-3-cü maddələri hazır` : ''}
                {data.brain.queue ? ` · növbədə ${data.brain.queue}` : ''}
                {` · ${data.brain.notes} qeyd · ${data.brain.folders} qovluq · ${(data.brain.bytes / 1048576).toFixed(1)} MB`}
              </div>
              <div className="aip-learn-sub">
                {data.brain.working ? `İndi yazır: ${data.brain.working}` : data.brain.last ? `Son: ${data.brain.last.message} · ${timeAgo(data.brain.last.at)}` : ''}
                {data.brain.pausedUntil ? ' · AI limiti, qısa fasilə' : ''}
                {!data.brain.prewrite ? ' · öncədən yazma bağlıdır' : ''}
              </div>
            </div>
          )}
          {data.rules?.length > 0 && (
            <ul className="aip-learn-rules">{data.rules.map((r, i) => <li key={i}>{r}</li>)}</ul>
          )}
          <div className="aip-learn-h">Sizin öyrətdiyiniz qaydalar ({data.lessons?.length || 0})</div>
          <div className="aip-learn-add">
            <input value={text} onChange={e => setText(e.target.value)} placeholder="Yeni qayda yazın, məs. “Səhifə keçidi addım deyil”"
              onKeyDown={e => { if (e.key === 'Enter') add(); }} />
            <button className="aip-ib sm" title="Əlavə et" onClick={add}><Plus size={15} /></button>
          </div>
          {(data.lessons || []).map(l => (
            <div key={l.id} className="aip-lesson-row">
              <span>{l.text}</span>
              <em>{[l.by, timeAgo(l.at), l.count > 1 ? `${l.count}×` : null].filter(Boolean).join(' · ')}</em>
              <button className="aip-ib xs" title="Sil" onClick={() => remove(l.id)}><Trash2 size={12} /></button>
            </div>
          ))}
          {data.log?.length > 0 && (
            <>
              <div className="aip-learn-h">Jurnal</div>
              <div className="aip-learn-log">
                {data.log.slice(0, 15).map((x, i) => <div key={i}><b>{timeAgo(x.at)}</b> {x.message}</div>)}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}


/* "Why doesn't it answer here?" — runs /api/ai/diag on this deployment and
   lists each provider key with the real reason it fails. */
function DiagButton() {
  const [state, setState] = useState(null); // null | 'busy' | result | {error}
  async function run() {
    setState('busy');
    try { setState(await aiApi.diag()); }
    catch (e) { setState({ error: e.message || 'Yoxlama alınmadı' }); }
  }
  if (state === null) {
    return <button className="aip-link" onClick={run}><Stethoscope size={12} /> Səbəbi yoxla</button>;
  }
  if (state === 'busy') {
    return <span className="aip-link"><Loader2 size={12} className="aip-spin" /> Yoxlanılır…</span>;
  }
  if (state.error) return <div className="aip-diag"><div className="aip-diag-sum bad">{state.error}</div></div>;
  return (
    <div className="aip-diag">
      <div className={`aip-diag-sum ${state.ok ? 'good' : 'bad'}`}>{state.summary}</div>
      <div className="aip-diag-rows">
        {state.providers.map(p => (
          <div key={p.name} className={`aip-diag-row ${p.ok ? 'ok' : p.configured ? 'fail' : 'off'}`}>
            <span className="aip-diag-dot" />
            <div className="aip-diag-main">
              <b>{p.label}</b>
              <span>{p.ok ? `İşləyir · ${p.model} · ${(p.ms / 1000).toFixed(1)} san` : p.hint || p.error || ''}</span>
              {!p.ok && p.error && p.hint && <code>{p.error}</code>}
            </div>
          </div>
        ))}
      </div>
      <div className="aip-diag-foot">
        {state.where === 'vercel' ? 'Vercel' : 'Öz server'} · Node {state.node} · limit {state.budgetSeconds} san
        <button className="aip-link" onClick={run}><RotateCcw size={11} /> Yenə yoxla</button>
      </div>
    </div>
  );
}
