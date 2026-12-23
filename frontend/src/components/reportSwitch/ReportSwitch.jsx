// ReportSwitch.jsx (1.9.50): the report page's title box, "section › report name", now opens a list
// of the hubs' reports (only the ones this account may open), like the diagram title box opens
// its folders. The section name is never cut short: the box takes the room it needs.
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, FileSpreadsheet, Workflow, FileText, Files, ClipboardList, Check } from 'lucide-react';
import './reportSwitch.css';

const ICON = { diagrams: Workflow, pdfs: FileText, templates: Files, jobs: ClipboardList };

/**
 * kind      the report open now
 * kinds     the reports this account may open, in hub order
 * meta      { [kind]: { section, title } }
 * label     text -> shown text (the labels editor's wording)
 * onSwitch  kind => void
 */
export default function ReportSwitch({ kind, kinds = [], meta, label = t => t, onSwitch }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const cur = meta[kind] || {};
  const many = kinds.length > 1;

  useEffect(() => {
    if (!open) return undefined;
    const onDown = e => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    const onKey = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const inner = (
    <>
      <span className="dsw-crumb rsw-crumb"><FileSpreadsheet size={14} aria-hidden="true" /><span>{label(cur.section)}</span></span>
      <ChevronRight size={13} className="dsw-sep" aria-hidden="true" />
      <b className="dsw-name rsw-name">{label(cur.title)}</b>
      {many && <ChevronDown size={15} className="dsw-caret" aria-hidden="true" />}
    </>
  );

  // one report only: nothing to choose, the box stays a plain title
  if (!many) return <div className="dsw-title-btn static hs-top-title rsw-box">{inner}</div>;

  return (
    <div className="dsw dsw-a rsw" ref={boxRef}>
      <button type="button" className={`dsw-title-btn hs-top-title rsw-box ${open ? 'open' : ''}`}
        onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open} title="Başqa bölmənin hesabatını seçin">
        {inner}
      </button>
      {open && (
        <div className="dsw-pop rsw-pop" role="listbox" aria-label="Hesabatlar">
          <div className="rsw-head">Hesabatlar</div>
          <div className="dsw-list">
            {kinds.map(k => {
              const Ico = ICON[k] || FileSpreadsheet;
              const m = meta[k] || {};
              const on = k === kind;
              return (
                <button key={k} type="button" role="option" aria-selected={on}
                  className={`dsw-item rsw-item ${on ? 'current' : ''}`}
                  onClick={() => { setOpen(false); if (!on) onSwitch?.(k); }}>
                  <span className="rsw-ico"><Ico size={15} aria-hidden="true" /></span>
                  <span className="rsw-text">
                    <span className="dsw-t">{label(m.title)}</span>
                    <span className="rsw-sub">{label(m.section)}</span>
                  </span>
                  {on && <Check size={15} className="rsw-check" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
