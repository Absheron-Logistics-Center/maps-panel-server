// RulerButton.jsx (2.2.30, design A + B): the ruler button after the bell. A click opens a small
// menu: Xətkeş (rulers on the top and left), Maqnit (boxes stick to the guide lines), Tor (a grid),
// and taking away all guide lines.
import { useEffect, useRef, useState } from 'react';
import { Ruler, Magnet, Grid3x3, Trash2 } from 'lucide-react';
import { useRulers, rulerSet } from './rulerStore.js';
import './rulers.css';

function Switch({ on }) { return <span className={`rb-sw ${on ? 'on' : ''}`} aria-hidden="true"><span /></span>; }

export default function RulerButton({ guideCount = 0, onClearGuides }) {
  const st = useRulers();
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = e => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <span className="rb-wrap" ref={wrap}>
      <button type="button" className={`hist-btn rb-btn ${st.rulers ? 'on' : ''}`} aria-expanded={open}
        title="Xətkeş və bələdçi xətlər" aria-label="Xətkeş" onClick={() => setOpen(v => !v)}>
        <Ruler size={16} />
      </button>
      {open && (
        <div className="rb-menu" role="menu">
          <button type="button" role="menuitemcheckbox" aria-checked={st.rulers} onClick={() => rulerSet({ rulers: !st.rulers })}>
            <Ruler size={15} /><span>Xətkeş</span><Switch on={st.rulers} />
          </button>
          <button type="button" role="menuitemcheckbox" aria-checked={st.magnet} onClick={() => rulerSet({ magnet: !st.magnet })}>
            <Magnet size={15} /><span>Maqnit (yapışma)</span><Switch on={st.magnet} />
          </button>
          <button type="button" role="menuitemcheckbox" aria-checked={st.grid} onClick={() => rulerSet({ grid: !st.grid })}>
            <Grid3x3 size={15} /><span>Tor</span><Switch on={st.grid} />
          </button>
          <div className="rb-sep" />
          <button type="button" role="menuitem" disabled={!guideCount} onClick={() => { onClearGuides?.(); setOpen(false); }}>
            <Trash2 size={15} /><span>Bələdçi xətləri sil</span><small>{guideCount ? `${guideCount} xətt` : 'yoxdur'}</small>
          </button>
          <p className="rb-hint">Xətti xətkeşdən dartıb çıxarın. Geri xətkeşə sürükləyin: silinir.</p>
        </div>
      )}
    </span>
  );
}
