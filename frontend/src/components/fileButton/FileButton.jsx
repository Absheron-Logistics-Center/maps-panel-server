// FileButton.jsx (2.2): a document row's file as its first button, design C of 23.12.2026:
// [file icon] name [PDF] 3,1 MB  -  a click opens the file (it replaces "Bax").
// Admins rename the file with the small pencil inside it (Enter / leaving saves, Esc cancels);
// the extension never changes. hideName: Vəzifə Təlimatları (the file is named after the job).
import { useEffect, useRef, useState } from 'react';
import { FileText, Pencil, Loader2 } from 'lucide-react';
import { fileTypeOf } from '../FileTypePill.jsx';
import './fileButton.css';

const splitName = (fn) => {
  const m = /^(.*?)(\.[a-z0-9]{2,5})?$/i.exec(String(fn || ''));
  return { base: m?.[1] || '', ext: m?.[2] || '' };
};

export default function FileButton({ filename, size, editable, hideName, busy, disabled, onOpen, onRename }) {
  const { base, ext } = splitName(filename);
  const type = fileTypeOf(filename);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(base);
  const [saving, setSaving] = useState(false);
  const ref = useRef(null);
  useEffect(() => { if (!editing) setDraft(base); }, [base, editing]);
  useEffect(() => { if (editing) { ref.current?.focus(); ref.current?.select(); } }, [editing]);

  async function commit() {
    const v = draft.trim();
    setEditing(false);
    if (!v || v === base) { setDraft(base); return; }
    setSaving(true);
    try { await onRename?.(`${v}${ext}`); }
    catch (e) { alert('Ad dəyişdirilmədi: ' + (e.message || e)); setDraft(base); }
    finally { setSaving(false); }
  }

  const cls = type ? `fb-${type.cls}` : 'fb-other';
  if (editing) {
    return (
      <span className={`fbtn editing ${cls}`} onClick={e => e.stopPropagation()}>
        <FileText size={16} className="fb-ico" aria-hidden="true" />
        <input ref={ref} className="fb-input" value={draft} size={Math.max(6, Math.min(36, draft.length + 1))}
          onChange={e => setDraft(e.target.value)} onBlur={commit}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); commit(); }
            if (e.key === 'Escape') { setDraft(base); setEditing(false); }
          }} />
        <span className="fb-ext-txt">{ext}</span>
      </span>
    );
  }
  return (
    <span className={`fbtn ${cls} ${saving ? 'saving' : ''}`} onClick={e => e.stopPropagation()}>
      <button type="button" className="fb-main" onClick={() => onOpen?.()} disabled={disabled || busy} title={`Aç: ${filename}`}>
        {busy ? <Loader2 size={16} className="spin fb-ico" /> : <FileText size={16} className="fb-ico" aria-hidden="true" />}
        {!hideName && <span className="fb-name">{draft || base}</span>}
        {type && <span className="fb-type">{type.label.toUpperCase()}</span>}
        {size && <span className="fb-size">{size}</span>}
      </button>
      {editable && !hideName && (
        <button type="button" className="fb-rename" onClick={() => setEditing(true)} title="Fayl adını dəyiş" aria-label="Fayl adını dəyiş">
          <Pencil size={12} />
        </button>
      )}
    </span>
  );
}
