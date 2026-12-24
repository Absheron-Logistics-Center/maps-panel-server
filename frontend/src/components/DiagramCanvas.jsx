// DiagramCanvas.jsx
import GuideLines from './rulers/GuideLines.jsx';
import { useRulers, guidesOf } from './rulers/rulerStore.js';
import useGridBg from './rulers/useGridBg.js';
// 2.2.30: the lane titles' soft edge
import './railFade/railFade.css';
import './selectBox/selectBox.css';
import InkLayer from './ink/InkLayer.jsx';
import { laneLabelLayout } from './laneLabelLayout.js';
import { useRef, useState, useMemo, useEffect, useLayoutEffect } from 'react';
import { nodeView, SVG_SHAPES } from './nodeStyle.js';
import { NEW_SHAPES, NEW_SHAPE_POLY, scalePath, layerD, storedDataPoly, shapePadding } from './shapes/newShapes.js';
import { polyPx, roundedPolygonD, roundedPolygonPts, roundedPathD } from './shapes/roundedShape.js';
import { deriveAccentVars } from './colorUtils.js';
import { useLabels } from '../labels/LabelsContext.jsx';
import { rerouteStale } from './ai/aiRoute.js';
import CanvasAddMenu from './CanvasAddMenu.jsx';
import { useLanePeek } from './lanePeek/useLanePeek.js';
import { listKeyDown } from './textEdit/listTyping.js';
import { cleanText } from './textEdit/cleanText.js';
import { LanePeekBlur, LanePeekName } from './lanePeek/LanePeek.jsx';
import DropGhost from './dropGhost/DropGhost.jsx';
import { onlyLeft, withAnnotationSides } from './annotationSides/annotationSides.js';
import { boxRadii, roundBoxPath } from './shapes/boxPath.js';

const SNAP_SIZE = 10;
const RAIL_W = 56;
const PAD_RIGHT = 80;
const PAD_BOTTOM = 40;
const MIN_W = 700;
const MIN_H = 300;
const CORNER_R = 10;
const DRAG_THRESHOLD = 3;
const MIN_NODE_W = 70;
const MIN_NODE_H = 40;
const ALIGN_TOL = 6; // px — magnetic alignment threshold while dragging

const SIDES = ['top', 'right', 'bottom', 'left'];
const CORNERS = ['nw', 'ne', 'sw', 'se'];

export default function DiagramCanvas({
  process: processIn,
  selectedNodeId,
  selectedEdgeId,          // index of the selected edge
  modalNodeId,
  editMode,
  onNodeClick,
  onLaneClick,
  onEdgeClick,
  onNodeMove,
  onNodeMoveEnd,
  onCreateEdge,
  onNodeTextChange,        // (nodeId, text) => void — inline double-click edit
  onEdgeLabelChange,       // (edgeIndex, text) => void — inline edge label edit
  onNodeResize,            // (nodeId, x, y, w, h) => void — live, while dragging a handle
  onNodeResizeEnd,         // (nodeId) => void — commits history once
  onEdgeReconnect,         // (edgeIndex, end('from'|'to'), targetNodeId, targetSide) => void
  onEdgeVia,               // (edgeIndex, via, viaFor) => void — a line of an arrow was dragged to a new place
  onLaneRename,            // (laneIndex) => void — double click on a lane title
  onLaneResize,            // (laneIndex, height, done) => void — the lane's bottom edge dragged
  onLaneAutoFit,           // 1.9.47: (laneIndex) => void, double click on that edge: fit the boxes
  onBackgroundClick,       // () => void — click on empty canvas area (deselect)
  onSelectedRectChange,    // (rect) => void — the selected node's screen rect moved (drag/resize)
  onNodeInteractionStart,  // () => void — user just started actually moving/resizing/editing a node
  onNodeInteractionEnd,    // () => void — that interaction just finished
  onCanvasDropShape,       // (shape, style, canvasX, canvasY) => void — a shape dragged from the sidebar was dropped
  selectedNodeIds = [],    // string[] — multi-selected node ids
  onMarqueeSelect,         // (ids) => void — rubber-band selection result
  onClearMultiSelect,      // () => void
  patchSelectedNodes,      // (patch) => void — apply to all selected
  deleteSelectedNodes,     // () => void
  presentActiveId = null,  // id of the node currently spotlighted in presentation (animates its incoming arrow)
  zoom = 1,                // canvas zoom — scales ONLY the diagram
  extraW = 0,              // room added when the user scrolls to the right edge
  minW = 0,                // the visible width (in canvas px): lanes reach the right side of the screen
  extraH = 0,              // …and to the bottom edge
  onInk = null,            // 2.2.29: (updater(list) => list, undoTag) => void — the Çək drawings
  onGuides = null          // 2.2.30: (updater({ v, h }) => { v, h }, undoTag) => void — the ruler guide lines
}) {
  const rulerSt = useRulers();   // 2.2.30: Maqnit / Tor / guides shown
  // 2.2.8: arrows touch Qeyd mötərizəsi only on its left (open) side
  const process = useMemo(() => withAnnotationSides(processIn), [processIn]);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom || 1;
  const { t } = useLabels();
  const canvasRef = useRef(null);
  useGridBg(canvasRef, editMode && rulerSt.grid);   // 2.2.32: Tor fills the whole view
  const railLayerRef = useRef(null);
  const peek = useLanePeek();   // 2.0: lane name on a 2 s hover (components/lanePeek)
  // 2.3: where the view's top is (drawing units), so the big name stays on screen; follows scrolling
  const [peekViewTop, setPeekViewTop] = useState(null);
  useEffect(() => {
    if (peek.idx == null) { setPeekViewTop(null); return undefined; }
    const canvas = canvasRef.current, box = canvas?.parentElement;
    if (!canvas || !box) return undefined;
    const read = () => {
      const z = Number(canvas.dataset.zoom) || 1;
      setPeekViewTop((box.getBoundingClientRect().top - canvas.getBoundingClientRect().top) / z);
    };
    read();
    box.addEventListener('scroll', read, { passive: true });
    return () => box.removeEventListener('scroll', read);
  }, [peek.idx]);
  const [drag, setDrag] = useState(null);
  const [resize, setResize] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const editBoxW = useRef(null);   // the text's width when editing started (px, unzoomed)
  const [editingEdge, setEditingEdge] = useState(null); // { index, x, y, text } inline edge-label editor
  const [hoverNodeId, setHoverNodeId] = useState(null);
  const [link, setLink] = useState(null);
  const [guides, setGuides] = useState(null); // { v: x|null, h: y|null } alignment guide lines
  const [dropPreview, setDropPreview] = useState(null); // { shape, x, y } while dragging a shape from the sidebar
  const [marquee, setMarquee] = useState(null); // { x0,y0,x1,y1 } rubber-band box in canvas coords
  const [addMenu, setAddMenu] = useState(null); // { sx, sy, x, y } right click on an empty spot (edit mode)
  const [multiMenu, setMultiMenu] = useState(null); // { x, y } screen pos of multi-node context menu
  const didLinkRef = useRef(false);
  const didMarqueeRef = useRef(false);
  // Auto-scroll while dragging/resizing a node past the visible edge of the
  // canvas (fix 16) — without this the mouse simply runs out of screen to
  // move into, capping how far a node can grow or move.
  const multiSel = useMemo(() => new Set((selectedNodeIds || []).map(String)), [selectedNodeIds]);

  // Presentation: nodes that feed the current node via an incoming arrow —
  // kept partly visible so the viewer can see where the active arrow starts.
  const presentSourceIds = useMemo(() => {
    if (presentActiveId == null) return new Set();
    return new Set(
      process.edges
        .filter(e => String(e.to) === String(presentActiveId))
        .map(e => String(e.from))
    );
  }, [presentActiveId, process.edges]);

  const { canvasW, canvasH } = useMemo(() => {
    const contentRight = process.nodes.length
      ? Math.max(...process.nodes.map(n => (n.x || 0) + (n.w || 0)))
      : RAIL_W + 200;
    const contentBottom = process.lanes.length
      ? Math.max(...process.lanes.map(l => (l.y || 0) + (l.h || 0)))
      : 200;
    return {
      canvasW: Math.max(MIN_W, contentRight + PAD_RIGHT, minW || 0) + (extraW || 0),
      canvasH: Math.max(MIN_H, contentBottom + PAD_BOTTOM) + (extraH || 0)
    };
  }, [process.nodes, process.lanes, extraW, extraH, minW]);

  // The lane titles stay on the left while the diagram scrolls sideways.
  // This is done by CSS (position: sticky on .rail-layer), so they move in the
  // same frame as the page; the old scroll handler lagged a frame behind and
  // made the titles shake while scrolling.

  // A box can be drawn taller than its saved height (long text, another font on
  // this screen). Arrows are attached to the box as it is drawn, so they end on
  // its real edge instead of inside it.
  const [drawnH, setDrawnH] = useState({});
  useLayoutEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const z = zoomRef.current || 1;
    const next = {};
    el.querySelectorAll('.node[data-nid]').forEach(n => {
      const id = n.getAttribute('data-nid');
      const node = process.nodes.find(x => String(x.id) === id);
      if (!node) return;
      const h = Math.round(n.getBoundingClientRect().height / z);
      if (h > (node.h || 0) + 1) next[id] = h;
    });
    const a = JSON.stringify(next), b = JSON.stringify(drawnH);
    if (a !== b) setDrawnH(next);
  });
  const edgeProcess = useMemo(() => {
    const ids = Object.keys(drawnH);
    if (!ids.length) return process;
    return { ...process, nodes: process.nodes.map(n => (drawnH[String(n.id)] ? { ...n, h: drawnH[String(n.id)] } : n)) };
  }, [process, drawnH]);

  // dragging an arrow's end to another box: its menu steps aside until release
  const reconnecting = !!link?.reconnect;
  useEffect(() => {
    if (!reconnecting) return undefined;
    document.body.classList.add('mp-arrow-dragging');
    return () => document.body.classList.remove('mp-arrow-dragging');
  }, [reconnecting]);

  // Screen point → diagram point. With CSS zoom the canvas is drawn bigger /
  // smaller on screen, so divide the screen offset by the zoom.
  function toCanvasPoint(e) {
    const rect = canvasRef.current.getBoundingClientRect();
    const z = zoomRef.current;
    return { x: (e.clientX - rect.left) / z, y: (e.clientY - rect.top) / z };
  }

  // While actively dragging or resizing, keep scrolling the canvas if the
  // cursor sits near the edge of the visible viewport — otherwise a node
  // near the right/bottom edge can't grow or move any further once the
  // mouse hits the edge of the screen (fix 16).
  // The newest onMouseMove, so a scroll tick replays the pointer against the
  // current drag state (the canvas slides under a still mouse).
  const moveRef = useRef(null);
  function updateEdgeAutoScroll(e) {
    edgeAutoScroll.update(canvasRef.current?.parentElement, e, ev => moveRef.current && moveRef.current(ev));
  }
  function stopEdgeAutoScroll() { edgeAutoScroll.stop(); }

  /* ---- sidebar shape drag-and-drop onto the canvas ---- */
  function shapeFromEvent(e) {
    const raw = e.dataTransfer.getData('application/x-map-shape');
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  }
  function onCanvasDragOver(e) {
    if (!editMode || !onCanvasDropShape) return;
    const types = Array.from(e.dataTransfer.types || []);
    if (!types.includes('application/x-map-shape')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    // The shape name is encoded in a per-shape type ("application/x-map-shape-<shape>")
    // because getData() is blocked during dragover but the type list is readable.
    const shapeType = types.find(t => t.startsWith('application/x-map-shape-'));
    const shape = shapeType
      ? shapeType.slice('application/x-map-shape-'.length)
      : (dropPreview?.shape || 'rect');
    const pt = toCanvasPoint(e);
    setDropPreview({ shape, x: pt.x, y: pt.y });
  }
  function onCanvasDrop(e) {
    if (!editMode || !onCanvasDropShape) return;
    const payload = shapeFromEvent(e);
    setDropPreview(null);
    if (!payload) return;
    e.preventDefault();
    const pt = toCanvasPoint(e);
    onCanvasDropShape(payload.shape, payload.style, pt.x, pt.y);
  }
  function onCanvasDragLeave(e) {
    // only clear if we actually left the canvas (not entering a child)
    if (e.currentTarget === e.target) setDropPreview(null);
  }

  /** While dragging/resizing the currently-selected node, keep its context
   * menu anchored to the node's live on-screen position instead of the
   * stale point where the click first happened. */
  function reportSelectedRect(nodeId, x, y, w, h) {
    if (!onSelectedRectChange || String(nodeId) !== String(selectedNodeId)) return;
    const canvasRect = canvasRef.current.getBoundingClientRect();
    const z = zoomRef.current;
    onSelectedRectChange({
      left: canvasRect.left + x * z, top: canvasRect.top + y * z,
      right: canvasRect.left + (x + w) * z, bottom: canvasRect.top + (y + h) * z,
      width: w * z, height: h * z
    });
  }

  function onMouseDownNode(e, node) {
    if (!editMode) return;
    // Additive modifier click is handled in onClick (toggle) — don't start a drag.
    if (e.shiftKey || e.metaKey || e.ctrlKey) { e.stopPropagation(); return; }
    e.preventDefault();
    e.stopPropagation();
    // If this node is part of a multi-selection, remember every selected node's
    // origin so we can move them together.
    let group = null;
    if (multiSel.size > 1 && multiSel.has(String(node.id))) {
      group = process.nodes
        .filter(n => multiSel.has(String(n.id)))
        .map(n => ({ id: n.id, origX: n.x, origY: n.y }));
    }
    setDrag({
      nodeId: node.id, startX: toCanvasPoint(e).x, startY: toCanvasPoint(e).y,
      origX: node.x, origY: node.y, moved: false, group
    });
  }

  function onHandleMouseDown(e, node, side) {
    if (!editMode) return;
    e.preventDefault();
    e.stopPropagation();
    const from = anchor(node, side);
    // An arrow already starts or ends on this side: grabbing the dot moves THAT
    // arrow's end (what you mean when you grab it). Shift + drag still draws a
    // new arrow from the same side.
    if (!e.shiftKey) {
      const id = String(node.id);
      const here = process.edges
        .map((ed, i) => (String(ed.from) === id && (ed.s || 'right') === side ? { i, end: 'from' }
          : String(ed.to) === id && (ed.e || 'left') === side ? { i, end: 'to' } : null))
        .filter(Boolean);
      if (here.length) {
        const pick = here.find(h => String(h.i) === String(selectedEdgeId)) || here[0];
        setLink({ reconnect: { edgeIndex: pick.i, end: pick.end }, from, cur: from, overId: null });
        if (onNodeInteractionStart) onNodeInteractionStart();
        return;
      }
    }
    setLink({ fromId: node.id, fromSide: side, from, cur: from, overId: null });
    if (onNodeInteractionStart) onNodeInteractionStart();
  }

  function onResizeMouseDown(e, node, corner) {
    if (!editMode) return;
    e.preventDefault();
    e.stopPropagation();
    setResize({
      nodeId: node.id, corner, startX: toCanvasPoint(e).x, startY: toCanvasPoint(e).y,
      origX: node.x, origY: node.y, origW: node.w, origH: node.h
    });
    if (onNodeInteractionStart) onNodeInteractionStart();
  }

  function startEditText(e, node) {
    if (!editMode) return;
    e.preventDefault();
    e.stopPropagation();
    // the edit box takes the same width the text had, so it stays inside the shape's text area
    // (slanted and pointed shapes keep their text away from the edges)
    const txt = e.currentTarget?.closest?.('.node')?.querySelector('.text');
    const zoomNow = txt ? (txt.getBoundingClientRect().width / Math.max(1, txt.offsetWidth)) || 1 : 1;
    editBoxW.current = txt ? Math.round(txt.getBoundingClientRect().width / zoomNow) : null;
    setEditingId(node.id);
    setEditingText(node.text || '');
    if (onNodeInteractionStart) onNodeInteractionStart();
  }

  function commitEditText(nodeId) {
    if (onNodeTextChange) onNodeTextChange(nodeId, cleanText(editingText));   // 2.1: extra blank lines / spaces go
    setEditingId(null);
    if (onNodeInteractionEnd) onNodeInteractionEnd();
  }

  const edgeEditOpen = useRef(false);
  function startEdgeLabel(index, mid, curText) {
    if (!editMode) return;
    setEditingEdge({ index, x: mid.x, y: mid.y, text: curText || '' });
    edgeEditOpen.current = true;
    if (onNodeInteractionStart) onNodeInteractionStart();
  }
  function commitEdgeLabel() {
    if (!edgeEditOpen.current) return;   // closed already (outside click, then the box's blur)
    edgeEditOpen.current = false;
    if (editingEdge && onEdgeLabelChange) onEdgeLabelChange(editingEdge.index, editingEdge.text);
    setEditingEdge(null);
    if (onNodeInteractionEnd) onNodeInteractionEnd();
  }
  function cancelEdgeLabel() {
    edgeEditOpen.current = false;
    setEditingEdge(null);
    if (onNodeInteractionEnd) onNodeInteractionEnd();
  }
  // 2.2.17: a click anywhere else closes the arrow-text box (keeps the text). The canvas stops
  // the default action of its presses, so the box never lost focus and stayed open.
  const edgeLabelRef = useRef(null);
  const commitEdgeLabelRef = useRef(null);
  commitEdgeLabelRef.current = commitEdgeLabel;
  useEffect(() => {
    if (!editingEdge) return undefined;
    const away = (e) => { if (edgeLabelRef.current && !edgeLabelRef.current.contains(e.target)) commitEdgeLabelRef.current?.(); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [editingEdge != null]);   // eslint-disable-line react-hooks/exhaustive-deps

  function onEdgeHandleMouseDown(e, edgeIndex, end, fromPoint) {
    if (!editMode) return;
    e.preventDefault();
    e.stopPropagation();
    setLink({ reconnect: { edgeIndex, end }, from: fromPoint, cur: fromPoint, overId: null });
    // Hide the context-menu popup while the endpoint is being dragged so it
    // never sits on top of the arrow end you're moving.
    if (onNodeInteractionStart) onNodeInteractionStart();
  }

  moveRef.current = onMouseMove;
  function onMouseMove(e) {
    if (marquee) {
      const pt = toCanvasPoint(e);
      setMarquee(prev => prev ? { ...prev, x1: pt.x, y1: pt.y } : prev);
      updateEdgeAutoScroll(e);
      return;
    }
    if (link) {
      setLink(prev => prev ? { ...prev, cur: toCanvasPoint(e) } : prev);
      updateEdgeAutoScroll(e);
      return;
    }
    if (resize) {
      const pt = toCanvasPoint(e);
      const dx = pt.x - resize.startX;
      const dy = pt.y - resize.startY;
      let x = resize.origX, y = resize.origY, w = resize.origW, h = resize.origH;
      if (resize.corner.includes('e')) w = resize.origW + dx;
      if (resize.corner.includes('w')) { w = resize.origW - dx; x = resize.origX + dx; }
      if (resize.corner.includes('s')) h = resize.origH + dy;
      if (resize.corner.includes('n')) { h = resize.origH - dy; y = resize.origY + dy; }
      if (w < MIN_NODE_W) { if (resize.corner.includes('w')) x -= (MIN_NODE_W - w); w = MIN_NODE_W; }
      if (h < MIN_NODE_H) { if (resize.corner.includes('n')) y -= (MIN_NODE_H - h); h = MIN_NODE_H; }
      x = Math.round(Math.max(RAIL_W + 4, x) / SNAP_SIZE) * SNAP_SIZE;
      y = Math.round(Math.max(4, y) / SNAP_SIZE) * SNAP_SIZE;
      w = Math.round(w / SNAP_SIZE) * SNAP_SIZE;
      h = Math.round(h / SNAP_SIZE) * SNAP_SIZE;
      const fw = Math.max(MIN_NODE_W, w), fh = Math.max(MIN_NODE_H, h);
      if (onNodeResize) onNodeResize(resize.nodeId, x, y, fw, fh);
      reportSelectedRect(resize.nodeId, x, y, fw, fh);
      updateEdgeAutoScroll(e);
      return;
    }
    if (!drag) return;
    const dragPt = toCanvasPoint(e);
    const dx = dragPt.x - drag.startX;
    const dy = dragPt.y - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;

    const draggedNode = process.nodes.find(n => n.id === drag.nodeId);
    const nw = draggedNode?.w || 0;
    const nh = draggedNode?.h || 0;

    // raw (un-snapped) position
    let rawX = Math.max(RAIL_W + 4, drag.origX + dx);
    let rawY = Math.max(4, drag.origY + dy);

    // Magnetic alignment against the other nodes: left / center / right (X)
    // and top / middle / bottom (Y). If a candidate is within ALIGN_TOL px
    // it wins over the plain grid snap, so stacked shapes line up evenly.
    let alignX = null, guideV = null;
    let alignY = null, guideH = null;
    let bestDX = ALIGN_TOL, bestDY = ALIGN_TOL;
    for (const o of process.nodes) {
      if (String(o.id) === String(drag.nodeId)) continue;
      const xCands = [
        [o.x, o.x],                                       // left ↔ left
        [o.x + o.w / 2 - nw / 2, o.x + o.w / 2],          // center ↔ center
        [o.x + o.w - nw, o.x + o.w]                       // right ↔ right
      ];
      for (const [cand, line] of xCands) {
        const d = Math.abs(cand - rawX);
        if (d < bestDX) { bestDX = d; alignX = cand; guideV = line; }
      }
      const yCands = [
        [o.y, o.y],
        [o.y + o.h / 2 - nh / 2, o.y + o.h / 2],
        [o.y + o.h - nh, o.y + o.h]
      ];
      for (const [cand, line] of yCands) {
        const d = Math.abs(cand - rawY);
        if (d < bestDY) { bestDY = d; alignY = cand; guideH = line; }
      }
    }

    // 2.2.30: with the rulers and Maqnit on, the guide lines pull too (left / middle / right edge)
    if (rulerSt.rulers && rulerSt.magnet) {
      const gl = guidesOf(process);
      for (const gx of gl.v) for (const [cand, line] of [[gx, gx], [gx - nw / 2, gx], [gx - nw, gx]]) {
        const d = Math.abs(cand - rawX);
        if (d < bestDX) { bestDX = d; alignX = cand; guideV = line; }
      }
      for (const gy of gl.h) for (const [cand, line] of [[gy, gy], [gy - nh / 2, gy], [gy - nh, gy]]) {
        const d = Math.abs(cand - rawY);
        if (d < bestDY) { bestDY = d; alignY = cand; guideH = line; }
      }
    }

    // For a group move we translate every selected node by the same delta and
    // skip magnetic single-node snapping (it would fight the group).
    if (drag.group && drag.group.length > 1) {
      let ddx = rawX - drag.origX;
      let ddy = rawY - drag.origY;
      ddx = Math.round(ddx / SNAP_SIZE) * SNAP_SIZE;
      ddy = Math.round(ddy / SNAP_SIZE) * SNAP_SIZE;
      setGuides(null);
      if (!drag.moved) setDrag(prev => ({ ...prev, moved: true }));
      if (!drag.moved && onNodeInteractionStart) onNodeInteractionStart();
      for (const g of drag.group) {
        const gx = Math.max(RAIL_W + 4, g.origX + ddx);
        const gy = Math.max(4, g.origY + ddy);
        onNodeMove(g.id, gx, gy);
      }
      updateEdgeAutoScroll(e);
      return;
    }

    let nx = alignX != null ? alignX : Math.round(rawX / SNAP_SIZE) * SNAP_SIZE;
    let ny = alignY != null ? alignY : Math.round(rawY / SNAP_SIZE) * SNAP_SIZE;
    nx = Math.max(RAIL_W + 4, nx);
    ny = Math.max(4, ny);
    setGuides((guideV != null || guideH != null) ? { v: guideV, h: guideH } : null);

    if (!drag.moved) setDrag(prev => ({ ...prev, moved: true }));
    if (!drag.moved && onNodeInteractionStart) onNodeInteractionStart();
    onNodeMove(drag.nodeId, nx, ny);
    reportSelectedRect(drag.nodeId, nx, ny, nw, nh);
    updateEdgeAutoScroll(e);
  }

  function finishLink(targetNode) {
    if (!link) return;
    if (link.reconnect) {
      if (targetNode && onEdgeReconnect) {
        const edge = process.edges[link.reconnect.edgeIndex];
        const draggingFrom = link.reconnect.end === 'from';
        const fixedId = edge && (draggingFrom ? edge.to : edge.from);
        const fixedNode = process.nodes.find(n => String(n.id) === String(fixedId));
        const fixedSide = edge && (draggingFrom ? (edge.e || 'left') : (edge.s || 'right'));
        const fromPt = fixedNode ? anchor(fixedNode, fixedSide) : null;
        const toSide = nearestSide(targetNode, link.cur, fromPt);
        onEdgeReconnect(link.reconnect.edgeIndex, link.reconnect.end, targetNode.id, toSide);
      }
      setLink(null);
      if (onNodeInteractionEnd) onNodeInteractionEnd();
      return;
    }
    if (targetNode && String(targetNode.id) !== String(link.fromId) && onCreateEdge) {
      const toSide = nearestSide(targetNode, link.cur, link.from);
      onCreateEdge(link.fromId, link.fromSide, targetNode.id, toSide);
      didLinkRef.current = true;
      setTimeout(() => { didLinkRef.current = false; }, 0);
    }
    setLink(null);
    if (onNodeInteractionEnd) onNodeInteractionEnd();
  }

  function endDrag() {
    stopEdgeAutoScroll();
    setGuides(null);
    // Finish a rubber-band selection.
    if (marquee) {
      const box = normRect(marquee);
      const moved = Math.abs(marquee.x1 - marquee.x0) > 3 || Math.abs(marquee.y1 - marquee.y0) > 3;
      if (moved && onMarqueeSelect) {
        const ids = process.nodes
          .filter(n => rectsOverlap(box, { x: n.x, y: n.y, w: n.w, h: n.h }))
          .map(n => n.id);
        onMarqueeSelect(ids);
        didMarqueeRef.current = true;
        setTimeout(() => { didMarqueeRef.current = false; }, 0);
      } else if (onClearMultiSelect) {
        onClearMultiSelect();
      }
      setMarquee(null);
      return;
    }
    if (link) { setLink(null); if (onNodeInteractionEnd) onNodeInteractionEnd(); return; }
    if (resize) {
      if (onNodeResizeEnd) onNodeResizeEnd(resize.nodeId);
      setResize(null);
      if (onNodeInteractionEnd) onNodeInteractionEnd();
      return;
    }
    if (!drag) return;
    if (drag.moved) {
      // Group move: commit once (single history entry + one repack).
      if (drag.group && drag.group.length > 1) {
        if (onNodeMoveEnd) onNodeMoveEnd(drag.group.map(g => g.id));
      } else if (onNodeMoveEnd) {
        onNodeMoveEnd(drag.nodeId);
      }
      if (onNodeInteractionEnd) onNodeInteractionEnd();
    }
    setDrag(null);
  }

  const modalOpen = modalNodeId !== null && modalNodeId !== undefined;
  const focusNeighbors = useMemo(() => {
    const set = new Set();
    if (!modalOpen) return set;
    const id = String(modalNodeId);
    for (const e of process.edges) {
      if (String(e.from) === id) set.add(String(e.to));
      if (String(e.to) === id) set.add(String(e.from));
    }
    return set;
  }, [modalOpen, modalNodeId, process.edges]);

  // the scrolling box that holds the canvas
  function scrollerOf() {
    let sc = canvasRef.current?.parentElement;
    while (sc && sc !== document.body) {
      const o = getComputedStyle(sc);
      if (/(auto|scroll)/.test(o.overflowX + o.overflowY)) break;
      sc = sc.parentElement;
    }
    return sc && sc !== document.body ? sc : null;
  }

  // Panning: drag the view around. View mode: a left drag on an empty spot (like Canva).
  // Edit mode (where a left drag draws the selection box): Space + drag, the middle button,
  // a right-button drag, or press and hold still for a moment before dragging (see pressEmpty).
  const didPanRef = useRef(false);
  const noMenuRef = useRef(false);     // a right-button drag panned: no add menu after it
  const rightRef = useRef(null);       // a right press in progress: { moved, menu } (the menu waits for the release)
  const spaceRef = useRef(false);      // Space is held down
  function startPan(e, { now = false } = {}) {
    const sc = scrollerOf();
    if (!sc) return;
    const x0 = e.clientX, y0 = e.clientY, l0 = sc.scrollLeft, t0 = sc.scrollTop;
    const right = e.button === 2;
    let moved = false;
    if (right) rightRef.current = { moved: false, menu: null };
    didPanRef.current = false;
    if (now) document.body.classList.add('canvas-panning');
    const move = (ev) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      if (!moved) { moved = true; document.body.classList.add('canvas-panning'); if (rightRef.current) rightRef.current.moved = true; }
      sc.scrollLeft = l0 - dx;
      sc.scrollTop = t0 - dy;
      ev.preventDefault();
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      document.body.classList.remove('canvas-panning');
      let menuCame = false;
      if (right) {
        // a right click that did not move: its add menu opens now (some systems send the
        // menu event at the press, others at the release)
        const r = rightRef.current; rightRef.current = null;
        menuCame = !!r?.menu;
        if (r && !r.moved && r.menu) setAddMenu(r.menu);
      }
      if (moved) {
        didPanRef.current = true;   // the click after a drag is not a background click
        // the menu event still to come (it comes at the release on Windows): no menu for this drag
        if (right && !menuCame) { noMenuRef.current = true; setTimeout(() => { noMenuRef.current = false; }, 400); }
      }
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    if (!right) e.preventDefault();   // no text selection while dragging (a right press keeps its menu)
  }

  // Edit mode, left press on an empty spot (on the canvas or the empty area around it):
  // moving right away draws the selection box; holding still for a moment first turns the
  // cursor into a hand and the drag moves the view instead. A plain click clears the selection.
  const HOLD_MS = 350;
  function pressEmpty(e) {
    const sc = scrollerOf();
    const x0 = e.clientX, y0 = e.clientY;
    const l0 = sc?.scrollLeft || 0, t0 = sc?.scrollTop || 0;
    const pt0 = toCanvasPoint(e);
    let mode = 'wait';
    didPanRef.current = false;
    const timer = setTimeout(() => {
      if (mode !== 'wait' || !sc) return;
      mode = 'pan';
      document.body.classList.add('canvas-panning');
    }, HOLD_MS);
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    const move = (ev) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (mode === 'wait') {
        if (Math.abs(dx) + Math.abs(dy) < 4) return;
        mode = 'box';
        done();
        const pt = toCanvasPoint(ev);
        setMarquee({ x0: pt0.x, y0: pt0.y, x1: pt.x, y1: pt.y });   // the box follows the mouse from here
        return;
      }
      if (mode === 'pan') {
        sc.scrollLeft = l0 - dx;
        sc.scrollTop = t0 - dy;
        if (Math.abs(dx) + Math.abs(dy) >= 4) didPanRef.current = true;
        ev.preventDefault();
      }
    };
    const up = () => {
      done();
      if (mode === 'pan') { document.body.classList.remove('canvas-panning'); return; }
      if (mode === 'wait' && onClearMultiSelect) onClearMultiSelect();
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    e.preventDefault();
  }
  const pressRef = useRef(null);
  pressRef.current = { pressEmpty, startPan, editMode };

  // the selection box follows the mouse everywhere, also outside the canvas
  // (it used to end as soon as the mouse left the canvas)
  const endRef = useRef(null);
  endRef.current = endDrag;
  const marqueeOn = !!marquee;
  useEffect(() => {
    if (!marqueeOn) return undefined;
    const mv = (e) => moveRef.current && moveRef.current(e);
    const up = () => endRef.current && endRef.current();
    window.addEventListener('mousemove', mv);
    window.addEventListener('mouseup', up);
    return () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); };
  }, [marqueeOn]);

  // Space held while the mouse is over the diagram: the hand cursor, and a drag moves the view
  // (not while typing in a field; a toolbar button that still has focus is not pressed by it)
  const overRef = useRef(false);
  useEffect(() => {
    const typing = (t) => t && (t.closest?.('input, textarea, select, [contenteditable="true"]'));
    const down = (e) => {
      if (e.code !== 'Space' || typing(e.target)) return;
      if (!overRef.current && !spaceRef.current) return;
      e.preventDefault();   // no page jump, no button press
      if (e.repeat || spaceRef.current) return;
      spaceRef.current = true;
      document.body.classList.add('canvas-space');
    };
    const up = (e) => {
      if (e.code !== 'Space' || !spaceRef.current) return;
      e.preventDefault();
      spaceRef.current = false;
      document.body.classList.remove('canvas-space');
    };
    const blur = () => { spaceRef.current = false; document.body.classList.remove('canvas-space'); };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); window.removeEventListener('blur', blur); blur(); };
  }, []);

  // A press on the empty area around the canvas (below or right of the diagram when zoomed
  // out): the same as a press on an empty spot of the canvas
  useEffect(() => {
    const sc = scrollerOf();
    const cv = canvasRef.current;
    if (!sc || !cv) return undefined;
    const down = (e) => {
      if (cv.contains(e.target)) return;
      if (e.target.closest?.('button, a, input, textarea, select, [role="dialog"], [role="menu"], .editor-sidebar, .pill-row, .pill-zoom')) return;
      const r = sc.getBoundingClientRect();
      if (e.clientX > r.left + sc.clientWidth || e.clientY > r.top + sc.clientHeight) return;   // the scroll bars
      const P = pressRef.current;
      if (e.button === 1 || e.button === 2 || (e.button === 0 && (!P.editMode || spaceRef.current))) { if (e.button !== 2 || P.editMode) P.startPan(e); return; }
      if (e.button === 0 && P.editMode) P.pressEmpty(e);
    };
    const enter = () => { overRef.current = true; };
    const leave = () => { overRef.current = false; };
    sc.addEventListener('mousedown', down);
    sc.addEventListener('mouseenter', enter);
    sc.addEventListener('mousemove', enter);
    sc.addEventListener('mouseleave', leave);
    return () => { sc.removeEventListener('mousedown', down); sc.removeEventListener('mouseenter', enter); sc.removeEventListener('mousemove', enter); sc.removeEventListener('mouseleave', leave); };
  }, []);

  return (
    <div
      ref={canvasRef}
      className={`diagram-canvas ${peek.idx != null && !editMode ? 'lane-peeking' : ''} ${!editMode ? 'can-pan' : ''} ${link ? 'linking' : ''} ${dropPreview ? 'drop-active' : ''}`}
      style={{ width: canvasW, height: canvasH, ...(zoom !== 1 ? { zoom } : {}) }}
      data-zoom={zoom}
      onMouseDownCapture={(e) => {
        // 2.1: typing in a box and pressing anywhere else (left or right button) ends the typing and
        // keeps the text: the press itself can stop the box losing focus, so let go of it here
        if (editingId != null && !e.target.closest?.('.node-text-edit')) {
          const ta = document.activeElement;
          if (ta && ta.classList?.contains('node-text-edit')) ta.blur();
        }
        // Space + drag or the middle button: move the view, also when the press is on a box
        if (e.button === 1 || (e.button === 0 && spaceRef.current)) {
          if (e.target.closest?.('input, textarea, select, button')) return;
          e.stopPropagation();
          startPan(e);
        }
      }}
      onMouseDown={(e) => {
        // View mode: drag the empty canvas with the left button to move around (like Canva),
        // no need for the scroll bars.
        if (!editMode) {
          if (e.button !== 0) return;
          if (e.target.closest?.('.node, .lane-rail, button, a, input, textarea, .edge-label')) return;
          startPan(e);
          return;
        }
        // Edit mode, a press on an empty spot (not on a node/handle, which stopPropagation on
        // their own): a right-button drag moves the view (a right click still opens the menu);
        // a left press draws the selection box, or moves the view after a short hold
        if (e.target !== e.currentTarget && !e.target.classList?.contains('lane-row')) return;
        if (e.button === 2) { startPan(e); return; }
        if (e.button !== 0) return;
        pressEmpty(e);
      }}
      onContextMenu={(e) => {
        // a right-button drag that moved the view: no menu
        if (noMenuRef.current) { e.preventDefault(); noMenuRef.current = false; return; }
        // right click on an empty spot: a menu to put a new box right there
        if (!editMode || !onCanvasDropShape) return;
        if (e.target !== e.currentTarget && !e.target.classList?.contains('lane-row')) return;
        e.preventDefault();
        const pt = toCanvasPoint(e);
        const menu = { sx: e.clientX, sy: e.clientY, x: pt.x, y: pt.y };
        // the button is still down (the menu event came at the press): wait, it may be a drag
        if (rightRef.current) { rightRef.current.menu = menu; return; }
        setAddMenu(menu);
      }}
      onMouseMove={onMouseMove}
      // the selection box ends on the window's mouseup (it may end outside the canvas)
      onMouseUp={() => { if (!marquee) endDrag(); }}
      onMouseLeave={() => { if (!marquee) endDrag(); }}
      onDragOver={onCanvasDragOver}
      onDrop={onCanvasDrop}
      onDragLeave={onCanvasDragLeave}
      onClick={() => { if (didPanRef.current) { didPanRef.current = false; return; } if (!drag?.moved && !marquee && !didMarqueeRef.current && !didLinkRef.current && onBackgroundClick) onBackgroundClick(); }}
    >
      <div className="rail-layer" ref={railLayerRef}>
        {process.lanes.map((lane, idx) => (
          <div
            key={lane.id}
            className="lane-rail"
            style={{ top: lane.y, height: lane.h, width: RAIL_W }}
            onClick={(e) => { e.stopPropagation(); onLaneClick(idx, e.currentTarget.getBoundingClientRect()); }}
            onDoubleClick={(e) => { if (!editMode || !onLaneRename) return; e.stopPropagation(); onLaneRename(idx); }}
            title={editMode ? 'İki dəfə basın: adını dəyişin' : undefined}
            onMouseEnter={() => { if (!editMode) peek.enter(idx); }}
            onMouseLeave={peek.leave}
            onMouseDown={peek.leave}
          >
            <LaneLabel label={lane.label} h={lane.h} />
            {editMode && onLaneResize && (
              <div
                className="lane-resize"
                title="Çəkin: panelin hündürlüyünü dəyişin. İki dəfə basın: içindəki şəkillərə görə avtomatik"
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => { e.stopPropagation(); onLaneAutoFit?.(idx); }}
                onMouseDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  e.preventDefault();
                  const startY = e.clientY, startH = lane.h;
                  let h = startH;
                  document.body.classList.add('lane-resizing');
                  const move = (m) => {
                    h = Math.max(40, Math.round((startH + (m.clientY - startY) / (zoomRef.current || 1)) / 10) * 10);
                    onLaneResize(idx, h, false);
                    edgeAutoScroll.update(canvasRef.current?.parentElement, m, move);
                  };
                  const up = () => {
                    edgeAutoScroll.stop();
                    window.removeEventListener('mousemove', move);
                    window.removeEventListener('mouseup', up);
                    document.body.classList.remove('lane-resizing');
                    if (h !== startH) onLaneResize(idx, h, true);
                  };
                  window.addEventListener('mousemove', move);
                  window.addEventListener('mouseup', up);
                }}
              />
            )}
          </div>
        ))}
        {/* 2.0: the hovered lane's full name, large, beside its title (components/lanePeek) */}
        <LanePeekName lane={peek.idx != null && !editMode ? process.lanes[peek.idx] : null} viewTop={peekViewTop} zoom={zoom || 1} />
      </div>
      <LanePeekBlur on={peek.idx != null && !editMode} />

      {process.lanes.map((lane) => (
        <div
          key={'row-' + lane.id}
          className="lane-row"
          style={{ top: lane.y, height: lane.h, left: RAIL_W }}
        />
      ))}

      {/* SVG edges (now clickable in edit mode) */}
      <Edges
        process={edgeProcess}
        width={canvasW}
        height={canvasH}
        editMode={editMode}
        selectedEdgeId={selectedEdgeId}
        onEdgeClick={onEdgeClick}
        onEdgeHandleMouseDown={onEdgeHandleMouseDown}
        reconnecting={link?.reconnect || null}
        editingEdgeIndex={editingEdge?.index}
        onStartEdgeLabel={startEdgeLabel}
        presentActiveId={presentActiveId}
        focusId={modalOpen ? modalNodeId : null}
        moving={!!drag?.moved || !!resize}
        movingIds={drag?.moved ? (drag.group && drag.group.length > 1 ? drag.group.map(g => String(g.id)) : [String(drag.nodeId)]) : resize ? [String(resize.nodeId)] : null}
        zoom={zoom || 1}
        onEdgeVia={onEdgeVia}
      />

      {link && (() => {
        const preview = computeLinkPath(link, process);
        if (!preview) return null;
        return (
          <svg
            className="link-preview"
            width={canvasW}
            height={canvasH}
            style={{ pointerEvents: 'none', position: 'absolute', top: 0, left: 0, overflow: 'visible', zIndex: 9 }}
          >
            <defs>
              <marker id="arrow-link" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 1.6 1.9 L 8.3 5 L 1.6 8.1 Z" fill={preview.color} stroke={preview.color} strokeWidth="1.5" strokeLinejoin="round" />
              </marker>
            </defs>
            <path
              d={preview.d}
              fill="none"
              stroke={preview.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={preview.dashed ? '6 5' : undefined}
              markerStart={preview.markerStart}
              markerEnd={preview.markerEnd}
            />
          </svg>
        );
      })()}

      {guides?.v != null && <div className="align-guide v" style={{ left: guides.v }} />}
      {guides?.h != null && <div className="align-guide h" style={{ top: guides.h }} />}

      {editingEdge && (
        <input
          ref={edgeLabelRef}
          className="edge-label-edit"
          autoFocus
          value={editingEdge.text}
          style={{ left: editingEdge.x, top: editingEdge.y }}
          placeholder="Ox mətni"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setEditingEdge(prev => prev ? { ...prev, text: e.target.value } : prev)}
          onFocus={(e) => e.target.select()}
          onBlur={commitEdgeLabel}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); commitEdgeLabel(); }
            if (e.key === 'Escape') { e.preventDefault(); cancelEdgeLabel(); }
          }}
        />
      )}

      {/* 2.2.3 (design A): the real shape where it will land, pale with a dashed outline */}
      <DropGhost preview={dropPreview} nodes={process.nodes}
        renderBg={(s, st, w, h) => <ShapeBg shape={s} style={st} w={w} h={h} />} />

      {marquee && (() => {
        const b = normRect(marquee);
        return <div className="marquee-box" style={{ left: b.x, top: b.y, width: b.w, height: b.h }} />;
      })()}

      {addMenu && editMode && (
        <CanvasAddMenu
          at={addMenu}
          onPick={(shape, style) => onCanvasDropShape(shape, style, addMenu.x, addMenu.y)}
          onClose={() => setAddMenu(null)}
        />
      )}
      {multiMenu && (
        <MultiNodeMenu
          x={multiMenu.x} y={multiMenu.y}
          count={multiSel.size}
          onClose={() => setMultiMenu(null)}
          onColor={(c) => { patchSelectedNodes && patchSelectedNodes({ color: c }); }}
          onStyle={(s) => { patchSelectedNodes && patchSelectedNodes({ style: s }); }}
          onDelete={() => { setMultiMenu(null); deleteSelectedNodes && deleteSelectedNodes(); }}
        />
      )}

      {process.nodes.map((node) => {
        const isSelected =
          String(modalNodeId) === String(node.id) ||
          String(selectedNodeId) === String(node.id) ||
          multiSel.has(String(node.id));
        const isMultiSel = multiSel.size > 1 && multiSel.has(String(node.id));
        const dimmed = modalOpen && !isSelected;
        // the boxes right before / after the opened one only fade (no blur)
        const focusNeighbor = dimmed && focusNeighbors.has(String(node.id));
        const isPresentSource = presentActiveId != null && !isSelected && presentSourceIds.has(String(node.id));
        const isLinkTarget = link && String(link.overId) === String(node.id) &&
          (link.reconnect || String(link.fromId) !== String(node.id));
        const showHandles = editMode && !drag && !resize && (String(hoverNodeId) === String(node.id) || (link && !link.reconnect && String(link.fromId) === String(node.id)));

        const { shape, style } = nodeView(node);
        const isEditingText = editingId === node.id;
        const isSvgShape = SVG_SHAPES.includes(shape);
        const cls = [
          'node', shape, `s-${style}`,
          isSvgShape ? 'svg-shape' : 'box-shape',
          isSelected ? 'selected' : '',
          isMultiSel ? 'multi-selected' : '',
          dimmed ? 'dimmed' : '',
          focusNeighbor && presentActiveId != null ? 'focus-neighbor' : '',   /* 2.0: in Baxış the neighbours blur too */
          isPresentSource ? 'present-source' : '',
          editMode ? 'editable' : '',
          drag?.nodeId === node.id ? 'dragging' : '',
          resize?.nodeId === node.id ? 'resizing' : '',
          isLinkTarget ? 'link-target' : '',
          isEditingText ? 'editing-text' : ''
        ].filter(Boolean).join(' ');

        // per-node custom color overrides the diagram accent for this node only —
        // derive the full hover/selected/stroke-border variant set so every
        // state (not just the base fill) follows the custom color consistently.
        const nodeStyle = { left: node.x, top: node.y, width: node.w, minHeight: node.h };
        // romb: keep the number and text inside its middle, away from the corners
        if (shape === 'delay') { const r = Math.round((node.h || 60) / 2); nodeStyle.borderRadius = `var(--r-sm) ${r}px ${r}px var(--r-sm)`; }
        // 2.1: the wavy bottom edge of a document is kept free (the text centres in the part above it)
        if (shape === 'document') nodeStyle.paddingBottom = Math.round((node.h || 85) * 0.18) + 6;
        // the stack of documents: the content sits on the front sheet (left 86%, from 14% down to the wave)
        if (shape === 'documents') Object.assign(nodeStyle, {
          paddingTop: Math.round((node.h || 95) * 0.14) + 4, paddingBottom: Math.round((node.h || 95) * 0.2) + 6,
          paddingRight: Math.round((node.w || 210) * 0.14) + 10, paddingLeft: 12
        });
        // 2.2.2: Stored data: the text keeps off the hollow right side (it is h * 0.2 deep)
        if (shape === 'roundright') nodeStyle.paddingRight = Math.round((node.h || 60) * 0.2) + 14;
        { const pad = shapePadding(shape, node.w, node.h); if (pad) Object.assign(nodeStyle, pad); }   // 2.2.9
        if (shape === 'diamond') nodeStyle.padding = `${Math.round((node.h || 150) * 0.2)}px ${Math.round((node.w || 150) * 0.24)}px`;
        if (node.color) {
          const vars = deriveAccentVars(node.color);
          if (vars) Object.assign(nodeStyle, vars);
        }

        return (
          <div
            key={node.id}
            className={cls}
            data-nid={node.id}
            style={nodeStyle}
            onMouseDown={(e) => { if (!isEditingText) onMouseDownNode(e, node); }}
            onMouseEnter={() => {
              setHoverNodeId(node.id);
              if (link) setLink(prev => prev ? { ...prev, overId: node.id } : prev);
            }}
            onMouseLeave={() => {
              setHoverNodeId(prev => (String(prev) === String(node.id) ? null : prev));
              if (link) setLink(prev => (prev && String(prev.overId) === String(node.id) ? { ...prev, overId: null } : prev));
            }}
            onMouseUp={(e) => {
              if (link) { e.stopPropagation(); finishLink(node); }
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (isEditingText) return;
              if (drag?.moved) return;
              if (didLinkRef.current) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const additive = e.shiftKey || e.metaKey || e.ctrlKey;
              // Edit mode: left click only selects (move/resize); the context
              // menu popup opens with RIGHT click only.
              onNodeClick(node.id, rect, editMode ? false : true, { additive });
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (isEditingText) return;
              // If several nodes are selected and this is one of them, open the
              // multi-node action menu instead of the single-node popup.
              if (editMode && multiSel.size > 1 && multiSel.has(String(node.id))) {
                setMultiMenu({ x: e.clientX, y: e.clientY });
                return;
              }
              const rect = e.currentTarget.getBoundingClientRect();
              onNodeClick(node.id, rect, true);
            }}
          >
            <ShapeBg shape={shape} style={style} w={node.w} h={node.h} />
            {style !== 'solid' && !SVG_SHAPES.includes(shape) && <BoxDash shape={shape} w={node.w} h={node.h} />}
            {style === 'solid' && shape === 'subprocess' && <SubLines />}
            {/* a shape the source file gave no number keeps its id hidden (imported page markers, data blocks) */}
            {!node.hideNum && <div className="num">{node.id}</div>}
            {isEditingText ? (
              <textarea
                className="node-text-edit"
                autoFocus
                rows={1}
                // as tall as the text (it grows line by line while typing), so it stays inside the shape
                ref={(el) => {
                  if (!el) return;
                  el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`;
                  // 2.1: a document's bottom edge is a wave (the lowest ~14%): room under the box so the
                  // text never runs into it, however long it gets while typing
                  if (shape === 'document' || shape === 'documents') el.style.marginBottom = `${Math.round(el.scrollHeight * 0.2) + 6}px`;
                }}
                style={isSvgShape && editBoxW.current ? { width: Math.max(90, editBoxW.current + 14), flex: '0 0 auto', maxWidth: '100%' } : undefined}
                value={editingText}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setEditingText(e.target.value)}
                onFocus={(e) => e.target.select()}
                onBlur={() => commitEditText(node.id)}
                onKeyDown={(e) => {
                  // 2.1: lists ("1. ", "* ", "- ") and Shift / Alt + Enter for a new line (textEdit/listTyping.js)
                  if (listKeyDown(e, setEditingText)) return;
                  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitEditText(node.id); }
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setEditingId(null);
                    if (onNodeInteractionEnd) onNodeInteractionEnd();
                  }
                }}
              />
            ) : (
              <div
                className={`text ${String(node.text || '').includes('\n') ? 'multi' : ''}`}
                onDoubleClick={(e) => startEditText(e, node)}
                title={editMode ? 'İki dəfə klikləyin: mətni redaktə et' : undefined}
              >
                {node.text}
              </div>
            )}

            {showHandles && (onlyLeft(node) ? ['left'] : SIDES).map(side => (
              <div
                key={side}
                className={`link-handle ${side} ${shape === 'diamond' ? 'on-diamond' : ''}`}
                style={dotAt(node, side)}
                title={process.edges.some(ed => (String(ed.from) === String(node.id) && (ed.s || 'right') === side) || (String(ed.to) === String(node.id) && (ed.e || 'left') === side))
                  ? 'Sürükləyin: buradakı oxun ucunu başqa yerə aparın (Shift + sürükləmə: yeni ox)'
                  : 'Ox çəkmək üçün sürükləyin'}
                onMouseDown={(e) => onHandleMouseDown(e, node, side)}
                onClick={(e) => e.stopPropagation()}
              >
                <span className="link-dot" />
              </div>
            ))}

            {/* edit mode: one square frame for every shape, running exactly along
                the box edge through the corner squares and the side circles */}
            {editMode && (isSelected || isMultiSel) && <div className="sel-frame" aria-hidden="true" />}
            {editMode && !drag && !resize && isSelected && !isEditingText && CORNERS.map(corner => (
              <div
                key={corner}
                className={`resize-handle ${corner}`}
                title="Ölçünü dəyişmək üçün sürükləyin"
                onMouseDown={(e) => onResizeMouseDown(e, node, corner)}
                onClick={(e) => e.stopPropagation()}
              />
            ))}
          </div>
        );
      })}
      {/* 2.2.30: guide lines dragged out of the rulers */}
      {editMode && <GuideLines process={process} width={canvasW} height={canvasH} editable={!!onGuides} onGuides={onGuides} />}
      {/* 2.2.29: free-hand drawing (the Çək tab), its own layer above the shapes */}
      <InkLayer ink={process.ink} width={canvasW} height={canvasH} editable={editMode && !!onInk} onInk={onInk}
        show={editMode || process.inkShow !== false} />
    </div>
  );
}

/* Vertical lane name that never gets cut off: if it doesn't fit the rail at
   12px, the font steps down (to 8px) until it does. */
// The lane title: size and lines come from laneLabelLayout (text + lane height only), so it looks
// the same at every zoom. Worked out again once the page font has loaded.
function LaneLabel({ label, h }) {
  const [fontTick, setFontTick] = useState(0);
  useEffect(() => {
    let alive = true;
    document.fonts?.ready?.then(() => { if (alive) setFontTick(t => t + 1); });
    return () => { alive = false; };
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { size, lines } = useMemo(() => laneLabelLayout(label, h), [label, h, fontTick]);
  return (
    <div className="lane-label" style={{ fontSize: size, whiteSpace: 'nowrap' }}>
      {lines.map((line, i) => (
        <span key={i}>{line}{i < lines.length - 1 && <br />}</span>
      ))}
    </div>
  );
}

// 2.2: the outline of each pointed shape (0..100); drawn with rounded corners in real pixels
// (shapes/roundedShape.js), and arrows touch that same rounded outline (anchor)
export const POLY_SHAPES = {
  diamond: '50,2 98,50 50,98 2,50',
  parallelogram: '20,5 98,5 80,95 2,95',
  preparation: '25,2 75,2 98,50 75,98 25,98 2,50',
  manualinput: '2,22 98,2 98,98 2,98',
  trapezoid: '22,4 78,4 98,96 2,96',
  triangledown: '3,6 97,6 50,97',
};
// the new shapes whose outline is straight lines only: their attach points follow the rounded tips too
const ROUND_TOUCH = { ...POLY_SHAPES, offpage: '4,2 96,2 96,62 50,98 4,62', looplimit: '18,2 82,2 98,22 98,98 2,98 2,22', extract: '50,3 97,95 3,95', storage: '2,2 98,2 98,98 2,98',
  card: '20,2 98,2 98,98 2,98 2,24', msgto: '22,2 98,2 98,98 22,98 2,50', msgfrom: '2,2 98,2 98,98 2,98 18,50' };
export const DOCUMENT_D = 'M0,0 H100 V86 C78,99 64,99 50,88 C36,77 22,77 0,86 Z';

// 2.2.10: the outline (Xətt / Kəsik) of a CSS-drawn box, drawn like the other shapes' outlines (same
// width at every zoom, same 7/5 dashes) instead of the browser's border, which snaps to 1 px when
// zoomed out and has its own small dashes
function BoxDash({ shape, w, h }) {
  const ref = useRef(null);
  const [sz, setSz] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      const ww = el.clientWidth, hh = el.clientHeight;
      if (ww && hh) setSz(p => (p && Math.abs(p.w - ww) < 0.5 && Math.abs(p.h - hh) < 0.5 ? p : { w: ww, h: hh }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [shape]);
  const W = Math.max(1, sz?.w || (w || 100) + 4), H = Math.max(1, sz?.h || (h || 60) + 4);
  return (
    <svg ref={ref} className="box-dash" viewBox={`0 0 ${f2(W)} ${f2(H)}`} aria-hidden="true">
      <path d={roundBoxPath(0, 0, W, H, boxRadii(shape, W, H), 1)} className="box-dash-path" />
      {/* Alt Proses's side lines, drawn here too so both are the same width at any zoom */}
      {shape === 'subprocess' && <path d={`M15 0 V${f2(H)} M${f2(W - 15)} 0 V${f2(H)}`} className="box-dash-path sub-lines" />}
    </svg>
  );
}

// 2.2.10: Alt Proses's side lines on a filled box (CSS lines snapped to different widths when zoomed)
function SubLines() {
  const ref = useRef(null);
  const [sz, setSz] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => { const ww = el.clientWidth, hh = el.clientHeight; if (ww && hh) setSz({ w: ww, h: hh }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const W = sz?.w || 200, H = sz?.h || 60;
  return (
    <svg ref={ref} className="sub-lines-svg" viewBox={`0 0 ${f2(W)} ${f2(H)}`} aria-hidden="true">
      <path d={`M12.8 0 V${f2(H)} M${f2(W - 12.8)} 0 V${f2(H)}`} className="sub-lines-solid" />
    </svg>
  );
}

function ShapeBg({ shape, style, w, h }) {
  const dash = style === 'dashed' ? '7 5' : undefined;
  // the drawing follows the box's real size (it grows past its saved height while text is typed)
  const ref = useRef(null);
  const [sz, setSz] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      const ww = el.clientWidth, hh = el.clientHeight;
      if (ww && hh) setSz(p => (p && Math.abs(p.w - ww) < 0.5 && Math.abs(p.h - hh) < 0.5 ? p : { w: ww, h: hh }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [shape]);
  const W = Math.max(1, sz?.w || w || 100), H = Math.max(1, sz?.h || h || 100);
  const box = `0 0 ${f2(W)} ${f2(H)}`;

  if (POLY_SHAPES[shape]) {
    return (
      <svg ref={ref} className="shape-svg" viewBox={box} preserveAspectRatio="none" aria-hidden="true">
        <path
          d={roundedPolygonD(polyPx(POLY_SHAPES[shape], W, H))}
          className="shape-fill"
          strokeDasharray={dash}
        />
      </svg>
    );
  }
  if (NEW_SHAPES[shape]) {
    return (
      <svg ref={ref} className="shape-svg" viewBox={box} preserveAspectRatio="none" aria-hidden="true">
        {NEW_SHAPES[shape].map((l, i) => (
          <path
            key={i}
            d={l.kind === 'line' ? scalePath(layerD(l, W, H), 0, 0, W, H) : roundedPathD(layerD(l, W, H), W, H)}
            className={l.kind === 'fill' ? 'shape-fill' : `shape-${l.kind}`}
            strokeDasharray={l.kind === 'line' && !l.dashWith ? undefined : dash}
          />
        ))}
      </svg>
    );
  }
  if (shape === 'document') {
    return (
      <svg ref={ref} className="shape-svg" viewBox={box} preserveAspectRatio="none" aria-hidden="true">
        <path
          d={roundedPathD(DOCUMENT_D, W, H)}
          className="shape-fill"
          strokeDasharray={dash}
        />
      </svg>
    );
  }
  return null;
}
const f2 = n => +Number(n).toFixed(2);

// How close two sides' distances need to be (in canvas px) before we treat
// the drop point as "ambiguous" and fall back to the source-facing side.
const SIDE_AMBIGUITY_PX = 16;

function nearestSide(node, pt, fromPt) {
  if (onlyLeft(node)) return 'left';   // 2.2.8: the note bracket takes arrows on its left only
  const dTop = Math.abs(pt.y - node.y);
  const dBottom = Math.abs(pt.y - (node.y + node.h));
  const dLeft = Math.abs(pt.x - node.x);
  const dRight = Math.abs(pt.x - (node.x + node.w));
  const dists = [
    ['top', dTop],
    ['bottom', dBottom],
    ['left', dLeft],
    ['right', dRight],
  ].sort((a, b) => a[1] - b[1]);

  // The drop point clearly favors one side over the others — honor exactly
  // where the arrow was dragged to.
  if (!fromPt || dists[1][1] - dists[0][1] >= SIDE_AMBIGUITY_PX) {
    return dists[0][0];
  }

  // Only when the drop is genuinely ambiguous (near the middle, or two sides
  // are nearly tied — e.g. a small/close, stacked sub-process box) do we
  // fall back to the side facing back toward the source, so the elbow enters
  // naturally instead of doubling back.
  return sideTowardPoint(fromPt, { x: node.x + node.w / 2, y: node.y + node.h / 2 });
}

// The side of a free (cursor) endpoint that faces back toward the source, so
// the elbow enters it naturally instead of doubling back.
function sideTowardPoint(fromPt, toPt) {
  const dx = toPt.x - fromPt.x, dy = toPt.y - fromPt.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'left' : 'right';
  return dy >= 0 ? 'top' : 'bottom';
}

/* Compute the live, bent (orthogonal, Figma-style) preview path for whatever
   link drag is in progress — either creating a new arrow, or reconnecting an
   existing one. Returns { d, color, dashed, markerStart, markerEnd } or null.
   The moving end snaps to a hovered node's nearest side, otherwise follows the
   cursor as a zero-size virtual node so the router still produces a clean elbow. */
function computeLinkPath(link, process) {
  if (!link) return null;
  const nodeMap = Object.fromEntries(process.nodes.map(n => [String(n.id), n]));
  const V = pt => ({ id: null, x: pt.x, y: pt.y, w: 0, h: 0 });

  if (link.reconnect) {
    const edge = process.edges[link.reconnect.edgeIndex];
    if (!edge) return null;
    const draggingFrom = link.reconnect.end === 'from';
    const fixedId = draggingFrom ? edge.to : edge.from;
    const fixedNode = nodeMap[String(fixedId)];
    if (!fixedNode) return null;
    const fixedSide = draggingFrom ? (edge.e || 'left') : (edge.s || 'right');

    const target = link.overId != null ? nodeMap[String(link.overId)] : null;
    let movingNode, movingSide;
    if (target && String(target.id) !== String(fixedId)) {
      movingNode = target; movingSide = nearestSide(target, link.cur, anchor(fixedNode, fixedSide));
    } else {
      movingNode = V(link.cur);
      movingSide = sideTowardPoint(anchor(fixedNode, fixedSide), link.cur);
    }
    // keep the arrow's direction (from → to) intact
    const [fromN, fromS, toN, toS] = draggingFrom
      ? [movingNode, movingSide, fixedNode, fixedSide]
      : [fixedNode, fixedSide, movingNode, movingSide];
    const { d } = edgeGeometry(fromN, toN, fromS, toS, edge.via, []);
    const arrow = edge.arrow || 'end';
    return {
      d,
      color: edge.color || 'var(--edge-color, var(--primary))',
      dashed: !!edge.dashed,
      markerStart: (arrow === 'start' || arrow === 'both') ? 'url(#arrow-link)' : undefined,
      markerEnd: (arrow === 'end' || arrow === 'both') ? 'url(#arrow-link)' : undefined
    };
  }

  // creating a new arrow from a node's side handle
  const fromNode = nodeMap[String(link.fromId)];
  if (!fromNode) return null;
  const fromSide = link.fromSide;
  const target = link.overId != null ? nodeMap[String(link.overId)] : null;
  let toN, toS;
  if (target && String(target.id) !== String(link.fromId)) {
    toN = target; toS = nearestSide(target, link.cur, anchor(fromNode, fromSide));
  } else {
    toN = V(link.cur); toS = sideTowardPoint(anchor(fromNode, fromSide), link.cur);
  }
  const { d } = edgeGeometry(fromNode, toN, fromSide, toS, null, []);
  return { d, color: 'var(--edge-color, var(--primary))', dashed: false, markerStart: undefined, markerEnd: 'url(#arrow-link)' };
}

/* ====== SVG EDGES ====== */
function Edges({ process, width, height, editMode, selectedEdgeId, onEdgeClick, onEdgeHandleMouseDown, reconnecting, editingEdgeIndex, onStartEdgeLabel, presentActiveId, moving, movingIds = null, zoom = 1, onEdgeVia, focusId = null }) {
  // dragging one straight line of the selected arrow (to make room, e.g. pull it lower)
  const [segDrag, setSegDrag] = useState(null);   // { i, k, horiz, base, delta }
  const svgRef = useRef(null);
  const justDragged = useRef(false);
  const nodeMap = Object.fromEntries(process.nodes.map(n => [String(n.id), n]));
  // Fan-out offsets so several arrows sharing one node-side don't overlap.
  const offsets = useMemo(() => endpointOffsets(process), [process.edges, process.nodes]);
  // Router-made arrows whose boxes moved / changed size get a fresh clean path
  // (instead of dropping back to the simple router).
  // (skipped while a box is being dragged — recomputed on drop)
  // While boxes move, the other arrows keep the path they had (a click or a
  // drag no longer makes every arrow jump to a different route and back).
  const lastRerouted = useRef({});
  const movingKey = movingIds ? movingIds.join(',') : '';
  const rerouted = useMemo(() => {
    if (!moving) {
      const r = stalePaths(process);
      lastRerouted.current = r;
      return r;
    }
    const busy = new Set(movingIds || []);
    const keep = {};
    process.edges.forEach((e, i) => {
      const prev = lastRerouted.current[i];
      if (prev && !busy.has(String(e.from)) && !busy.has(String(e.to))) keep[i] = prev;
    });
    return keep;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [process.edges, process.nodes, moving, movingKey]);
  // exact polyline of every arrow, as drawn
  const lines = useMemo(() => allEdgePoints(process, (e, i, a, b) => effectiveVia(e, a, b) || rerouted[i] || null, offsets),
    [process.edges, process.nodes, rerouted, offsets]);

  function startSegDrag(ev, i, k, base) {
    ev.stopPropagation();
    ev.preventDefault();
    const a = base[k], b = base[k + 1];
    const horiz = Math.abs(a.y - b.y) < 0.5;
    // position in diagram units (the svg moves with the scroll, so a scroll
    // while the line is held moves the line too)
    const at = (m) => {
      const r = svgRef.current?.getBoundingClientRect();
      if (!r) return 0;
      return ((horiz ? m.clientY - r.top : m.clientX - r.left) / (zoom || 1));
    };
    const start = at(ev);
    let delta = 0;
    setSegDrag({ i, k, horiz, base, delta: 0 });
    const scroller = svgRef.current?.closest('.diagram-canvas')?.parentElement || svgRef.current?.parentElement?.parentElement;
    // lines it can line up with: every other corner of this arrow (its ends
    // included). Close to one (a few px) it clicks into line, so the arrow goes
    // straight; moving on past it lets go again.
    const here = horiz ? a.y : a.x;
    const lineUp = base.filter((_, j) => j !== k && j !== k + 1).map(p => (horiz ? p.y : p.x));
    const SNAP_PX = 7;
    const move = (m) => {
      const raw = at(m) - start;
      let best = null, bd = SNAP_PX / Math.max(0.5, zoom || 1);
      for (const c of lineUp) { const dd = Math.abs(here + raw - c); if (dd < bd) { bd = dd; best = c; } }
      delta = best != null ? Math.round(best - here) : Math.round(raw);
      // the arrow's menu steps aside while the line is held (back on release)
      if (delta) document.body.classList.add('mp-arrow-dragging');
      setSegDrag({ i, k, horiz, base, delta });
      edgeAutoScroll.update(scroller, m, move);
    };
    const up = () => {
      edgeAutoScroll.stop();
      document.body.classList.remove('mp-arrow-dragging');
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      setSegDrag(null);
      if (Math.abs(delta) < 3) return;          // a click, not a drag: the arrow's menu opens as usual
      justDragged.current = true;
      setTimeout(() => { justDragged.current = false; }, 0);
      const e = process.edges[i];
      const from = nodeMap[String(e.from)], to = nodeMap[String(e.to)];
      if (!from || !to || !onEdgeVia) return;
      const moved = moveSegment(base, k, delta);
      onEdgeVia(i, viaFromPoints(moved), viaSignatureOf(from, to, e));
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }
  // pressing anywhere on the selected arrow and dragging moves the straight line under the pointer
  function startNearestSegDrag(ev, i) {
    const pts = lines[i];
    const r = svgRef.current?.getBoundingClientRect();
    if (!pts || !r) return;
    const base = simplifyRoute(pts);
    const x = (ev.clientX - r.left) / (zoom || 1), y = (ev.clientY - r.top) / (zoom || 1);
    let best = -1, bd = 14;
    for (let k = 1; k <= base.length - 3; k++) {
      const d = distToSeg(x, y, base[k], base[k + 1]);
      if (d < bd) { bd = d; best = k; }
    }
    if (best >= 0) startSegDrag(ev, i, best, base);
  }

  return (
    <svg
      ref={svgRef}
      className="edges"
      width={width}
      height={height}
      style={{ position: 'absolute', top: 0, left: 0, overflow: 'visible', pointerEvents: 'none' }}
    >
      <defs>
        {/* context-stroke lets one marker follow whatever color each path uses */}
        <marker id="arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          {/* soft (slightly rounded) corners on all three points */}
          <path d="M 1.6 1.9 L 8.3 5 L 1.6 8.1 Z" fill="context-stroke" stroke="context-stroke" strokeWidth="1.5" strokeLinejoin="round" />
        </marker>
        <marker id="arrow-fallback" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 1.6 1.9 L 8.3 5 L 1.6 8.1 Z" fill="var(--edge-color, var(--primary))" stroke="var(--edge-color, var(--primary))" strokeWidth="1.5" strokeLinejoin="round" />
        </marker>
      </defs>
      {process.edges.map((e, i) => {
        const from = nodeMap[String(e.from)];
        const to = nodeMap[String(e.to)];
        if (!from || !to) return null;
        // While an endpoint of this edge is being dragged, hide the stored edge —
        // the live bent preview above shows it moving instead (so it reads as
        // "moving this arrow", not "a new straight arrow appeared").
        if (reconnecting && String(reconnecting.edgeIndex) === String(i)) return null;
        const obstacles = process.nodes.filter(
          n => String(n.id) !== String(from.id) && String(n.id) !== String(to.id)
        );
        const sSide = e.s || 'right';
        const eSide = e.e || 'left';
        const off = offsets[i] || { fromOff: 0, toOff: 0 };
        const dragging = segDrag && segDrag.i === i;
        const pts = dragging ? moveSegment(segDrag.base, segDrag.k, segDrag.delta) : lines[i];
        const d = pts ? roundedPath(pts, CORNER_R) : '';
        const mid = pts ? labelPoint(pts) : { x: 0, y: 0 };
        void obstacles;
        const stroke = e.color || (e.dashed ? '#7ba0b3' : 'var(--edge-color, var(--primary))');
        const isSel = String(selectedEdgeId) === String(i);
        const fromPt = anchor(from, sSide, off.fromOff);
        const toPt = anchor(to, eSide, off.toOff);
        // Which ends carry an arrowhead. Default 'end' keeps old diagrams intact.
        const arrow = e.arrow || 'end';
        const markerStart = (arrow === 'start' || arrow === 'both') ? 'url(#arrow)' : undefined;
        const markerEnd = (arrow === 'end' || arrow === 'both') ? 'url(#arrow)' : undefined;
        const hasLabel = e.label && String(e.label).trim().length > 0;
        const isEditingLabel = String(editingEdgeIndex) === String(i);
        const labelText = String(e.label || '');
        const labelW = Math.max(22, labelText.length * 7 + 16);
        // Presentation: only the arrow *arriving* at the current node stays
        // lit and draws itself. Its outgoing arrows (to not-yet-reached nodes)
        // dim like every other edge.
        const presenting = presentActiveId != null;
        const flowIn = presenting && String(e.to) === String(presentActiveId);
        // a box opened (its info window): 2.0, every arrow fades and blurs, only the box stays clear
        const focusing = !presenting && focusId != null;
        const dimEdge = (presenting && !flowIn) || focusing;
        return (
          <g
            key={i}
            className={`edge-group ${isSel ? 'sel' : ''} ${dimEdge ? 'edge-dim' : ''}`}
            style={{ opacity: dimEdge ? (focusing ? 0.28 : 0.2) : 1, transition: 'opacity 0.35s ease, filter 0.35s ease' }}
          >
            {/* selection glow underlay — follows this edge's own color, not the global theme */}
            {isSel && (
              <path d={d} fill="none" stroke={stroke}
                strokeOpacity="0.28" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            )}
            {/* wide invisible hit area — only clickable in edit mode.
                Single click selects the edge; double click edits its label. */}
            {editMode && (
              <path
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth="16"
                strokeLinecap="round"
                style={{ pointerEvents: 'stroke', cursor: isSel ? 'move' : 'pointer' }}
                onMouseDown={(ev) => { if (isSel && ev.button === 0) startNearestSegDrag(ev, i); }}
                onClick={(ev) => {
                  ev.stopPropagation();
                  if (justDragged.current) return;
                  const pt = { left: ev.clientX, right: ev.clientX, top: ev.clientY, bottom: ev.clientY, width: 0, height: 0 };
                  onEdgeClick && onEdgeClick(i, pt);
                }}
                onDoubleClick={(ev) => {
                  ev.stopPropagation();
                  onStartEdgeLabel && onStartEdgeLabel(i, mid, e.label);
                }}
              />
            )}
            {/* visible line — during presentation the edge arriving at the
                current node draws itself from start → hədəf, once. The `key`
                changes with the active node so the one-shot replays each step. */}
            <path
              key={flowIn ? `line-draw-${presentActiveId}` : 'line'}
              d={d}
              className={flowIn ? 'edge-draw-anim' : ''}
              stroke={stroke}
              strokeWidth={isSel ? 3 : 2}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={flowIn ? undefined : (e.dashed ? '5 5' : null)}
              pathLength={flowIn ? 1 : undefined}
              markerStart={markerStart}
              markerEnd={markerEnd}
              style={{ pointerEvents: 'none' }}
            />
            {/* edge text label sitting on the middle of the line */}
            {hasLabel && !isEditingLabel && (
              <g
                className="edge-label"
                style={{ pointerEvents: editMode ? 'all' : 'none', cursor: editMode ? 'text' : 'default' }}
                onMouseDown={(ev) => editMode && ev.stopPropagation()}
                onClick={(ev) => {
                  if (!editMode) return;
                  ev.stopPropagation();
                  const pt = { left: ev.clientX, right: ev.clientX, top: ev.clientY, bottom: ev.clientY, width: 0, height: 0 };
                  onEdgeClick && onEdgeClick(i, pt);
                }}
                onDoubleClick={(ev) => {
                  if (!editMode) return;
                  ev.stopPropagation();
                  onStartEdgeLabel && onStartEdgeLabel(i, mid, e.label);
                }}
              >
                <rect
                  x={mid.x - labelW / 2} y={mid.y - 11}
                  width={labelW} height={22} rx={6}
                  className="edge-label-bg"
                  stroke={stroke}
                />
                <text x={mid.x} y={mid.y} className="edge-label-text"
                  dominantBaseline="central" textAnchor="middle">{labelText}</text>
              </g>
            )}
            {/* the selected arrow: a small grip on each of its straight lines — drag it to move that line */}
            {editMode && isSel && !reconnecting && pts && (() => {
              const base = dragging ? segDrag.base : simplifyRoute(pts);
              const shown = dragging ? simplifyRoute(pts) : base;
              const grips = [];
              for (let k = 1; k <= shown.length - 3; k++) {
                const a = shown[k], b = shown[k + 1];
                const horiz = Math.abs(a.y - b.y) < 0.5, vert = Math.abs(a.x - b.x) < 0.5;
                const len = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
                if ((!horiz && !vert) || len < 26) continue;
                if (dragging && !(segDrag.horiz ? horiz : vert)) continue;
                // the grip sits in the middle of the line, unless the arrow's label
                // (Bəli / Xeyr ...) is there: then it moves along the line, clear of it
                let cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
                if (hasLabel) {
                  const clearW = (horiz ? labelW / 2 : 11) + 20;
                  const near = (x, y) => Math.abs(x - mid.x) < (horiz ? clearW : 22) && Math.abs(y - mid.y) < (horiz ? 22 : clearW);
                  if (near(cx, cy)) {
                    const spots = [0.25, 0.75, 0.15, 0.85].map(t => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }));
                    const free = spots.find(p => !near(p.x, p.y));
                    if (free) { cx = free.x; cy = free.y; }
                    else if (horiz) { cx = mid.x + (cx >= mid.x ? 1 : -1) * clearW; }
                    else { cy = mid.y + (cy >= mid.y ? 1 : -1) * clearW; }
                  }
                }
                grips.push(
                  <rect key={`g${k}`} className={`edge-grip ${dragging ? 'on' : ''}`}
                    x={horiz ? cx - 12 : cx - 4} y={horiz ? cy - 4 : cy - 12}
                    width={horiz ? 24 : 8} height={horiz ? 8 : 24} rx="4"
                    stroke={stroke}
                    style={{ pointerEvents: dragging ? 'none' : 'all', cursor: horiz ? 'ns-resize' : 'ew-resize' }}
                    onMouseDown={(ev) => ev.button === 0 && startSegDrag(ev, i, k, base)}
                  >
                    <title>Sürükləyin: bu xətti yerindən tərpədin</title>
                  </rect>
                );
              }
              return grips;
            })()}
            {/* draggable endpoint handles — drag onto a different node to reconnect */}
            {editMode && isSel && (
              <>
                <circle
                  cx={fromPt.x} cy={fromPt.y} r="7"
                  className="edge-endpoint"
                  style={{ pointerEvents: 'all', cursor: 'grab' }}
                  onMouseDown={(ev) => onEdgeHandleMouseDown(ev, i, 'from', fromPt)}
                />
                <circle
                  cx={toPt.x} cy={toPt.y} r="7"
                  className="edge-endpoint"
                  style={{ pointerEvents: 'all', cursor: 'grab' }}
                  onMouseDown={(ev) => onEdgeHandleMouseDown(ev, i, 'to', toPt)}
                />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/* ====== scrolling the canvas while something is dragged to its edge ====== */
// Near an edge of the visible area the canvas scrolls that way, slowly at
// first and a bit faster the closer the pointer gets. Every tick replays the
// last pointer position, so whatever is held keeps following the pointer.
const edgeAutoScroll = (() => {
  const ZONE = 70, MAX = 7;
  let el = null, vel = null, raf = 0, last = null, tick = null;
  function loop() {
    if (!vel || !el) { raf = 0; return; }
    const bx = el.scrollLeft, by = el.scrollTop;
    el.scrollLeft += vel.vx;
    el.scrollTop += vel.vy;
    if ((el.scrollLeft !== bx || el.scrollTop !== by) && tick && last) tick(last);
    raf = requestAnimationFrame(loop);
  }
  function speed(dist) {            // dist: how far inside the edge zone (0..1)
    const t = Math.max(0, Math.min(1, dist));
    return Math.max(1, Math.round(MAX * t * t));
  }
  return {
    update(scroller, e, onTick) {
      if (!scroller || !e) return;
      el = scroller;
      tick = onTick || null;
      last = {
        clientX: e.clientX, clientY: e.clientY, buttons: e.buttons, target: e.target,
        shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey,
        preventDefault() {}, stopPropagation() {}
      };
      const r = scroller.getBoundingClientRect();
      // the toolbar floats over the top of the canvas: count from its bottom
      let top = r.top;
      const bar = document.querySelector('.diagram-toolbar, .editor-toolbar, .edit-toolbar');
      if (bar) { const b = bar.getBoundingClientRect(); if (b.bottom > top && b.bottom < r.bottom - 100) top = b.bottom; }
      let vx = 0, vy = 0;
      if (e.clientX > r.right - ZONE) vx = speed((e.clientX - (r.right - ZONE)) / ZONE);
      else if (e.clientX < r.left + ZONE) vx = -speed(((r.left + ZONE) - e.clientX) / ZONE);
      if (e.clientY > r.bottom - ZONE) vy = speed((e.clientY - (r.bottom - ZONE)) / ZONE);
      else if (e.clientY < top + ZONE) vy = -speed(((top + ZONE) - e.clientY) / ZONE);
      if (!vx && !vy) { vel = null; return; }
      vel = { vx, vy };
      if (!raf) raf = requestAnimationFrame(loop);
    },
    stop() {
      vel = null; tick = null; last = null;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }
  };
})();

/* ====== dragging one line of an arrow ====== */
// The route without in-between points on one straight line; the start and end
// (the node points and their short stubs) always stay.
function simplifyRoute(pts) {
  const n = pts.length;
  const out = [];
  pts.forEach((p, j) => {
    const q = { x: p.x, y: p.y, fixed: j <= 1 || j >= n - 2 };
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - q.x) < 0.5 && Math.abs(last.y - q.y) < 0.5) { last.fixed = last.fixed || q.fixed; return; }
    out.push(q);
    while (out.length >= 3) {
      const a = out[out.length - 3], b = out[out.length - 2], c = out[out.length - 1];
      const col = (Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5) || (Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5);
      if (col && !b.fixed) out.splice(out.length - 2, 1); else break;
    }
  });
  return out;
}
// Line k (base[k] → base[k+1]) moved sideways by d. A fixed end (a node stub) stays
// and gets a short connecting line, so the arrow stays attached to its box.
function moveSegment(base, k, d) {
  const a = base[k], b = base[k + 1];
  const horiz = Math.abs(a.y - b.y) < 0.5;
  const sh = p => (horiz ? { x: p.x, y: p.y + d } : { x: p.x + d, y: p.y });
  const res = base.slice(0, k).map(p => ({ x: p.x, y: p.y }));
  if (a.fixed) res.push({ x: a.x, y: a.y });
  res.push(sh(a), sh(b));
  if (b.fixed) res.push({ x: b.x, y: b.y });
  base.slice(k + 2).forEach(p => res.push({ x: p.x, y: p.y }));
  return res;
}
// The bend list pathPoints() draws from. pathPoints walks from the start stub to
// each bend going across first, then up/down; on a right-angled line every
// in-between corner can be used as a bend as it is.
function viaFromPoints(pts) {
  return pts.slice(2, -2).map(v => ({ x: Math.round(v.x), y: Math.round(v.y) }));
}
// the same key effectiveVia() checks: when a box moves later, the arrow is laid out cleanly again
function viaSignatureOf(from, to, e) {
  const r = n => `${Math.round(n.x)},${Math.round(n.y)},${Math.round(n.w)},${Math.round(n.h)}`;
  return `${r(from)}|${r(to)}|${e.s || 'right'}|${e.e || 'left'}`;
}
function distToSeg(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L));
  return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
}

/* ====== marquee helpers ====== */
function normRect(m) {
  const x = Math.min(m.x0, m.x1), y = Math.min(m.y0, m.y1);
  return { x, y, w: Math.abs(m.x1 - m.x0), h: Math.abs(m.y1 - m.y0) };
}
function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/* ====== PATH ROUTING ====== */
// Normalised (0–100) outlines of the SVG-bodied shapes, mirroring ShapeBg so a
// connection point can be pulled in onto the *visible* edge instead of the
// rectangular bounding box (which leaves a gap on slanted shapes).
const SHAPE_POLY = {
  diamond:       [[50, 2], [98, 50], [50, 98], [2, 50]],
  parallelogram: [[20, 5], [98, 5], [80, 95], [2, 95]],
  preparation:   [[25, 2], [75, 2], [98, 50], [75, 98], [25, 98], [2, 50]],
  manualinput:   [[2, 22], [98, 2], [98, 98], [2, 98]],
  trapezoid:     [[22, 4], [78, 4], [98, 96], [2, 96]],
  document:      [[0, 0], [100, 0], [100, 86], [50, 88], [0, 86]],
  triangledown:  [[3, 6], [97, 6], [50, 97]],
  ...NEW_SHAPE_POLY,
};

// First point where the ray from the shape centre toward `target` crosses the
// polygon outline — i.e. where an arrow should actually touch the shape.
function rayHitsPolygon(center, target, poly) {
  const dx = target.x - center.x, dy = target.y - center.y;
  let bestT = Infinity, best = null;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i], p2 = poly[(i + 1) % poly.length];
    const ex = p2.x - p1.x, ey = p2.y - p1.y;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((p1.x - center.x) * ey - (p1.y - center.y) * ex) / den;
    const u = ((p1.x - center.x) * dy - (p1.y - center.y) * dx) / den;
    if (t > 1e-6 && u >= -1e-6 && u <= 1 + 1e-6 && t < bestT) {
      bestT = t; best = { x: center.x + dx * t, y: center.y + dy * t };
    }
  }
  return best;
}

function rectAnchor(node, side, offset = 0) {
  const { x, y, w, h } = node;
  // `offset` slides the point along the side (perpendicular to the exit
  // direction) so several arrows sharing one side fan out instead of stacking.
  switch (side) {
    case 'top':    return { x: x + w / 2 + offset, y };
    case 'right':  return { x: x + w, y: y + h / 2 + offset };
    case 'bottom': return { x: x + w / 2 + offset, y: y + h };
    case 'left':   return { x, y: y + h / 2 + offset };
    default:       return { x: x + w / 2, y: y + h / 2 };
  }
}

// 1.9.48: a connection dot sits where its arrow touches the shape (on the slanted / curved edge),
// not on the box around it
function dotAt(node, side) {
  if (!node?.w || !node?.h) return undefined;
  const p = anchor(node, side, 0);
  return { left: +(p.x - node.x).toFixed(1), top: +(p.y - node.y).toFixed(1) };
}

export function anchor(node, side, offset = 0) {
  const base = rectAnchor(node, side, offset);
  const shape = node && node.type ? nodeView(node).shape : null;
  // 2.2.2: Stored data's outline follows the box size (half-round left end)
  const poly = shape === 'roundright' && node.w && node.h ? storedDataPoly(node.w, node.h) : (shape && SHAPE_POLY[shape]);
  if (!poly || !node.w || !node.h) return base;
  // Pull the point in onto the real (slanted/curved) edge so the arrow touches
  // the shape, not the rectangle around it.
  const { x, y, w, h } = node;
  const center = { x: x + w / 2, y: y + h / 2 };
  // 2.2: a shape drawn with rounded corners is touched on that rounded outline (its tips too)
  const abs = ROUND_TOUCH[shape]
    ? roundedPolygonPts(polyPx(ROUND_TOUCH[shape], w, h)).map(([px, py]) => ({ x: x + px, y: y + py }))
    : poly.map(([px, py]) => ({ x: x + (px / 100) * w, y: y + (py / 100) * h }));
  // 1.9.48: come in from just outside the box, straight across (the way the arrow leaves), and take
  // the first edge met: the point stays on the line of `offset`, so a moved point is still level
  // with its arrow (the old ray from the middle slanted, which left small steps in the arrow)
  const horiz = side === 'left' || side === 'right';
  const out = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] }[side] || [0, 0];
  const start = { x: base.x + out[0], y: base.y + out[1] };
  const inner = horiz ? { x: center.x, y: base.y } : { x: base.x, y: center.y };
  return rayHitsPolygon(start, inner, abs) || base;
}

/* Spread endpoints that share the same node + side so multiple arrows into (or
   out of) one node don't collapse onto a single point. Returns a map
   { [edgeIndex]: { fromOff, toOff } } of along-side pixel offsets. Endpoints are
   ordered by the opposite node's position so the fan-out doesn't cross itself. */
export function endpointOffsets(process) {
  const nodeMap = Object.fromEntries(process.nodes.map(n => [String(n.id), n]));
  const groups = new Map();
  const push = (key, rec) => { (groups.get(key) || groups.set(key, []).get(key)).push(rec); };

  process.edges.forEach((e, i) => {
    const from = nodeMap[String(e.from)];
    const to = nodeMap[String(e.to)];
    if (!from || !to) return;
    const sSide = e.s || 'right';
    const eSide = e.e || 'left';
    push(`${e.from}|${sSide}`, { i, end: 'from', other: to });
    push(`${e.to}|${eSide}`,   { i, end: 'to',   other: from });
  });

  const out = {};
  const slot = i => (out[i] || (out[i] = { fromOff: 0, toOff: 0 }));
  const GAP = 20, MARGIN = 12;

  // an arrow laid out by ELK (ai/elkLayout.js) keeps the exact points where ELK let it leave
  // and enter its boxes (so / eo), as long as its saved route still fits where the boxes are
  const fixed = new Set();
  process.edges.forEach((e, i) => {
    if (!e.offFor || (typeof e.so !== 'number' && typeof e.eo !== 'number')) return;
    const from = nodeMap[String(e.from)], to = nodeMap[String(e.to)];
    if (!from || !to) return;
    const r = n => `${Math.round(n.x)},${Math.round(n.y)},${Math.round(n.w)},${Math.round(n.h)}`;
    if (e.offFor !== `${r(from)}|${r(to)}|${e.s || 'right'}|${e.e || 'left'}`) return;   // a box moved since
    const s = slot(i);
    if (typeof e.so === 'number') s.fromOff = e.so;
    if (typeof e.eo === 'number') s.toOff = e.eo;
    fixed.add(i);
  });

  for (const [key, all] of groups) {
    const arr = all.filter(rec => !fixed.has(rec.i));   // ELK's points stay as they are
    if (arr.length < 2) continue; // a lone endpoint stays centered
    const node = nodeMap[key.slice(0, key.lastIndexOf('|'))];
    const side = key.slice(key.lastIndexOf('|') + 1);
    if (!node) continue;
    const horizontal = side === 'top' || side === 'bottom';
    const sideLen = horizontal ? node.w : node.h;
    arr.sort((a, b) => {
      const av = horizontal ? (a.other.x + a.other.w / 2) : (a.other.y + a.other.h / 2);
      const bv = horizontal ? (b.other.x + b.other.w / 2) : (b.other.y + b.other.h / 2);
      return av - bv;
    });
    const n = arr.length;
    const maxSpread = Math.max(0, sideLen - 2 * MARGIN);
    const gap = Math.min(GAP, maxSpread / (n - 1));
    arr.forEach((rec, j) => {
      const off = (j - (n - 1) / 2) * gap;
      const s = slot(rec.i);
      if (rec.end === 'from') s.fromOff = off; else s.toOff = off;
    });
  }
  return out;
}

// A point a short distance straight out from a node's side. Making the path
// start/end with this stub guarantees the line leaves/enters the shape
// perpendicular to its edge and never cuts back across the node body (fix 12).
const STUB = 12;
function stubPoint(pt, side, dist = STUB) {
  switch (side) {
    case 'top':    return { x: pt.x, y: pt.y - dist };
    case 'bottom': return { x: pt.x, y: pt.y + dist };
    case 'left':   return { x: pt.x - dist, y: pt.y };
    case 'right':  return { x: pt.x + dist, y: pt.y };
    default:       return { ...pt };
  }
}

// The last straight bit before the arrowhead is longer than the start stub, so
// a bend never sits right under the tip. It only grows where there is room:
// never past the previous bend / the start, so no line doubles back.
// arrowhead (~17 px) + the rounded corner (~10 px) + a visible straight bit
const END_STUB = 46;
function endStubLen(e, eSide, ref) {
  const n = eSide === 'top' ? [0, -1] : eSide === 'bottom' ? [0, 1] : eSide === 'left' ? [-1, 0] : [1, 0];
  const d = (ref.x - e.x) * n[0] + (ref.y - e.y) * n[1];
  if (!(d > STUB)) return STUB;
  return Math.min(END_STUB, d);
}

// Two boxes side by side whose arrow would only step a few px up or down (their middles are not
// exactly level) get one straight line instead of a tiny Z-step before the arrowhead. The line is
// put at a height that lies inside both boxes, so it still starts and ends on them.
const SNAP_PX = 24;
function straightened(pts, from, to, sSide, eSide) {
  if (!pts || pts.length < 3) return null;
  const opp = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };
  if (opp[sSide] !== eSide) return null;
  const horiz = sSide === 'left' || sSide === 'right';
  const k = horiz ? 'y' : 'x';
  const vals = pts.map(p => p[k]);
  if (Math.max(...vals) - Math.min(...vals) >= SNAP_PX) return null;
  const s = pts[0], e = pts[pts.length - 1];
  // the arrow must still go forward (no doubling back)
  if (horiz && (sSide === 'right' ? e.x <= s.x : e.x >= s.x)) return null;
  if (!horiz && (sSide === 'bottom' ? e.y <= s.y : e.y >= s.y)) return null;
  const span = n => horiz ? [(n.y || 0) + 6, (n.y || 0) + (n.h || 0) - 6] : [(n.x || 0) + 6, (n.x || 0) + (n.w || 0) - 6];
  const [fa, fb] = span(from), [ta, tb] = span(to);
  const lo = Math.max(fa, ta), hi = Math.min(fb, tb);
  if (lo > hi) return null;
  // a diamond, parallelogram, document ... : its attach point lies on the slanted / curved edge.
  // 1.9.48: such a point may slide along that edge too (anchor() finds it at the new height),
  // so two documents a few px apart also get one straight arrow. A shape on only one end keeps
  // its own point when the other box can meet it there.
  const slanted = n => !!SHAPE_POLY[nodeView(n).shape];
  const fixS = slanted(from), fixE = slanted(to);
  const ok = q => q >= lo && q <= hi;
  let v;
  if (fixS && !fixE && ok(s[k])) v = s[k];
  else if (fixE && !fixS && ok(e[k])) v = e[k];
  // else keep the arrowhead where it was if it can, else the start, else the middle of what both share
  else v = ok(e[k]) ? e[k] : ok(s[k]) ? s[k] : (lo + hi) / 2;
  const mid = n => horiz ? (n.y || 0) + (n.h || 0) / 2 : (n.x || 0) + (n.w || 0) / 2;
  const s2 = fixS ? anchor(from, sSide, v - mid(from)) : { ...s, [k]: v };
  const e2 = fixE ? anchor(to, eSide, v - mid(to)) : { ...e, [k]: v };
  if (Math.abs(s2[k] - v) > 0.5 || Math.abs(e2[k] - v) > 0.5) return null;
  if (horiz ? (sSide === 'right' ? e2.x <= s2.x + 8 : e2.x >= s2.x - 8) : (sSide === 'bottom' ? e2.y <= s2.y + 8 : e2.y >= s2.y - 8)) return null;
  return [{ ...s, ...s2, [k]: v }, { ...e, ...e2, [k]: v }];
}

// A tiny sideways piece (under JOG_PX) between two parallel pieces of a line looks like a glitch
// (it appears e.g. after connecting with a slightly uneven bend): line the two pieces up instead.
// The arrow's two ends and the short pieces leaving / entering the boxes are never moved.
const JOG_PX = 6;
function withoutJogs(pts) {
  if (!pts || pts.length < 4) return pts;
  const horiz = (a, b) => Math.abs(a.y - b.y) < 0.5;
  const vert = (a, b) => Math.abs(a.x - b.x) < 0.5;
  // first merge extra points on a straight stretch (routing around boxes can leave them),
  // so a whole stretch moves together
  const merged = [{ ...pts[0] }];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = merged[merged.length - 1], b = pts[i], c = pts[i + 1];
    if (Math.hypot(b.x - a.x, b.y - a.y) < 0.01) continue;
    if ((vert(a, b) && vert(b, c)) || (horiz(a, b) && horiz(b, c))) continue;
    merged.push({ ...b });
  }
  merged.push({ ...pts[pts.length - 1] });
  if (merged.length < 4) return merged;
  let p = merged;
  const n = p.length;
  const dir = (a, b) => ({ x: Math.sign(Math.round(b.x - a.x)), y: Math.sign(Math.round(b.y - a.y)) });
  const d0 = dir(p[0], p[1]), d1 = dir(p[n - 2], p[n - 1]);
  // still a right-angled line whose first and last pieces leave / enter the boxes the same way
  const valid = (q) => {
    for (let k = 0; k + 1 < q.length; k++) if (!horiz(q[k], q[k + 1]) && !vert(q[k], q[k + 1])) return false;
    const a = dir(q[0], q[1]), b = dir(q[q.length - 2], q[q.length - 1]);
    return a.x === d0.x && a.y === d0.y && b.x === d1.x && b.y === d1.y
      && Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y) >= 4 && Math.hypot(q[q.length - 1].x - q[q.length - 2].x, q[q.length - 1].y - q[q.length - 2].y) >= 4;
  };
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (let i = 1; i + 2 < n; i++) {
      const a = p[i], b = p[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len === 0 || len >= JOG_PX) continue;
      const kH = horiz(a, b) && vert(p[i - 1], a) && vert(b, p[i + 2]);
      const kV = vert(a, b) && horiz(p[i - 1], a) && horiz(b, p[i + 2]);
      if (!kH && !kV) continue;
      const k = kH ? 'x' : 'y';
      // move the later run onto the earlier one; if that breaks the line, the earlier onto the later
      const tryMove = (idx, val) => {
        const q = p.map(o => ({ ...o }));
        idx.forEach(t => { q[t][k] = val; });
        return idx.every(t => t > 0 && t < n - 1) && valid(q) ? q : null;
      };
      const q = tryMove([i + 1, i + 2], a[k]) || tryMove([i, i - 1], b[k]);
      if (q) { p = q; changed = true; }
    }
    if (!changed) break;
  }
  // drop points that no longer bend the line
  const out = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const a = out[out.length - 1], b = p[i], c = p[i + 1];
    if (Math.hypot(b.x - a.x, b.y - a.y) < 0.01) continue;
    if ((vert(a, b) && vert(b, c)) || (horiz(a, b) && horiz(b, c))) continue;
    out.push(b);
  }
  out.push(p[p.length - 1]);
  return out;
}

function pathPoints(from, to, sSide, eSide, via, sOff = 0, eOff = 0) {
  const pts = pathPoints0(from, to, sSide, eSide, via, sOff, eOff);
  return straightened(pts, from, to, sSide, eSide) || withoutJogs(pts);
}

function pathPoints0(from, to, sSide, eSide, via, sOff = 0, eOff = 0) {
  const s = anchor(from, sSide, sOff);
  const e = anchor(to, eSide, eOff);
  const sStub = stubPoint(s, sSide);
  // an arrow entering from above/below: its last flat run must not sit right
  // under the arrowhead; push it out to END_STUB when the line before allows
  if (via && via.length && (eSide === 'top' || eSide === 'bottom')) {
    const ny = eSide === 'bottom' ? 1 : -1;
    const last = via[via.length - 1];
    const prevY = via.length > 1 ? via[via.length - 2].y : sStub.y;
    const d = (last.y - e.y) * ny;
    if (d >= 0 && d < END_STUB) {
      const want = Math.min(END_STUB, Math.max(d, (prevY - e.y) * ny));
      if (want > d) via = [...via.slice(0, -1), { x: last.x, y: e.y + ny * want }];
    }
  }

  // bend before the arrowhead: as far as the previous bend allows (via), or
  // half way to the start (automatic route)
  const eRef = via && via.length ? via[via.length - 1] : sStub;
  const room = via && via.length ? endStubLen(e, eSide, eRef) : endStubLen(e, eSide, {
    x: e.x + (eRef.x - e.x) / 2, y: e.y + (eRef.y - e.y) / 2
  });
  const eStub = stubPoint(e, eSide, room);

  if (via && via.length > 0) {
    const pts = [s, sStub];
    let prev = sStub;
    for (const v of via) {
      pts.push({ x: v.x, y: prev.y });
      pts.push({ x: v.x, y: v.y });
      prev = v;
    }
    pts.push({ x: eStub.x, y: prev.y });
    pts.push(eStub);
    pts.push(e);
    return dedupe(pts);
  }

  // Route between the two stub points, then cap with the real anchors so the
  // arrow head still lands exactly on the node edge.
  const mid = midRoute(sStub, eStub, sSide, eSide);
  return dedupe([s, ...mid, e]);
}

// Orthogonal routing between two (already stubbed) points.
function midRoute(s, e, sSide, eSide) {
  if (Math.abs(s.x - e.x) < 1 || Math.abs(s.y - e.y) < 1) return [s, e];
  const sH = sSide === 'left' || sSide === 'right';
  const eH = eSide === 'left' || eSide === 'right';
  const sV = sSide === 'top' || sSide === 'bottom';
  const eV = eSide === 'top' || eSide === 'bottom';
  if (sV && eV) {
    // Both stubs already clear their node by STUB px. When both exit the SAME
    // way (both top / both bottom) the shared run must sit past the outer stub,
    // otherwise it doubles back across the source node. Opposite ways route
    // between them (average).
    const midY = sSide === eSide
      ? (sSide === 'bottom' ? Math.max(s.y, e.y) : Math.min(s.y, e.y))
      : (s.y + e.y) / 2;
    return [s, { x: s.x, y: midY }, { x: e.x, y: midY }, e];
  }
  if (sH && eH) {
    const midX = sSide === eSide
      ? (sSide === 'right' ? Math.max(s.x, e.x) : Math.min(s.x, e.x))
      : (s.x + e.x) / 2;
    return [s, { x: midX, y: s.y }, { x: midX, y: e.y }, e];
  }
  if (sV && eH) return [s, { x: s.x, y: e.y }, e];
  if (sH && eV) return [s, { x: e.x, y: s.y }, e];
  return [s, e];
}

/* ====== OBSTACLE AVOIDANCE ======
   The base orthogonal path (pathPoints) only knows about the two
   connected nodes. If a third node happens to sit on one of its
   straight segments, the line would previously cut right through it.
   This walks each segment and, if it overlaps a node's bounding box,
   inserts a rectangular "step" around that box on whichever side is
   closer. Runs a few passes since detouring can create a new overlap. */
const CLEARANCE = 16;
const MAX_AVOID_PASSES = 6;

function toBox(node) {
  return { x: node.x, y: node.y, w: node.w, h: node.h };
}

function segHitsBox(p1, p2, box, margin) {
  const bx1 = box.x - margin, by1 = box.y - margin;
  const bx2 = box.x + box.w + margin, by2 = box.y + box.h + margin;
  if (Math.abs(p1.y - p2.y) < 0.5) {
    // horizontal segment
    const y = p1.y;
    const x1 = Math.min(p1.x, p2.x), x2 = Math.max(p1.x, p2.x);
    if (y <= by1 || y >= by2) return false;
    return x2 > bx1 + 0.5 && x1 < bx2 - 0.5;
  }
  if (Math.abs(p1.x - p2.x) < 0.5) {
    // vertical segment
    const x = p1.x;
    const y1 = Math.min(p1.y, p2.y), y2 = Math.max(p1.y, p2.y);
    if (x <= bx1 || x >= bx2) return false;
    return y2 > by1 + 0.5 && y1 < by2 - 0.5;
  }
  return false; // diagonal segments aren't produced by this router
}

function detourAroundBox(p1, p2, box) {
  const bx1 = box.x - CLEARANCE, by1 = box.y - CLEARANCE;
  const bx2 = box.x + box.w + CLEARANCE, by2 = box.y + box.h + CLEARANCE;

  if (Math.abs(p1.y - p2.y) < 0.5) {
    // horizontal: step above or below the box, whichever is a shorter detour
    const y = p1.y;
    const dir = p2.x >= p1.x ? 1 : -1;
    const aboveDelta = Math.abs(by1 - y);
    const belowDelta = Math.abs(by2 - y);
    const newY = aboveDelta <= belowDelta ? by1 : by2;
    const lo = Math.min(p1.x, p2.x), hi = Math.max(p1.x, p2.x);
    let enterX = Math.max(lo, bx1);
    let exitX = Math.min(hi, bx2);
    if (dir < 0) [enterX, exitX] = [exitX, enterX];
    return [
      { x: enterX, y },
      { x: enterX, y: newY },
      { x: exitX, y: newY },
      { x: exitX, y }
    ];
  }
  if (Math.abs(p1.x - p2.x) < 0.5) {
    // vertical: step left or right of the box
    const x = p1.x;
    const dir = p2.y >= p1.y ? 1 : -1;
    const leftDelta = Math.abs(bx1 - x);
    const rightDelta = Math.abs(bx2 - x);
    const newX = leftDelta <= rightDelta ? bx1 : bx2;
    const lo = Math.min(p1.y, p2.y), hi = Math.max(p1.y, p2.y);
    let enterY = Math.max(lo, by1);
    let exitY = Math.min(hi, by2);
    if (dir < 0) [enterY, exitY] = [exitY, enterY];
    return [
      { x, y: enterY },
      { x: newX, y: enterY },
      { x: newX, y: exitY },
      { x, y: exitY }
    ];
  }
  return null;
}

function pathClearOfBoxes(pts, boxes) {
  for (let i = 0; i < pts.length - 1; i++) {
    for (const box of boxes) {
      if (segHitsBox(pts[i], pts[i + 1], box, CLEARANCE)) return false;
    }
  }
  return true;
}

// If the blocked segment's near end is a free bend (fed by a perpendicular
// segment, not one of the fixed stub points), try pushing that whole shared
// run past the box instead of notching around it right at the collision.
// This turns "short stub, then jog out and back" into one clean elbow that
// simply reaches further (fix 13). Falls back to null so the caller can
// still notch when no such run exists or sliding it doesn't actually clear.
function trySlideBend(pts, hitIdx, hitBox, boxes, stubStart, stubEnd) {
  const p1 = pts[hitIdx], p2 = pts[hitIdx + 1];
  const segVertical = Math.abs(p1.x - p2.x) < 0.5; // blocked segment runs along y

  // The anchors (first/last point, on the node's side) and the short stubs
  // right after/before them must never move: sliding them is what produced
  // slanted segments and arrows that no longer touch their box.
  const fixedPt = i => i <= 1 || i >= pts.length - 2;
  const tryNeighbor = (feedIdx, sharedIdx, boundaryIdx) => {
    if (feedIdx < 0 || feedIdx > pts.length - 1 || sharedIdx === boundaryIdx) return null;
    if (fixedPt(feedIdx) || fixedPt(sharedIdx)) return null;
    const feed = pts[feedIdx], shared = pts[sharedIdx];
    const feedVertical = Math.abs(feed.x - shared.x) < 0.5;
    if (feedVertical === segVertical) return null; // not perpendicular — no run to slide

    const cur = segVertical ? shared.y : shared.x;
    const candidates = segVertical
      ? [hitBox.y - CLEARANCE, hitBox.y + hitBox.h + CLEARANCE]
      : [hitBox.x - CLEARANCE, hitBox.x + hitBox.w + CLEARANCE];
    candidates.sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur));

    for (const val of candidates) {
      const out = pts.slice();
      if (segVertical) {
        out[sharedIdx] = { ...shared, y: val };
        out[feedIdx] = { ...feed, y: val };
      } else {
        out[sharedIdx] = { ...shared, x: val };
        out[feedIdx] = { ...feed, x: val };
      }
      const deduped = dedupe(out);
      if (pathClearOfBoxes(deduped, boxes)) return deduped;
    }
    return null;
  };

  // hitIdx is the shared point on the near side of the blocked segment;
  // hitIdx+1 is the shared point on the far side.
  return tryNeighbor(hitIdx - 1, hitIdx, stubStart) || tryNeighbor(hitIdx + 2, hitIdx + 1, stubEnd);
}

// routing around boxes can leave a tiny step too: tidy the result the same way as pathPoints
function avoidObstacles(pts, obstacles, protectEnds = false) {
  return withoutJogs(avoidObstacles0(pts, obstacles, protectEnds));
}
function avoidObstacles0(points, obstacles, protectEnds = false) {
  if (!obstacles || !obstacles.length || points.length < 2) return points;
  const boxes = obstacles.map(toBox);
  let pts = points.slice();
  for (let pass = 0; pass < MAX_AVOID_PASSES; pass++) {
    let hit = null, hitIdx = -1;
    // When protectEnds is set, the very first and very last segments are the
    // perpendicular stubs leaving/entering the source/target node — they are
    // allowed to touch those nodes, so skip them (fix 12).
    const lo = protectEnds ? 1 : 0;
    const hi = protectEnds ? pts.length - 2 : pts.length - 1;
    for (let i = lo; i < hi; i++) {
      for (const box of boxes) {
        if (segHitsBox(pts[i], pts[i + 1], box, CLEARANCE)) { hit = box; hitIdx = i; break; }
      }
      if (hit) break;
    }
    if (!hit) break;

    const stubStart = protectEnds ? 1 : -1;
    const stubEnd = protectEnds ? pts.length - 2 : -1;
    const slid = trySlideBend(pts, hitIdx, hit, boxes, stubStart, stubEnd);
    if (slid) { pts = slid; continue; }

    const detour = detourAroundBox(pts[hitIdx], pts[hitIdx + 1], hit);
    if (!detour) break;
    pts = [...pts.slice(0, hitIdx + 1), ...detour, ...pts.slice(hitIdx + 1)];
  }
  return dedupe(pts);
}

function dedupe(pts) {
  const r = [];
  for (const p of pts) {
    const last = r[r.length - 1];
    if (!last || Math.abs(last.x - p.x) > 0.5 || Math.abs(last.y - p.y) > 0.5) r.push(p);
  }
  return r;
}

function roundedPath(points, r) {
  if (points.length < 2) return '';
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];
    const dist1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const dist2 = Math.hypot(next.x - curr.x, next.y - curr.y);
    const rr = Math.min(r, dist1 / 2, dist2 / 2);
    if (rr < 0.5) { d += ` L ${curr.x} ${curr.y}`; continue; }
    const dx1 = (curr.x - prev.x) / dist1;
    const dy1 = (curr.y - prev.y) / dist1;
    const dx2 = (next.x - curr.x) / dist2;
    const dy2 = (next.y - curr.y) / dist2;
    const beforeX = curr.x - dx1 * rr;
    const beforeY = curr.y - dy1 * rr;
    const afterX  = curr.x + dx2 * rr;
    const afterY  = curr.y + dy2 * rr;
    d += ` L ${beforeX} ${beforeY} Q ${curr.x} ${curr.y} ${afterX} ${afterY}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

/** Every edge's routed polyline, exactly as drawn (bends, fan-out, avoidance). */
export function allEdgePoints(process, viaFor, offsets) {
  const nodeMap = Object.fromEntries((process.nodes || []).map(n => [String(n.id), n]));
  return (process.edges || []).map((e, i) => {
    const from = nodeMap[String(e.from)], to = nodeMap[String(e.to)];
    if (!from || !to) return null;
    const obstacles = process.nodes.filter(n => String(n.id) !== String(from.id) && String(n.id) !== String(to.id));
    const off = offsets[i] || { fromOff: 0, toOff: 0 };
    const via = viaFor(e, i, from, to);
    let pts = pathPoints(from, to, e.s || 'right', e.e || 'left', via, off.fromOff, off.toOff);
    if (!via || !via.length) pts = avoidObstacles(pts, obstacles);
    return pts;
  });
}

/* Returns the routed SVG path plus the geometric midpoint of the line,
   used to anchor an edge's text label on top of the arrow. */
function edgeGeometry(from, to, sSide, eSide, via, obstacles, sOff = 0, eOff = 0) {
  let points = pathPoints(from, to, sSide, eSide, via, sOff, eOff);
  if (!via || !via.length) {
    points = avoidObstacles(points, obstacles);
  }
  // points too: the Visio export draws the same line (export/vsdxWriter.js)
  return { d: roundedPath(points, CORNER_R), mid: labelPoint(points), points };
}
export { edgeGeometry };

// Bend points saved by the AI router carry `viaFor` = where both boxes were
// when the path was made. Once either box moves or is resized the bends are
// stale, so the arrow goes back to automatic routing. Hand-placed bends (no
// viaFor) are used exactly as before.
export function effectiveVia(e, from, to) {
  if (!e?.via || !e.via.length) return null;
  if (!e.viaFor) return e.via;
  const r = n => `${Math.round(n.x)},${Math.round(n.y)},${Math.round(n.w)},${Math.round(n.h)}`;
  return e.viaFor === `${r(from)}|${r(to)}|${e.s || 'right'}|${e.e || 'left'}` ? e.via : null;
}

/** { edgeIndex: via } for every arrow without bends of its own: router-made arrows whose
 *  saved bends are stale AND arrows that never had bends. All of them go through the grid
 *  router together (1.8.25), so they keep off boxes and off each other instead of each
 *  taking the simple corner route on its own. Hand-placed bends are kept as they are. */
// the last answer, kept while no box moved, changed size or got other arrows (typing a
// box's text, opening a panel, a status change ... redraw at once without routing again)
let staleCache = { key: '', out: {} };
export function stalePaths(process) {
  try {
    const key = JSON.stringify([
      (process?.nodes || []).map(n => [n.id, n.type, Math.round(n.x), Math.round(n.y), Math.round(n.w), Math.round(n.h)]),
      (process?.edges || []).map(e => [e.from, e.to, e.s, e.e, e.via || null, e.viaFor || null, e.offFor || null, e.so ?? null, e.eo ?? null])
    ]);
    if (key === staleCache.key) return staleCache.out;
    const out = stalePaths0(process);
    staleCache = { key, out };
    return out;
  } catch {
    return {};
  }
}
function stalePaths0(process) {
  try {
    const byId = new Map((process?.nodes || []).map(n => [String(n.id), n]));
    return rerouteStale(process, e => {
      if (!e || String(e.from) === String(e.to)) return false;
      const a = byId.get(String(e.from)), b = byId.get(String(e.to));
      if (!a || !b) return false;
      // a straight arrow laid out by ELK (no bends) is not stale while its boxes stay put
      if (!(e.via && e.via.length) && e.offFor) {
        const r = n => `${Math.round(n.x)},${Math.round(n.y)},${Math.round(n.w)},${Math.round(n.h)}`;
        if (e.offFor === `${r(a)}|${r(b)}|${e.s || 'right'}|${e.e || 'left'}`) return false;
      }
      return !effectiveVia(e, a, b);
    });
  } catch {
    return {};
  }
}

// The routed polyline (before corner-rounding) for an edge — used to test
// whether a not-yet-created arrow would visually cross an existing one.
export function edgePoints(from, to, sSide, eSide, via, obstacles, sOff = 0, eOff = 0) {
  let points = pathPoints(from, to, sSide, eSide, via, sOff, eOff);
  if (!via || !via.length) points = avoidObstacles(points, obstacles);
  return points;
}

// Strict segment crossing (interior points only) — two lines that merely share
// an endpoint (edges meeting at a common node) are NOT counted as crossing.
function segCross(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  const o1 = o(a, b, c), o2 = o(a, b, d), o3 = o(c, d, a), o4 = o(c, d, b);
  return o1 !== o2 && o3 !== o4 && o1 !== 0 && o2 !== 0 && o3 !== 0 && o4 !== 0;
}
export function polylinesCross(a, b) {
  for (let i = 0; i < a.length - 1; i++)
    for (let j = 0; j < b.length - 1; j++)
      if (segCross(a[i], a[i + 1], b[j], b[j + 1])) return true;
  return false;
}

// Where an arrow's label goes: the middle of its longest flat (across) stretch, away from
// the boxes at its ends (labels are wide, so a flat stretch holds them best). Short arrows,
// or ones that are mostly up / down, use the middle of the longest stretch of any kind.
function labelPoint(pts) {
  if (!pts || pts.length < 2) return polylineMidpoint(pts || []);
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1) continue;
    segs.push({ a, b, len, flat: Math.abs(a.y - b.y) < 0.5 });
  }
  if (!segs.length) return polylineMidpoint(pts);
  // the short runs right at the boxes are not used when there is anything else
  const inner = segs.length > 2 ? segs.slice(1, -1) : segs;
  const best = (list) => list.reduce((m, x) => (x.len > m.len ? x : m), list[0]);
  const flat = inner.filter(x => x.flat);
  const any = best(inner);
  const pick = flat.length && best(flat).len >= Math.min(120, any.len * 0.6) ? best(flat) : any;
  return { x: (pick.a.x + pick.b.x) / 2, y: (pick.a.y + pick.b.y) / 2 };
}

// Point at half the total arc-length of a polyline — a stable label anchor.
function polylineMidpoint(pts) {
  if (!pts.length) return { x: 0, y: 0 };
  if (pts.length === 1) return pts[0];
  const seg = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    seg.push(l); total += l;
  }
  let half = total / 2;
  for (let i = 0; i < seg.length; i++) {
    if (half <= seg[i]) {
      const t = seg[i] ? half / seg[i] : 0;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * t
      };
    }
    half -= seg[i];
  }
  return pts[pts.length - 1];
}

/* ====== MULTI-NODE CONTEXT MENU ======
   Shown on right-click when 2+ nodes are selected. Applies colour / border
   style / delete to every selected node at once. */
const MULTI_SWATCHES = ['#3a7894', '#1f4456', '#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#16a34a'];
const MULTI_STYLES = [['solid', 'Tam'], ['stroke', 'Kontur'], ['dashed', 'Kəsik']];

function MultiNodeMenu({ x, y, count, onClose, onColor, onStyle, onDelete }) {
  const { t } = useLabels();
  useEffect(() => {
    function close(e) {
      if (document.body.dataset.labelEdit === '1') return; // frozen while editing text
      // ignore clicks inside the menu
      if (e.target.closest && e.target.closest('.multi-menu')) return;
      onClose();
    }
    function onKey(e) {
      if (document.body.dataset.labelEdit === '1') return;
      onClose(e);
    }
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  // keep the menu on-screen
  const style = {
    left: Math.min(x, window.innerWidth - 230),
    top: Math.min(y, window.innerHeight - 200)
  };

  return (
    <div
      className="multi-menu"
      style={style}
      onMouseDown={e => e.stopPropagation()}
      /* Without this, a swatch click bubbles up to the canvas' background
         onClick, which calls onBackgroundClick → clears the multi-selection.
         The first colour applied, but every later click hit an empty
         selection and silently did nothing. Keep the click inside the menu. */
      onClick={e => e.stopPropagation()}
    >
      <div className="multi-menu-head">{count} node seçildi</div>

      <div className="multi-menu-label">{t('nodemenu.color_tab', 'Rəng')}</div>
      <div className="multi-menu-swatches">
        {MULTI_SWATCHES.map(c => (
          <button key={c} className="mm-swatch" style={{ background: c }} title={c}
            onClick={() => onColor(c)} />
        ))}
        <button className="mm-swatch mm-clear" title="Standart" onClick={() => onColor('')} />
      </div>

      <div className="multi-menu-label">{t('multiselect.border_label', 'Sərhəd')}</div>
      <div className="multi-menu-styles">
        {MULTI_STYLES.map(([s, label]) => (
          <button key={s} className="mm-style" onClick={() => onStyle(s)}>{label}</button>
        ))}
      </div>

      <button className="multi-menu-delete" onClick={onDelete}>Seçilənləri sil</button>
    </div>
  );
}
export { polylineMidpoint as polylineMidpointExport };
