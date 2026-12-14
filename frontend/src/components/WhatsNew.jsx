// WhatsNew.jsx: after an update, a large window walks each person through the
// NEW FEATURES once (bug fixes are not shown here). One page per feature, each
// with a picture of the real screen, all the same size. Each login sees it once
// per tour (remembered in this browser); "Keç" closes it for good.
// Shown to admins and the developer only (the owner's wish), never to İstifadəçi accounts.
//
// To show a new tour later: add pages, and change TOUR_ID.
import { useEffect, useMemo, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import messagesImg from '../assets/whatsnew/messages.jpg';
import commentsImg from '../assets/whatsnew/comments.jpg';
import addMenuImg from '../assets/whatsnew/addmenu.jpg';
import dragMoveImg from '../assets/whatsnew/dragmove.jpg';
import mentionsImg from '../assets/whatsnew/mentions.jpg';

const TOUR_ID = 'v1.8.5';
const KEY = u => `mp-whatsnew:${u || 'anon'}`;

// who: 'all' | 'admin' (admins and the developer) | a function(role) => bool
// Only admins and the developer get the tour: İstifadəçi (viewer) and text-editor
// accounts never see it (the pictures show the admin screen they do not have).
const PAGES = [
  {
    id: 'messages',
    img: messagesImg,
    who: 'admin',
    title: 'Kursorla mesaj yazın',
    text: 'Başqasının kursorundakı adın üstünə gəlin və "Mesaj yaz" seçin. Mesaj onun ekranında sizin kursorunuzun yanında görünür və o bağlayana qədər qalır. "Cavab yaz" ilə dərhal cavab vermək olur.'
  },
  {
    id: 'comments',
    img: commentsImg,
    who: 'admin',
    title: 'Ekranda şərh qoyun',
    text: 'İstənilən yerə sağ düymə ilə basın və "Şərh yaz" seçin: diaqramda, siyahıda, hesabatda. Şərh həmin yerə bərkiyir, səhifə sürüşəndə onunla gedir. Cavab yazın, həll olunanda ✓ ilə bağlayın. İstifadəçi hesabları yalnız adlarını @ ilə yazdığınız şərhi görür.'
  },
  {
    id: 'mentions',
    img: mentionsImg,
    who: 'admin',
    title: 'Şərhi bir nəfərə yazın: @ad',
    text: 'Şərhdə @ yazın, siyahıdan adamı seçin (məsələn @kenan). Belə şərhi yalnız siz və adı yazılan görür; qutunun altında kimin görəcəyi yazılır. Şərhin işarəsini sürükləyib başqa yerə qoya bilərsiniz.'
  },
  {
    id: 'addmenu',
    img: addMenuImg,
    who: 'admin',
    title: 'Bir "Əlavə et" düyməsi',
    text: 'Qovluğun sətrində iki ayrı düymə yerinə indi bir (+) düyməsi var. Basın və seçin: bu qovluğa yeni diaqram, ya da içində alt qovluq. Yükləmə düyməsi də sənəd işarəsi ilə göstərilir.'
  },
  {
    id: 'dragmove',
    img: dragMoveImg,
    who: 'admin',
    title: 'Diaqramı başqa qovluğa sürükləyin',
    text: 'Sətri tutacağından tutub sürükləyin: sətir əlinizdə gedir, yerində boş yer qalır. Başqa qovluğa buraxsanız, diaqram ora köçür və həmin qovluğun nömrəsini alır. "Redaktə et" pəncərəsində qovluğu dəyişəndə də eyni olur.'
  }
];

function pagesFor(role) {
  return PAGES.filter(p => (p.who === 'all' ? true
    : p.who === 'admin' ? role === 'admin'
      : typeof p.who === 'function' ? p.who(role) : false));
}

export function shouldShowWhatsNew(user) {
  // only admins and the developer: İstifadəçi and text-editor accounts never get the tour
  if (!user || user.role !== 'admin') return false;
  try { return localStorage.getItem(KEY(user.username)) !== TOUR_ID && pagesFor(user.role).length > 0; }
  catch { return false; }
}

export default function WhatsNew({ user, onClose }) {
  const pages = useMemo(() => pagesFor(user?.role), [user?.role]);
  const [i, setI] = useState(0);
  const last = i === pages.length - 1;

  const close = useCallback(() => {
    try { localStorage.setItem(KEY(user?.username), TOUR_ID); } catch { /* ignore */ }
    onClose();
  }, [user?.username, onClose]);

  useEffect(() => {
    const k = e => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') setI(n => Math.min(pages.length - 1, n + 1));
      else if (e.key === 'ArrowLeft') setI(n => Math.max(0, n - 1));
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [close, pages.length]);

  // the next picture loads before it is needed
  useEffect(() => {
    const next = pages[i + 1];
    if (next) { const im = new Image(); im.src = next.img; }
  }, [i, pages]);

  if (!pages.length) return null;
  const p = pages[i];

  return createPortal(
    <div className="wn-backdrop" role="dialog" aria-modal="true" aria-label="Yeniliklər">
      <div className="wn-card">
        <button type="button" className="wn-x" onClick={close} aria-label="Bağla"><X size={18} /></button>
        <div className="wn-media">
          <img key={p.id} src={p.img} alt="" width="1200" height="720" draggable={false} />
        </div>
        <div className="wn-body">
          <div className="wn-kicker"><Sparkles size={14} /> Yeni: {i + 1} / {pages.length}</div>
          <h2 className="wn-title">{p.title}</h2>
          <p className="wn-text">{p.text}</p>
        </div>
        <div className="wn-foot">
          <div className="wn-dots" role="tablist">
            {pages.map((x, n) => (
              <button key={x.id} type="button" className={n === i ? 'on' : ''} aria-label={x.title}
                aria-selected={n === i} role="tab" onClick={() => setI(n)} />
            ))}
          </div>
          <div className="wn-btns">
            {i === 0
              ? <button type="button" className="wn-btn ghost" onClick={close}>Keç</button>
              : <button type="button" className="wn-btn ghost" onClick={() => setI(n => n - 1)}><ChevronLeft size={16} /> Geri</button>}
            {last
              ? <button type="button" className="wn-btn primary" onClick={close}>Başla</button>
              : <button type="button" className="wn-btn primary" onClick={() => setI(n => n + 1)} autoFocus>Növbəti <ChevronRight size={16} /></button>}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
