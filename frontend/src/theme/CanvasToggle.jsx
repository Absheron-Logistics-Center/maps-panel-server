// CanvasToggle.jsx (1.9.32): its own box beside the diagram's zoom box (view and edit mode),
// only in dark mode: "Fon" with a white or black swatch. Switches the diagram background
// between white paper and black. Screen only: print, PDF and export always stay white.
import { useEffect, useState } from 'react';
import { getCanvas, setCanvas, shownTheme, subscribe } from './theme.js';
import './canvasToggle.css';

export default function CanvasToggle() {
  const [st, setSt] = useState({ theme: shownTheme(), canvas: getCanvas() });
  useEffect(() => subscribe(s => setSt({ theme: s.theme, canvas: s.canvas })), []);
  if (st.theme !== 'dark') return null;
  const black = st.canvas === 'dark';
  const title = `Diaqram fonu: ${black ? 'qara' : 'ağ'}. ${black ? 'Ağ' : 'Qara'} etmək üçün basın. Yalnız ekrana təsir edir, çapa və PDF-ə yox.`;
  return (
    <button type="button" className="canvas-toggle" data-live="canvas-bg" aria-pressed={black}
      aria-label={`Diaqram fonu ${black ? 'qara' : 'ağ'}`} title={title}
      onMouseDown={e => e.stopPropagation()} onClick={() => setCanvas(black ? 'light' : 'dark')}>
      <span className={`canvas-swatch ${black ? 'black' : 'white'}`} aria-hidden="true" />
      <span>Fon: {black ? 'qara' : 'ağ'}</span>
    </button>
  );
}
