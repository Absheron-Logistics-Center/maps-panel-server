import { useEffect, useRef, useState } from 'react';
import { Save } from './icons.jsx';
import { useLabels } from '../labels/LabelsContext.jsx';

// Outlined Lucide "Save" icon at the start of the editor top bar. Saving is automatic, this
// is only there so nobody has to wonder: grey while a change waits to be saved, green once
// it is saved. Grey by default, green only while a change is waiting/being saved, grey again once saved. Click only opens a small popover (it saves nothing, saving is automatic). No box around the icon, no extra note.
function ago(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 5) return 'indi';
  if (s < 60) return `${s} san əvvəl`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} dəq əvvəl`;
  return `${Math.floor(m / 60)} saat əvvəl`;
}

export default function SaveStatus({ saving, dirty, error, savedAt }) {
  const { t } = useLabels();
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => { if (savedAt) setNow(Date.now()); }, [savedAt]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (error) return null;               // the red "Saxlanmadı" chip covers failures
  const waiting = saving || dirty;
  // Grey by default, green only while a change is waiting to be saved or being saved; grey again as soon as it is saved.
  const active = waiting;

  return (
    <div className="save-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`save-btn ${active ? 'saved' : 'waiting'}${open ? ' open' : ''}`}
        onClick={() => setOpen(o => !o)}
        aria-label={t('topbar.savedLabel', 'Saxlanıldı')}
      >
        <Save size={17} strokeWidth={2} />
      </button>
      {open && (
        <div className="save-pop" role="status">
          <div className={`save-pop-title ${active ? 'saved' : 'waiting'}`}>
            <Save size={15} strokeWidth={2} />
            <span>{waiting ? t('topbar.saving', 'Saxlanılır...') : t('topbar.savedLabel', 'Saxlanıldı')}</span>
          </div>
          <div className="save-pop-sub">
            {waiting
              ? t('topbar.savingSub', 'Dəyişiklik bir an sonra saxlanılır')
              : savedAt
                ? `${t('topbar.savedAgo', 'Son saxlanma')}: ${ago(now - savedAt)}`
                : t('topbar.allSaved', 'Bütün dəyişikliklər saxlanılıb')}
          </div>
        </div>
      )}
    </div>
  );
}
