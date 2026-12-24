// MentionBox.jsx: the comment text box. Typing "@" opens the list of people (login names);
// "@k" narrows it to names starting with k. ↑ ↓ to move, Enter / Tab to pick, Esc to close the list.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { colorFor, textOn, initial } from './look.js';

const TOKEN = /(^|\s)@([\w.-]*)$/;
// (an İstifadəçi / viewer is in the list too: an @ comment is the only kind they ever see)

/** the @logins in a text that belong to real people (each once) */
export function mentionsOf(text, people) {
  const out = [];
  for (const m of String(text || '').matchAll(/@([\w.-]{2,32})/g)) {
    const t = m[1].toLowerCase().replace(/[._-]+$/, '');
    const p = people.find(x => x.username.toLowerCase() === t);
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

export default function MentionBox({ value, onChange, onSubmit, onEscape, people, placeholder, rows = 2, autoFocus, className, api, header = 'Kimə yazırsınız' }) {
  const ref = useRef(null);
  const [q, setQ] = useState(null);      // the "@..." being typed, or null
  const [hi, setHi] = useState(0);
  const caret = useRef(null);   // where the cursor goes after a name is picked
  // put the cursor after the picked name in the same frame the text changes, before the next key
  useLayoutEffect(() => {
    if (caret.current == null || !ref.current) return;
    const at = caret.current;
    caret.current = null;
    ref.current.focus();
    ref.current.setSelectionRange(at, at);
  }, [value]);

  const list = q == null ? [] : people.filter(p => {
    const s = q.toLowerCase();
    return !s || p.username.toLowerCase().startsWith(s) || String(p.name || '').toLowerCase().split(/\s+/).some(w => w.startsWith(s));
  }).slice(0, 8);
  useEffect(() => { setHi(0); }, [q]);

  const look = (el) => {
    const m = TOKEN.exec(el.value.slice(0, el.selectionStart));
    setQ(m ? m[2] : null);
  };
  const pick = (p) => {
    const el = ref.current;
    const at = el.selectionStart;
    const before = el.value.slice(0, at).replace(TOKEN, (all, sp) => `${sp}@${p.username} `);
    const next = before + el.value.slice(at);
    caret.current = before.length;
    onChange(next);
    setQ(null);
  };

  // 2.2.12: the compose card's @ button and "who sees it" menu
  if (api) api.current = {
    insertAt() {
      const el = ref.current;
      if (!el) return;
      const at = el.selectionStart ?? el.value.length;
      const head = el.value.slice(0, at);
      const ins = (head && !/\s$/.test(head) ? ' ' : '') + '@';
      caret.current = at + ins.length;
      onChange(head + ins + el.value.slice(at));
      setQ('');
    },
    stripMentions() {
      const known = u => people.some(p => p.username.toLowerCase() === u.toLowerCase().replace(/[._-]+$/, ''));
      const next = String(value).replace(/@([\w.-]{2,32})\s?/g, (m, u) => (known(u) ? '' : m)).replace(/ {2,}/g, ' ');
      caret.current = next.length;
      onChange(next);
      setQ(null);
    },
  };

  return (
    <div className={`cm-mbox ${className || ''}`}>
      <textarea
        ref={ref}
        autoFocus={autoFocus} rows={rows} maxLength={2000} placeholder={placeholder}
        value={value}
        onChange={e => { onChange(e.target.value); look(e.target); }}
        onClick={e => look(e.target)}
        onBlur={() => setTimeout(() => { if (document.activeElement !== ref.current) setQ(null); }, 150)}
        onKeyDown={e => {
          e.stopPropagation();
          if (list.length) {
            if (e.key === 'ArrowDown') { e.preventDefault(); setHi(i => (i + 1) % list.length); return; }
            if (e.key === 'ArrowUp') { e.preventDefault(); setHi(i => (i - 1 + list.length) % list.length); return; }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(list[hi]); return; }
            if (e.key === 'Escape') { e.preventDefault(); setQ(null); return; }
          }
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSubmit(); }
          if (e.key === 'Escape') onEscape();
        }}
        onKeyUp={e => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) look(e.target); }}
      />
      {q != null && people.length > 0 && (
        <div className="cm-mlist" role="listbox" aria-label="Kimə">
          {header && <div className="cm-mhead">{header}</div>}
          {list.length ? list.map((p, i) => (
            <button
              key={p.username} type="button" role="option" aria-selected={i === hi}
              className={i === hi ? 'on' : ''}
              onMouseDown={e => { e.preventDefault(); pick(p); }}
              onMouseEnter={() => setHi(i)}
            >
              {(() => { const c = colorFor(p.name || p.username); return <span className="cm-av" style={{ background: c, color: textOn(c) }}>{initial(p.name || p.username)}</span>; })()}
              <b>{p.name || p.username}</b><span>@{p.username}</span>{p.role === 'viewer' && <em>İstifadəçi</em>}
            </button>
          )) : <div className="cm-mnone">Belə ad yoxdur</div>}
        </div>
      )}
    </div>
  );
}
