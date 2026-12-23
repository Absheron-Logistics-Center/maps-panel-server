// MobileBar.jsx (2.2): the phone layout, design B of 23.12.2026 ("Alt zolaq").
// Under 640px every page gets a bottom bar with its main actions (mobile.css); on wider
// screens it is not shown at all. An item of kind "sheet" (Mən / Daha) slides the page's own
// top-right controls up as a sheet over the bar, so every button keeps working as it does
// on a computer and nothing is written twice.
//
// items: [{ key, icon, label, onClick, on, disabled, kind: 'sheet' }]
import { useEffect, useState } from 'react';
import './mobile.css';

export default function MobileBar({ items = [], hidden = false }) {
  const [sheet, setSheet] = useState(false);

  // the sheet is the page's top-right box, shown by a class on <body>
  useEffect(() => {
    document.body.classList.toggle('mb-sheet-open', sheet);
    return () => document.body.classList.remove('mb-sheet-open');
  }, [sheet]);
  // the bar's room at the bottom of the page
  useEffect(() => {
    if (hidden) return undefined;
    document.body.classList.add('mb-has-bar');
    return () => document.body.classList.remove('mb-has-bar');
  }, [hidden]);
  // a press inside the sheet on a real action closes it; Esc too
  useEffect(() => {
    if (!sheet) return undefined;
    const key = e => { if (e.key === 'Escape') setSheet(false); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [sheet]);

  if (hidden) return null;
  return (
    <>
      {sheet && <div className="mb-backdrop" onClick={() => setSheet(false)} aria-hidden="true" />}
      <nav className="mb-bar" aria-label="Əsas əməliyyatlar">
        {items.filter(Boolean).map(it => (
          <button key={it.key} type="button" disabled={it.disabled}
            className={`mb-item ${it.on || (it.kind === 'sheet' && sheet) ? 'on' : ''}`}
            aria-pressed={it.kind === 'sheet' ? sheet : undefined}
            onClick={() => {
              if (it.kind === 'sheet') { setSheet(v => !v); return; }
              setSheet(false);
              it.onClick?.();
            }}>
            <span className="mb-ico" aria-hidden="true">{it.icon}</span>
            <span className="mb-lbl">{it.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}

/** opens the list page's search field on a phone (it lives in the top bar's right part) */
export function openPhoneSearch(inputRef) {
  document.body.classList.add('mb-search-open');
  setTimeout(() => inputRef?.current?.focus(), 30);
}
