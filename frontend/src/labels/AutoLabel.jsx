// AutoLabel.jsx: every fixed word of the interface is drawn through this
// (added at build time by build/autoLabels.js). It shows the renamed text if the
// Mətn redaktoru renamed it, and a pencil in text-edit mode. The id comes from
// the text itself, so the same words share one name everywhere.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLabels, textId } from './LabelsContext.jsx';
import { label } from './labelStore.js';

export function AutoLabel({ s }) {
  const { tByText } = useLabels();
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
  if (!m || !m[2]) return s;
  const core = tByText(m[2]);
  if (!m[1] && !m[3]) return core;
  return <>{m[1]}{core}{m[3]}</>;
}

/** placeholder text (a plain string: it can't hold a pencil) */
export function autoText(s) {
  return typeof s === 'string' && /\p{L}/u.test(s) ? label(textId(s), s) : s;
}

/**
 * In text-edit mode: a pencil at the right end of every box whose placeholder
 * can be renamed ("Cədvəldə axtar...", "Qrupun adı", ...). Mounted once in App.
 */
export function PlaceholderPens() {
  const { labelEdit, LabelPen } = useLabels();
  const [boxes, setBoxes] = useState([]);
  useEffect(() => {
    if (!labelEdit) { setBoxes([]); return; }
    const scan = () => {
      const out = [];
      document.querySelectorAll('[data-lph]').forEach((el, i) => {
        const r = el.getBoundingClientRect();
        const text = el.getAttribute('data-lph');
        if (!text || !/\p{L}/u.test(text)) return;
        const now = label(textId(text), text);
        if (el.placeholder !== now) el.placeholder = now;   // show a rename at once
        if (!r.width || !r.height || r.bottom < 0 || r.top > window.innerHeight) return;
        out.push({ key: `${i}:${text}`, text, x: r.right, y: r.top + r.height / 2 });
      });
      setBoxes(prev => (JSON.stringify(prev) === JSON.stringify(out) ? prev : out));
    };
    scan();
    const t = setInterval(scan, 400);
    window.addEventListener('scroll', scan, true);
    window.addEventListener('resize', scan);
    return () => { clearInterval(t); window.removeEventListener('scroll', scan, true); window.removeEventListener('resize', scan); };
  }, [labelEdit]);
  if (!labelEdit || !boxes.length) return null;
  return createPortal(
    <div className="tedit-ph-layer">
      {boxes.map(b => (
        <span key={b.key} className="tedit-ph" style={{ right: window.innerWidth - b.x + 6, top: b.y - 11 }}>
          <LabelPen text={b.text} />
        </span>
      ))}
    </div>,
    document.body
  );
}
