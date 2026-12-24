// ApplySize.jsx (2.2.19, design A): "apply this size to every shape of the same kind" in the
// shape menu. Pick En / Hündürlük / Hər ikisi, then one button; its text shows what will be set.
// Width: like before, each box keeps at least the height its text needs.
import { useState } from 'react';
import { Maximize2 } from 'lucide-react';
import './applySize.css';

const MODES = [['w', 'En'], ['h', 'Hündürlük'], ['both', 'Hər ikisi']];

export default function ApplySize({ shapeName, w, h, onApply }) {
  const [mode, setMode] = useState('both');
  const what = mode === 'w' ? `${w} eni` : mode === 'h' ? `${h} hündürlüyü` : `${w} × ${h} ölçünü`;
  return (
    <div className="as-box">
      <div className="as-k">Bütün "{shapeName}" formalarına</div>
      <div className="as-seg" role="radiogroup" aria-label="Nəyi tətbiq edək">
        {MODES.map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{label}</button>
        ))}
      </div>
      <button type="button" className="btn sm-apply-all as-go" onClick={() => onApply(mode)}>
        <Maximize2 size={14} /> <span>{what} tətbiq et</span>
      </button>
    </div>
  );
}
