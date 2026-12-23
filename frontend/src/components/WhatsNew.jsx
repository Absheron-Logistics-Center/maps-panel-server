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
import darkmodeImg from '../assets/whatsnew/darkmode.jpg';
import titleboxImg from '../assets/whatsnew/titlebox.jpg';
import presentbarImg from '../assets/whatsnew/presentbar.jpg';
import voiceImg from '../assets/whatsnew/voice.jpg';
import reportswitchImg from '../assets/whatsnew/reportswitch.jpg';
import lanepeekImg from '../assets/whatsnew/lanepeek.jpg';

const TOUR_ID = 'v2.0';
const KEY = u => `mp-whatsnew:${u || 'anon'}`;

// who: 'all' | 'admin' (admins and the developer) | a function(role) => bool
// Only admins and the developer get the tour: İstifadəçi (viewer) and text-editor
// accounts never see it (the pictures show the admin screen they do not have).
const PAGES = [
  {
    id: 'darkmode',
    img: darkmodeImg,
    who: 'admin',
    title: 'Qaranlıq görünüş: Açıq, Avto və ya Qaranlıq',
    text: 'Yuxarı sağdakı üç düymə ilə görünüşü seçin: Açıq, Avto (kompüterinizin rejiminə uyğun) və ya Qaranlıq. Qaranlıqda diaqramın fonunu da seçə bilərsiniz: miqyas zolağının yanındakı "Fon" düyməsi ilə ağ və ya qara. Bu yalnız ekrana təsir edir: çap, PDF və ixrac həmişə ağ qalır.'
  },
  {
    id: 'titlebox',
    img: titleboxImg,
    who: 'admin',
    title: 'Diaqramın başlığı: qovluq və diaqram',
    text: 'Diaqramın başlığı iki hissədir. Soldakı qovluq adına basın: bütün qovluqlar açılır, birini seçib içindəki diaqrama keçin. Sağdakı diaqram adına basın: həmin qovluğun diaqramları açılır, axtarışla tez tapın.'
  },
  {
    id: 'lanepeek',
    img: lanepeekImg,
    who: 'admin',
    title: 'Panelin tam adı',
    text: 'Diaqrama baxanda (və Təqdimatda) siçanı soldakı panel adının üstündə 1 saniyə saxlayın: diaqram bulanıqlaşır və panelin tam adı böyük yazı ilə yanında görünür. Siçanı çəkəndə hər şey əvvəlki kimi olur. Redaktə rejimində bu işləmir.'
  },
  {
    id: 'reportswitch',
    img: reportswitchImg,
    who: 'admin',
    title: 'Hesabatlar arasında keçid',
    text: 'Hesabat səhifəsində yuxarıdakı başlığa basın: bütün bölmələrin hesabatları açılır (İş axışları, Normativ sənədlər, Şablonlar, Vəzifə təlimatları). Birini seçin, dərhal həmin hesabata keçin.'
  },
  {
    id: 'presentbar',
    img: presentbarImg,
    who: 'admin',
    title: 'Təqdimat: tam ekran, zolaq istədiyiniz kənarda',
    text: 'Təqdimatda yuxarı panel gizlənir, diaqram bütün ekranı tutur; Bitir basanda geri gəlir. Zolaq yenidir: altdakı xətt neçənci addımda olduğunuzu göstərir (bir hissəyə basın, o addıma keçin), Məlumat addımın kartını açıb-bağlayır, − və + ilə hər addımın neçə saniyə göstəriləcəyini seçin. Zolağı ⠿ tutacağından tutub aşağı, yuxarı və ya sağa aparın; sağda sütun olur.'
  },
  {
    id: 'voice',
    img: voiceImg,
    who: 'admin',
    title: '"Hey Gemini": səslə idarə',
    text: 'Panel açıq olanda "Hey Gemini" deyin: sağ yuxarıda halqa görünür və Gemini sizi dinləyir. Azərbaycanca danışın, məsələn "Anbar qovluğunu aç". Gemini səslə cavab verir; təsdiq lazım olanda "bəli" və ya "xeyr" deyin. Halqaya basmaq Gemini-ni dayandırır. Chrome brauzerində, https ünvanında və mikrofon icazəsi ilə işləyir.'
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
