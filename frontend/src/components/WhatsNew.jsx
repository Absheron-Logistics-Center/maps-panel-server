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
import inkImg from '../assets/whatsnew/v23-ink.jpg';
import rulersImg from '../assets/whatsnew/v23-rulers.jpg';
import themesImg from '../assets/whatsnew/v23-themes.jpg';
import autoArrowsImg from '../assets/whatsnew/v23-autoarrows.jpg';
import alignImg from '../assets/whatsnew/v23-align.jpg';
import searchImg from '../assets/whatsnew/v23-search.jpg';
import commentsImg from '../assets/whatsnew/v23-comments.jpg';
import shapesImg from '../assets/whatsnew/v23-shapes.jpg';

const TOUR_ID = 'v2.3';
const KEY = u => `mp-whatsnew:${u || 'anon'}`;

// who: 'all' | 'admin' (admins and the developer) | a function(role) => bool
// Only admins and the developer get the tour: İstifadəçi (viewer) and text-editor
// accounts never see it (the pictures show the admin screen they do not have).
const PAGES = [
  {
    id: 'ink',
    img: inkImg,
    who: 'admin',
    title: 'Çək: diaqramın üstündə sərbəst çəkin',
    text: 'Redaktə rejimində "Çək" tabını açın: Qələm və Marker ilə diaqramın üstündə istədiyiniz kimi çəkin, dairəyə alın, ox çəkin, mətnin altından xətt keçin. Pozan ilə silin, Seç ilə çəkdiyinizi tutub aparın və ya Delete ilə silin. Rəngi və qalınlığı paneldən seçin. Çəkilənlər formaları dəyişmir; Baxışda və çapda / PDF-də göstərib-göstərməməyi özünüz seçirsiniz.'
  },
  {
    id: 'rulers',
    img: rulersImg,
    who: 'admin',
    title: 'Xətkeş, bələdçi xətlər və tor',
    text: 'Yuxarıdakı zəngin yanındakı xətkeş düyməsini basın. Xətkeş: yuxarıda və solda ölçü xətləri, seçilmiş forma xətkeşdə işarələnir. Xətkeşdən dartıb bələdçi xətt çıxarın; geri xətkeşə sürükləsəniz silinir. Maqnit açıqdırsa, formanı xəttə yaxınlaşdıranda ona yapışır. Tor bütün kətana yardımçı damalar çəkir.'
  },
  {
    id: 'themes',
    img: themesImg,
    who: 'admin',
    title: 'Rəng Seçimi: hazır mövzular',
    text: '"Rəng Seçimi" tabında 18 hazır mövzu var: Mavi, Firuzəyi, Lacivərd, Yaşıl və başqaları. Birinə basın: formaların, oxların və panellərin rəngi birdən dəyişir. Standart diaqramı əvvəlki rənglərinə qaytarır. İstəsəniz sonra rəngləri yenə tək-tək dəyişə bilərsiniz.'
  },
  {
    id: 'autoarrows',
    img: autoArrowsImg,
    who: 'admin',
    title: 'Oxlar: avtomatik oxlar',
    text: '"Oxlar" tabının yuxarısında Avtomatik oxlar var. Avtomatik: rəqəm və hərf nömrələrinə görə; Nömrə: 1 → 2 → 3, 3 → 3.1; Hərf: A → B → B.1. Neçə ox əlavə olunacağı görünür, "Oxları yarat" basın. Mövcud oxlar saxlanır; istəsəniz yalnız seçilmiş formalar üçün qurun. Geri al ilə bir addımda qaytarılır.'
  },
  {
    id: 'align',
    img: alignImg,
    who: 'admin',
    title: 'Hizala: formaları düzləşdirin',
    text: 'Bir neçə forma seçin (Shift ilə və ya siçanla çərçivə çəkib) və "Hizala" tabını açın. Sola, Ortaya, Sağa, Yuxarı, Aşağı düzləşdirin; Yana bərabər və Aşağı bərabər aralıqları eyniləşdirir; Eyni ölçü hamısını bir ölçüyə gətirir.'
  },
  {
    id: 'search',
    img: searchImg,
    who: 'admin',
    title: 'Diaqramda axtarış',
    text: 'Miqyas zolağının yanındakı axtarışa addımın nömrəsini (məsələn 2.1) və ya mətnindən bir söz yazın, tapılanlar siyahıda görünür. Birinə basın (və ya ↑ ↓ ilə seçib Enter): diaqram həmin addıma sürüşür və o, işıqlanır. Ctrl+F da axtarışı açır. Yan panel açıq olanda axtarış kiçik düyməyə çevrilir.'
  },
  {
    id: 'comments',
    img: commentsImg,
    who: 'admin',
    title: 'Şərh: diaqramın istənilən yerinə',
    text: '"Şərh" tabını basın: siçan sizin rənginizdə şərh işarəsinə çevrilir. Diaqramda harada kliksəniz orada şərh qutusu açılır. @ ilə birinə müraciət edin, "Kim görəcək" ilə şərhi Adminlərə və ya bir nəfərə göstərin, Göndər basın.'
  },
  {
    id: 'shapes',
    img: shapesImg,
    who: 'admin',
    title: 'Yeni formalar',
    text: '"Proseslər" panelində Visio iş axını formaları əlavə olundu: Kart, Kağız lent, Birbaşa məlumat, Çoxlu proses, mesaj formaları və başqaları. Formanı diaqrama sürükləyin və ya klikləyin. Bir neçə forma seçəndə Tam / Xətt / Kəsik hamısına birdən tətbiq olunur.'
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
