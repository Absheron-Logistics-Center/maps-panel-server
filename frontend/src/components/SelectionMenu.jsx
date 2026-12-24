// SelectionMenu.jsx — Windows-style right-click context menu for whatever
// is currently selected on the canvas (node / lane / edge). It appears
// exactly where you clicked, as a compact vertical menu; each row expands
// a flyout submenu to the side (like Explorer's "Sort by" flyout), instead
// of a bar docked to the toolbar.
import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { Trash2, Square, Eye, ChevronRight, X, Plus } from './icons.jsx';
import {
  Palette, Waypoints, LayoutList, ArrowRightLeft, ArrowUp, ArrowDown,
  Type, ListOrdered, Maximize2, FileText as PopupIcon
} from 'lucide-react';
import { SHAPES, STYLES, SHAPE_LABEL, STYLE_LABEL, nodeView, nodeDefaults } from './nodeStyle.js';
import { IconPicker, Icon } from './iconLibrary.jsx';
import PopupEditor from './PopupEditor.jsx';
import { SwatchGroup } from './AdminPanel.jsx';
import ShapeTile from './shapes/ShapeTile.jsx';
import './sidePanel/menus.css';
import { repackLanes } from './laneRepack.js';
import { autoNodeHeight } from './nodeMeasure.js';
import ApplySize from './applySize/ApplySize.jsx';
import { useLabels } from '../labels/LabelsContext.jsx';
import { listKeyDown } from './textEdit/listTyping.js';
import { cleanText } from './textEdit/cleanText.js';

const MENU_W = 230;
const FLYOUT_W = 340;
const FLYOUT_MAX_H = 460;
const MARGIN = 10;

function clampMenuPos(anchorRect) {
  const vw = window.innerWidth, vh = window.innerHeight;
  if (!anchorRect) {
    return { left: Math.max(MARGIN, vw / 2 - MENU_W / 2), top: 140 };
  }
  let left = anchorRect.right + 10;
  if (left + MENU_W + MARGIN > vw) left = anchorRect.left - MENU_W - 10;
  left = Math.max(MARGIN, Math.min(left, vw - MENU_W - MARGIN));
  const top = Math.max(MARGIN, Math.min(anchorRect.top, vh - MARGIN - 60));
  return { left, top };
}

/* a single row; if it has children it expands a flyout to the side on click.
 * The flyout measures its own rendered size (which can change as the user
 * types/adds sections) and repositions itself with fixed viewport
 * coordinates so it can never be pushed off-screen — top, bottom, left
 * and right are all clamped, not just the left/right "side" flip. */
// 2.1: the box's number: saved on Enter, when the field is left, and when the menu closes
// (a click outside used to close the menu before the field could save)
function IdField({ id, onCommit }) {
  const [v, setV] = useState(String(id));
  const latest = useRef({ v: String(id), id: String(id), onCommit });
  latest.current = { v, id: String(id), onCommit };
  useEffect(() => { setV(String(id)); }, [id]);
  useEffect(() => () => {
    const { v: last, id: cur, onCommit: save } = latest.current;
    if (last.trim() && last.trim() !== cur) save(last.trim());
  }, []);
  const commit = () => { if (v.trim() && v.trim() !== String(id)) onCommit(v.trim()); };
  return (
    <input value={v} onChange={e => setV(e.target.value)} onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(); e.currentTarget.blur(); } if (e.key === 'Escape') setV(String(id)); }} />
  );
}

function MenuItem({ pid, icon, label, danger, action, openItem, setOpenItem, side, children }) {
  const btnRef = useRef(null);
  const flyoutRef = useRef(null);
  const [flyoutPos, setFlyoutPos] = useState(null);

  const isOpen = openItem === pid;

  useLayoutEffect(() => {
    if (!isOpen) { setFlyoutPos(null); return; }

    function place() {
      if (!btnRef.current || !flyoutRef.current) return;
      const vw = window.innerWidth, vh = window.innerHeight;
      const btnRect = btnRef.current.getBoundingClientRect();
      // (1.8.37) no taller than FLYOUT_MAX_H: a long menu (all the shapes) scrolls inside itself
      const maxH = Math.min(FLYOUT_MAX_H, vh - MARGIN * 2);
      const fh = Math.min(flyoutRef.current.scrollHeight, maxH);

      let left = side === 'right' ? btnRect.right + 6 : btnRect.left - FLYOUT_W - 6;
      left = Math.max(MARGIN, Math.min(left, vw - FLYOUT_W - MARGIN));

      let top = btnRect.top - 6;
      top = Math.max(MARGIN, Math.min(top, vh - MARGIN - fh));

      setFlyoutPos({ left, top, maxHeight: maxH });
    }

    place();
    const ro = new ResizeObserver(place);
    if (flyoutRef.current) ro.observe(flyoutRef.current);
    window.addEventListener('resize', place);
    return () => { ro.disconnect(); window.removeEventListener('resize', place); };
  }, [isOpen, side]);

  if (action) {
    return (
      <button type="button" className={`sel-ctx-item ${danger ? 'danger' : ''}`} onClick={action}>
        {icon}<span>{label}</span>
      </button>
    );
  }
  return (
    <div className="sel-ctx-item-wrap">
      <button
        ref={btnRef}
        type="button"
        className={`sel-ctx-item ${isOpen ? 'open' : ''}`}
        onClick={() => setOpenItem(isOpen ? null : pid)}
      >
        {icon}<span>{label}</span>
        <ChevronRight size={13} className="sel-ctx-chevron" />
      </button>
      {isOpen && (
        <div
          ref={flyoutRef}
          className="sel-ctx-flyout"
          style={flyoutPos ? { left: flyoutPos.left, top: flyoutPos.top, maxHeight: flyoutPos.maxHeight } : undefined}
          onClick={e => e.stopPropagation()}
        >
          <div className="sel-ctx-flyout-inner">{children}</div>
        </div>
      )}
    </div>
  );
}

export default function SelectionMenu({ selection, process, updateProcess, setSelection, anchorRect }) {
  const [openItem, setOpenItem] = useState(null);
  const rootRef = useRef(null);
  const [side, setSide] = useState('right');
  const [pos, setPos] = useState(() => clampMenuPos(anchorRect));
  // the menu can be dragged away by its title row (e.g. off the arrow you are editing)
  const [userPos, setUserPos] = useState(null);
  function startMenuDrag(e) {
    if (e.button !== 0 || e.target.closest('button')) return;
    e.preventDefault();
    const el = rootRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    setOpenItem(null);
    const move = (m) => {
      const vw = window.innerWidth, vh = window.innerHeight;
      setUserPos({
        left: Math.max(MARGIN, Math.min(m.clientX - dx, vw - r.width - MARGIN)),
        top: Math.max(MARGIN, Math.min(m.clientY - dy, vh - 40))
      });
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      document.body.classList.remove('sel-ctx-dragging');
    };
    document.body.classList.add('sel-ctx-dragging');
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }

  // Re-clamp against the menu's actual rendered height (not a guess), and
  // keep re-checking if that height changes (e.g. a taller selection kind),
  // so the whole panel — not just its flyouts — can never sit half off-screen.
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    function place() {
      const vw = window.innerWidth, vh = window.innerHeight;
      const base = clampMenuPos(anchorRect);
      const h = el.offsetHeight || 60;
      const top = Math.max(MARGIN, Math.min(base.top, vh - MARGIN - h));
      setPos({ left: base.left, top });
      setSide(base.left + MENU_W + FLYOUT_W + MARGIN <= vw ? 'right' : 'left');
    }
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    window.addEventListener('resize', place);
    return () => { ro.disconnect(); window.removeEventListener('resize', place); };
  }, [anchorRect]);

  // switching to a different selected item closes whatever flyout was open
  const prevSelKey = useRef(null);
  useEffect(() => {
    const key = selection ? `${selection.kind}-${selection.id}` : null;
    if (prevSelKey.current !== key) { setOpenItem(null); setUserPos(null); }
    prevSelKey.current = key;
  }, [selection?.kind, selection?.id]);

  // click outside the menu (and its flyout) closes it and deselects
  useEffect(() => {
    if (!selection) return;
    function onDocDown(e) {
      // Grabbing an edge's endpoint circle (to drag/reconnect it) must NOT
      // deselect the edge — otherwise the handles vanish mid-drag.
      if (e.target.closest && e.target.closest('.edge-endpoint, .edge-grip')) return;
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        // 2.1: a field still being typed in keeps what was typed (its own save runs first)
        const a = document.activeElement;
        if (a && rootRef.current.contains(a) && typeof a.blur === 'function') a.blur();
        setSelection(null);
      }
    }
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [selection, setSelection]);

  if (!selection) return null;

  const title = selection.kind === 'lane'
    ? `Panel: ${process.lanes[selection.id]?.label || ''}`
    : selection.kind === 'edge' ? `Ox #${selection.id + 1}`
    : `Node #${selection.id}`;

  return (
    <div className="sel-ctx-menu" ref={rootRef} style={{ left: (userPos || pos).left, top: (userPos || pos).top }}>
      <div className="sel-ctx-header" onMouseDown={startMenuDrag} title="Tutub sürüşdürün">
        <span>{title}</span>
        <button className="sel-ctx-close" onClick={() => setSelection(null)} title="Bağla">
          <X size={13} />
        </button>
      </div>
      <div className="sel-ctx-list">
        {selection.kind === 'node' && (
          <NodeMenu
            node={process.nodes.find(n => String(n.id) === String(selection.id))}
            process={process} updateProcess={updateProcess}
            openItem={openItem} setOpenItem={setOpenItem} side={side}
            onDelete={() => setSelection(null)}
          />
        )}
        {selection.kind === 'lane' && (
          <LaneMenu
            lane={process.lanes[selection.id]} laneIndex={selection.id}
            process={process} updateProcess={updateProcess}
            openItem={openItem} setOpenItem={setOpenItem} side={side}
            onDelete={() => setSelection(null)}
          />
        )}
        {selection.kind === 'edge' && (
          <EdgeMenu
            index={selection.id} process={process} updateProcess={updateProcess}
            openItem={openItem} setOpenItem={setOpenItem} side={side}
            setSelection={setSelection}
          />
        )}
      </div>
    </div>
  );
}

/* ===================== Panel (lane) ===================== */
function LaneMenu({ lane, laneIndex, process, updateProcess, openItem, setOpenItem, side, onDelete }) {
  const { t } = useLabels();
  if (!lane) return <div className="sel-ctx-empty">Panel tapılmadı.</div>;
  function patch(field, value) {
    updateProcess(p => {
      const newLanes = p.lanes.map((l, i) => i === laneIndex ? { ...l, [field]: value } : l);
      const r = repackLanes(newLanes, p.nodes);
      return { ...p, lanes: r.lanes, nodes: r.nodes };
    }, `lane-${laneIndex}-${field}`);
  }
  const nodeCount = process.nodes.filter(n => n.laneId === lane.id).length;

  return (
    <>
      <MenuItem pid="lane" icon={<LayoutList size={14} />} label="Panel ad/ölçü" openItem={openItem} setOpenItem={setOpenItem} side={side}>
        <div className="field-row col">
          <label>Ad</label>
          <textarea rows={2} value={lane.label} onChange={e => patch('label', e.target.value)} />
        </div>
        <div className="field-row two">
          <div><label>Y (top)</label><input type="number" value={lane.y} onChange={e => patch('y', Number(e.target.value))} /></div>
          <div><label>Min hündürlük</label><input type="number" value={lane.h} onChange={e => patch('minH', Number(e.target.value))} /></div>
        </div>
        <div className="hint">Panel daxilində {nodeCount} node var. Hündürlüyü panelin adının alt kənarından tutub çəkərək də dəyişə bilərsiniz; panel içindəki qutulardan kiçik olmur.</div>
      </MenuItem>
      <MenuItem pid="lane-del" icon={<Trash2 size={14} />} label={t('nodemenu.delete', 'Sil')} danger action={() => {
        if (!confirm('Bu paneli silmək istəyirsiniz?')) return;
        updateProcess(p => {
          const remainingNodes = p.nodes.filter(n => n.laneId !== lane.id);
          const remainingLanes = p.lanes.filter((_, i) => i !== laneIndex);
          const r = repackLanes(remainingLanes, remainingNodes);
          return { ...p, lanes: r.lanes, nodes: r.nodes };
        });
        onDelete();
      }} />
    </>
  );
}

/* ===================== Ox (edge) ===================== */
const SIDE_OPTS = [['top', 'üst'], ['right', 'sağ'], ['bottom', 'alt'], ['left', 'sol']];
// Which ends of an edge carry an arrowhead.
const ARROW_OPTS = [['end', 'Son'], ['start', 'Başlanğıc'], ['both', 'Hər ikisi'], ['none', 'Yoxdur']];
function castId(v) { return /^\d+$/.test(v) ? Number(v) : v; }

function EdgeMenu({ index, process, updateProcess, openItem, setOpenItem, side, setSelection }) {
  const { t } = useLabels();
  const edge = process.edges[index];
  if (!edge) return <div className="sel-ctx-empty">Ox tapılmadı.</div>;

  const fromNode = process.nodes.find(n => String(n.id) === String(edge.from));
  const toNode = process.nodes.find(n => String(n.id) === String(edge.to));

  function patch(fields) {
    updateProcess(p => ({ ...p, edges: p.edges.map((e, i) => i === index ? { ...e, ...fields } : e) }));
  }
  function swap() {
    updateProcess(p => ({
      ...p, edges: p.edges.map((e, i) => i === index
        ? { ...e, from: e.to, to: e.from, s: e.e || 'left', e: e.s || 'right' } : e)
    }));
  }
  function del() {
    if (!confirm('Bu oxu silmək istəyirsiniz?')) return;
    updateProcess(p => ({ ...p, edges: p.edges.filter((_, i) => i !== index) }));
    setSelection(null);
  }

  return (
    <>
      <MenuItem pid="edge-conn" icon={<Waypoints size={14} />} label="Bağlantı" openItem={openItem} setOpenItem={setOpenItem} side={side}>
        <div className="edge-summary">
          <span className="chip">#{edge.from} {fromNode?.text ? '· ' + fromNode.text.slice(0, 18) : ''}</span>
          <ArrowRightLeft size={13} />
          <span className="chip">#{edge.to} {toNode?.text ? '· ' + toNode.text.slice(0, 18) : ''}</span>
        </div>
        <div className="field-row col">
          <label>Ox üstü mətn</label>
          <input value={edge.label || ''} placeholder="məs. Bəli / Xeyr"
            onChange={e => patch({ label: e.target.value })} />
        </div>
        <div className="field-row col">
          <label>Başlanğıc node</label>
          <select value={String(edge.from)} onChange={e => patch({ from: castId(e.target.value) })}>
            {process.nodes.map(n => <option key={n.id} value={String(n.id)}>#{n.id} — {String(n.text || '').slice(0, 28)}</option>)}
          </select>
        </div>
        <div className="field-row col">
          <label>Hədəf node</label>
          <select value={String(edge.to)} onChange={e => patch({ to: castId(e.target.value) })}>
            {process.nodes.map(n => <option key={n.id} value={String(n.id)}>#{n.id} — {String(n.text || '').slice(0, 28)}</option>)}
          </select>
        </div>
        <div className="field-row two">
          <div>
            <label>Başlanğıc tərəf</label>
            <select value={edge.s || 'right'} onChange={e => patch({ s: e.target.value })}>
              {SIDE_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div>
            <label>Hədəf tərəf</label>
            <select value={edge.e || 'left'} onChange={e => patch({ e: e.target.value })}>
              {SIDE_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
        </div>
        <div className="hint" style={{ marginTop: 6 }}>
          Canvas-da oxun uc dairələrini sürükləyərək başqa node-a birləşdirə bilərsiniz.
        </div>
        <button className="btn" style={{ marginTop: 8 }} onClick={swap}>
          <ArrowRightLeft size={14} /> İstiqaməti dəyiş
        </button>
      </MenuItem>
      <MenuItem pid="edge-look" icon={<Palette size={14} />} label="Görünüş" openItem={openItem} setOpenItem={setOpenItem} side={side}>
        <div className="field-row col">
          <label>Ox ucları</label>
          <div className="seg-toggle">
            {ARROW_OPTS.map(([v, l]) => (
              <button key={v} type="button" className={(edge.arrow || 'end') === v ? 'on' : ''}
                onClick={() => patch({ arrow: v })}>{l}</button>
            ))}
          </div>
        </div>
        <div className="field-row col" style={{ marginTop: 10 }}>
          <label>Ox üstü mətn</label>
          <input value={edge.label || ''} placeholder="məs. Bəli / Xeyr"
            onChange={e => patch({ label: e.target.value })} />
        </div>
        <div className="hint" style={{ margin: '6px 0 10px' }}>
          Canvas-da oxa iki dəfə klikləyərək mətni birbaşa yaza bilərsiniz.
        </div>
        <label className="check" style={{ marginBottom: 10 }}>
          <input type="checkbox" checked={!!edge.dashed} onChange={e => patch({ dashed: e.target.checked })} />
          <span>Kəsik xətt</span>
        </label>
        <div className="sm-flush">
          <SwatchGroup label="Ox rəngi" value={edge.color || ''}
            onPick={v => patch({ color: v })} onStd={() => patch({ color: '' })} />
        </div>
      </MenuItem>
      <MenuItem pid="edge-del" icon={<Trash2 size={14} />} label={t('nodemenu.delete', 'Sil')} danger action={del} />
    </>
  );
}

/* ===================== Node ===================== */
function NodeMenu({ node, process, updateProcess, openItem, setOpenItem, side, onDelete }) {
  const { t } = useLabels();
  if (!node) return <div className="sel-ctx-empty">Node tapılmadı.</div>;
  const { shape, style } = nodeView(node);

  function patch(field, value) {
    updateProcess(p => {
      const newNodes = p.nodes.map(n => String(n.id) === String(node.id) ? { ...n, [field]: value } : n);
      const r = repackLanes(p.lanes, newNodes);
      return { ...p, nodes: r.nodes, lanes: r.lanes };
    }, `node-${node.id}-${field}`);
  }
  function setShapeStyle(nextShape, nextStyle) {
    updateProcess(p => {
      const newNodes = p.nodes.map(n => {
        if (String(n.id) !== String(node.id)) return n;
        // Re-fit height to the new shape so the lane/columns don't jump.
        const next = { ...n, type: nextShape, style: nextStyle, dash: undefined };
        const def = nodeDefaults(nextShape);
        next.h = Math.max(def.h, autoNodeHeight(next, next.text));
        return next;
      });
      const r = repackLanes(p.lanes, newNodes);
      return { ...p, nodes: r.nodes, lanes: r.lanes };
    }, `node-${node.id}-shapestyle`);
  }
  function patchInfoFields(fields) { patch('info', { ...(node.info || {}), ...fields }); }

  /** Text edits keep the width fixed and grow the height to fit. */
  function patchText(value) {
    updateProcess(p => {
      const newNodes = p.nodes.map(n => String(n.id) === String(node.id)
        ? { ...n, text: value, h: autoNodeHeight(n, value) } : n);
      const r = repackLanes(p.lanes, newNodes);
      return { ...p, nodes: r.nodes, lanes: r.lanes };
    }, `node-${node.id}-text`);
  }

  /** Uniform sizing: apply this node's width to every node of the same
   * shape; each one's height re-fits its own text. */
  // 2.2.19: the width, the height or both, to every shape of this kind
  function applySizeToAll(mode = 'w') {
    updateProcess(p => {
      const newNodes = p.nodes.map(n => {
        if (nodeView(n).shape !== shape) return n;
        const resized = { ...n };
        if (mode === 'w' || mode === 'both') resized.w = node.w;
        if (mode === 'h' || mode === 'both') resized.h = node.h;
        // a box never gets shorter than its text needs
        resized.h = Math.max(mode === 'w' ? (n.h || 0) : (resized.h || 0), autoNodeHeight(resized, resized.text));
        return resized;
      });
      const r = repackLanes(p.lanes, newNodes);
      return { ...p, nodes: r.nodes, lanes: r.lanes };
    }, `apply-size-${mode}`);
  }

  function changeId(newId) {
    if (newId === String(node.id)) return;
    if (process.nodes.some(n => String(n.id) === newId)) { alert('Bu ID artıq istifadə olunur.'); return; }
    const parsed = /^\d+$/.test(newId) ? Number(newId) : newId;
    updateProcess(p => ({
      ...p,
      nodes: p.nodes.map(n => String(n.id) === String(node.id) ? { ...n, id: parsed } : n),
      edges: p.edges.map(e => ({
        ...e,
        from: String(e.from) === String(node.id) ? parsed : e.from,
        to: String(e.to) === String(node.id) ? parsed : e.to
      }))
    }));
  }
  function deleteNode() {
    if (!confirm('Bu node-u silmək istəyirsiniz?')) return;
    updateProcess(p => {
      const newNodes = p.nodes.filter(n => String(n.id) !== String(node.id));
      const newEdges = p.edges.filter(e => String(e.from) !== String(node.id) && String(e.to) !== String(node.id));
      const r = repackLanes(p.lanes, newNodes);
      return { ...p, nodes: r.nodes, edges: newEdges, lanes: r.lanes };
    });
    onDelete();
  }

  return (
    <>
      <MenuItem pid="shape" icon={<Square size={14} />} label={t('nodemenu.shape_tab', 'Forma/Stil')} openItem={openItem} setOpenItem={setOpenItem} side={side}>
        <h4 className="editor-title">
          <Icon name={node.icon || 'Square'} size={15} /> Node #{node.id}
          <span className={`type-badge ${shape} s-${style}`}>{t(`shape.${shape}`, SHAPE_LABEL[shape])} · {t(`style.${style}`, STYLE_LABEL[style])}</span>
        </h4>
        <div className="field-row col">
          <div><label>ID</label><IdField id={node.id} onCommit={changeId} /></div>
        </div>
        {/* 2.2.2: the number stays in the data (arrows, reports, search), only the shape does not show it */}
        <button type="button" role="switch" aria-checked={!!node.hideNum}
          className={`sm-hide-num ${node.hideNum ? 'on' : ''}`}
          onClick={() => patch('hideNum', node.hideNum ? undefined : true)}>
          <span className="sm-switch" aria-hidden="true"><span /></span>
          Nömrəni şəkildə göstərmə
        </button>
        <div className="field-row col">
          <label>Sərhəd stili</label>
          <div className="seg-toggle">
            {STYLES.map(s => (
              <button key={s} type="button" className={style === s ? 'on' : ''} onClick={() => setShapeStyle(shape, s)}>
                {t(`style.${s}`, STYLE_LABEL[s])}
              </button>
            ))}
          </div>
        </div>
        <div className="field-row col">
          <label>Forma</label>
          <div className="sm-tiles">
            {SHAPES.map(s => {
              const nm = t(`shape.${s}`, SHAPE_LABEL[s]);
              return (
                <button key={s} type="button" className={`sm-tile ${shape === s ? 'on' : ''}`} title={nm}
                  onClick={() => setShapeStyle(s, style)}>
                  <ShapeTile shape={s} style={style} />
                  <span>{nm}</span>
                </button>
              );
            })}
          </div>
        </div>
      </MenuItem>

      <MenuItem pid="size" icon={<Maximize2 size={14} />} label={t('nodemenu.size_tab', 'Ölçü/Panel')} openItem={openItem} setOpenItem={setOpenItem} side={side}>
        <div className="field-row four">
          <div><label>X</label><input type="number" value={node.x} onChange={e => patch('x', Number(e.target.value))} /></div>
          <div><label>Y</label><input type="number" value={node.y} onChange={e => patch('y', Number(e.target.value))} /></div>
          <div><label>En</label><input type="number" value={node.w} onChange={e => patch('w', Number(e.target.value))} /></div>
          <div><label>Hün.</label><input type="number" value={node.h} onChange={e => patch('h', Number(e.target.value))} /></div>
        </div>
        <div className="hint" style={{ margin: '8px 0' }}>
          Canvas-da node-un künclərindəki tutacaqları sürükləyərək ölçünü birbaşa dəyişə bilərsiniz.
        </div>
        <ApplySize shapeName={t(`shape.${shape}`, SHAPE_LABEL[shape])} w={node.w} h={node.h} onApply={applySizeToAll} />
        <div className="field-row col">
          <label>Panel</label>
          <select value={node.laneId || ''} onChange={e => patch('laneId', e.target.value)}>
            <option value="">— Seç —</option>
            {process.lanes.map(lane => <option key={lane.id} value={lane.id}>{lane.label}</option>)}
          </select>
        </div>
      </MenuItem>

      <MenuItem pid="color" icon={<Palette size={14} />} label={t('nodemenu.color_tab', 'Rəng')} openItem={openItem} setOpenItem={setOpenItem} side={side}>
        <div className="sm-flush">
          <SwatchGroup label="Bu addımın rəngi" value={node.color || ''}
            onPick={v => patch('color', v)} onStd={() => patch('color', '')} />
        </div>
        <div className="hint" style={{ marginTop: 8 }}>Bu rəng yalnız bu node-a tətbiq olunur.</div>
      </MenuItem>

      <MenuItem pid="text" icon={<Type size={14} />} label={t('nodemenu.text_tab', 'Mətn')} openItem={openItem} setOpenItem={setOpenItem} side={side}>
        <div className="field-row col">
          <label>Mətn</label>
          <textarea rows={3} value={node.text} onChange={e => patchText(e.target.value)} onKeyDown={e => listKeyDown(e, patchText)}
            onBlur={e => { const c = cleanText(e.target.value); if (c !== e.target.value) patchText(c); }} />
        </div>
        <div className="hint">En sabit qalır, hündürlük mətnə görə avtomatik artır. Canvas-da mətnə iki dəfə klikləyərək birbaşa da redaktə edə bilərsiniz.</div>
      </MenuItem>

      <MenuItem pid="popup" icon={<PopupIcon size={14} />} label={t('nodemenu.popup_tab', 'Popup')} openItem={openItem} setOpenItem={setOpenItem} side={side}>
        <PopupEditor node={node} patchInfo={patchInfoFields} />
      </MenuItem>

      <MenuItem pid="node-del" icon={<Trash2 size={14} />} label={t('nodemenu.delete', 'Sil')} danger action={deleteNode} />
    </>
  );
}
