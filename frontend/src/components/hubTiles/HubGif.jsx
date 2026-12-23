// HubGif.jsx (1.9.34): the hub tile's animated icon (the owner's GIFs, 22.12.2026).
// Still (first frame, .png) until the pointer is on the tile; then the GIF plays from its start,
// every time. 1.9.35: each time the hub opens (after login, or back with Geri) all four play
// once together, then rest. 1.9.39: after that they play together again after every 10 s of rest. Restarting: each hover gets a fresh blob URL of the same downloaded GIF, so the
// browser starts it from the first frame without downloading it again.
// The GIFs have a white background: light mode multiplies it into the tile, dark mode inverts
// the picture (black lines become white) and screens the black away (hubTiles.css).
import { useEffect, useRef, useState } from 'react';
import gifDiagrams from '../../assets/hubgif/diagrams.gif';
import gifPdfs from '../../assets/hubgif/pdfs.gif';
import gifTemplates from '../../assets/hubgif/templates.gif';
import gifJobs from '../../assets/hubgif/jobs.gif';
import pngDiagrams from '../../assets/hubgif/diagrams.png';
import pngPdfs from '../../assets/hubgif/pdfs.png';
import pngTemplates from '../../assets/hubgif/templates.png';
import pngJobs from '../../assets/hubgif/jobs.png';

const GIF = { diagrams: gifDiagrams, pdfs: gifPdfs, templates: gifTemplates, jobs: gifJobs };
const PNG = { diagrams: pngDiagrams, pdfs: pngPdfs, templates: pngTemplates, jobs: pngJobs };
// one play of each GIF, in ms (measured from the files)
const LENGTH = { diagrams: 2680, pdfs: 3000, templates: 2500, jobs: 3600 };
// the longest play plus 10 s of rest: all four start together again on this beat
const CYCLE = Math.max(...Object.values(LENGTH)) + 10000;
const blobs = {};   // kind -> Promise<Blob>, shared by all tiles, downloaded once

function blobOf(kind) {
  if (!blobs[kind]) blobs[kind] = fetch(GIF[kind]).then(r => (r.ok ? r.blob() : Promise.reject(new Error('gif')))).catch(e => { delete blobs[kind]; throw e; });
  return blobs[kind];
}
const calm = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

export default function HubGif({ kind, playing: hovered }) {
  const [src, setSrc] = useState(PNG[kind] || PNG.diagrams);
  const [intro, setIntro] = useState(() => !calm());   // the one play when the hub opens
  const url = useRef(null);
  const playing = hovered || intro;

  // every CYCLE ms all four play once more (not in a hidden tab, not with reduced motion)
  useEffect(() => {
    if (calm()) return undefined;
    const id = setInterval(() => { if (!document.hidden) setIntro(true); }, CYCLE);
    return () => clearInterval(id);
  }, []);

  // the opening play: as soon as the GIF is here, play it once, then back to the still
  useEffect(() => {
    if (!intro) return undefined;
    let timer = 0, alive = true;
    blobOf(kind).then(() => { if (alive) timer = setTimeout(() => setIntro(false), (LENGTH[kind] || 3000) + 150); })
      .catch(() => { if (alive) setIntro(false); });
    return () => { alive = false; clearTimeout(timer); };
  }, [kind, intro]);

  useEffect(() => {
    let alive = true;
    const still = () => {
      setSrc(PNG[kind]);
      if (url.current) { const u = url.current; url.current = null; setTimeout(() => URL.revokeObjectURL(u), 500); }
    };
    if (!playing || calm()) { still(); return undefined; }
    blobOf(kind).then(b => {
      if (!alive) return;
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = URL.createObjectURL(b);
      setSrc(url.current);
    }).catch(() => { if (alive) setSrc(GIF[kind]); });   // no blob: the GIF itself
    return () => { alive = false; };
  }, [playing, kind]);

  useEffect(() => () => { if (url.current) URL.revokeObjectURL(url.current); }, []);

  return <img className="hub-gif" src={src} alt="" draggable={false} />;
}
