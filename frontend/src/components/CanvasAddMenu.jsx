// CanvasAddMenu.jsx: right click on an empty spot of the diagram (edit mode)
// opens this small menu: pick the border (Tam / Xətt / Kəsik) and a shape, and
// the new box is put exactly where you clicked. Same shapes and styles as the
// "Proseslər" tab of the top bar.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from './icons.jsx';
import { MessageCirclePlus } from 'lucide-react';
import { SHAPES, STYLES, SHAPE_LABEL, STYLE_LABEL } from './nodeStyle.js';
import { shapeImage } from './shapeImages.js';
import { useLabels } from '../labels/LabelsContext.jsx';

const W = 300, MARGIN = 10;
let lastStyle = 'solid';            // the border picked last time stays picked

export default function CanvasAddMenu({ at, onPick, onClose }) {
  const { t } = useLabels();
  const ref = useRef(null);
  const [style, setStyle] = useState(lastStyle);
  const [pos, setPos] = useState({ left: at.sx, top: at.sy });

  // keep the whole menu on screen
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    const h = el.offsetHeight;
    let left = at.sx + 4, top = at.sy + 4;
    if (left + W + MARGIN > vw) left = Math.max(MARGIN, at.sx - W - 4);
    if (top + h + MARGIN > vh) top = Math.max(MARGIN, vh - h - MARGIN);
    setPos({ left, top });
  }, [at.sx, at.sy]);

  useEffect(() => {
    const down = e => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    const key = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  return createPortal(
    <div className="canvas-add-menu" ref={ref} style={{ left: pos.left, top: pos.top, width: W }}
      role="menu" onContextMenu={e => e.preventDefault()}>
      <div className="sel-ctx-header">
        <span>{t('canvasadd.title', 'Bura əlavə et')}</span>
        <button className="sel-ctx-close" onClick={onClose} title="Bağla"><X size={13} /></button>
      </div>
      {/* a comment pinned to this spot (comments/CommentsLayer.jsx) */}
      <button type="button" className="cam-comment" role="menuitem"
        onClick={() => { window.dispatchEvent(new CustomEvent('mp-comment-new', { detail: { x: at.sx, y: at.sy } })); onClose(); }}>
        <MessageCirclePlus size={15} />{t('canvasadd.comment', 'Şərh yaz')}
      </button>
      <div className="seg-toggle cam-styles">
        {STYLES.map(s => (
          <button key={s} type="button" className={style === s ? 'on' : ''}
            onClick={() => { setStyle(s); lastStyle = s; }}>
            {t(`style.${s}`, STYLE_LABEL[s])}
          </button>
        ))}
      </div>
      <div className="cam-grid">
        {SHAPES.map(shape => {
          const label = t(`shape.${shape}`, SHAPE_LABEL[shape]);
          return (
            <button key={shape} type="button" className="cam-shape" role="menuitem" title={label}
              onClick={() => { onPick(shape, style); onClose(); }}>
              <span className="cam-thumb"><img src={shapeImage(shape)} alt="" draggable={false} /></span>
              <span className="cam-label">{label}</span>
            </button>
          );
        })}
      </div>
    </div>,
    document.body
  );
}
