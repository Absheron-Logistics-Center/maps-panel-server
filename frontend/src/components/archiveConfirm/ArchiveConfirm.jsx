// ArchiveConfirm.jsx (2.2.28, design B): "Arxivə köçürülsün?" as a small window under the
// archive button. The row's buttons stay where they are; the window says the item can be
// brought back from the archive. Ləğv / a click outside / Esc close it.
import { useEffect, useRef } from 'react';
import { Archive } from 'lucide-react';
import './archiveConfirm.css';

export default function ArchiveConfirm({ onYes, onNo, text = 'Siyahıdan çıxır, Arxivdən istənilən vaxt bərpa etmək olar.' }) {
  const box = useRef(null);
  const yes = useRef(null);
  useEffect(() => {
    yes.current?.focus({ preventScroll: true });
    const away = e => { if (box.current && !box.current.contains(e.target) && !e.target.closest?.('.ac-anchor')) onNo(e); };
    const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); onNo(e); } };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc, true); };
  }, [onNo]);
  return (
    <div className="ac-pop" ref={box} role="dialog" aria-label="Arxivə köçürülsün?" onClick={e => e.stopPropagation()}>
      <div className="ac-body">
        <span className="ac-ic"><Archive size={16} /></span>
        <div>
          <b>Arxivə köçürülsün?</b>
          <p>{text}</p>
        </div>
      </div>
      <div className="ac-foot">
        <button type="button" className="ac-no" onClick={onNo}>Ləğv</button>
        <button type="button" className="ac-yes" ref={yes} onClick={onYes}><Archive size={14} />Arxivə köçür</button>
      </div>
    </div>
  );
}
