// DropGhost.jsx (2.2.3, design "Forma sürükləmə: A"): while a shape is dragged from the side panel,
// the diagram shows only the real shape, at its real size, pale with a dashed outline, where it
// will land (centred on the mouse, as the drop places it). The panel card no longer follows the
// mouse (AdminPanel sets an empty drag image).
import { nodeView, nodeDefaults, SVG_SHAPES } from '../nodeStyle.js';
import { nextNodeId } from '../ai/aiBuild.js';
import './dropGhost.css';

// the same words a new box gets (Diagram.jsx createNode)
const LABEL_BY_SHAPE = {
  pill: 'başlanğıc/son', rect: 'addım', diamond: 'qərar', parallelogram: 'məlumat/giriş',
  subprocess: 'alt-proses', manualinput: 'əl daxiletmə', document: 'sənəd',
  preparation: 'hazırlıq', delay: 'gecikmə', trapezoid: 'mərhələ'
};

/** preview: { shape, x, y } in canvas px; renderBg(shape, style, w, h) draws the shape body. */
export default function DropGhost({ preview, nodes, renderBg }) {
  if (!preview) return null;
  const { shape } = nodeView({ type: preview.shape });
  const { w, h } = nodeDefaults(shape);
  const isSvg = SVG_SHAPES.includes(shape);
  return (
    <div
      className={`node ${shape} s-dashed ${isSvg ? 'svg-shape' : 'box-shape'} drop-ghost-node`}
      style={{ left: preview.x - w / 2, top: preview.y - h / 2, width: w, minHeight: h }}
      aria-hidden="true"
    >
      {isSvg && renderBg(shape, 'dashed', w, h)}
      <div className="num">{nextNodeId(nodes)}</div>
      <div className="text">Yeni {LABEL_BY_SHAPE[shape] || 'addım'}</div>
    </div>
  );
}
