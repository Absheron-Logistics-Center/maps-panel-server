import MobileBar from './mobile/MobileBar.jsx';
import { MoreHorizontal, Sparkles } from 'lucide-react';
// Diagram.jsx
import { useState, useEffect, useLayoutEffect, useCallback, useRef, useMemo } from 'react';
import {
  ChevronLeft, Edit3, Eye, EyeOff, Save, Loader2, CheckCircle2, AlertCircle, Undo2, Redo2,
  Maximize2, Minimize2, PanelRight, PanelRightOpen, X,
  Play, Pause, SkipBack, SkipForward, RotateCcw, MonitorPlay, Clock, Minus, Plus, GripVertical
} from './icons.jsx';
import { LogoFull } from './Logo.jsx';
import DiagramSwitcher from './DiagramSwitcher.jsx';
import { useLabels } from '../labels/LabelsContext.jsx';
import { api, setToken, logActivityLogout } from '../api/client.js';
import DiagramCanvas, { edgePoints, polylinesCross, effectiveVia } from './DiagramCanvas.jsx';
import NodeModal from './NodeModal.jsx';
import AdminPanel from './AdminPanel.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import SelectionMenu from './SelectionMenu.jsx';
import { deriveAccentVars, deriveLaneVars, deriveEdgeVars, asColorString, normalizeTheme } from './colorUtils.js';
import { autoNodeHeight } from './nodeMeasure.js';
import { nodeDefaults } from './nodeStyle.js';
import { resolveNodePlacement, findFreeSpot } from './nodeLayout.js';
import AiButton from './ai/AiButton.jsx';
import { createDiagramAction } from './ai/createDiagram.js';
import { AiBinding, useAi } from './ai/AiHost.jsx';
import { StatusControl } from './Status.jsx';
import SaveReminder from './SaveReminder.jsx';
import SaveStatus from './SaveStatus.jsx';
import NameModal from './NameModal.jsx';
import { repackLanes, newLaneId } from './laneRepack.js';
import { alignNodes } from './alignTab/align.js';
import { copyBoxes, pasteBoxes, hasClip } from './clipboard/diagramClipboard.js';
import { buildFromSpec, findLane, nextNodeId as nextFreeNodeId, portsFor, safeShape, safeStyle } from './ai/aiBuild.js';
import { buildDiagramSvg } from './diagramExport.js';
import { svgToAttachment } from './ai/aiAttachments.js';
import { tidyEdges, chooseSides } from './ai/aiRoute.js';
import { tidyDiagram, laidOutForAction } from './ai/tidyLayout.js';
import { tidyEdgesAvoid } from './ai/avoidRoute.js';
import { exportDiagramToJson, exportDiagramToPdf } from './diagramExport.js';
import CanvasToggle from '../theme/CanvasToggle.jsx';
// 1.9.34: presentation bar, design A (square buttons)
import './presentBar/presentBar.css';
// 2.2.12: the canvas makes room for the side panel as it slides in
import './panelSlide/panelSlide.css';
import DiagramSearch from './diagramSearch/DiagramSearch.jsx';
import RulerButton from './rulers/RulerButton.jsx';
import Rulers from './rulers/Rulers.jsx';
import { useRulers, guidesOf } from './rulers/rulerStore.js';
import { usePresentDock } from './presentBar/usePresentDock.js';
import { downloadBlob, safeFileName } from './pdfFiles.js';
import { diagramToVsdx } from './export/vsdxWriter.js';
import { moveRenameAction, mergeDiagramsAction } from './ai/diagramOps.js';

const DRAFT_KEY = (id) => `absheron_draft_${id}`;
const DRAFT_TS_KEY = (id) => `absheron_draft_${id}_ts`;

// Human-friendly "last edited" label for the unsaved-changes banner.
const AZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
function formatDraftTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const sameDay = d.toDateString() === now.toDateString();
  const yest = new Date(now); yest.setDate(now.getDate() - 1);
  const isYest = d.toDateString() === yest.toDateString();
  if (sameDay) return `bu gün ${hhmm}`;
  if (isYest) return `dünən ${hhmm}`;
  return `${d.getDate()} ${AZ_MONTHS[d.getMonth()]} ${d.getFullYear()}, ${hhmm}`;
}
const LANE_PAD = 20;
const LANE_MIN_H = 160;

// Mirror of DiagramCanvas's auto-fit content size, so fit-to-screen scales correctly.
function canvasDims(process) {
  const RAIL_W = 56, PAD_RIGHT = 80, PAD_BOTTOM = 40, MIN_W = 700, MIN_H = 300;
  const nodes = process?.nodes || [];
  const lanes = process?.lanes || [];
  const contentRight = nodes.length
    ? Math.max(...nodes.map(n => (n.x || 0) + (n.w || 0)))
    : RAIL_W + 200;
  const contentBottom = lanes.length
    ? Math.max(...lanes.map(l => (l.y || 0) + (l.h || 0)))
    : 200;
  return {
    w: Math.max(MIN_W, contentRight + PAD_RIGHT),
    h: Math.max(MIN_H, contentBottom + PAD_BOTTOM)
  };
}

// Bends of an arrow shaped by hand stay inside the lane they were put in: when
// lanes move (a lane above grew or shrank) the bends move with their lane, the
// same way the boxes do.
function carryHandBends(prev, next) {
  if (!prev || !next || prev.lanes === next.lanes || !next.lanes || !prev.lanes) return next;
  if (!(next.edges || []).some(e => e.viaHand && e.via?.length)) return next;
  const shift = {};
  let any = false;
  for (const l of prev.lanes) {
    const n = next.lanes.find(x => x.id === l.id);
    if (n && n.y !== l.y) { shift[l.id] = n.y - l.y; any = true; }
  }
  if (!any) return next;
  const laneAt = y => prev.lanes.find(l => y >= l.y && y < l.y + l.h);
  const edges = next.edges.map(e => {
    if (!e.viaHand || !e.via?.length) return e;
    let moved = false;
    const via = e.via.map(v => {
      const l = laneAt(v.y);
      const d = l ? (shift[l.id] || 0) : 0;
      if (d) moved = true;
      return d ? { x: v.x, y: v.y + d } : v;
    });
    return moved ? { ...e, via } : e;
  });
  return { ...next, edges };
}

// Lanes are stacked and sized by the one shared repack (it also keeps a lane
// height set by hand and room for a long lane title).

export default function Diagram({ processId, focusNodeId, onBack, onLogout, onOpenProcess }) {
  const role = localStorage.getItem('role');
  const isViewer = role === 'viewer';
  const isAdmin = role === 'admin' || role === 'editor_2';
  const { t, tByText } = useLabels();

  const [process, setProcess] = useState(null);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selection, setSelection] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [savedAt, setSavedAt] = useState(0);        // time of the last successful save (SaveStatus)

  // View: fit-to-width (no horizontal scroll) vs classic (native size)
  const [fitWidth, setFitWidth] = useState(false);
  // Canvas zoom (right-side slider / Ctrl+wheel). Scales ONLY the diagram —
  // boxes, text, arrows, lanes — never the top bar or editor panels.
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  // "Safe area": only when the user scrolls (or drags a box) to the right
  // end, the canvas grows by about one screen there — never on open — and
  // shrinks back when they scroll away again and nothing was put there.
  const [extra, setExtra] = useState({ w: 0, h: 0 });
  useEffect(() => { setExtra({ w: 0, h: 0 }); }, [processId]);
  // Side panel open/close (edit mode)
  const [panelOpen, setPanelOpen] = useState(true);
  // Height of the floating navbar (AdminPanel), so the canvas can pad clear of it
  const [navbarH, setNavbarH] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Live size of the diagram container, for fit-to-screen scaling
  const [containerW, setContainerW] = useState(0);
  const [containerH, setContainerH] = useState(0);
  const containerRef = useRef(null);
  // width of the visible work area: the canvas is never narrower than the screen, so the lane
  // lines run across the whole width even when zoomed out
  const [viewW, setViewW] = useState(0);
  useEffect(() => {
    const sc = containerRef.current;
    if (!sc || typeof ResizeObserver === 'undefined') return undefined;
    // inside width: without the scroll area's own padding and the canvas's margin
    const inner = () => {
      const cs = getComputedStyle(sc);
      const cv = sc.querySelector('.diagram-canvas');
      const ms = cv ? getComputedStyle(cv) : null;
      return sc.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)
        - (ms ? (parseFloat(ms.marginLeft) || 0) + (parseFloat(ms.marginRight) || 0) : 0);
    };
    const ro = new ResizeObserver(() => setViewW(inner()));
    ro.observe(sc);
    setViewW(inner());
    return () => ro.disconnect();
  });

  const [hasDraft, setHasDraft] = useState(false);
  const [draftTs, setDraftTs] = useState(null); // ms timestamp of the last unsaved edit
  const [serverProcess, setServerProcess] = useState(null);
  const [modalAnchorRect, setModalAnchorRect] = useState(null);
  const [interacting, setInteracting] = useState(false);
  const interactingRef = useRef(false);
  interactingRef.current = interacting;
  // Border style chosen in the "Node əlavə et" sidebar for new shapes.
  const [addStyle, setAddStyle] = useState('solid');
  // Presentation ("Təqdimat") mode: auto-walk every node id 1→last, scroll to
  // it, spotlight it and show its popup, with play/pause/step/exit controls.
  const [presenting, setPresenting] = useState(false);
  const [presentIndex, setPresentIndex] = useState(0);
  const [presentPlaying, setPresentPlaying] = useState(true);
  const [presentPopup, setPresentPopup] = useState(false);
  // User toggle: whether the info popup appears for each node during a presentation.
  const [presentShowPopup, setPresentShowPopup] = useState(true);
  // Per-node dwell while auto-playing — user adjustable 1s…10s via the slider.
  const [presentDwell, setPresentDwell] = useState(4000); // ms
  const presentDock = usePresentDock();   // 1.9.41: the bar's edge (bottom, top, left, right)
  // Inline "jump to node" editor for the presentation counter (null = not editing).
  const [presentJumpDraft, setPresentJumpDraft] = useState(null);
  // A new edge awaiting confirmation because it would cross existing arrow(s).
  const [pendingEdge, setPendingEdge] = useState(null);
  // AI assistant sidebar (admin only).
  const { open: aiOpen, setOpen: setAiOpen } = useAi();

  // Multi-select: set of node ids selected together (edit mode).
  const [selectedIds, setSelectedIds] = useState([]);
  const selectedIdsRef = useRef(selectedIds);
  useEffect(() => { selectedIdsRef.current = selectedIds; }, [selectedIds]);
  const editModeRef = useRef(editMode);
  useEffect(() => { editModeRef.current = editMode; }, [editMode]);
  const selectionRef = useRef(selection);
  useEffect(() => { selectionRef.current = selection; }, [selection]);

  const processRef = useRef(process);
  const dirtyRef = useRef(dirty);
  useEffect(() => { processRef.current = process; }, [process]);
  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);

  // Track the diagram container width so fit-to-width can scale correctly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => { setContainerW(el.clientWidth); setContainerH(el.clientHeight); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [editMode, panelOpen, loading]);

  // ---- Undo / redo history ----
  const historyRef = useRef([]);   // array of process snapshots
  const indexRef = useRef(-1);     // pointer into historyRef
  const lastTagRef = useRef(null); // coalescing tag of last commit
  const lastTimeRef = useRef(0);   // timestamp of last commit
  const HISTORY_CAP = 500;
  const [histMeta, setHistMeta] = useState({ canUndo: false, canRedo: false });

  function syncHistMeta() {
    setHistMeta({
      canUndo: indexRef.current > 0,
      canRedo: indexRef.current < historyRef.current.length - 1
    });
  }

  function resetHistory(p) {
    historyRef.current = p ? [p] : [];
    indexRef.current = p ? 0 : -1;
    lastTagRef.current = null;
    lastTimeRef.current = 0;
    syncHistMeta();
  }

  function applySnapshot(p) {
    setProcess(p);
    processRef.current = p;
    localEditRef.current = true;
    setDirty(true);
  }

  function undo() {
    if (indexRef.current <= 0) return;
    indexRef.current -= 1;
    lastTagRef.current = null;
    applySnapshot(historyRef.current[indexRef.current]);
    syncHistMeta();
  }

  function redo() {
    if (indexRef.current >= historyRef.current.length - 1) return;
    indexRef.current += 1;
    lastTagRef.current = null;
    applySnapshot(historyRef.current[indexRef.current]);
    syncHistMeta();
  }

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [processId]);

  // Someone else saved this diagram: show their version right away. With
  // unsaved changes of my own nothing is replaced; a notice lets me choose.
  const [savedElsewhere, setSavedElsewhere] = useState(null);   // { name } | null
  const [freshFrom, setFreshFrom] = useState(null);             // name shown for a moment after a live reload
  // keepHistory (1.9.20): someone else saved this diagram. Their version becomes one more step in
  // the undo history instead of wiping it, so Ctrl+Z still goes back through your own changes.
  async function takeServerVersion({ keepHistory = false } = {}) {
    try {
      const p = await api.getProcess(processId);
      const normalized = normalizeProcess(p);
      localStorage.removeItem(DRAFT_KEY(processId));
      localStorage.removeItem(DRAFT_TS_KEY(processId));
      setServerProcess(normalized);
      setStatus(p.status ?? null);
      setProcess(normalized);
      processRef.current = normalized;
      if (keepHistory && historyRef.current.length) {
        const hist = historyRef.current.slice(0, indexRef.current + 1);
        hist.push(normalized);
        while (hist.length > HISTORY_CAP) hist.shift();
        historyRef.current = hist;
        indexRef.current = hist.length - 1;
        lastTagRef.current = null;
        syncHistMeta();
      } else {
        resetHistory(normalized);
      }
      localEditRef.current = false;
      setHasDraft(false);
      setDirty(false);
      setDraftTs(null);
      return true;
    } catch { return false; }
  }
  useEffect(() => {
    const onSaved = async (ev) => {
      const d = ev.detail || {};
      if (String(d.id) !== String(processId)) return;
      // the developer's saves are not announced to others (1.9.20): the screen just updates;
      // only a conflict with unsaved work is still shown, as "Sistem"
      const fromDev = d.by === 'developer' && localStorage.getItem('dev') !== '1';
      const who = fromDev ? 'Sistem' : (d.name || d.by || '');
      if (dirtyRef.current) { setSavedElsewhere({ name: who }); return; }
      if (await takeServerVersion({ keepHistory: true })) {
        setSavedElsewhere(null);
        if (fromDev) return;
        setFreshFrom(who);
        setTimeout(() => setFreshFrom(f => (f === who ? null : f)), 3500);
      }
    };
    window.addEventListener('mp-saved', onSaved);
    return () => window.removeEventListener('mp-saved', onSaved);
    // eslint-disable-next-line
  }, [processId]);

  // When opened from the list with a focused node, open that node's popup.
  useEffect(() => {
    if (!loading && process && focusNodeId != null) {
      const exists = process.nodes.some(n => String(n.id) === String(focusNodeId));
      if (exists) {
        setEditMode(false);
        setSelection({ kind: 'node', id: focusNodeId });
        setModalAnchorRect(null);
      }
    }
    /* eslint-disable-next-line */
  }, [loading, focusNodeId]);

  useEffect(() => {
    if (dirty && process) {
      try {
        localStorage.setItem(DRAFT_KEY(processId), JSON.stringify(process));
        const ts = Date.now();
        localStorage.setItem(DRAFT_TS_KEY(processId), String(ts));
        setDraftTs(ts);
      } catch (e) { }
    }
  }, [process, dirty, processId]);

  useEffect(() => {
    function onBeforeUnload(e) {
      if (dirtyRef.current) { e.preventDefault(); e.returnValue = ''; }
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // 1.9.47: where the pointer is on the drawing (for pasting there); null when it is off the drawing
  const pointerRef = useRef(null);
  useEffect(() => {
    const move = e => { pointerRef.current = { cx: e.clientX, cy: e.clientY }; };
    window.addEventListener('mousemove', move, { passive: true });
    return () => window.removeEventListener('mousemove', move);
  }, []);
  function pointerOnCanvas() {
    const p = pointerRef.current;
    const canvas = containerRef.current?.querySelector('.diagram-canvas');
    const box = containerRef.current?.getBoundingClientRect();
    if (!p || !canvas || !box) return null;
    if (p.cx < box.left || p.cx > box.right || p.cy < box.top || p.cy > box.bottom) return null;
    const r = canvas.getBoundingClientRect();
    const z = zoomRef.current || 1;
    return { x: (p.cx - r.left) / z, y: (p.cy - r.top) / z };
  }

  useEffect(() => {
    function onKeyDown(e) {
      if (!editMode) return;
      const tag = (e.target.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      // Ctrl/Cmd+S: save now (it also saves by itself a moment after each change)
      if (mod && key === 's') { e.preventDefault(); save(); return; }

      // Delete / Backspace removes the current selection (not while typing).
      if ((e.key === 'Delete' || e.key === 'Backspace') && !typing) {
        if (selectedIdsRef.current.length) { e.preventDefault(); deleteSelectedNodes(); return; }
        // Fix #10 — a selected arrow (edge) is removed with Delete too.
        if (selectionRef.current?.kind === 'edge') { e.preventDefault(); deleteEdgeByIndex(selectionRef.current.id); return; }
        if (selectionRef.current?.kind === 'node') { e.preventDefault(); deleteNodeById(selectionRef.current.id); return; }
        return;
      }
      // Fix #9 — move the selected node(s) with the arrow keys.
      if (!typing && !mod &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const ids = selectedIdsRef.current.length
          ? selectedIdsRef.current
          : (selectionRef.current?.kind === 'node' ? [selectionRef.current.id] : []);
        if (ids.length) {
          e.preventDefault();
          const step = e.shiftKey ? 1 : 10; // Shift = fine 1px, else 10px grid
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          moveNodesBy(ids, dx, dy);
        }
        return;
      }
      // Escape clears the multi-selection.
      if (e.key === 'Escape' && !typing) {
        if (selectedIdsRef.current.length) { setSelectedIds([]); }
        return;
      }
      if (!mod) return;
      if (typing) return;
      // Ctrl/Cmd+A selects all nodes.
      if (key === 'a') { e.preventDefault(); selectAllNodes(); return; }
      // 1.9.47: Ctrl/Cmd+C copies, +X cuts, +V pastes the selected boxes (diagramClipboard.js)
      if (key === 'c' || key === 'x') {
        const ids = selectedIdsRef.current.length ? selectedIdsRef.current
          : (selectionRef.current?.kind === 'node' ? [selectionRef.current.id] : []);
        if (!ids.length || window.getSelection?.()?.toString()) return;   // copying page text: leave it
        e.preventDefault();
        const n = copyBoxes(processRef.current, ids);
        if (n && key === 'x') {
          const idSet = new Set(ids.map(String));
          updateProcess(p => {
            const nodes = p.nodes.filter(nd => !idSet.has(String(nd.id)));
            const edges = p.edges.filter(ed => !idSet.has(String(ed.from)) && !idSet.has(String(ed.to)));
            const r = repackLanes(p.lanes, nodes);
            return { ...p, nodes: r.nodes, lanes: r.lanes, edges };
          });
          setSelectedIds([]); setSelection(null); setModalAnchorRect(null);
        }
        return;
      }
      if (key === 'v' && hasClip()) {
        e.preventDefault();
        const out = pasteBoxes(processRef.current, pointerOnCanvas());
        if (!out) return;
        updateProcess(p => {
          const r = repackLanes(p.lanes, [...p.nodes, ...out.nodes]);
          return { ...p, nodes: r.nodes, lanes: r.lanes, edges: [...p.edges, ...out.edges] };
        });
        setSelection(null);
        setSelectedIds(out.ids);
        return;
      }
      if (key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((key === 'z' && e.shiftKey) || key === 'y') { e.preventDefault(); redo(); }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    /* eslint-disable-next-line */
  }, [editMode]);

  // Clear multi-selection whenever we leave edit mode.
  useEffect(() => { if (!editMode) setSelectedIds([]); }, [editMode]);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const p = await api.getProcess(processId);
      const normalized = normalizeProcess(p);
      setServerProcess(normalized);
      setStatus(p.status ?? null);

      const draftStr = localStorage.getItem(DRAFT_KEY(processId));
      if (draftStr) {
        try {
          const draft = normalizeProcess(JSON.parse(draftStr));
          setProcess(draft);
          processRef.current = draft;
          resetHistory(draft);
          setHasDraft(true);
          setDirty(true);
          const ts = Number(localStorage.getItem(DRAFT_TS_KEY(processId)));
          setDraftTs(Number.isFinite(ts) && ts > 0 ? ts : null);
        } catch {
          setProcess(normalized);
          processRef.current = normalized;
          resetHistory(normalized);
          setHasDraft(false);
          setDirty(false);
          setDraftTs(null);
        }
      } else {
        setProcess(normalized);
        processRef.current = normalized;
        resetHistory(normalized);
        setHasDraft(false);
        setDirty(false);
        setDraftTs(null);
      }
      setSelection(null);
    } catch (e) {
      setError(e.message);
      if (e.status === 401) onLogout();
    } finally {
      setLoading(false);
    }
  }

  function discardDraft() {
    localEditRef.current = false;
    localStorage.removeItem(DRAFT_KEY(processId));
    localStorage.removeItem(DRAFT_TS_KEY(processId));
    setProcess(serverProcess);
    processRef.current = serverProcess;
    resetHistory(serverProcess);
    setHasDraft(false);
    setDirty(false);
    setDraftTs(null);
    setSelection(null);
  }

  /**
   * Commit a change as an undo checkpoint.
   * Pass an optional `tag` so rapid edits to the same field (typing) coalesce
   * into a single history entry instead of one-per-keystroke.
   */
  function updateProcess(updater, tag) {
    const prev = processRef.current;
    const next = carryHandBends(prev, typeof updater === 'function' ? updater(prev) : updater);
    if (next === prev) return;

    const now = Date.now();
    const coalesce = tag && tag === lastTagRef.current && (now - lastTimeRef.current) < 800
      && historyRef.current.length > 1;

    let hist = historyRef.current.slice(0, indexRef.current + 1);
    if (coalesce) {
      hist[hist.length - 1] = next;        // replace top — merge with previous edit
    } else {
      hist.push(next);
      while (hist.length > HISTORY_CAP) hist.shift();
    }
    historyRef.current = hist;
    indexRef.current = hist.length - 1;
    lastTagRef.current = tag || null;
    lastTimeRef.current = now;

    setProcess(next);
    processRef.current = next;
    localEditRef.current = true;
    setDirty(true);
    syncHistMeta();
  }

  /** Live update with no history checkpoint (used during drag). */
  function updateProcessLive(updater) {
    const prev = processRef.current;
    const next = carryHandBends(prev, typeof updater === 'function' ? updater(prev) : updater);
    setProcess(next);
    processRef.current = next;
    localEditRef.current = true;
    setDirty(true);
  }

  // Saving is automatic: right after each change the diagram is sent to
  // the server (and everyone else's open copy updates). Ctrl+S / the AI's
  // "save" still save at once.
  const savingRef = useRef(false);
  const [saveTick, setSaveTick] = useState(0);     // bumps when edits came in during a save
  const [saveError, setSaveError] = useState('');
  async function save(opts = {}) {
    const snap = processRef.current;
    if (!snap) return;
    if (savingRef.current) { setSaveTick(n => n + 1); return; }
    savingRef.current = true;
    setSaving(true);
    try {
      await api.updateProcess(snap.id, snap);
      setSaveError('');
      if (processRef.current === snap) {
        localStorage.removeItem(DRAFT_KEY(processId));
        localStorage.removeItem(DRAFT_TS_KEY(processId));
        setDirty(false);
        setHasDraft(false);
        setDraftTs(null);
      } else {
        setSaveTick(n => n + 1);                    // more changes arrived meanwhile
      }
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 2000);
      setSavedAt(Date.now());
    } catch (e) {
      setSaveError(e.message || 'xəta');
      if (!opts.auto) alert('Yadda saxlanılmadı: ' + e.message);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  const localEditRef = useRef(false);               // changed here in this visit (not just a restored draft)
  useEffect(() => {
    if (isViewer || !dirty || !process || !localEditRef.current || savedElsewhere) return undefined;
    const t = setTimeout(() => save({ auto: true }), saveError ? 5000 : 0);   // instant: others see it live (save() queues if one is in flight)
    return () => clearTimeout(t);
    // eslint-disable-next-line
  }, [process, dirty, saveTick, savedElsewhere, saveError]);

  async function changeStatus(next) {
    const prev = status;
    setStatus(next);
    try { await api.setProcessStatus(process.id, next); }
    catch (e) { setStatus(prev); alert('Status dəyişdirilə bilmədi: ' + e.message); }
  }

  function toggleEdit() {
    if (isViewer) return;
    setEditMode(prev => {
      const next = !prev;
      if (next) setPanelOpen(true); // entering edit → editor panel opens right away
      return next;
    });
    setSelection(null);
  }

  function logout() {
    logActivityLogout();
    setToken(null);
    localStorage.removeItem('role');
    localStorage.removeItem('username');
    onLogout();
  }

  const onNodeClick = useCallback((nodeId, rect, menu = true, opts = {}) => {
    // Multi-select toggle (Shift/Ctrl/Cmd click) — edit mode only, no popup.
    if (opts.additive && editModeRef.current) {
      setSelectedIds(prev => {
        const has = prev.some(id => String(id) === String(nodeId));
        return has ? prev.filter(id => String(id) !== String(nodeId)) : [...prev, nodeId];
      });
      setSelection(null);
      setModalAnchorRect(null);
      return;
    }
    // Plain click: single select. If the node is part of an existing
    // multi-selection and this is just a select (not opening menu), keep the
    // group so a drag can move them together; otherwise collapse to one.
    if (!(menu === false && selectedIdsRef.current.some(id => String(id) === String(nodeId)))) {
      setSelectedIds([nodeId]);
    }
    setSelection({ kind: 'node', id: nodeId, menu: menu !== false });
    setModalAnchorRect(rect || null);
    setInteracting(false);
  }, []);

  /** Marquee/rubber-band select: replace selection with everything in the box. */
  const onMarqueeSelect = useCallback((ids) => {
    setSelectedIds(ids);
    setSelection(null);
    setModalAnchorRect(null);
  }, []);

  /** Select all nodes (Ctrl+A). */
  const selectAllNodes = useCallback(() => {
    const p = processRef.current;
    if (!p) return;
    setSelectedIds(p.nodes.map(n => n.id));
    setSelection(null);
    setModalAnchorRect(null);
  }, []);

  /** Delete every selected node (and edges touching them). */
  const deleteSelectedNodes = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (!ids.length) return;
    const idSet = new Set(ids.map(String));
    updateProcess(p => {
      const nodes = p.nodes.filter(n => !idSet.has(String(n.id)));
      const edges = p.edges.filter(e => !idSet.has(String(e.from)) && !idSet.has(String(e.to)));
      const r = repackLanes(p.lanes, nodes);
      return { ...p, nodes: r.nodes, lanes: r.lanes, edges };
    });
    setSelectedIds([]);
    setSelection(null);
    setModalAnchorRect(null);
  }, []);

  /** Fix #10 — delete a single arrow (edge) by its index. */
  const deleteEdgeByIndex = useCallback((index) => {
    updateProcess(p => ({ ...p, edges: p.edges.filter((_, i) => i !== index) }));
    setSelection(null);
    setModalAnchorRect(null);
  }, []);

  /** Delete one node by id (used by keyboard when a single node is selected). */
  const deleteNodeById = useCallback((id) => {
    updateProcess(p => {
      const nodes = p.nodes.filter(n => String(n.id) !== String(id));
      const edges = p.edges.filter(e => String(e.from) !== String(id) && String(e.to) !== String(id));
      const r = repackLanes(p.lanes, nodes);
      return { ...p, nodes: r.nodes, lanes: r.lanes, edges };
    });
    setSelectedIds([]);
    setSelection(null);
    setModalAnchorRect(null);
  }, []);

  /** Fix #9 — nudge the given node ids by (dx, dy), reassigning lanes + repacking.
   *  Consecutive nudges coalesce into a single undo step via the shared tag. */
  const moveNodesBy = useCallback((ids, dx, dy) => {
    if (!ids || !ids.length) return;
    const idSet = new Set(ids.map(String));
    updateProcess(p => {
      const nodes = p.nodes.map(n => {
        if (!idSet.has(String(n.id))) return n;
        const nx = Math.max(60, (n.x || 0) + dx);
        const ny = Math.max(4, (n.y || 0) + dy);
        const cy = ny + (n.h || 100) / 2;
        let laneId = n.laneId, best = Infinity, contained = false;
        for (const lane of p.lanes) {
          if (cy >= lane.y && cy < lane.y + lane.h) { laneId = lane.id; contained = true; break; }
          const dist = Math.min(Math.abs(cy - lane.y), Math.abs(cy - (lane.y + lane.h)));
          if (!contained && dist < best) { best = dist; laneId = lane.id; }
        }
        return { ...n, x: nx, y: ny, laneId };
      });
      const r = repackLanes(p.lanes, nodes);
      return { ...p, lanes: r.lanes, nodes: r.nodes };
    }, 'nudge-nodes');
  }, []);

  /** 2.2.10: Hizala: line up the selected boxes (alignTab/align.js), then put each box in the lane its
   *  middle is in and repack the lanes, like a move. One undo step. */
  const alignSelected = useCallback((op) => {
    const sel = selectionRef.current;
    const ids = selectedIdsRef.current.length ? selectedIdsRef.current
      : (sel && sel.kind === 'node' ? [sel.id] : []);
    if (!ids.length) return;
    updateProcess(p => {
      const moved = alignNodes(p.nodes, ids, op);
      if (moved === p.nodes) return p;
      const idSet = new Set(ids.map(String));
      const nodes = moved.map(n => {
        if (!idSet.has(String(n.id))) return n;
        const cy = (n.y || 0) + (n.h || 100) / 2;
        let laneId = n.laneId, best = Infinity, contained = false;
        for (const lane of p.lanes) {
          if (cy >= lane.y && cy < lane.y + lane.h) { laneId = lane.id; contained = true; break; }
          const dist = Math.min(Math.abs(cy - lane.y), Math.abs(cy - (lane.y + lane.h)));
          if (!contained && dist < best) { best = dist; laneId = lane.id; }
        }
        return laneId === n.laneId ? n : { ...n, laneId };
      });
      // the lanes are fitted again only when a box went to another lane or out of its lane;
      // otherwise nothing but the selected boxes moves
      const outside = nodes.some((n, i) => {
        if (!idSet.has(String(n.id))) return false;
        if (n.laneId !== p.nodes[i].laneId) return true;
        const lane = p.lanes.find(l => l.id === n.laneId);
        return !lane || n.y < lane.y || n.y + (n.h || 100) > lane.y + lane.h;
      });
      if (!outside) return { ...p, nodes };
      const r = repackLanes(p.lanes, nodes);
      // fitting the lanes can shift the boxes a little (each with its lane): line them up again,
      // and fit once more only if that took a box out of its lane
      const again = alignNodes(r.nodes, ids, op);
      if (again === r.nodes) return { ...p, lanes: r.lanes, nodes: r.nodes };
      const out2 = again.some(n => {
        if (!idSet.has(String(n.id))) return false;
        const lane = r.lanes.find(l => l.id === n.laneId);
        return !lane || n.y < lane.y || n.y + (n.h || 100) > lane.y + lane.h;
      });
      if (!out2) return { ...p, lanes: r.lanes, nodes: again };
      const r2 = repackLanes(r.lanes, again);
      return { ...p, lanes: r2.lanes, nodes: r2.nodes };
    }, `align-${op}`);
  }, []);

  /** Apply a patch (color/style) to all selected nodes at once. */
  const patchSelectedNodes = useCallback((patch) => {
    const ids = selectedIdsRef.current;
    if (!ids.length) return;
    const idSet = new Set(ids.map(String));
    updateProcess(p => ({
      ...p,
      nodes: p.nodes.map(n => idSet.has(String(n.id)) ? { ...n, ...patch } : n)
    }));
  }, []);

  const onLaneClick = useCallback((laneIndex, rect) => {
    if (!editMode) return;
    setSelection({ kind: 'lane', id: laneIndex });
    setModalAnchorRect(rect || null);
  }, [editMode]);

  // lane title: double click renames it, its bottom edge drags its height
  const [laneRename, setLaneRename] = useState(null);   // lane index | null
  const onLaneRename = useCallback((laneIndex) => {
    setSelection(null);
    setLaneRename(laneIndex);
  }, []);
  const onLaneResize = useCallback((laneIndex, h, done) => {
    const apply = p => {
      const lanes = p.lanes.map((l, i) => (i === laneIndex ? { ...l, minH: h } : l));
      const r = repackLanes(lanes, p.nodes);
      return { ...p, lanes: r.lanes, nodes: r.nodes };
    };
    if (done) updateProcess(apply, `lane-${laneIndex}-height`);
    else updateProcessLive(apply);
    /* eslint-disable-next-line */
  }, []);
  // 1.9.47: double click on the panel's bottom edge: the height fits its boxes snugly (never below
  // its title); an empty panel goes back to the usual height
  const onLaneAutoFit = useCallback((laneIndex) => {
    updateProcess(p => {
      const lane = p.lanes[laneIndex];
      if (!lane) return p;
      const has = p.nodes.some(n => n.laneId === lane.id);
      const lanes = p.lanes.map((l, i) => {
        if (i !== laneIndex) return l;
        const { minH, ...rest } = l;
        return has ? { ...rest, minH: 60 } : rest;
      });
      const r = repackLanes(lanes, p.nodes);
      return { ...p, lanes: r.lanes, nodes: r.nodes };
    }, `lane-${laneIndex}-height`);
    /* eslint-disable-next-line */
  }, []);

  const onEdgeClick = useCallback((edgeIndex, rect) => {
    if (!editMode) return;
    setSelection({ kind: 'edge', id: edgeIndex });
    setModalAnchorRect(rect || null);
  }, [editMode]);

  function closeModal() {
    setSelection(null);
    setModalAnchorRect(null);
    setInteracting(false);
    setSelectedIds([]);
  }

  /** Selection made from inside the ALƏTLƏR toolbar (not a canvas click) —
   * there's no click point to anchor to, so the context menu falls back
   * to its centered default position. */
  const selectWithoutAnchor = useCallback((sel) => {
    setSelection(sel ? { ...sel, menu: true } : sel);
    setModalAnchorRect(null);
  }, []);

  /**
   * Called continuously during drag.
   * Updates the node's x, y, and laneId (based on which lane its center is in now).
   * Does NOT repack — that runs once on drag end for smoother dragging.
   */
  const onNodeMove = useCallback((nodeId, x, y) => {
    updateProcessLive(p => {
      const node = p.nodes.find(n => n.id === nodeId);
      if (!node) return p;

      const centerY = y + (node.h || 100) / 2;
      let targetLaneId = node.laneId;
      let bestDist = Infinity;
      let contained = false;

      for (const lane of p.lanes) {
        if (centerY >= lane.y && centerY < lane.y + lane.h) {
          targetLaneId = lane.id;
          contained = true;
          break;
        }
        const dist = Math.min(
          Math.abs(centerY - lane.y),
          Math.abs(centerY - (lane.y + lane.h))
        );
        if (!contained && dist < bestDist) {
          bestDist = dist;
          targetLaneId = lane.id;
        }
      }

      return {
        ...p,
        nodes: p.nodes.map(n =>
          n.id === nodeId ? { ...n, x, y, laneId: targetLaneId } : n
        )
      };
    });
  }, []);

  /**
   * Called once when the drag ends. Repacks lanes vertically (so a lane grows
   * to fit its nodes) and, only if the dropped node literally overlaps another,
   * nudges it out by the minimum distance. Otherwise the node stays exactly
   * where the user released it — free placement, no forced auto-layout.
   */
  const onNodeMoveEnd = useCallback((nodeIdOrIds) => {
    const ids = Array.isArray(nodeIdOrIds) ? nodeIdOrIds : [nodeIdOrIds];
    const idSet = new Set(ids.map(String));
    updateProcess(p => {
      let nodes = p.nodes;
      // Nudge each moved node out of any overlap (minimal, free placement).
      for (const nid of ids) {
        const moved = nodes.find(n => String(n.id) === String(nid));
        if (!moved) continue;
        const lane = p.lanes.find(l => l.id === moved.laneId);
        const others = nodes.filter(n => !idSet.has(String(n.id)) && n.laneId === moved.laneId);
        const { x, y } = resolveNodePlacement(
          { x: moved.x, y: moved.y, w: moved.w, h: moved.h },
          others,
          { laneTop: lane ? lane.y : 0 }
        );
        if (x !== moved.x || y !== moved.y) {
          nodes = nodes.map(n => String(n.id) === String(moved.id) ? { ...n, x, y } : n);
        }
      }
      const r = repackLanes(p.lanes, nodes);
      return { ...p, lanes: r.lanes, nodes: r.nodes };
    });
    /* eslint-disable-next-line */
  }, []);

  /**
   * Create an edge by dragging from one node's side handle to another node.
   * Avoids duplicate edges between the same pair/sides.
   */
  // Actually append the edge (skips exact duplicates).
  const addEdge = useCallback((fromId, fromSide, toId, toSide) => {
    updateProcess(p => {
      const exists = p.edges.some(e =>
        String(e.from) === String(fromId) &&
        String(e.to) === String(toId) &&
        (e.s || 'bottom') === fromSide &&
        (e.e || 'top') === toSide
      );
      if (exists) return p;
      return { ...p, edges: [...p.edges, { from: fromId, to: toId, s: fromSide, e: toSide }] };
    });
  }, []);

  // List existing arrows the proposed one would visually cross (by "from → to").
  const crossingsFor = useCallback((fromId, fromSide, toId, toSide) => {
    const p = processRef.current;
    if (!p) return [];
    const nodeMap = Object.fromEntries(p.nodes.map(n => [String(n.id), n]));
    const from = nodeMap[String(fromId)], to = nodeMap[String(toId)];
    if (!from || !to) return [];
    const newObs = p.nodes.filter(n => String(n.id) !== String(fromId) && String(n.id) !== String(toId));
    const newPts = edgePoints(from, to, fromSide, toSide, null, newObs);
    const hits = [];
    p.edges.forEach(e => {
      const ef = nodeMap[String(e.from)], et = nodeMap[String(e.to)];
      if (!ef || !et) return;
      // ignore an already-identical edge
      if (String(e.from) === String(fromId) && String(e.to) === String(toId)) return;
      const obs = p.nodes.filter(n => String(n.id) !== String(e.from) && String(n.id) !== String(e.to));
      const pts = edgePoints(ef, et, e.s || 'right', e.e || 'left', effectiveVia(e, ef, et), obs);
      if (polylinesCross(newPts, pts)) hits.push(`${e.from} → ${e.to}`);
    });
    return hits;
  }, []);

  const onCreateEdge = useCallback((fromId, fromSide, toId, toSide) => {
    const crossed = crossingsFor(fromId, fromSide, toId, toSide);
    if (crossed.length) {
      setPendingEdge({ fromId, fromSide, toId, toSide, crossed });
      return;
    }
    addEdge(fromId, fromSide, toId, toSide);
  }, [crossingsFor, addEdge]);

  const confirmPendingEdge = useCallback(() => {
    setPendingEdge(pe => {
      if (pe) addEdge(pe.fromId, pe.fromSide, pe.toId, pe.toSide);
      return null;
    });
  }, [addEdge]);

  /** Double-click-to-edit text directly on the canvas.
   * Width stays fixed — the height auto-grows to fit the new text. */
  const onNodeTextChange = useCallback((nodeId, text) => {
    updateProcess(p => {
      const newNodes = p.nodes.map(n => {
        if (String(n.id) !== String(nodeId)) return n;
        return { ...n, text, h: autoNodeHeight(n, text) };
      });
      const r = repackLanes(p.lanes, newNodes);
      return { ...p, lanes: r.lanes, nodes: r.nodes };
    }, `node-${nodeId}-text-inline`);
  }, []);

  /** Inline double-click edit of an edge's text label. */
  const onEdgeLabelChange = useCallback((edgeIndex, text) => {
    updateProcess(p => ({
      ...p,
      edges: p.edges.map((e, i) => i === edgeIndex ? { ...e, label: text } : e)
    }), `edge-${edgeIndex}-label-inline`);
  }, []);

  /** Live resize while dragging a corner handle — no repack yet, for smoothness. */
  const onNodeResize = useCallback((nodeId, x, y, w, h) => {
    updateProcessLive(p => ({
      ...p,
      nodes: p.nodes.map(n => String(n.id) === String(nodeId) ? { ...n, x, y, w, h } : n)
    }));
  }, []);

  /** Repack lanes once resizing finishes, same pattern as onNodeMoveEnd. */
  const onNodeResizeEnd = useCallback((nodeId) => {
    updateProcess(p => {
      let nodes = p.nodes;
      if (nodeId != null) {
        nodes = nodes.map(n => {
          if (String(n.id) !== String(nodeId)) return n;
          const needed = autoNodeHeight(n, n.text);
          return needed > n.h ? { ...n, h: needed } : n;
        });
      }
      const r = repackLanes(p.lanes, nodes);
      return { ...p, lanes: r.lanes, nodes: r.nodes };
    });
  }, []);

  /** Drag an existing edge's endpoint onto a different node to reconnect it. */
  const onEdgeReconnect = useCallback((edgeIndex, end, targetNodeId, targetSide) => {
    updateProcess(p => ({
      ...p,
      edges: p.edges.map((e, i) => {
        if (i !== edgeIndex) return e;
        // a new end: its old hand-made bends no longer fit, start clean
        const { via: _v, viaFor: _f, viaHand: _h, ...clean } = e;
        const base = e.viaHand ? clean : e;
        return end === 'from'
          ? { ...base, from: targetNodeId, s: targetSide }
          : { ...base, to: targetNodeId, e: targetSide };
      })
    }), `edge-${edgeIndex}-reconnect`);
  }, []);

  // one straight line of an arrow dragged to a new place (e.g. lower, to make room)
  const onEdgeVia = useCallback((edgeIndex, via) => {
    updateProcess(p => ({
      ...p,
      // a shape made by hand is kept when boxes move later (no viaFor: the
      // bends stay where you put them and only the ends follow the boxes)
      edges: p.edges.map((e, i) => {
        if (i !== edgeIndex) return e;
        const { viaFor: _old, ...rest } = e;
        return { ...rest, via, viaHand: true };
      })
    }), `edge-${edgeIndex}-via`);
  }, []);

  const LABEL_BY_SHAPE = {
    pill: 'başlanğıc/son', rect: 'addım', diamond: 'qərar', parallelogram: 'məlumat/giriş',
    subprocess: 'alt-proses', manualinput: 'əl daxiletmə', document: 'sənəd',
    preparation: 'hazırlıq', delay: 'gecikmə', trapezoid: 'mərhələ'
  };

  function nextNodeId(nodes) {
    const used = new Set(nodes.map(n => String(n.id)));
    let n = 1;
    while (used.has(String(n))) n++;
    return n;
  }

  /**
   * Create a node in a given lane at (preferX, preferY) but nudged so it never
   * overlaps an existing node — it lands beside them with a clean gap (rule 1/3).
   * preferX/preferY are in canvas coordinates; omit to default near the lane's start.
   */
  function createNode(shape, style, laneId, preferX, preferY, nearFree) {
    const p0 = processRef.current;
    const lane0 = p0.lanes.find(l => l.id === laneId) || p0.lanes[0];
    if (!lane0) return;
    const id = nextNodeId(p0.nodes);
    const defaults = nodeDefaults(shape);
    updateProcess(p => {
      const lane = p.lanes.find(l => l.id === laneId) || p.lanes[0];
      if (!lane) return p;
      const laneNodes = p.nodes.filter(n => n.laneId === lane.id);
      const w = defaults.w, h = defaults.h;
      const startX = preferX != null ? preferX - w / 2 : 80;
      const startY = preferY != null ? preferY - h / 2 : lane.y + 20;
      let { x, y } = resolveNodePlacement(
        { x: startX, y: startY, w, h },
        laneNodes,
        { laneTop: lane.y }
      );
      if (nearFree) {
        // click-to-add: the closest free spot in the lane, so it never lands on another box
        const free = findFreeSpot({ x: startX, y: startY, w, h }, laneNodes, { laneTop: lane.y, laneBottom: lane.y + lane.h });
        if (free) ({ x, y } = free);
      }
      const node = {
        id, type: shape, style: style || 'solid', x, y, laneId: lane.id, w, h,
        text: `Yeni ${LABEL_BY_SHAPE[shape] || 'addım'}`,
        info: { general: [''] }
      };
      const newNodes = [...p.nodes, node];
      const r = repackLanes(p.lanes, newNodes);
      return { ...p, lanes: r.lanes, nodes: r.nodes };
    });
    setSelection({ kind: 'node', id });
  }

  /** Change zoom keeping one side in place: the left edge (slider, + / −), the box
   *  under the pointer (Ctrl + wheel on a box), or the left / right edge by which half
   *  of the canvas the pointer is in (Ctrl + wheel elsewhere). The new scroll position is set
   *  before the screen is drawn (layout effect below), so nothing jumps. A run
   *  of quick wheel steps keeps the first anchor until the screen catches up. */
  const zoomAnchorRef = useRef(null);
  const zoomModeRef = useRef(null);   // { mode: 'box' | 'left' | 'right', t } of the wheel gesture going on
  function zoomAround(next, at) {
    const z0 = zoomRef.current || 1;
    const z1 = Math.round(Math.min(2, Math.max(0.25, next)) * 100) / 100;
    setFitWidth(false);                           // zooming by hand leaves "Tam en"
    if (z1 === z0 && !fitWidth) return;
    const sc = containerRef.current;
    if (sc && !zoomAnchorRef.current) {
      const r = sc.getBoundingClientRect();
      // Which side stays in place when zooming:
      //  - slider and + / −: the LEFT edge (the start of the diagram stays in sight);
      //  - Ctrl + wheel / pinch ON a box: that box (zooms toward it);
      //  - Ctrl + wheel / pinch elsewhere: the left edge when the pointer is in the left half of the
      //    canvas, the right edge when it is in the right half.
      // Up and down: the wheel keeps the pointer's height, the slider and buttons keep the top.
      // One wheel / pinch gesture keeps the choice it started with: zooming moves the boxes, and
      // a box sliding under a still pointer must not switch the side half way.
      const now = Date.now();
      let mode = 'left';
      if (at) {
        const prev = zoomModeRef.current;
        if (prev && now - prev.t < 500) mode = prev.mode;
        else mode = document.elementFromPoint(at.x, at.y)?.closest?.('.node') ? 'box'
          : (at.x - r.left > sc.clientWidth / 2 ? 'right' : 'left');
        zoomModeRef.current = { mode, t: now };
      }
      const ox = mode === 'box' ? at.x - r.left : mode === 'right' ? sc.clientWidth : 0;
      const oy = at ? at.y - r.top : 0;
      zoomAnchorRef.current = { x: (sc.scrollLeft + ox) / z0, y: (sc.scrollTop + oy) / z0, ox, oy };
    }
    zoomRef.current = z1;
    setZoom(z1);
  }

  useEffect(() => {
    const sc = containerRef.current;
    if (!sc) return undefined;
    let raf = 0, idle = 0;
    // Grow: reaching the right end adds about one screen there (right only —
    // below the last lane there is nothing to put, so no room is added there).
    const check = () => {
      raf = 0;
      const z = zoomRef.current || 1;
      const canScrollX = sc.scrollWidth > sc.clientWidth + 4;
      const atRight = canScrollX && sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 24;
      if (!atRight) return;
      const maxW = (sc.clientWidth / z) * 8;
      setExtra(e => {
        const w = Math.min(maxW, e.w + sc.clientWidth / z);
        return w === e.w ? e : { w, h: 0 };
      });
    };
    // Shrink: once scrolling stops, the empty room beyond what is on screen
    // is taken back. Boxes placed out there are part of the diagram, so the
    // canvas always still fits them (the base size follows the content).
    const trim = () => {
      idle = 0;
      // never pull the room away while a box is being dragged out there
      if (interactingRef.current || document.body.classList.contains('dragging')) {
        idle = setTimeout(trim, 400);
        return;
      }
      const el = sc.querySelector('.diagram-canvas');
      if (!el) return;
      const z = zoomRef.current || 1;
      const scR = sc.getBoundingClientRect(), elR = el.getBoundingClientRect();
      // right edge of what is on screen now, in canvas units
      const viewR = (scR.left + sc.clientWidth - elR.left) / z;
      const screenW = sc.clientWidth / z;
      setExtra(e => {
        if (!e.w) return e;
        const baseW = (parseFloat(el.style.width) || 0) - e.w;
        // still out at the end -> keep one screen ahead; moved back -> none
        const keepW = viewR >= baseW - 24 ? Math.ceil(viewR - baseW + screenW) : 0;
        const w = Math.max(0, Math.min(e.w, keepW));
        return w === e.w ? e : { w, h: 0 };
      });
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
      if (idle) clearTimeout(idle);
      idle = setTimeout(trim, 350);
    };
    sc.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      sc.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
      if (idle) clearTimeout(idle);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef.current, loading]);

  // Ctrl + mouse wheel zooms the canvas too (plain wheel still scrolls).
  useEffect(() => {
    const sc = containerRef.current;
    if (!sc) return undefined;
    const onWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomAround((zoomRef.current || 1) * (e.deltaY < 0 ? 1.1 : 1 / 1.1), { x: e.clientX, y: e.clientY });
    };
    sc.addEventListener('wheel', onWheel, { passive: false });
    return () => sc.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef.current, loading]);

  /** Which lane is currently centered in the scroll viewport. */
  function viewportLaneId() {
    const p = processRef.current;
    if (!p || !p.lanes.length) return null;
    const scroller = containerRef.current?.querySelector('.diagram-canvas')?.parentElement;
    const canvasEl = containerRef.current?.querySelector('.diagram-canvas');
    if (!scroller || !canvasEl) return p.lanes[0].id;
    const scRect = scroller.getBoundingClientRect();
    const cvRect = canvasEl.getBoundingClientRect();
    // Y in canvas coords at the vertical middle of the visible area.
    const midCanvasY = ((scRect.top + scRect.height / 2) - cvRect.top) / (zoomRef.current || 1);
    let best = p.lanes[0];
    for (const lane of p.lanes) {
      if (midCanvasY >= lane.y && midCanvasY < lane.y + lane.h) { best = lane; break; }
    }
    return best.id;
  }

  /* Where the pointer last rested on the canvas (canvas coordinates). Only a pause or a
     click counts, so the quick trip to the side panel does not move the spot to the edge. */
  const restRef = useRef(null);
  useEffect(() => {
    const sc = containerRef.current;
    if (!sc) return undefined;
    let timer = 0, pending = null;
    const commit = (cx, cy) => {
      const canvasEl = sc.querySelector('.diagram-canvas');
      if (!canvasEl) return;
      const r = canvasEl.getBoundingClientRect();
      const z = zoomRef.current || 1;
      restRef.current = { x: (cx - r.left) / z, y: (cy - r.top) / z };
    };
    const onMove = (e) => {
      pending = { x: e.clientX, y: e.clientY };
      clearTimeout(timer);
      timer = setTimeout(() => { if (pending) commit(pending.x, pending.y); }, 160);
    };
    const onDown = (e) => { clearTimeout(timer); pending = null; commit(e.clientX, e.clientY); };
    const onLeave = () => { clearTimeout(timer); pending = null; };
    sc.addEventListener('mousemove', onMove, { passive: true });
    sc.addEventListener('mousedown', onDown, { passive: true });
    sc.addEventListener('mouseleave', onLeave, { passive: true });
    return () => {
      clearTimeout(timer);
      sc.removeEventListener('mousemove', onMove);
      sc.removeEventListener('mousedown', onDown);
      sc.removeEventListener('mouseleave', onLeave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef.current, loading]);

  /** Spot (canvas coordinates) for a box added from the side panel: where the pointer
   *  last rested, if that is still on screen, else the middle of what is on screen. */
  function addSpot() {
    const sc = containerRef.current;
    const canvasEl = sc?.querySelector('.diagram-canvas');
    if (!sc || !canvasEl) return null;
    const s = sc.getBoundingClientRect();
    const c = canvasEl.getBoundingClientRect();
    const z = zoomRef.current || 1;
    const rest = restRef.current;
    if (rest) {
      const sx = c.left + rest.x * z, sy = c.top + rest.y * z;
      if (sx > s.left + 24 && sx < s.right - 24 && sy > s.top + 24 && sy < s.bottom - 24) return rest;
    }
    return { x: (s.left + s.width / 2 - c.left) / z, y: (s.top + s.height / 2 - c.top) / z };
  }

  /** Sidebar CLICK: add the shape where you were looking (pointer spot, else the middle of the view). */
  const onAddShape = useCallback((shape, style) => {
    const p = processRef.current;
    if (!p?.lanes.length) { alert('Əvvəlcə bir panel əlavə edin.'); return; }
    const spot = addSpot();
    if (!spot) { createNode(shape, style, viewportLaneId()); return; }
    let lane = p.lanes[p.lanes.length - 1];
    for (const l of p.lanes) {
      if (spot.y < l.y + l.h) { lane = l; break; }
    }
    createNode(shape, style, lane.id, spot.x, spot.y, true);
    /* eslint-disable-next-line */
  }, []);

  /** Canvas DROP: add the shape at the drop point, in the lane under it. */
  const onCanvasDropShape = useCallback((shape, style, canvasX, canvasY) => {
    const p = processRef.current;
    if (!p?.lanes.length) { alert('Əvvəlcə bir panel əlavə edin.'); return; }
    let laneId = p.lanes[0].id;
    for (const lane of p.lanes) {
      if (canvasY >= lane.y && canvasY < lane.y + lane.h) { laneId = lane.id; break; }
    }
    createNode(shape, style, laneId, canvasX, canvasY);
    /* eslint-disable-next-line */
  }, []);

  /** Fix 11: archive the whole diagram from inside the editor sidebar. */
  const onArchiveDiagram = useCallback(async () => {
    if (!process) return;
    if (!confirm(`"${process.title}" diaqramını arxivə köçürmək istəyirsiniz?`)) return;
    try {
      if (dirty) await api.updateProcess(process.id, process).catch(() => {});
      await api.archiveProcess(process.id);
      localStorage.removeItem(DRAFT_KEY(processId));
      localStorage.removeItem(DRAFT_TS_KEY(processId));
      onBack();
    } catch (e) {
      alert('Arxivə köçürülə bilmədi: ' + e.message);
    }
    /* eslint-disable-next-line */
  }, [process, dirty]);

  /* ===================== Təqdimat (presentation) ===================== */
  // Every node walked in ascending id order (numeric-aware).
  const presentOrder = useMemo(() => {
    if (!process) return [];
    return [...process.nodes].sort((a, b) => {
      const na = Number(a.id), nb = Number(b.id);
      if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
      return String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
    });
  }, [process?.nodes]);
  const presentOrderRef = useRef(presentOrder);
  useEffect(() => { presentOrderRef.current = presentOrder; }, [presentOrder]);

  function findScroller() {
    const canvasEl = containerRef.current?.querySelector('.diagram-canvas');
    return { canvasEl, scroller: canvasEl?.parentElement || null };
  }
  function scrollNodeIntoView(node, smooth = true) {
    const { canvasEl, scroller } = findScroller();
    if (!canvasEl || !scroller || !node) return;
    // Work in the scroller's own coordinate space via bounding rects, so this
    // is correct regardless of what the canvas' offsetParent happens to be.
    const cv = canvasEl.getBoundingClientRect();
    const sc = scroller.getBoundingClientRect();
    const z = zoomRef.current || 1;
    const nodeLeftInContent = (cv.left - sc.left) + scroller.scrollLeft + (node.x || 0) * z;
    const nodeTopInContent = (cv.top - sc.top) + scroller.scrollTop + (node.y || 0) * z;
    const left = nodeLeftInContent + (node.w || 0) * z / 2 - scroller.clientWidth / 2;
    const top = nodeTopInContent + (node.h || 0) * z / 2 - scroller.clientHeight / 2;
    scroller.scrollTo({
      left: Math.max(0, left), top: Math.max(0, top),
      behavior: smooth ? 'smooth' : 'auto'
    });
  }
  function nodeScreenRect(node) {
    const { canvasEl } = findScroller();
    if (!canvasEl || !node) return null;
    const r = canvasEl.getBoundingClientRect();
    const z = zoomRef.current || 1;
    return {
      left: r.left + (node.x || 0) * z, top: r.top + (node.y || 0) * z,
      right: r.left + ((node.x || 0) + (node.w || 0)) * z,
      bottom: r.top + ((node.y || 0) + (node.h || 0)) * z,
      width: (node.w || 0) * z, height: (node.h || 0) * z
    };
  }

  function startPresentation() {
    if (!process || !process.nodes.length) return;
    setEditMode(false);
    setFitWidth(false);
    setPanelOpen(false);
    setSelectedIds([]);
    setSelection(null);
    setModalAnchorRect(null);
    setPresentPopup(false);
    setPresentIndex(0);
    setPresentPlaying(true);
    setPresenting(true);
  }
  const exitPresentation = useCallback(() => {
    setPresenting(false);
    setPresentPlaying(false);
    setPresentPopup(false);
    setSelection(null);
    setModalAnchorRect(null);
  }, []);
  const presentGoto = useCallback((i) => {
    const n = presentOrderRef.current.length;
    if (!n) return;
    setPresentIndex(Math.max(0, Math.min(n - 1, i)));
  }, []);
  const presentNext = useCallback(() => {
    setPresentIndex(i => {
      const last = presentOrderRef.current.length - 1;
      if (i >= last) { setPresentPlaying(false); return i; }
      return i + 1;
    });
  }, []);
  const presentPrev = useCallback(() => setPresentIndex(i => Math.max(0, i - 1)), []);
  const presentRestart = useCallback(() => { setPresentIndex(0); setPresentPlaying(true); }, []);
  const presentTogglePlay = useCallback(() => {
    setPresentPlaying(p => {
      // Pressing play again after the deck finished restarts from the top.
      if (!p && presentIndex >= presentOrderRef.current.length - 1) { setPresentIndex(0); return true; }
      return !p;
    });
  }, [presentIndex]);

  // Drive each step: spotlight the node, scroll to it, then reveal the popup.
  useEffect(() => {
    if (!presenting) return;
    const node = presentOrder[presentIndex];
    if (!node) return;
    setPresentPopup(false);
    setSelection({ kind: 'node', id: node.id, menu: false });
    setModalAnchorRect(null);
    scrollNodeIntoView(node, true);
    const t = setTimeout(() => {
      setModalAnchorRect(nodeScreenRect(node));
      setPresentPopup(true);
    }, 560);
    return () => clearTimeout(t);
    /* eslint-disable-next-line */
  }, [presenting, presentIndex]);

  // Auto-advance while playing; stop when the last node is reached.
  useEffect(() => {
    if (!presenting || !presentPlaying) return;
    if (presentIndex >= presentOrder.length - 1) { setPresentPlaying(false); return; }
    const t = setTimeout(() => setPresentIndex(i => i + 1), presentDwell);
    return () => clearTimeout(t);
    /* eslint-disable-next-line */
  }, [presenting, presentPlaying, presentIndex, presentOrder.length, presentDwell]);

  // Keyboard: Esc exits, ←/→ step, Space toggles play.
  useEffect(() => {
    if (!presenting) return;
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); exitPresentation(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setPresentPlaying(false); presentNext(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setPresentPlaying(false); presentPrev(); }
      else if (e.key === ' ') { e.preventDefault(); presentTogglePlay(); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presenting, exitPresentation, presentNext, presentPrev, presentTogglePlay]);

  const presentCurrent = presenting ? presentOrder[presentIndex] : null;
  // 2.0: a diagram taller than it is wide gets the step track beside the bar when it stands on the right
  const presentTall = useMemo(() => {
    if (!presenting || !process) return false;
    const w = Math.max(0, ...(process.nodes || []).map(n => (n.x || 0) + (n.w || 0)));
    const h = Math.max(0, ...(process.lanes || []).map(l => (l.y || 0) + (l.h || 0)), ...(process.nodes || []).map(n => (n.y || 0) + (n.h || 0)));
    return h > w;
  }, [presenting, process]);
  const showModal = presenting
    ? (presentShowPopup && presentPopup && !!presentCurrent)
    : (!editMode && selection?.kind === 'node' && process);

  // Commit the inline counter edit: jump to that 1-based position in the walk.
  const presentJumpCommit = useCallback(() => {
    setPresentJumpDraft(draft => {
      if (draft != null && draft !== '') {
        const n = presentOrderRef.current.length;
        const pos = Math.max(1, Math.min(n, parseInt(draft, 10) || 1));
        setPresentPlaying(false);
        setPresentIndex(pos - 1);
      }
      return null;
    });
  }, []);

  /* ===================== AI köməkçi ===================== */
  // A trimmed snapshot of the diagram: enough for the model to reason about
  // ids, lanes and wiring, without shipping x/y/w/h it must never invent.
  function aiContext() {
    const p = processRef.current;
    return {
      view: 'diagram',
      role,
      unsavedChanges: dirty,
      editMode,
      diagram: p ? {
        id: p.id,
        title: p.title,
        subtitle: p.subtitle || '',
        groupId: p.groupId ?? null,
        lanes: (p.lanes || []).map(l => ({ id: l.id, label: l.label })),
        nodes: (p.nodes || []).map(n => ({
          id: n.id,
          type: n.type,
          style: n.style || 'solid',
          laneId: n.laneId,
          text: n.text,
          general: n.info?.general?.filter(Boolean) || [],
          risks: n.info?.risks?.filter(Boolean) || []
        })),
        edges: (p.edges || []).map(e => ({ from: e.from, to: e.to, s: e.s, e: e.e, dashed: !!e.dashed, label: e.label || '' }))
      } : null,
      hint: 'Bu, açıq diaqramın redaktə ekranıdır. Dəyişikliklər lokaldır — serverə yazmaq üçün "save" action-ı lazımdır.'
    };
  }

  // Picture of the diagram as it is right now (unsaved edits included), so the
  // assistant can look at layout, crossings and lane fit — not just the JSON.
  async function aiSnapshot() {
    const p = processRef.current;
    if (!p) throw new Error('Diaqram açıq deyil');
    const { svg, width, height } = buildDiagramSvg(p);
    const safe = String(p.title || 'diaqram').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'diaqram';
    return svgToAttachment(svg, { width, height, name: `${safe}.png` });
  }

  async function runAiActions(actions) {
    const log = [];
    // new steps can be named by the model ("ref"), so arrows in the same batch reach them
    const refs = new Map();
    const idOf = (v) => (v != null && refs.has(String(v)) ? refs.get(String(v)) : v);
    // steps whose arrows must be drawn again when the batch is done (1.8.29): the model only
    // edits the data, it cannot see where boxes land, so their arrows are routed here
    const touched = new Set();
    // Anything that mutates the diagram goes through updateProcess(), so every
    // AI edit lands in the undo stack and Ctrl+Z takes it back.
    for (let a of actions) {
      switch (a.type) {
        case 'generate_diagram': {
          // laid out by ELK + libavoid, like every diagram Gemini makes
          const built = await laidOutForAction(a, buildFromSpec);
          updateProcess(p => ({
            ...p,
            lanes: built.lanes,
            nodes: built.nodes,
            edges: built.edges,
            width: built.width,
            height: built.height
          }), null);
          setSelection(null);
          setSelectedIds([]);
          if (!editMode) setEditMode(true);
          log.push(`Diaqram quruldu: ${built.lanes.length} panel, ${built.nodes.length} node, ${built.edges.length} əlaqə. Ctrl+Z ilə geri ala bilərsiniz.`);
          break;
        }
        case 'add_lane': {
          updateProcess(p => {
            const lane = { id: newLaneId(p.lanes), label: a.label || 'Yeni panel', y: 0, h: LANE_MIN_H };
            const r = repackLanes([...p.lanes, lane], p.nodes);
            return { ...p, lanes: r.lanes, nodes: r.nodes };
          });
          log.push(`Panel əlavə edildi: "${a.label}"`);
          break;
        }
        case 'delete_lane': {
          const lane = findLane(processRef.current?.lanes, a.laneId);
          if (!lane) { log.push('Panel tapılmadı.'); break; }
          updateProcess(p => {
            const gone = new Set(p.nodes.filter(n => n.laneId === lane.id).map(n => String(n.id)));
            const nodes = p.nodes.filter(n => n.laneId !== lane.id);
            const edges = p.edges.filter(e => !gone.has(String(e.from)) && !gone.has(String(e.to)));
            const r = repackLanes(p.lanes.filter(l => l.id !== lane.id), nodes);
            return { ...p, lanes: r.lanes, nodes: r.nodes, edges };
          });
          log.push(`Panel silindi: "${lane.label}"`);
          break;
        }
        case 'add_node': {
          const p0 = processRef.current;
          if (!p0?.lanes?.length) { log.push('Əvvəlcə panel əlavə edin.'); break; }
          const lane = findLane(p0.lanes, a.lane ?? a.laneId) || p0.lanes[0];
          // The model reaches for names like "rectangle" / "decision"; an
          // unknown type renders as nothing on the canvas, so normalise it the
          // same way the diagram builder does.
          const shape = safeShape(a.shape);
          const style = safeStyle(a.style);
          const text = a.text || 'Yeni addım';
          const def = nodeDefaults(shape);
          // the document's own number when the model gives one that is still free
          const want = a.id != null && /^(\d+|[A-Z])(\.\d+)*$/i.test(String(a.id))
            && !p0.nodes.some(n => String(n.id) === String(a.id)) ? String(a.id) : null;
          const id = want ? (/^\d+$/.test(want) ? Number(want) : want) : nextFreeNodeId(p0.nodes);
          if (a.ref != null) refs.set(String(a.ref), id);
          // next to the step it follows (after / from), not at the far end of the lane
          const after = p0.nodes.find(n => String(n.id) === String(idOf(a.after ?? a.from ?? a.next_to)));
          let h = def.h;
          try { h = autoNodeHeight({ type: shape, style, w: def.w }, text); } catch { /* default */ }
          updateProcess(p => {
            const l = p.lanes.find(x => x.id === lane.id) || p.lanes[0];
            const laneNodes = p.nodes.filter(n => n.laneId === l.id);
            // Land it to the right of whatever is already in the lane, then let
            // the shared placement helper clear any leftover overlap.
            const startX = after
              ? after.x + after.w + 70
              : laneNodes.length
                ? Math.max(...laneNodes.map(n => n.x + n.w)) + 70
                : 85;
            // in the same row as the step it follows when that is in this lane
            const startY = after && after.laneId === l.id ? after.y + (after.h - h) / 2 : l.y + 30;
            let { x, y } = resolveNodePlacement(
              { x: startX, y: startY, w: def.w, h },
              laneNodes,
              { laneTop: l.y }
            );
            // the nearest spot where it touches no other box (the lane grows if it must)
            const free = findFreeSpot({ x: startX, y: startY, w: def.w, h }, laneNodes, { laneTop: l.y, laneBottom: l.y + l.h });
            if (free) ({ x, y } = free);
            const info = { general: (a.general?.length ? a.general : ['']) };
            if (a.risks?.length) info.risks = a.risks;
            const node = { id, type: shape, style, x, y, laneId: l.id, w: def.w, h, text, info };
            const r = repackLanes(p.lanes, [...p.nodes, node]);
            return { ...p, lanes: r.lanes, nodes: r.nodes };
          });
          touched.add(String(id));
          // "after" also means an arrow from that step, unless the model draws its own
          if (after && a.connect !== false && !actions.some(x => x.type === 'add_edge' && String(idOf(x.to)) === String(a.ref ?? id))) {
            const { s: ps, t: pt } = portsFor(after, { x: after.x + after.w + 70, y: after.y, w: def.w, h });
            updateProcess(p => ({ ...p, edges: [...p.edges, { from: after.id, to: id, s: ps, e: pt, dashed: false }] }));
            touched.add(String(after.id));
          }
          setSelection({ kind: 'node', id });
          log.push(`Node #${id} əlavə edildi: "${text}"`);
          break;
        }
        case 'update_node': {
          a = { ...a, nodeId: idOf(a.nodeId) };
          touched.add(String(a.nodeId));
          const exists = (processRef.current?.nodes || []).some(n => String(n.id) === String(a.nodeId));
          if (!exists) { log.push(`Node #${a.nodeId} tapılmadı.`); break; }
          updateProcess(p => ({
            ...p,
            nodes: p.nodes.map(n => {
              if (String(n.id) !== String(a.nodeId)) return n;
              const next = { ...n };
              if (a.shape) next.type = safeShape(a.shape);
              if (a.style) next.style = safeStyle(a.style);
              if (a.text != null) {
                next.text = a.text;
                try { next.h = autoNodeHeight(next, a.text); } catch { /* keep height */ }
              }
              if (a.general || a.risks) {
                next.info = { ...(n.info || {}) };
                if (a.general) next.info.general = a.general.length ? a.general : [''];
                if (a.risks) next.info.risks = a.risks;
              }
              return next;
            })
          }));
          log.push(`Node #${a.nodeId} yeniləndi.`);
          break;
        }
        case 'delete_node': {
          a = { ...a, nodeId: idOf(a.nodeId) };
          // the arrows of its neighbours go round a box that is no longer there
          for (const e of processRef.current?.edges || []) {
            if (String(e.from) === String(a.nodeId)) touched.add(String(e.to));
            if (String(e.to) === String(a.nodeId)) touched.add(String(e.from));
          }
          updateProcess(p => ({
            ...p,
            nodes: p.nodes.filter(n => String(n.id) !== String(a.nodeId)),
            edges: p.edges.filter(e => String(e.from) !== String(a.nodeId) && String(e.to) !== String(a.nodeId))
          }));
          setSelection(null);
          log.push(`Node #${a.nodeId} silindi.`);
          break;
        }
        case 'add_edge': {
          const p0 = processRef.current;
          const from = p0?.nodes.find(n => String(n.id) === String(idOf(a.from)));
          const to = p0?.nodes.find(n => String(n.id) === String(idOf(a.to)));
          if (!from || !to) { log.push('Ox üçün node tapılmadı.'); break; }
          // Ports come from the real geometry, not from the model's guess.
          const { s, t } = portsFor(from, to);
          updateProcess(p => {
            const dup = p.edges.some(e => String(e.from) === String(from.id) && String(e.to) === String(to.id));
            if (dup) return p;
            const edge = { from: from.id, to: to.id, s, e: t, dashed: !!a.dashed };
            if (a.label) edge.label = a.label;
            return { ...p, edges: [...p.edges, edge] };
          });
          touched.add(String(from.id)); touched.add(String(to.id));
          log.push(`Ox: #${from.id} → #${to.id}`);
          break;
        }
        case 'delete_edge': {
          updateProcess(p => ({
            ...p,
            edges: p.edges.filter(e => !(String(e.from) === String(idOf(a.from)) && String(e.to) === String(idOf(a.to))))
          }));
          log.push(`Ox silindi: #${a.from} → #${a.to}`);
          break;
        }
        case 'set_title': {
          updateProcess(p => ({
            ...p,
            ...(a.title != null ? { title: a.title } : {}),
            ...(a.subtitle != null ? { subtitle: a.subtitle } : {})
          }));
          log.push('Başlıq yeniləndi. (Siyahıdakı ad "Yadda saxla"dan sonra yenilənir.)');
          break;
        }
        case 'relayout': {
          // the whole map in clean flow columns, every arrow drawn fresh (Ctrl+Z takes it back)
          const t = await tidyDiagram(processRef.current);
          updateProcess(p => ({ ...p, lanes: t.lanes, nodes: t.nodes, edges: t.edges, width: Math.max(p.width || 0, t.width), height: t.height }), 'relayout');
          log.push('Diaqram səliqəyə salındı: addımlar axın sırası ilə sütunlara düzüldü, oxlar yenidən çəkildi. Ctrl+Z ilə geri ala bilərsiniz.');
          break;
        }
        case 'tidy_edges': {
          // libavoid, the boxes stay where they are
          const edges = await tidyEdgesAvoid(processRef.current, { portsFor, fallback: tidyEdges });
          updateProcess(p => ({ ...p, edges }), 'tidy-edges');
          log.push('Bütün oxlar səliqəyə salındı (kəsişmə və üst-üstə düşmə olmadan). Ctrl+Z ilə geri ala bilərsiniz.');
          break;
        }
        case 'save':
          await save();
          log.push('Yadda saxlanıldı.');
          break;
        case 'present':
          setAiOpen(false);
          startPresentation();
          log.push('Təqdimat başladı.');
          break;
        case 'archive_diagram':
          await onArchiveDiagram();
          return log;
        case 'export_diagram': {
          // the same downloads as the diagram's own "Paylaş" panel (PDF / JSON), plus Visio
          const fmt = ({ vsdx: 'visio', vsd: 'visio' })[String(a.format || 'pdf').toLowerCase()] || String(a.format || 'pdf').toLowerCase();
          // another diagram named by id: downloaded from the server; otherwise the open one
          const p = a.processId != null && String(a.processId) !== String(processId)
            ? await api.getProcess(a.processId)
            : processRef.current;
          if (!p) throw new Error('Diaqram açıq deyil.');
          if (fmt === 'pdf') exportDiagramToPdf(p, { orientation: a.orientation === 'portrait' ? 'portrait' : 'landscape' });
          else if (fmt === 'json') exportDiagramToJson(p);
          else if (fmt === 'visio') downloadBlob(await diagramToVsdx(p, { split: a.split !== false && a.onePage !== true }), `${safeFileName(p.title || 'diaqram')}.vsdx`);
          else throw new Error(`"${a.format}" formatı yoxdur. Olar: PDF, JSON, Visio.`);
          log.push(`"${p.title}" ${fmt === 'visio' ? 'Visio' : fmt.toUpperCase()} olaraq yükləndi${fmt === 'pdf' ? ' (çap pəncərəsində "PDF kimi saxla" seçin)' : ''}.`);
          break;
        }
        case 'export_folder':
          throw new Error('Qovluğu yükləmək İş axışları siyahısında olur: oraya keçin və yenidən deyin (və ya qovluğun "Yüklə" düyməsini basın).');
        case 'rename_diagram':
        case 'move_diagram': {
          const r = await moveRenameAction(a, { currentId: processId });
          if (typeof r === 'string') { log.push(r); break; }
          // the open diagram: keep the screen in step, so the next save does not undo it
          if (String(r.id) === String(processId)) {
            setProcess(p => (p ? {
              ...p,
              ...(r.title ? { title: r.title } : {}),
              ...(a.subtitle != null ? { subtitle: a.subtitle } : {}),
              ...(r.groupId != null ? { groupId: r.groupId } : {})
            } : p));
          }
          log.push(r.line);
          break;
        }
        case 'merge_diagrams': {
          // save first: the join reads the diagrams from the server
          if (dirty && !isViewer) { try { await save({ auto: true }); } catch { /* joined from the last save */ } }
          const r = await mergeDiagramsAction(a, { currentId: processId });
          log.push(r.line);
          if (onOpenProcess) setTimeout(() => onOpenProcess(r.process.id), 0);
          return log;
        }
        case 'create_diagram': {
          // a NEW diagram asked for while this one is open: made in the named folder (or this
          // diagram's folder), then opened
          const r = await createDiagramAction(a, { fallbackGroupId: process?.groupId ?? null });
          log.push(`Diaqram yaradıldı: "${r.process.title}", "${r.groupName}" qovluğunda, ${r.nodes} node, ${r.edges} əlaqə`);
          if (onOpenProcess) setTimeout(() => onOpenProcess(r.process.id), 0);
          return log;
        }
        case 'logout':
          logout();
          return log;
        default:
          log.push(`Naməlum əməliyyat: ${a.type}`);
      }
    }
    if (touched.size) {
      // arrows of the changed steps: best sides for where the boxes really are, old bends dropped
      // (the canvas draws a clean path round the boxes for an arrow without bends)
      updateProcess(p => {
        let routed = p.edges;
        try { routed = chooseSides(p); } catch { /* keep sides */ }
        const hit = (e) => touched.has(String(e.from)) || touched.has(String(e.to));
        return {
          ...p,
          edges: p.edges.map((e, i) => {
            // bends drawn by hand stay as the user made them
            if (!hit(e) || e.viaHand) return e;
            const { via: _old, ...rest } = routed[i] || e;
            return rest;
          })
        };
      }, 'ai-route');
    }
    return log;
  }

  // "Tam en" is just a zoom: the one that fits the whole diagram on screen. The
  // canvas, the slider, cursors and Ctrl+wheel all use this same number.
  const fitZoom = (() => {
    if (!fitWidth || editMode || !process) return null;
    const dims = canvasDims(process);
    const availW = Math.max(0, containerW - 32), availH = Math.max(0, containerH - 32);
    if (!dims.w || !dims.h || !availW || !availH) return null;
    return Math.max(0.1, Math.floor(Math.min(1, availW / dims.w, availH / dims.h) * 100) / 100);
  })();
  const viewZoom = fitZoom ?? zoom;
  const rulerState = useRulers();
  const showRulers = !isViewer && editMode && !!process && rulerState.rulers;   // 2.2.30
  zoomRef.current = viewZoom;
  // after a zoom step, put the anchored point back under the pointer / top-left corner
  // before the screen is drawn
  useLayoutEffect(() => {
    const a = zoomAnchorRef.current;
    zoomAnchorRef.current = null;
    const sc = containerRef.current;
    if (!a || !sc) return;
    sc.scrollLeft = a.x * viewZoom - a.ox;
    sc.scrollTop = a.y * viewZoom - a.oy;
  }, [viewZoom]);

  return (
    <>
      <div className={`topbar tb-edit ${presenting ? 'is-hidden' : ''}`}>
        <div className="top-left">
          {/* 1.9.42 (design A): Geri is its own box; the title box shows folder, number and name and opens the list */}
          <button className="pill-chip back-chip dsw-back" onClick={onBack} title="Geri" aria-label="Geri">
            <ChevronLeft size={16} />
          </button>
          {!onOpenProcess && <span className="dsw-title-btn static"><b className="dsw-name">{process?.title || '...'}</b></span>}
          {onOpenProcess && (
            <DiagramSwitcher
              processId={processId}
              title={process?.title}
              onOpen={async id => {
                // finish a pending save first (saving is instant, this only waits for one in flight)
                if (!isViewer && dirty) { try { await save({ auto: true }); } catch { /* the draft stays in this browser */ } }
                onOpenProcess(id);
              }}
            />
          )}
        </div>

        <LogoFull />

        <div className="top-right">
          {!editMode && (
            <button
              className={`pill-chip edit-chip nospace ${fitWidth ? 'active' : ''}`}
              onClick={() => {
                if (fitWidth) { zoomRef.current = 1; setZoom(1); setFitWidth(false); return; }
                setFitWidth(true);
                const sc = containerRef.current;
                if (sc) { sc.scrollLeft = 0; sc.scrollTop = 0; }
              }}
              title={fitWidth ? 'Klassik görünüş' : 'Tam en (ekrana sığdır)'}
            >
              {fitWidth ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              <span>{fitWidth ? t('topbar.fullwidth_off', 'Klassik') : t('topbar.fullwidth_on', 'Tam en')}</span>
            </button>
          )}

          {!isViewer && editMode && !panelOpen && (
            <button
              className="pill-chip edit-chip nospace"
              onClick={() => setPanelOpen(true)}
              title="Paneli aç"
            >
              <PanelRightOpen size={16} />
              <span>{t('topbar.panel', 'Panel')}</span>
            </button>
          )}

          {!isViewer && editMode && (
            <div className="history-group">
              {/* save state, undo, redo: one group (edit mode) */}
              <SaveStatus saving={saving} dirty={dirty} error={saveError} savedAt={savedAt} />
              <button
                className="hist-btn"
                onClick={undo}
                disabled={!histMeta.canUndo}
                title="Geri al (Ctrl+Z)"
              >
                <Undo2 size={16} />
              </button>
              <button
                className="hist-btn"
                onClick={redo}
                disabled={!histMeta.canRedo}
                title="İrəli al (Ctrl+Shift+Z)"
              >
                <Redo2 size={16} />
              </button>
            </div>
          )}

          {!isViewer && editMode && <span className="tb-sep" aria-hidden="true" />}

          <AiButton active={aiOpen} onClick={() => setAiOpen(v => !v)} />

          {/* the notification bell sits with the AI button (icon tools), before the text buttons */}
          {!isViewer && editMode && (
            <SaveReminder editMode={editMode} dirty={dirty} onSave={save} />
          )}
          {/* 2.2.30: rulers, guide lines, magnet, grid */}
          {!isViewer && editMode && process && (
            <RulerButton guideCount={guidesOf(process).v.length + guidesOf(process).h.length}
              onClearGuides={() => updateProcess(p => ({ ...p, guides: { v: [], h: [] } }), 'guides-clear')} />
          )}

          <span className="tb-sep" aria-hidden="true" />

          {process && process.nodes.length > 0 && (
            <button
              className="pill-chip present-chip nospace edit-chip"
              onClick={startPresentation}
              title="Təqdimat rejimi — addımları avtomatik göstər"
            >
              <MonitorPlay size={16} />
              <span>{t('topbar.presentation', 'Təqdimat')}</span>
            </button>
          )}

          {!isViewer && editMode && (
            saveError ? (
              <button
                className="pill-chip save-chip save-failed"
                onClick={() => save()}
                title={saveError}
              >
                <AlertCircle size={16} />
                <span>{t('topbar.saveFailed', 'Saxlanmadı, yenidən cəhd et')}</span>
              </button>
            ) : null
          )}

          {!isViewer && (
            <button className="pill-chip edit-chip nospace" onClick={toggleEdit}>
              {editMode ? <Eye size={16} /> : <Edit3 size={16} />}
              <span>{editMode ? t('topbar.view', 'Baxış') : t('topbar.edit', 'Redaktə et')}</span>
            </button>
          )}

          {process && (
            <div className="topbar-status">
              <StatusControl value={status} editable={isAdmin} onChange={changeStatus} size={15} />
            </div>
          )}

          {/* no Çıxış on the İş axışları pages (owner's wish); logging out is on the main page */}
        </div>
      </div>

      {isAdmin && !presenting && (
        <AiBinding
          context={aiContext}
          runActions={runAiActions}
          snapshot={aiSnapshot}
          suggestions={[
            'Bu diaqramı izah et',
            'SSO girişi üçün proses diaqramı qur',
            'Sonuncu addımdan sonra təsdiq mərhələsi əlavə et',
            'Riskləri olmayan node-ları tap',
            'Diaqramdakı məntiqi boşluqları və bağlanmamış budaqları yoxla'
          ]}
        />
      )}

      {laneRename != null && process?.lanes[laneRename] && (
        <NameModal
          heading={tByText('Paneli adlandır')}
          nameLabel={tByText('Panel adı')}
          name0={process.lanes[laneRename].label || ''}
          onClose={() => setLaneRename(null)}
          onSave={({ name }) => {
            const idx = laneRename;
            updateProcess(p => {
              const lanes = p.lanes.map((l, i) => (i === idx ? { ...l, label: String(name || '').trim() || l.label } : l));
              const r = repackLanes(lanes, p.nodes);
              return { ...p, lanes: r.lanes, nodes: r.nodes };
            }, `lane-${idx}-label`);
            setLaneRename(null);
          }}
        />
      )}

      {savedElsewhere && !presenting && (
        <div className="draft-banner">
          <span className="draft-banner-icon"><AlertCircle size={16} /></span>
          <div className="draft-banner-text">
            <span className="draft-banner-title">{savedElsewhere.name} {tByText('bu diaqramı yadda saxladı')}</span>
            <span className="draft-banner-time">{tByText('Sizin yadda saxlanmamış dəyişiklikləriniz var')}</span>
          </div>
          <div className="draft-banner-actions">
            <button className="draft-btn primary" onClick={async () => { if (await takeServerVersion()) setSavedElsewhere(null); }}>
              {tByText('Onun versiyasını aç')}
            </button>
            <button className="draft-btn" onClick={() => setSavedElsewhere(null)}>{tByText('Mənimkini saxla')}</button>
          </div>
        </div>
      )}
      {freshFrom && !savedElsewhere && !presenting && (
        <div className="draft-banner saved-live" role="status">
          <span className="draft-banner-icon ok"><CheckCircle2 size={16} /></span>
          <span className="draft-banner-title">{freshFrom} {tByText('dəyişiklikləri yadda saxladı, ekranınız yeniləndi')}</span>
        </div>
      )}

      {!isViewer && hasDraft && !editMode && !presenting && !savedElsewhere && (
        <div className="draft-banner">
          <span className="draft-banner-icon"><AlertCircle size={16} /></span>
          <div className="draft-banner-text">
            <span className="draft-banner-title">{tByText('Saxlanılmamış dəyişikliklər var')}</span>
            {draftTs && (
              <span className="draft-banner-time">
                <Clock size={12} /> {tByText('Son dəyişiklik:')} {formatDraftTime(draftTs)}
              </span>
            )}
          </div>
          <div className="draft-banner-actions">
            <button className="draft-btn primary" onClick={() => { setEditMode(true); setPanelOpen(true); }}>
              {tByText('Redaktəyə davam et')}
            </button>
            <button className="draft-btn" onClick={discardDraft}>{tByText('Ləğv et')}</button>
          </div>
        </div>
      )}

      <div className={`diagram-wrap ${editMode ? 'edit-mode' : ''} ${presenting ? 'presenting' : ''}`}>
        <div className="diagram-main" style={themeVars(process)}>
          {showRulers && (
            <Rulers containerRef={containerRef} topInset={panelOpen ? navbarH - 60 : 0} zoom={viewZoom} editable
              selRect={selection?.kind === 'node' ? (process.nodes.find(n => String(n.id) === String(selection.id)) || null) : null}
              onAddGuide={(axis, pos) => updateProcess(p => { const g = guidesOf(p); return { ...p, guides: { ...g, [axis]: [...g[axis], pos] } }; }, `guide-add-${Date.now()}`)} />
          )}
          <div
            className={`diagram-container ${fitWidth && !editMode ? 'fit' : ''} ${!isViewer && editMode && panelOpen ? (sidebarOpen ? 'sb-open' : 'sb-shut') : ''} ${showRulers ? 'has-rulers' : ''}`}
            ref={containerRef}
            style={!isViewer && editMode && panelOpen
              ? { paddingTop: navbarH - 60 + (showRulers ? 21 : 0), marginRight: sidebarOpen ? 400 : undefined }
              : (showRulers ? { paddingTop: 37 } : undefined)}
          >
            {loading && (
              <div className="empty-state"><Loader2 size="page" label="Yüklənir..." /></div>
            )}
            {error && !loading && (
              <div className="empty-state error">{error}</div>
            )}
            {!loading && !error && process && (() => {
              const fit = fitZoom != null;
              const canvas = (
                <DiagramCanvas
                  process={process}
                  onGuides={(fn, tag) => updateProcess(p => ({ ...p, guides: fn(guidesOf(p)) }), tag)}
                  onInk={(fn, tag) => updateProcess(p => ({ ...p, ink: fn(Array.isArray(p.ink) ? p.ink : []) }), tag)}
                  selectedNodeId={editMode && selection?.kind === 'node' ? selection.id : null}
                  selectedEdgeId={editMode && selection?.kind === 'edge' ? selection.id : null}
                  modalNodeId={!editMode && selection?.kind === 'node' ? selection.id : null}
                  editMode={!isViewer && editMode}
                  onNodeClick={onNodeClick}
                  onLaneClick={onLaneClick}
                  onEdgeClick={onEdgeClick}
                  onNodeMove={onNodeMove}
                  onNodeMoveEnd={onNodeMoveEnd}
                  onCreateEdge={onCreateEdge}
                  onNodeTextChange={onNodeTextChange}
                  onEdgeLabelChange={onEdgeLabelChange}
                  onNodeResize={onNodeResize}
                  onNodeResizeEnd={onNodeResizeEnd}
                  onEdgeReconnect={onEdgeReconnect}
                  onEdgeVia={onEdgeVia}
                  onLaneRename={onLaneRename}
                  onLaneResize={onLaneResize}
                  onLaneAutoFit={onLaneAutoFit}
                  onBackgroundClick={closeModal}
                  onSelectedRectChange={setModalAnchorRect}
                  onNodeInteractionStart={() => setInteracting(true)}
                  onNodeInteractionEnd={() => setInteracting(false)}
                  onCanvasDropShape={onCanvasDropShape}
                  selectedNodeIds={selectedIds}
                  onMarqueeSelect={onMarqueeSelect}
                  onClearMultiSelect={() => setSelectedIds([])}
                  patchSelectedNodes={patchSelectedNodes}
                  deleteSelectedNodes={deleteSelectedNodes}
                  presentActiveId={presenting ? (presentCurrent?.id ?? null) : null}
                  zoom={viewZoom}
                  minW={viewW ? Math.floor(viewW / (viewZoom || 1)) : 0}
                  extraW={fit ? 0 : extra.w}
                  extraH={fit ? 0 : extra.h}
                />
              );
              return canvas;
            })()}
          </div>
          {!loading && !error && process && !(!isViewer && editMode && panelOpen) && (
            <ZoomSlider zoom={viewZoom} onZoom={(z) => zoomAround(z)} process={process}
              shifted={!isViewer && editMode && panelOpen && sidebarOpen} />
          )}
        </div>

        {!isViewer && editMode && panelOpen && process && (
          <ErrorBoundary resetKey={process.id}>
          <AdminPanel
            process={process}
            selection={selection}
            setSelection={selectWithoutAnchor}
            updateProcess={updateProcess}
            onClose={() => setPanelOpen(false)}
            onHeightChange={setNavbarH}
            onSidebarChange={setSidebarOpen}
            addStyle={addStyle}
            setAddStyle={setAddStyle}
            onAddShape={onAddShape}
            onArchive={onArchiveDiagram}
            zoom={zoom}
            onZoom={zoomAround}
            alignCount={selectedIds.length || (selection && selection.kind === 'node' ? 1 : 0)}
            onAlign={alignSelected}
            selectedIds={selectedIds}
            clearMulti={() => setSelectedIds([])}
          />
          </ErrorBoundary>
        )}

        {!isViewer && editMode && selection && selection.menu !== false && process && !interacting && (
          <SelectionMenu
            selection={selection}
            process={process}
            updateProcess={updateProcess}
            setSelection={setSelection}
            anchorRect={modalAnchorRect}
          />
        )}
      </div>

      {presenting && presentDock.drag && <div className={`pb-zone pb-zone-${presentDock.drag.side}`} aria-hidden="true" />}
      {presenting && (
        <div className={`present-bar pb-a pb-b pb-dock-${presentDock.dock} ${presentTall ? 'pb-tall' : ''} ${presentDock.drag ? 'pb-dragging' : ''}`}
          style={presentDock.style} onMouseDown={e => e.stopPropagation()}>
          {/* 2.0: design B1 Z of 23.12.2026: the controls, then a step track (row: top / bottom).
              On the right it is a column: no track, no words, the speed shows only its number.
              The look is in components/presentBar/presentBar.css (.pb-b). */}
          <div className="pb-row">
            <span className="present-grip drag-handle" onPointerDown={presentDock.onGripDown}
              title="Sürüşdürün: aşağı, yuxarı və ya sağa" aria-label="Zolağı yerindən tərpət" role="button" tabIndex={-1}>
              <GripVertical size={15} />
            </span>
            <button className="present-btn" onClick={presentRestart} title="Əvvələ qayıt">
              <RotateCcw size={16} />
            </button>
            <button className="present-btn" onClick={() => { setPresentPlaying(false); presentPrev(); }}
              disabled={presentIndex <= 0} title="Əvvəlki">
              <SkipBack size={16} />
            </button>
            <button className="present-btn play" onClick={presentTogglePlay}
              title={presentPlaying ? 'Dayandır' : 'Oynat'}>
              {presentPlaying ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button className="present-btn" onClick={() => { setPresentPlaying(false); presentNext(); }}
              disabled={presentIndex >= presentOrder.length - 1} title="Növbəti">
              <SkipForward size={16} />
            </button>

            <div className="present-sep" />

            <div className="present-count">
              <span className="pb-word">Addım</span>
              {presentJumpDraft != null ? (
                <input
                  className="present-jump-input"
                  type="number"
                  min={1}
                  max={presentOrder.length}
                  autoFocus
                  value={presentJumpDraft}
                  onChange={e => setPresentJumpDraft(e.target.value)}
                  onBlur={presentJumpCommit}
                  onKeyDown={e => {
                    if (e.key === 'Enter') { e.preventDefault(); presentJumpCommit(); }
                    else if (e.key === 'Escape') { e.preventDefault(); setPresentJumpDraft(null); }
                  }}
                />
              ) : (
                <button
                  className="present-jump-btn"
                  onClick={() => setPresentJumpDraft(String(presentIndex + 1))}
                  title="Nömrəyə keçmək üçün klikləyin"
                >
                  {presentIndex + 1}
                </button>
              )}
              <span className="present-count-total">/ {presentOrder.length}</span>
            </div>

            <div className="present-sep" />

            <button
              className={`pb-info ${presentShowPopup ? 'on' : ''}`}
              onClick={() => setPresentShowPopup(v => !v)}
              aria-pressed={presentShowPopup}
              title={presentShowPopup ? 'Addımın məlumat kartını gizlət' : 'Addımın məlumat kartını göstər'}
            >
              <span className="pb-card" aria-hidden="true"><i /><i /></span>
              <span className="pb-word">Məlumat</span>
            </button>

            <div className="pb-speed" title="Hər addım neçə saniyə göstərilir">
              <button type="button" onClick={() => setPresentDwell(d => Math.max(1000, d - 1000))}
                disabled={presentDwell <= 1000} aria-label="Daha tez"><Minus size={14} /></button>
              <span className="pb-speed-val">{Math.round(presentDwell / 1000)}<span className="pb-word"> san</span></span>
              <button type="button" onClick={() => setPresentDwell(d => Math.min(10000, d + 1000))}
                disabled={presentDwell >= 10000} aria-label="Daha yavaş"><Plus size={14} /></button>
            </div>

            <button className="pb-exit" onClick={exitPresentation} title="Təqdimatdan çıx (Esc)">
              <X size={15} /><span className="pb-word">Bitir</span>
            </button>
          </div>

          {/* the steps: done ones in colour; a click jumps to that step */}
          <div className={`pb-track ${presentOrder.length > 40 ? 'smooth' : ''}`} aria-hidden="true">
            {presentOrder.length > 40
              ? <span className="pb-fill" style={{ width: `${((presentIndex + 1) / presentOrder.length) * 100}%`, '--pb-fill': `${((presentIndex + 1) / presentOrder.length) * 100}%` }} />
              : presentOrder.map((_, k) => (
                <span key={k} className={k <= presentIndex ? 'done' : ''}
                  onClick={() => setPresentIndex(k)} />
              ))}
          </div>
        </div>
      )}

      {/* 2.2: phone layout (components/mobile): view Təqdimat / Redaktə / Gemini / Daha,
          edit Baxış / Geri al / İrəli / Daha; Daha = the top bar's right part as a sheet */}
      <MobileBar hidden={presenting} items={editMode ? [
        { key: 'view', icon: <Eye size={20} />, label: t('topbar.view', 'Baxış'), onClick: toggleEdit },
        { key: 'undo', icon: <Undo2 size={20} />, label: 'Geri al', onClick: undo },
        { key: 'redo', icon: <Redo2 size={20} />, label: 'İrəli', onClick: redo },
        { key: 'more', icon: <MoreHorizontal size={20} />, label: 'Daha', kind: 'sheet' }
      ] : [
        { key: 'present', icon: <MonitorPlay size={20} />, label: 'Təqdimat', onClick: startPresentation },
        !isViewer && { key: 'edit', icon: <Edit3 size={20} />, label: 'Redaktə', onClick: toggleEdit },
        { key: 'ai', icon: <Sparkles size={20} />, label: 'Gemini', onClick: () => setAiOpen(v => !v), on: aiOpen },
        { key: 'more', icon: <MoreHorizontal size={20} />, label: 'Daha', kind: 'sheet' }
      ]} />

      {showModal && (
        <NodeModal
          node={presenting
            ? presentCurrent
            : process.nodes.find(n => String(n.id) === String(selection.id))}
          onClose={presenting ? () => {} : closeModal}
          anchorRect={modalAnchorRect}
          presentation={presenting}
        />
      )}

      {pendingEdge && (
        <div className="confirm-backdrop" onClick={() => setPendingEdge(null)}>
          <div className="confirm-card" onClick={e => e.stopPropagation()}>
            <div className="confirm-title">Oxlar kəsişir</div>
            <p className="confirm-text">
              Bu ox mövcud {pendingEdge.crossed.length > 1 ? 'oxlarla' : 'oxu ilə'} kəsişir:{' '}
              <b>{pendingEdge.crossed.join(', ')}</b>. Yenə də əlavə edilsin?
            </p>
            <div className="confirm-actions">
              <button className="confirm-btn ghost" onClick={() => setPendingEdge(null)}>
                Ləğv et
              </button>
              <button className="confirm-btn primary" onClick={confirmPendingEdge}>
                Bəli, əlavə et
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function themeVars(process) {
  const t = process?.theme || {};
  let s = {};
  if (t.node) {
    const vars = deriveAccentVars(t.node);
    if (vars) s = { ...s, ...vars };
  }
  if (t.lane) {
    const vars = deriveLaneVars(t.lane);
    if (vars) s = { ...s, ...vars };
  }
  if (t.edge) {
    const vars = deriveEdgeVars(t.edge);
    if (vars) s = { ...s, ...vars };
  }
  return s;
}

function normalizeProcess(p) {
  const lanes = (p.lanes || []).map((l, i) => ({
    id: l.id || `lane-${i + 1}`,
    label: l.label || '',
    y: l.y ?? 0,
    h: l.h ?? LANE_MIN_H,
    // 1.9.47: a height set by hand stays after reopening (it was dropped here)
    ...(l.minH != null ? { minH: l.minH } : {})
  }));
  // Coerce any legacy colour-objects (theme / per-node / per-edge) into plain
  // strings so nothing downstream ever calls a string method on an object.
  const nodes = (p.nodes || []).map(n => {
    const withColor = (n.color != null && typeof n.color !== 'string') ? { ...n, color: asColorString(n.color) } : n;
    const needed = autoNodeHeight(withColor, withColor.text);
    return needed > (withColor.h || 0) ? { ...withColor, h: needed } : withColor;
  });
  const edges = (p.edges || []).map(e =>
    (e.color != null && typeof e.color !== 'string') ? { ...e, color: asColorString(e.color) } : e
  );
  // 1.9.47: a diagram saved with panels sharing one id (several added at once): each panel gets its
  // own id and every box its real panel, so the stretched panels shrink back as soon as it opens
  const shared = new Set(lanes.map(l => String(l.id))).size !== lanes.length;
  const fixed = shared ? repackLanes(lanes, nodes) : { lanes, nodes };
  return {
    ...p,
    theme: normalizeTheme(p.theme),
    width: p.width || 1200,
    height: p.height || 600,
    lanes: fixed.lanes,
    nodes: fixed.nodes,
    edges
  };
}

/* Top-right zoom control (view mode): semi-transparent, floats over the canvas, only
   scales the diagram. 25%–200%, starts at 100%, click the % to reset. */
function ZoomSlider({ zoom, onZoom, shifted, process }) {
  const pct = Math.round(zoom * 100);
  return (
    // 1.9.32: a dock holds the dark-mode background switch (its own box) and the zoom box side by side
    <div className={`zoom-dock ${shifted ? 'shifted' : ''}`} onMouseDown={e => e.stopPropagation()}>
    {/* 2.2.23: find a step (a faded button that opens into the search box) */}
    {process && <DiagramSearch process={process} variant="float" />}
    <CanvasToggle />
    <div className="zoom-slider">
      <button className="zoom-btn" onClick={() => onZoom(zoom - 0.1)} title="Kiçilt (Ctrl + təkər)" aria-label="Kiçilt"><Minus size={15} /></button>
      <input
        className="zoom-range"
        type="range" min={25} max={200} step={5}
        value={pct}
        onChange={e => onZoom(Number(e.target.value) / 100)}
        onDoubleClick={() => onZoom(1)}
        aria-label="Miqyas"
      />
      <button className="zoom-btn" onClick={() => onZoom(zoom + 0.1)} title="Böyüt (Ctrl + təkər)" aria-label="Böyüt"><Plus size={15} /></button>
      <button className="zoom-pct" onClick={() => onZoom(1)} title="100%-ə qaytar">{pct}%</button>
    </div>
    </div>
  );
}
