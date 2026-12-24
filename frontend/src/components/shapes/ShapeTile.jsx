// ShapeTile.jsx: the flat shape drawings of the redesigned side panel (design "Yan panel: təklif"),
// also used by the right-click add menu and the drop ghost, so a shape looks the same everywhere.
// The drawing follows the chosen border: Tam (filled), Stroke (outline) or Kəsik (dashed outline).
import { SHAPE_TILES } from './newShapes.js';
import { shownTheme } from '../../theme/theme.js';

const PRIMARY = '#3a7894';
// 1.9.33: the paper of the drawings follows the look: white in light, the tile's dark in dark
// (--shape-tile-bg in theme-dark.css); a plain colour for the drop ghost picture
const PAPER = 'var(--shape-tile-bg, #fff)';
const paperNow = () => (shownTheme() === 'dark' ? '#1b1b1b' : '#fff');

function layerAttrs(style, color, isLine, paper = PAPER) {
  if (isLine) return { fill: 'none', stroke: color, strokeWidth: 2.2, strokeDasharray: style === 'dashed' ? '4 3' : undefined };
  if (style === 'solid') return { fill: color, stroke: paper, strokeWidth: 1.6 };
  return { fill: paper, stroke: color, strokeWidth: 2, strokeDasharray: style === 'dashed' ? '4 3' : undefined };
}

export default function ShapeTile({ shape, style = 'solid', color = 'var(--primary)', className = 'shape-tile' }) {
  const t = SHAPE_TILES[shape] || SHAPE_TILES.rect;
  const { fill, stroke, ...rest } = layerAttrs(style, color, !!t.line);
  // colours as style, so var(...) works (an SVG attribute cannot read CSS variables)
  const st = { fill, stroke };
  return (
    <svg className={className} viewBox="0 0 64 40" aria-hidden="true">
      {t.d2 && <path d={t.d2} style={st} {...rest} strokeLinejoin="round" />}
      <path d={t.d} style={st} {...rest} strokeLinejoin="round" />
      {/* 2.2.9: a line drawn over the shape (Birbaşa məlumat's end): white on Tam, the colour otherwise */}
      {t.rim && <path d={t.rim} style={{ fill: 'none', stroke: style === 'solid' ? PAPER : color }} strokeWidth={style === 'solid' ? 1.6 : 2}
        strokeDasharray={style === 'dashed' ? '4 3' : undefined} strokeLinecap="round" />}
    </svg>
  );
}

/** The same drawing as an image URL (the drop ghost is an <img>). */
export function shapeTileUrl(shape, style = 'solid', color = PRIMARY) {
  const t = SHAPE_TILES[shape] || SHAPE_TILES.rect;
  const a = layerAttrs(style, color, !!t.line, paperNow());
  const attr = `fill="${a.fill}" stroke="${a.stroke}" stroke-width="${a.strokeWidth}"` +
    (a.strokeDasharray ? ` stroke-dasharray="${a.strokeDasharray}"` : '') + ' stroke-linejoin="round"';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 68 44" width="136" height="88">` +
    (t.d2 ? `<path d="${t.d2}" ${attr}/>` : '') + `<path d="${t.d}" ${attr}/>` +
    (t.rim ? `<path d="${t.rim}" fill="none" stroke="${style === 'solid' ? paperNow() : color}" stroke-width="${style === 'solid' ? 1.6 : 2}"${style === 'dashed' ? ' stroke-dasharray="4 3"' : ''}/>` : '') + '</svg>';
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
