// AlignSection.jsx (2.2.10, design "Hizala paneli: A"): the Hizala tab's side panel. Tiles like the
// shape tiles in Proseslər (Lucide icon + name, 3 columns): line up the selected boxes by an edge or
// the middle, space them evenly, make them the same size. The rules are in align.js.
import { AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal, AlignCenterHorizontal,
  AlignEndHorizontal, AlignHorizontalDistributeCenter, AlignVerticalDistributeCenter, Scaling, MousePointer2 } from 'lucide-react';
import { needs } from './align.js';
import './alignTab.css';

const GROUPS = [
  { label: 'Üfüqi', items: [
    { op: 'left', Icon: AlignStartVertical, text: 'Sola', tip: 'Hamısı ən soldakı forma ilə bir xəttə' },
    { op: 'centerX', Icon: AlignCenterVertical, text: 'Ortaya', tip: 'Hamısının ortası seçilənlərin ortasına (şaquli xətt)' },
    { op: 'right', Icon: AlignEndVertical, text: 'Sağa', tip: 'Hamısı ən sağdakı forma ilə bir xəttə' }
  ] },
  { label: 'Şaquli', items: [
    { op: 'top', Icon: AlignStartHorizontal, text: 'Yuxarı', tip: 'Hamısı ən yuxarıdakı forma ilə bir xəttə' },
    { op: 'centerY', Icon: AlignCenterHorizontal, text: 'Ortaya', tip: 'Hamısının ortası seçilənlərin ortasına (üfüqi xətt)' },
    { op: 'bottom', Icon: AlignEndHorizontal, text: 'Aşağı', tip: 'Hamısı ən aşağıdakı forma ilə bir xəttə' }
  ] },
  { label: 'Aralıq və ölçü', items: [
    { op: 'distX', Icon: AlignHorizontalDistributeCenter, text: 'Yana bərabər', tip: 'Kənardakılar qalır, aradakılar bərabər aralıqla (3+ forma)' },
    { op: 'distY', Icon: AlignVerticalDistributeCenter, text: 'Aşağı bərabər', tip: 'Ən yuxarı və ən aşağı qalır, aradakılar bərabər aralıqla (3+ forma)' },
    { op: 'size', Icon: Scaling, text: 'Eyni ölçü', tip: 'Hamısı ən böyük enə və hündürlüyə, hər biri öz ortasında' }
  ] }
];

export default function AlignSection({ count = 0, onAlign }) {
  return (
    <>
      {/* laid out like the other side panels: a full-width strip, then padded sections */}
      <div className={`sp-banner al-sel ${count >= 2 ? '' : 'none'}`}>
        <MousePointer2 size={14} />
        {count >= 2 ? `${count} forma seçilib`
          : count === 1 ? '1 forma seçilib: Shift ilə daha birini seçin'
          : 'Formaları seçin (Shift + klik və ya siçanla çərçivə çəkin)'}
      </div>
      {GROUPS.map((g, gi) => (
        <div key={g.label} className={`sp-sec ${gi === GROUPS.length - 1 ? 'last' : ''}`}>
          <p className="sp-lbl">{g.label}</p>
          <div className="al-tiles">
            {g.items.map(({ op, Icon, text, tip }) => {
              const off = count < needs(op);
              return (
                <button key={op} type="button" className={`al-tile ${off ? 'off' : ''}`} aria-disabled={off}
                  title={off ? `${tip}. Ən azı ${needs(op)} forma seçin` : tip}
                  onClick={() => { if (!off) onAlign?.(op); }}>
                  <Icon size={22} strokeWidth={1.9} />
                  <span>{text}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}
