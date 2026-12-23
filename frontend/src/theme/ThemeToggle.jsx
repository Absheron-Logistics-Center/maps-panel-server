// ThemeToggle.jsx: the three-part Light / Auto / Dark switch in the hub's top bar (design A).
import { useEffect, useState } from 'react';
import { Sun, Monitor, Moon } from 'lucide-react';
import { getMode, setMode, subscribe } from './theme.js';
import './themeToggle.css';

const PARTS = [
  { mode: 'light', icon: Sun, title: 'İşıqlı görünüş' },
  { mode: 'auto', icon: Monitor, title: 'Avtomatik: kompüterin ayarı ilə' },
  { mode: 'dark', icon: Moon, title: 'Qaranlıq görünüş' }
];

export default function ThemeToggle() {
  const [mode, setM] = useState(getMode());
  useEffect(() => subscribe(s => setM(s.mode)), []);
  return (
    <div className="theme-toggle" role="radiogroup" aria-label="Görünüş">
      {PARTS.map(({ mode: m, icon: Icon, title }) => (
        <button key={m} type="button" role="radio" aria-checked={mode === m} aria-label={title} title={title}
          data-live={`theme-${m}`} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
          <Icon size={14} />
        </button>
      ))}
    </div>
  );
}
