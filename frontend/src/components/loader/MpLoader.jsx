// MpLoader.jsx (1.9.36, 1.9.40): the app's one loading animation, design I of 23.12.2026:
// nine rounded squares in a 3 x 3 grid, a wave running across them from the top-left corner
// (each square shrinks and fades, then comes back). Square: as wide as it is high.
// Used everywhere in place of the round spinner:
//   <MpLoader size={14} />               inside a button or a line of text (any icon size)
//   <MpLoader size="page" label="..." /> a page or a panel that is loading, text underneath
// The default export takes the same props as lucide's Loader2 (size, className), so it can
// stand in for it; a spinning class (spin, upd-spin, ...) is dropped: this one never rotates.
import './mpLoader.css';

const PAGE = 40;   // the drawing's size on a page

export function MpLoader({ size = 16, label, className = '', title }) {
  const page = size === 'page';
  const h = page ? PAGE : Math.max(8, Number(size) || 16);
  const own = String(className).split(/\s+/).filter(c => c && !/spin/.test(c)).join(' ');
  // the wave starts at the top-left square: delay = (row + column) steps
  const drawing = (
    <span className="mpl" style={{ width: `${h}px`, height: `${h}px` }} aria-hidden="true">
      {[0, 1, 2, 1, 2, 3, 2, 3, 4].map((d, i) => <i key={i} style={{ animationDelay: `${d * 0.1}s` }} />)}
    </span>
  );
  if (page) {
    return (
      <span className={`mpl-page ${own}`} role="status" aria-live="polite">
        {drawing}
        <span className="mpl-label">{label || 'Yüklənir...'}</span>
      </span>
    );
  }
  return (
    <span className={`mpl-inline ${own}`} role="status" aria-label={title || label || 'Yüklənir'}>
      {drawing}
      {label && <span className="mpl-label">{label}</span>}
    </span>
  );
}

export default function Loader2(props) {
  return <MpLoader {...props} />;
}
