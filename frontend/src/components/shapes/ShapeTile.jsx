// ShapeTile.jsx: the flat shape drawings of the redesigned side panel (design "Yan panel: təklif"),
// also used by the right-click add menu and the drop ghost, so a shape looks the same everywhere.
// The drawing follows the chosen border: Tam (filled), Stroke (outline) or Kəsik (dashed outline).
import { SHAPE_TILES } from './newShapes.js';

const PRIMARY = '#3a7894';

function layerAttrs(style, color, isLine) {
  if (isLine) return { fill: 'none', stroke: color, strokeWidth: 2.2, strokeDasharray: style === 'dashed' ? '4 3' : undefined };
  if (style === 'solid') return { fill: color, stroke: '#fff', strokeWidth: 1.6 };
  return { fill: '#fff', stroke: color, strokeWidth: 2, strokeDasharray: style === 'dashed' ? '4 3' : undefined };
}

export default function ShapeTile({ shape, style = 'solid', color = 'var(--primary)', className = 'shape-tile' }) {
  const t = SHAPE_TILES[shape] || SHAPE_TILES.rect;
  const a = layerAttrs(style, color, !!t.line);
  return (
    <svg className={className} viewBox="0 0 64 40" aria-hidden="true">
      {t.d2 && <path d={t.d2} {...a} strokeLinejoin="round" />}
      <path d={t.d} {...a} strokeLinejoin="round" />
    </svg>
  );
}

/** The same drawing as an image URL (the drop ghost is an <img>). */
export function shapeTileUrl(shape, style = 'solid', color = PRIMARY) {
  const t = SHAPE_TILES[shape] || SHAPE_TILES.rect;
  const a = layerAttrs(style, color, !!t.line);
  const attr = `fill="${a.fill}" stroke="${a.stroke}" stroke-width="${a.strokeWidth}"` +
    (a.strokeDasharray ? ` stroke-dasharray="${a.strokeDasharray}"` : '') + ' stroke-linejoin="round"';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 68 44" width="136" height="88">` +
    (t.d2 ? `<path d="${t.d2}" ${attr}/>` : '') + `<path d="${t.d}" ${attr}/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
