// LanePeek.jsx (2.0): the blur over the drawing and the big lane name (see useLanePeek.js).
// Only while viewing and in Təqdimat, never in Redaktə et (the owner's wish).
import './lanePeek.css';

/** Sits on the canvas, under the lane titles and over everything else. */
export function LanePeekBlur({ on }) {
  return <div className={`lane-peek-blur ${on ? 'on' : ''}`} aria-hidden="true" />;
}

/** Goes inside the (sticky) title column, so it stays beside the titles when scrolled sideways. */
// 2.3: the name stays in the part of the lane you can see: a tall lane whose top is scrolled
// away shows it at the top of the screen (viewTop: the top of the view in drawing units)
// 2.2.8: the name keeps the same size on screen at any zoom (it undoes the diagram's zoom)
export function LanePeekName({ lane, viewTop = null, zoom = 1 }) {
  if (!lane) return null;
  let top = lane.y + 10;
  if (viewTop != null && viewTop + 12 > top) top = Math.min(viewTop + 12, lane.y + Math.max(10, lane.h - 70));
  return (
    <div className="lane-peek-name" style={{ top }} role="status">
      <span className="lpn-text" style={zoom && zoom !== 1 ? { zoom: 1 / zoom } : undefined}>{lane.label}</span>
    </div>
  );
}
