// ComposeCard.jsx (2.2.12): the new comment card, design B.
// Head: who is writing and when. Body: a wide writing area. Foot: the @ button (opens the
// list of people), the "who will see it" chip and Göndər.
// Who sees a comment is set by the @names in it, as before: no @name → admins; @names → only you and them.
// The chip's "Adminlər" takes the @names out; "Bir nəfərə" puts an @ in and opens the list.
import { useEffect, useRef, useState } from 'react';
import { X, Send, AtSign, Users, Lock, ChevronDown, Check } from 'lucide-react';
import MentionBox, { mentionsOf } from '../MentionBox.jsx';
import { textOn, initial } from '../look.js';
import './compose.css';

export default function ComposeCard({ cardRef, at, name, color, draft, people, onText, onSend, onClose }) {
  const box = useRef(null);          // MentionBox's insertAt / stripMentions
  const [menu, setMenu] = useState(false);
  const chipRef = useRef(null);
  const named = mentionsOf(draft.text, people);
  const hm = new Date().toLocaleTimeString('az', { hour: '2-digit', minute: '2-digit' });

  useEffect(() => {
    if (!menu) return undefined;
    const off = e => { if (!chipRef.current?.contains(e.target)) setMenu(false); };
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, [menu]);

  const keep = e => e.preventDefault();   // keep the cursor in the text (the @ list closes when the box loses focus)
  const toAdmins = () => { setMenu(false); box.current?.stripMentions(); };
  const toPerson = () => { setMenu(false); box.current?.insertAt(); };

  return (
    <div ref={cardRef} className="cm-card cmb" style={{ left: at.left, top: at.top }} role="dialog" aria-label="Yeni şərh" onMouseDown={e => e.stopPropagation()}>
      <div className="cmb-head">
        <span className="cm-av" style={{ background: color, color: textOn(color) }}>{initial(name)}</span>
        <b>{name}</b>
        <time>{hm}</time>
        <button type="button" className="cm-ib" onClick={onClose} title="Bağla" aria-label="Bağla"><X size={15} /></button>
      </div>
      <div className="cmb-body">
        <MentionBox
          api={box} autoFocus rows={3} className="cmb-text" header="Kimə yazırsınız"
          placeholder="Şərhinizi yazın..."
          value={draft.text} people={people}
          onChange={onText}
          onSubmit={onSend}
          onEscape={onClose}
        />
        {draft.err && <div className="cm-err">{draft.err}</div>}
      </div>
      <div className="cmb-foot">
        <button type="button" className="cmb-tool" onMouseDown={keep} onClick={() => box.current?.insertAt()} title="Bir nəfəri qeyd et (@)" aria-label="Bir nəfəri qeyd et"><AtSign size={15} /></button>
        <span className="cmb-see-wrap" ref={chipRef}>
          <button type="button" className={`cmb-see ${named.length ? 'private' : ''}`} onClick={() => setMenu(v => !v)} aria-expanded={menu}
            title={named.length ? `Yalnız siz və ${named.map(p => `@${p.username}`).join(', ')} görəcək` : 'Adminlər görəcək'}>
            {named.length ? <Lock size={13} /> : <Users size={13} />}
            <span>{named.length ? named.map(p => `@${p.username}`).join(', ') : 'Adminlər'}</span>
            <ChevronDown size={13} />
          </button>
          {menu && (
            <div className="cmb-menu" role="menu">
              <div className="cmb-menu-h">Kim görəcək</div>
              <button type="button" role="menuitem" onMouseDown={keep} onClick={toAdmins}>
                <Users size={15} /><span><b>Adminlər</b><small>Bütün adminlər görür</small></span>{!named.length && <Check size={14} className="cmb-ok" />}
              </button>
              <button type="button" role="menuitem" onMouseDown={keep} onClick={toPerson}>
                <Lock size={15} /><span><b>Bir nəfərə</b><small>Yalnız siz və @ ilə seçdikləriniz</small></span>{named.length > 0 && <Check size={14} className="cmb-ok" />}
              </button>
            </div>
          )}
        </span>
        <button type="button" className="cmb-send" disabled={draft.busy || !draft.text.trim()} onClick={onSend} title="Enter: göndər · Shift+Enter: yeni sətir"><Send size={13} />Göndər</button>
      </div>
    </div>
  );
}
