// AdminPanel.jsx — pill-navbar editor.
// Every group of settings lives behind a small pill button in the top bar.
// Click a pill -> its editor opens in a SIDEBAR docked to the right edge
// (not a dropdown). Click the pill again, another pill, or the sidebar's
// X to close/switch. Only one section is open at a time.
import AlignSection from './alignTab/AlignSection.jsx';
import SelectedText from './metaText/SelectedText.jsx';
import { AlignCenterVertical, MessageCirclePlus, PenLine } from 'lucide-react';
import { useCommentMode } from './commentMode/useCommentMode.js';
import { useState, useRef, useEffect, Fragment } from 'react';
import {
  Plus, Trash2, Pill as PillIcon, Square, Diamond, Shapes, GripVertical, Eye, X
} from './icons.jsx';
import {
  Minus, Palette, Waypoints, LayoutList, Layers, SlidersHorizontal,
  Download, FileSpreadsheet, ArrowRightLeft, ArrowUp, ArrowDown,
  Type, ListOrdered, RotateCcw, Maximize2, FileText as PopupIcon,
  FileText as DocIcon, Keyboard, Wrench, Clock, Archive,
  Share2, Link2, FileJson, FileText as PdfIcon, Check, Copy
} from 'lucide-react';
import { SHAPES, STYLES, SHAPE_LABEL, STYLE_LABEL, nodeView, nodeDefaults } from './nodeStyle.js';
import { IconPicker, Icon } from './iconLibrary.jsx';
import { makeSection } from './infoModel.js';
import { exportDiagramToExcel, downloadTemplate } from './excel.js';
import { exportDiagramToJson, exportDiagramToPdf } from './diagramExport.js';
import { diagramToVsdx } from './export/vsdxWriter.js';
import { downloadBlob, safeFileName } from './pdfFiles.js';
import { asColorString } from './colorUtils.js';
import { getToken } from '../api/client.js';
import { repackLanes as repackLanesNodes, newLaneId } from './laneRepack.js';
import { autoNodeHeight } from './nodeMeasure.js';
import ShapeTile from './shapes/ShapeTile.jsx';
import './sidePanel/sidePanel.css';
import ThemePresets from './themePresets/ThemePresets.jsx';
import AutoArrows from './autoArrows/AutoArrows.jsx';
import DiagramSearch from './diagramSearch/DiagramSearch.jsx';
import InkSection from './ink/InkSection.jsx';
import { inkSet } from './ink/inkStore.js';
import { useLabels } from '../labels/LabelsContext.jsx';
import { tidyEdges } from './ai/aiRoute.js';
import { tidyEdgesAvoid } from './ai/avoidRoute.js';
import { portsFor } from './ai/aiBuild.js';
import CanvasToggle from '../theme/CanvasToggle.jsx';

/* ============ Pill: navbar tab button. Its content is NOT a dropdown —
   the AdminPanel renders the open pill's content in a right sidebar. ============ */
function PillTab({ pid, icon, label, badge, openPill, setOpenPill }) {
  const isOpen = openPill === pid;
  return (
    <button
      type="button"
      className={`pill-tab ${isOpen ? 'open' : ''}`}
      onClick={() => setOpenPill(isOpen ? null : pid)}
    >
      {icon}<span>{label}</span>
      {badge != null && <span className="pill-badge">{badge}</span>}
    </button>
  );
}

// 2.2.3: a see-through 1 px picture, so the dragged shape card is not drawn under the mouse
let emptyDragImg = null;
if (typeof Image !== 'undefined') {   // made up front so it is ready for the first drag
  emptyDragImg = new Image();
  emptyDragImg.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
}

export default function AdminPanel({ process, selection, setSelection, updateProcess, onClose, onHeightChange, onSidebarChange, addStyle, setAddStyle, onAddShape, onArchive, zoom = 1, onZoom, alignCount = 0, onAlign, selectedIds = [], clearMulti }) {
  const [openPill, setOpenPill] = useState(null);
  const [commenting, setCommenting] = useCommentMode();   // 2.2.10: the Şərh tab
  const rootRef = useRef(null);
  const { t } = useLabels();

  useEffect(() => {
    if (onSidebarChange) onSidebarChange(!!openPill);
  }, [openPill, onSidebarChange]);

  // report the bar's in-flow height (the sidebar is fixed and doesn't count)
  // so the canvas below can pad itself clear of the floating navbar
  useEffect(() => {
    const el = rootRef.current;
    if (!el || !onHeightChange) return;
    const report = () => onHeightChange(el.offsetHeight);
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onHeightChange]);

  const SECTIONS = [
    { pid: 'diagram', icon: <Layers size={14} />, label: t('panel.tab.diagram', 'Başliq'),
      content: <DiagramMetaSection process={process} updateProcess={updateProcess} onArchive={onArchive} selection={selection} selectedIds={selectedIds} /> },
    { pid: 'theme', icon: <Palette size={14} />, label: t('panel.tab.theme', 'Rəng Seçimi'),
      content: <ThemeSection process={process} updateProcess={updateProcess} /> },
    { pid: 'panels', icon: <LayoutList size={14} />, label: t('panel.tab.panels', 'Sütunlar'), badge: process.lanes.length,
      content: <PanelsSection process={process} selection={selection} setSelection={setSelection} updateProcess={updateProcess} /> },
    { pid: 'addnode', icon: <Shapes size={14} />, label: t('panel.tab.addnode', 'Proseslər'),
      content: <NodesSection process={process} selection={selection} setSelection={setSelection}
        updateProcess={updateProcess} addStyle={addStyle} setAddStyle={setAddStyle} onAddShape={onAddShape}
        selectedIds={selectedIds} clearMulti={clearMulti} /> },
    { pid: 'arrows', icon: <Waypoints size={14} />, label: t('panel.tab.arrows', 'Oxlar'), badge: process.edges.length,
      content: <ArrowsSection process={process} updateProcess={updateProcess} selectedIds={selectedIds} /> },
    // 2.2.10: line up the selected boxes (components/alignTab)
    { pid: 'align', icon: <AlignCenterVertical size={14} />, label: t('panel.tab.align', 'Hizala'),
      content: <AlignSection count={alignCount} onAlign={onAlign} /> },
    // 2.2.29: free-hand drawing on the diagram (components/ink)
    { pid: 'draw', icon: <PenLine size={14} />, label: t('panel.tab.draw', 'Çək'),
      content: <InkSection process={process} updateProcess={updateProcess} /> },
    { pid: 'export', icon: <Share2 size={14} />, label: t('panel.tab.export', 'Paylaş'),
      content: <ExportShareSection process={process} /> },
    // { pid: 'canvas', icon: <SlidersHorizontal size={14} />, label: 'Canvas ölçüsü',
    //   content: <CanvasSection process={process} updateProcess={updateProcess} /> },
  ];
  const openSection = SECTIONS.find(s => s.pid === openPill) || null;
  // 2.2.25: the search folds into its button at once when a side panel opens, but opens out again only
  // after the panel has slid away (feel.css: .24s), or the row wraps while the panel is still leaving
  // 2.2.29: drawing on the canvas only while the Çək panel is open
  useEffect(() => { inkSet({ active: openPill === 'draw' }); }, [openPill]);
  useEffect(() => () => inkSet({ active: false }), []);
  const [searchCompact, setSearchCompact] = useState(!!openSection);
  useEffect(() => {
    if (openSection) { setSearchCompact(true); return undefined; }
    const t = setTimeout(() => setSearchCompact(false), 280);
    return () => clearTimeout(t);
  }, [!!openSection]);   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <aside className="admin-panel" ref={rootRef}>
      <div className="admin-panel-bar">
        <span>REDAKTOR</span>
        {onClose && (
          <button className="panel-close-btn" onClick={onClose} title="Paneli bağla">
            <X size={16} />
          </button>
        )}
      </div>

      <div className="pill-row-label"></div>
      <div className="pill-row">
        {SECTIONS.map(s => (
          <Fragment key={s.pid}>
            {/* Paylaş is output, not editing: a divider before it */}
            {s.pid === 'export' && <span className="tb-sep" aria-hidden="true" />}
            <PillTab pid={s.pid} icon={s.icon} label={s.label} badge={s.badge}
              openPill={openPill} setOpenPill={setOpenPill} />
            {s.pid === 'export' && (
              // 2.2.10: Şərh (after Paylaş): the next click on the diagram opens a comment there
              <button type="button" className={`pill-tab ${commenting ? 'open' : ''}`} aria-pressed={commenting}
                title="Diaqramda bir yerə klikləyin: orada şərh yazılır (Esc: ləğv)"
                onClick={() => setCommenting(v => !v)}>
                <MessageCirclePlus size={14} /><span>Şərh</span>
              </button>
            )}
          </Fragment>
        ))}
        {onZoom && (
          // 1.9.32: the dark-mode background switch sits in its own box left of the zoom box
          <div className={`zoom-group ${openSection ? 'beside-sidebar' : ''}`}>
          {/* 2.2.23: find a step by number or text */}
          <DiagramSearch process={process} variant={searchCompact ? 'drop' : 'bar'} />
          <CanvasToggle />
          <div className="pill-zoom" title="Miqyas: yalnız diaqramı böyüdür/kiçildir (Ctrl + təkər)">
            <button className="pill-zoom-btn" onClick={() => onZoom(zoom - 0.1)} aria-label="Kiçilt"><Minus size={15} /></button>
            <input className="pill-zoom-range" type="range" min={25} max={200} step={5}
              value={Math.round(zoom * 100)} onChange={e => onZoom(Number(e.target.value) / 100)} aria-label="Miqyas" />
            <button className="pill-zoom-btn" onClick={() => onZoom(zoom + 0.1)} aria-label="Böyüt"><Plus size={15} /></button>
            <button className="pill-zoom-pct" onClick={() => onZoom(1)} title="100%-ə qaytar">{Math.round(zoom * 100)}%</button>
          </div>
          </div>
        )}
      </div>

      {openSection && (
        <div className="editor-sidebar sp">
          <div className="editor-sidebar-head">
            <span className="editor-sidebar-title">
              {openSection.icon} {openSection.label}
              {openSection.badge != null && <span className="sp-head-badge">{openSection.badge}</span>}
            </span>
            <button className="panel-close-btn" onClick={() => setOpenPill(null)} title="Bağla">
              <X size={15} />
            </button>
          </div>
          <div className="editor-sidebar-body">{openSection.content}</div>
        </div>
      )}

    </aside>
  );
}

/* ===================== Oxlar: tidy every arrow ===================== */
function ArrowsSection({ process, updateProcess, selectedIds = [] }) {
  const [msg, setMsg] = useState('');
  const routed = process.edges.filter(e => e.via?.length).length;
  async function tidy() {
    try {
      // libavoid (ai/avoidRoute.js), the boxes stay where they are
      const edges = await tidyEdgesAvoid(process, { portsFor, fallback: tidyEdges });
      updateProcess(p => ({ ...p, edges }), 'tidy-edges');
      setMsg(`${edges.length} ox səliqəyə salındı. Ctrl+Z ilə geri ala bilərsiniz.`);
    } catch (e) {
      setMsg('Alınmadı: ' + (e.message || e));
    }
  }
  function reset() {
    updateProcess(p => ({ ...p, edges: p.edges.map(({ via, viaFor, ...e }) => e) }), 'reset-edges');
    setMsg('Bütün oxlar avtomatik marşruta qaytarıldı.');
  }
  return (
    <>
      {/* 2.2.21 (design B): join the shapes by number, letter or place */}
      <AutoArrows process={process} updateProcess={updateProcess} selectedIds={selectedIds} />
      <div className="sp-sec">
        <p className="sp-lbl">Səliqə</p>
        <p className="sp-hint">
          Hər oxu qutuların arasındakı boş yollardan, mümkün qədər az döngə ilə, digər oxları
          kəsmədən və üst-üstə düşmədən yenidən çəkir. Qutu sonra yerini dəyişsə, onun oxları
          avtomatik yenidən çəkilir.
        </p>
        <button className="sp-btn pri wide" onClick={tidy}>
          <Waypoints size={15} /> Bütün oxları səliqəyə sal
        </button>
        <button className="sp-btn wide" onClick={reset} disabled={!routed}>
          <RotateCcw size={14} /> Avtomatik marşruta qaytar
        </button>
        {msg && <div className="sp-msg">{msg}</div>}
      </div>
      <div className="sp-sec sp-stats">
        <div><p className="sp-lbl">Oxlar</p><p className="sp-stat-n">{process.edges.length}</p></div>
        <div><p className="sp-lbl">Səliqəli marşrut</p><p className="sp-stat-n">{routed}</p></div>
      </div>
    </>
  );
}

/* ===================== small reusable color field ===================== */
const SWATCHES = [
  '#3a7894', '#1f4456', '#0e7490', '#2563eb', '#4f46e5',
  '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#d97706',
  '#ca8a04', '#16a34a', '#059669', '#0d9488', '#475569', '#111827'
];

export function ColorField({ label, value, onChange, onClear, placeholder = 'Standart' }) {
  // value may arrive as a legacy colour-object; normalise to a plain string so
  // the <input>, background and swatch comparison below can never crash.
  const v = asColorString(value);
  return (
    <div className="color-field">
      {label ? <label>{label}</label> : null}
      <div className="color-row">
        <label className="color-swatch-btn" title="Rəng seç" style={v ? { background: v } : undefined}>
          <input
            type="color"
            value={v || '#3a7894'}
            onChange={e => onChange(e.target.value)}
          />
          {!v && <span className="color-swatch-empty" />}
        </label>
        <input
          type="text"
          className="color-hex"
          value={v}
          placeholder={placeholder}
          onChange={e => onChange(e.target.value)}
        />
        {v ? (
          <button type="button" className="icon-btn ghost" title="Sıfırla" onClick={onClear}>
            <RotateCcw size={13} />
          </button>
        ) : null}
      </div>
      <div className="color-swatches">
        {SWATCHES.map(c => (
          <button
            key={c}
            type="button"
            className={`swatch ${v.toLowerCase() === c ? 'on' : ''}`}
            style={{ background: c }}
            title={c}
            onClick={() => onChange(c)}
          />
        ))}
      </div>
    </div>
  );
}

/* ===================== DİAQRAM meta ===================== */
function DiagramMetaSection({ process, updateProcess, onArchive, selection, selectedIds = [] }) {
  const { t } = useLabels();
  return (
    <div className="sp-fill">
      <div className="sp-sec">
        <p className="sp-lbl">{t('meta.doc_name_label', 'Sənədin Adı')}</p>
        <textarea className="sp-in" rows={2} value={process.title || ''}
          onChange={e => updateProcess(p => ({ ...p, title: e.target.value }), 'meta-title')}
          placeholder="Sənədin adını yazın" />
        <p className="sp-lbl gap">{t('meta.doc_number_label', 'Sənədin Nömrəsi')}</p>
        <input className="sp-in" value={process.subtitle || ''}
          onChange={e => updateProcess(p => ({ ...p, subtitle: e.target.value }), 'meta-subtitle')}
          placeholder="məs. ALM-X1-2-3S" />
        <p className="sp-hint">{t('meta.save_hint', 'Dəyişikliklər "Yadda saxla" düyməsi ilə qeyd olunur.')}</p>
      </div>
      {/* 2.2.10: the selected shapes' text, editable here */}
      <SelectedText process={process} updateProcess={updateProcess}
        ids={selectedIds.length ? selectedIds : (selection?.kind === 'node' ? [selection.id] : [])} />
      {onArchive && (
        <div className="sp-foot">
          <button className="sp-btn wide" onClick={onArchive}>
            <Archive size={14} /> <span>{t('meta.archive_btn', 'Bu diaqramı arxivə köçür')}</span>
          </button>
        </div>
      )}
    </div>
  );
}

/* ===================== RƏNG / TEMA ===================== */
// One colour group: the current colour beside the label, then a 9-column grid:
// STD (back to the standard colour), the 16 swatches and a picker for any other colour.
export function SwatchGroup({ label, value, onPick, onStd, stdTitle = 'Standart', emptyName = 'Standart' }) {
  const v = asColorString(value).toLowerCase();
  return (
    <div className="sp-sec">
      <p className="sp-lbl">{label}
        <span className="sp-cur">
          <span className="sp-cur-chip" style={{ background: v || (emptyName === 'Standart' ? 'var(--primary)' : '#fff') }} />
          {v || emptyName}
        </span>
      </p>
      <div className="sp-swatches">
        <button type="button" className={`sp-sw std ${!v && emptyName === 'Standart' ? 'on' : ''}`} title={stdTitle} onClick={onStd}>STD</button>
        {SWATCHES.map(c => (
          <button key={c} type="button" className={`sp-sw ${v === c ? 'on' : ''}`} style={{ background: c }} title={c} onClick={() => onPick(c)} />
        ))}
        <label className={`sp-sw pick ${v && !SWATCHES.includes(v) ? 'on' : ''}`} title="Başqa rəng seç">
          <input type="color" value={v && /^#[0-9a-f]{6}$/.test(v) ? v : '#3a7894'} onChange={e => onPick(e.target.value)} />
        </label>
      </div>
    </div>
  );
}

function ThemeSection({ process, updateProcess }) {
  const { t } = useLabels();
  const theme = process.theme || {};
  function setTheme(patch) {
    updateProcess(p => ({ ...p, theme: { ...(p.theme || {}), ...patch } }), 'theme');
  }
  function resetAll() {
    updateProcess(p => { const { theme, ...rest } = p; return rest; });
  }
  // 2.2.14 (design A): ready-made themes on top; "Hamısına birdən" is replaced by them
  function applyPreset(pr) {
    if (!pr.node) { resetAll(); return; }
    updateProcess(p => ({ ...p, theme: { node: pr.node, edge: pr.edge, lane: pr.lane } }), 'theme-preset');
  }

  return (
    <>
      <ThemePresets theme={theme} onApply={applyPreset} label={t('theme.presets', 'Hazır mövzular')} />
      <SwatchGroup label={t('theme.group_node', 'Proseslər')} value={theme.node}
        onPick={c => setTheme({ node: c })} onStd={() => setTheme({ node: '' })} />
      <SwatchGroup label={t('theme.group_edge', 'Oxlar')} value={theme.edge}
        onPick={c => setTheme({ edge: c })} onStd={() => setTheme({ edge: '' })} />
      <SwatchGroup label={t('theme.group_lane', 'Sütunlar')} value={theme.lane}
        onPick={c => setTheme({ lane: c })} onStd={() => setTheme({ lane: '' })} />
    </>
  );
}

/* ===================== lane repack ===================== */
export function repackLanes(lanes, nodes) {
  let y = 20;
  return lanes.map(l => {
    const laneNodes = nodes.filter(n => n.laneId === l.id);
    let minHeight = 180;
    if (laneNodes.length > 0) {
      const maxBottom = Math.max(...laneNodes.map(n => (n.y || 0) + (n.h || 100)));
      minHeight = Math.max(minHeight, maxBottom - y + 40);
    }
    const packed = { ...l, y, h: minHeight };
    y += minHeight;
    return packed;
  });
}

/* ===================== PANELLƏR ===================== */
function PanelsSection({ process, selection, setSelection, updateProcess }) {
  const [newPanelName, setNewPanelName] = useState('');
  const dragIdx = useRef(null);
  const [dragOver, setDragOver] = useState(null);

  function addLane() {
    if (!newPanelName.trim()) return;
    const newLane = { id: newLaneId(process.lanes), label: newPanelName.trim(), y: 0, h: 180 };
    updateProcess(p => {
      const newLanes = [...p.lanes, newLane];
      const repacked = repackLanes(newLanes, p.nodes);
      const last = repacked[repacked.length - 1];
      const newHeight = Math.max(p.height, (last?.y + last?.h + 40) || 600);
      return { ...p, lanes: repacked, height: newHeight };
    });
    setNewPanelName('');
    setSelection({ kind: 'lane', id: process.lanes.length });
  }

  function deleteLane(index) {
    const laneToDelete = process.lanes[index];
    if (!confirm(`"${laneToDelete.label}" panelini silmək istəyirsiniz? Panel daxilindəki node-lar silinəcək.`)) return;
    updateProcess(p => {
      const remainingNodes = p.nodes.filter(n => n.laneId !== laneToDelete.id);
      const remainingLanes = p.lanes.filter((_, i) => i !== index);
      const repackedLanes = repackLanes(remainingLanes, remainingNodes);
      const updatedNodes = remainingNodes.map(node => {
        const nodeLane = repackedLanes.find(l => l.id === node.laneId);
        if (nodeLane) {
          const oldLane = p.lanes.find(l => l.id === node.laneId);
          const yOffset = nodeLane.y - (oldLane?.y || 0);
          return { ...node, y: node.y + yOffset };
        }
        return node;
      });
      return { ...p, lanes: repackedLanes, nodes: updatedNodes };
    });
    if (selection?.kind === 'lane' && selection.id === index) setSelection(null);
  }

  function renamePanel(id, value) {
    updateProcess(prev => ({
      ...prev, lanes: prev.lanes.map(l => l.id === id ? { ...l, label: value } : l)
    }), `rename-${id}`);
  }

  function onDragStart(e, idx) { dragIdx.current = idx; e.dataTransfer.effectAllowed = 'move'; }
  function onDragOver(e, idx) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDragOver(idx); }
  function onDrop(e, dropIdx) {
    e.preventDefault();
    const fromIdx = dragIdx.current;
    if (fromIdx === null || fromIdx === dropIdx) { setDragOver(null); return; }
    updateProcess(p => {
      const lanes = [...p.lanes];
      const [moved] = lanes.splice(fromIdx, 1);
      lanes.splice(dropIdx, 0, moved);
      const repacked = repackLanes(lanes, p.nodes);
      const updatedNodes = p.nodes.map(node => {
        const oldLane = p.lanes.find(l => l.id === node.laneId);
        const newLane = repacked.find(l => l.id === node.laneId);
        if (oldLane && newLane) return { ...node, y: node.y + (newLane.y - oldLane.y) };
        return node;
      });
      return { ...p, lanes: repacked, nodes: updatedNodes };
    });
    if (selection?.kind === 'lane') setSelection(null);
    dragIdx.current = null; setDragOver(null);
  }
  function onDragEnd() { dragIdx.current = null; setDragOver(null); }

  const laneColor = asColorString(process.theme?.lane) || 'var(--primary)';
  return (
    <>
      <div className="sp-sec">
        <p className="sp-lbl">Yeni sütun</p>
        <div className="sp-seg">
          <input value={newPanelName} onChange={e => setNewPanelName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addLane()} placeholder="Sütunun adı" />
          <button type="button" className="sp-seg-pri" onClick={addLane}><Plus size={14} /> Əlavə et</button>
        </div>
      </div>

      <div className="sp-sec flush last">
        <p className="sp-lbl" style={{ marginBottom: 6 }}>Sütunlar <span className="sp-lbl-note">· sürükləyib sıranı dəyişin</span></p>
        {process.lanes.length === 0 && <div className="sp-hint">Hələ sütun yoxdur.</div>}
        {process.lanes.map((lane, i) => {
          const isSel = selection?.kind === 'lane' && selection.id === i;
          const nodeCount = process.nodes.filter(n => n.laneId === lane.id).length;
          return (
            <div key={lane.id}
              className={`sp-lane ${isSel ? 'selected' : ''} ${dragOver === i ? 'drag-over' : ''}`}
              onClick={() => setSelection({ kind: 'lane', id: i })}
              draggable onDragStart={e => onDragStart(e, i)} onDragOver={e => onDragOver(e, i)}
              onDrop={e => onDrop(e, i)} onDragEnd={onDragEnd}>
              <span className="sp-lane-grip" title="Sürükləyin"><GripVertical size={15} /></span>
              <span className="sp-lane-bar" style={{ background: asColorString(lane.color) || laneColor }} />
              <input value={lane.label} onChange={e => renamePanel(lane.id, e.target.value)}
                onClick={e => e.stopPropagation()} />
              <span className="sp-lane-n">{nodeCount} addım</span>
              <button type="button" className="sp-icon-btn"
                onClick={(e) => { e.stopPropagation(); deleteLane(i); }} title="Sil">
                <Trash2 size={15} />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

/* ===================== NODE ƏLAVƏ ET ===================== */
function NodesSection({ process, selection, setSelection, updateProcess, addStyle, setAddStyle, onAddShape, selectedIds = [], clearMulti }) {
  const { t } = useLabels();
  // If a single node is selected, this panel edits THAT node (change its shape
  // or border) instead of adding a brand-new one.
  // 2.2.10: with several boxes selected it edits all of them (border and shape)
  const multi = selectedIds.length >= 2
    ? process.nodes.filter(n => selectedIds.map(String).includes(String(n.id)))
    : [];
  const selectedNode = multi.length ? multi[0] : (selection?.kind === 'node'
    ? process.nodes.find(n => String(n.id) === String(selection.id))
    : null);
  const targets = multi.length ? multi : (selectedNode ? [selectedNode] : []);
  const targetIds = new Set(targets.map(n => String(n.id)));
  // the border shown as chosen: theirs if they all have the same one
  const styles = new Set(targets.map(n => nodeView(n).style));
  const style = targets.length ? (styles.size === 1 ? [...styles][0] : null) : addStyle;
  function setStyle(s) {
    if (targets.length) applyToSelected({ style: s });
    else setAddStyle(s);
  }

  // Apply a shape/style change to the selected node, re-fitting its height so
  // the lane doesn't jump (same behaviour as the context menu).
  function applyToSelected(patch) {
    if (!targets.length) return;
    updateProcess(p => {
      const newNodes = p.nodes.map(n => {
        if (!targetIds.has(String(n.id))) return n;
        const next = { ...n, ...patch };
        if (patch.type) next.dash = undefined;
        const def = nodeDefaults(patch.type || nodeView(next).shape);
        next.h = Math.max(def.h, autoNodeHeight(next, next.text));
        return next;
      });
      const r = repackLanesNodes(p.lanes, newNodes);
      return { ...p, nodes: r.nodes, lanes: r.lanes };
    }, multi.length ? 'nodes-multi-addpanel' : `node-${selectedNode.id}-addpanel`);
  }

  function pickShape(shape) {
    if (targets.length) applyToSelected(style ? { type: shape, style } : { type: shape });
    else onAddShape(shape, style);
  }

  function onDragStart(e, shape) {
    // Payload the canvas reads on drop to create the node where it lands.
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('application/x-map-shape', JSON.stringify({ shape, style }));
    // Also encode the shape into a custom MIME type — unlike getData(), the
    // list of *types* IS readable during dragover, so the canvas can show the
    // correct ghost while hovering (not just on drop).
    e.dataTransfer.setData(`application/x-map-shape-${shape}`, shape);
    e.dataTransfer.setData('text/plain', shape);
    // 2.2.3 (design A): no card follows the mouse; the diagram shows the shape itself (DropGhost)
    try {
      if (emptyDragImg) e.dataTransfer.setDragImage(emptyDragImg, 0, 0);
    } catch { /* the browser keeps its own drag image */ }
  }

  return (
    <>
      {selectedNode && (
        <div className="sp-banner">
          <span><Wrench size={14} /> {multi.length
            ? <>Seçili <b>{multi.length}</b> forma redaktə olunur</>
            : <>Seçili node redaktə olunur: <b>#{selectedNode.id}</b></>}</span>
          <button type="button" className="sp-btn" onClick={() => { clearMulti?.(); setSelection(null); }}
            title="Seçimi ləğv et, yeni node əlavə et">
            <X size={13} /> <span>Yeni əlavə et</span>
          </button>
        </div>
      )}

      <div className="sp-sec">
        <p className="sp-lbl">{t('shapes.border_label', 'Sərhəd').replace(/:$/, '')}</p>
        <div className="sp-seg">
          {STYLES.map(s => (
            <button key={s} type="button" className={style === s ? 'on' : ''} onClick={() => setStyle(s)}>
              {t(`style.${s}`, STYLE_LABEL[s])}
            </button>
          ))}
        </div>
        <p className="sp-hint">
          {multi.length
            ? <>Sərhəd və ya forma seçin: seçili <b>{multi.length}</b> formanın hamısı dəyişəcək (yeni node əlavə olunmayacaq).</>
            : selectedNode
            ? <>Aşağıdan forma seçin: seçili <b>#{selectedNode.id}</b> node-un forması dəyişəcək (yeni node əlavə olunmayacaq).</>
            : t('shapes.drag_hint', 'Formanı diaqrama sürükləyin, ya da klikləyin: ekranda görünən panelə əlavə olunur.')}
        </p>
      </div>
      <div className="sp-sec last">
        <p className="sp-lbl">Formalar</p>
        <div className="sp-tiles">
          {SHAPES.map(shape => {
            const isCur = targets.length > 0 && targets.every(n => nodeView(n).shape === shape);
            const shapeLabel = t(`shape.${shape}`, SHAPE_LABEL[shape]);
            return (
              <button
                key={shape}
                type="button"
                className={`sp-tile ${isCur ? 'on' : ''}`}
                draggable={!selectedNode}
                onDragStart={e => !selectedNode && onDragStart(e, shape)}
                onClick={() => pickShape(shape)}
                title={selectedNode
                  ? `Seçili node-u ${shapeLabel} formasına dəyiş`
                  : `${shapeLabel}: sürükləyin və ya klikləyin`}>
                <ShapeTile shape={shape} style={style} />
                <span className="sp-tile-label">{shapeLabel}</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

/* ===================== İXRAC / PAYLAŞ ===================== */
function ExportShareSection({ process }) {
  const { tByText } = useLabels();
  const [orientation, setOrientation] = useState('landscape');
  const [printSplit, setPrintSplit] = useState(false);   // Çap et: false = Bütöv (one sheet), true = Səhifələrə böl
  const [visioSplit, setVisioSplit] = useState(true);    // Visio: true = pages like Çap et, false = the whole diagram on one page
  const [visioBusy, setVisioBusy] = useState(false);
  async function downloadVisio() {
    if (visioBusy) return;
    setVisioBusy(true);
    try { downloadBlob(await diagramToVsdx(process, { split: visioSplit }), `${safeFileName(process.title || 'diaqram')}.vsdx`); }
    catch (e) { window.alert(e?.message || String(e)); }
    finally { setVisioBusy(false); }
  }
  const [copied, setCopied] = useState(false);
  const isLoggedIn = !!getToken();

  const shareUrl = `${window.location.origin}${window.location.pathname}?d=${encodeURIComponent(process.id)}`;

  async function copyLink() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const ta = document.createElement('textarea');
        ta.value = shareUrl; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); ta.remove();
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Linki kopyalayın:', shareUrl);
    }
  }

  return (
    <>
      {/* ---- Save as PDF ---- */}
      <div className="sp-sec">
        <p className="sp-lbl">PDF</p>
        <div className="sp-form">
          <span>{tByText('İstiqamət')}</span>
          <div className="sp-seg">
            <button type="button" className={orientation === 'landscape' ? 'on' : ''}
              onClick={() => setOrientation('landscape')}>{tByText('Albom')}</button>
            <button type="button" className={orientation === 'portrait' ? 'on' : ''}
              onClick={() => setOrientation('portrait')}>{tByText('Portret')}</button>
          </div>
          <span>{tByText('Səhifə')}</span>
          {/* Bütöv: the whole diagram on one sheet. Səhifələrə böl: a big diagram is cut into A4 pages */}
          <div className="sp-seg">
            <button type="button" className={!printSplit ? 'on' : ''}
              onClick={() => setPrintSplit(false)}>{tByText('Bütöv')}</button>
            <button type="button" className={printSplit ? 'on' : ''}
              onClick={() => setPrintSplit(true)}>{tByText('Səhifələrə böl')}</button>
          </div>
        </div>
        <button className="sp-btn pri wide" style={{ marginTop: 2 }} onClick={() => exportDiagramToPdf(process, { orientation, split: printSplit })}>
          <Download size={15} /> <span>{tByText('Çap et / PDF')}</span>
        </button>
        <p className="sp-hint">
          {tByText('Çap pəncərəsi dərhal açılır. PDF üçün orada')} <b>{tByText('“PDF kimi yadda saxla”')}</b> {tByText('seçin.')}
        </p>
      </div>

      {/* ---- Save as Excel ---- */}
      <div className="sp-sec">
        <p className="sp-lbl">Excel</p>
        <div className="sp-two">
          <button className="sp-btn" onClick={() => exportDiagramToExcel(process)}>
            <FileSpreadsheet size={14} /> <span>{tByText('Excel-ə (.xlsx) çıxart')}</span>
          </button>
          <button className="sp-btn" onClick={downloadTemplate} title={tByText('Boş Excel şablonu yüklə')}>
            <Download size={14} /> <span>{tByText('Boş şablon')}</span>
          </button>
        </div>
      </div>

      {/* ---- Save as JSON ---- */}
      <div className="sp-sec">
        <p className="sp-lbl">JSON</p>
        <button className="sp-btn wide" onClick={() => exportDiagramToJson(process)}>
          <FileJson size={14} /> <span>{tByText('JSON məlumatını yüklə')}</span>
        </button>
        <p className="sp-hint">{tByText('Bütün paneller, node-lar və oxlar tam şəkildə JSON faylına yazılır.')}</p>
      </div>

      {/* ---- Save as Visio ---- */}
      <div className="sp-sec">
        <p className="sp-lbl">Visio</p>
        <div className="sp-form">
          <span>{tByText('Səhifə')}</span>
          <div className="sp-seg">
            <button type="button" className={!visioSplit ? 'on' : ''}
              onClick={() => setVisioSplit(false)}>{tByText('Bütöv')}</button>
            <button type="button" className={visioSplit ? 'on' : ''}
              onClick={() => setVisioSplit(true)}>{tByText('Səhifələrə böl')}</button>
          </div>
        </div>
        <button className="sp-btn wide" style={{ marginTop: 2 }} onClick={downloadVisio} disabled={visioBusy}>
          <Download size={14} /> <span>{tByText('Visio (.vsdx) yüklə')}</span>
        </button>
      </div>

      {/* ---- Share as link ---- */}
      <div className="sp-sec last">
        <p className="sp-lbl">Link</p>
        <div className="sp-seg">
          <input className="sp-link" readOnly value={shareUrl} onFocus={e => e.target.select()} />
          <button type="button" className="sp-seg-txt" onClick={copyLink}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? tByText('Kopyalandı') : tByText('Kopyala')}</span>
          </button>
        </div>
        <p className="sp-hint">
          {tByText('Bu link birbaşa')} <b>{tByText('bu diaqramı')}</b> {tByText('açır.')} {isLoggedIn
            ? tByText('İstifadəçi daxil olubsa, diaqram dərhal açılacaq.')
            : tByText('Açan şəxs daxil olmayıbsa, əvvəlcə giriş tələb olunacaq, sonra diaqram açılacaq.')}
        </p>
      </div>
    </>
  );
}

/* ===================== CANVAS ===================== */
function CanvasSection({ process, updateProcess }) {
  return (
    <>
      <div className="field-row two">
        <div>
          <label>En (px)</label>
          <input type="number" value={process.width}
            onChange={e => updateProcess(p => ({ ...p, width: Number(e.target.value) }))} />
        </div>
      </div>
      <div className="hint">Hündürlük avtomatik tənzimlənir. Panel hündürlükləri node-lara uyğun dəyişir.</div>
    </>
  );
}

