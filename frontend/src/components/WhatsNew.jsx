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

import imgPresence from '../assets/whatsnew/presence.jpg';
import imgLive from '../assets/whatsnew/livewatch.jpg';
import imgHesabat from '../assets/whatsnew/hesabat.jpg';
import imgAutosave from '../assets/whatsnew/autosave.jpg';
import imgArrows from '../assets/whatsnew/arrows.jpg';
import imgRight from '../assets/whatsnew/rightclick.jpg';
import imgLanes from '../assets/whatsnew/lanes.jpg';
import imgAi from '../assets/whatsnew/ai.jpg';

const TOUR_ID = 'v1.5';
const KEY = u => `mp-whatsnew:${u || 'anon'}`;

// who: 'all' | 'admin' (admins and the developer) | a function(role) => bool
// Only admins and the developer get the tour: İstifadəçi (viewer) and text-editor
// accounts never see it (the pictures show the admin screen they do not have).
const PAGES = [
  {
    id: 'presence', who: 'admin', img: imgPresence,
    title: 'Kim haradadır, canlı görün',
    text: 'Başqalarının siçanı sizin ekranınızda da görünür. Kimsə diaqram açanda siyahıda həmin diaqram (bağlı qovluqdadırsa, qovluq) onun rəngində işıqlanır və "diaqramı açıb" yazılır. Açdıqları menyu və pəncərələr də sizdə görünür.'
  },
  {
    id: 'live', who: 'admin', img: imgLive,
    title: 'Canlı baxış',
    text: 'Kiminsə adına (siçanın altında və ya "diaqramı açıb" yazısına) basın: onun ekranı canlı açılır, nə etdiyini addım-addım görürsünüz. Yalnız baxmaq olur, heç nə klikləmək olmur. Həmin adamın küncündə "Ekranınız canlı göstərilir" yazısı çıxır.'
  },
  {
    id: 'hesabat', who: 'admin', img: imgHesabat,
    title: 'Yalnız bir qovluğun hesabatı',
    text: 'Qovluğun ⋯ menyusundan yalnız həmin qovluğun hesabatını Excel və ya Word olaraq yükləyin. Bir neçə qovluq və diaqram seçəndə aşağıdakı paneldə "Hesabat (Excel)" düyməsi hamısını bir faylda verir.'
  },
  {
    id: 'autosave', who: 'admin', img: imgAutosave,
    title: 'Hər şey özü yadda saxlanılır',
    text: '"Yadda saxla" düyməsi artıq yoxdur: dəyişiklik bir an sonra özü saxlanılır. Diaqramı açıq saxlayan digər adamların ekranı da dərhal yenilənir və kimin saxladığı yazılır.'
  },
  {
    id: 'arrows', who: 'admin', img: imgArrows,
    title: 'Oxları istədiyiniz kimi çəkin',
    text: 'Redaktədə oxa basın: hər düz xəttinin ortasında tutacaq çıxır, onu çəkib xətti yerindən tərpədin (məsələn aşağı çəkib yer açın). Başqa hissə ilə düz xəttə gələndə yerinə oturur. Bu forma qutunu tərpədəndə də qalır. Qutunun kənarındakı nöqtədən tutsanız mövcud oxun ucu köçür, Shift ilə yeni ox çəkilir.'
  },
  {
    id: 'rightclick', who: 'admin', img: imgRight,
    title: 'Sağ klik: yeni qutu',
    text: 'Redaktədə diaqramın boş yerinə sağ klikləyin: sərhədi (Tam, Xətt, Kəsik) və formanı seçin, qutu düz klik etdiyiniz yerə əlavə olunur.'
  },
  {
    id: 'lanes', who: 'admin', img: imgLanes,
    title: 'Panelləri birbaşa dəyişin',
    text: 'Redaktədə panelin adına iki dəfə basın: adını dəyişmək üçün pəncərə açılır. Panel adının alt kənarından tutub çəkin: panelin hündürlüyü dəyişir (içindəki qutulardan kiçik olmur).'
  },
  {
    id: 'ai', who: 'admin', img: imgAi,
    title: 'ALM-AI ayrı pəncərədə',
    text: 'ALM-AI panelinin başlığındakı pəncərə düyməsi onu ayrı pəncərə edir: başlığından tutub aparın, kənarlarından ölçüsünü dəyişin. Ekranın soluna və ya yuxarısına çəksəniz tam ekran olur, sağına çəksəniz yenidən yana bərkiyir.'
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
