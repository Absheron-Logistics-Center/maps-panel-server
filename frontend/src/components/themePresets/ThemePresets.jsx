// ThemePresets.jsx (2.2.14): "Hazır mövzular" at the top of the Rəng Seçimi panel (design A).
// A 3-column grid of small diagram pictures (a lane, two shapes and an arrow in the theme's colours).
// One click sets the shapes', arrows' and lanes' colours together; the colour rows below still
// change each one by hand afterwards.
import { THEME_PRESETS, activePreset } from './presets.js';
import './themePresets.css';

const STD = '#3a7894';

function Preview({ node = STD, edge = STD, lane = STD }) {
  return (
    <svg viewBox="0 0 120 64" aria-hidden="true">
      <rect className="tp-bg" x="0" y="0" width="120" height="64" />
      <rect x="0" y="0" width="14" height="64" fill={lane} />
      <rect x="14" y="31.5" width="106" height="1" fill={lane} opacity=".25" />
      <rect x="24" y="8" width="34" height="17" rx="4" fill={node} />
      <path d="M58 16.5 H74 V44 H82" fill="none" stroke={edge} strokeWidth="1.8" />
      <path d="M82 40.5 L88 44 L82 47.5Z" fill={edge} />
      <rect x="88" y="36" width="26" height="16" rx="4" fill={node} opacity=".9" />
      <rect x="24" y="38" width="22" height="13" rx="6.5" fill="none" stroke={node} strokeWidth="1.6" />
    </svg>
  );
}

export default function ThemePresets({ theme, onApply, label = 'Hazır mövzular' }) {
  const on = activePreset(theme);
  return (
    <div className="sp-sec">
      <p className="sp-lbl">{label}</p>
      <div className="tp-grid">
        {THEME_PRESETS.map(p => (
          <button key={p.id} type="button" className={`tp-tile ${on === p.id ? 'on' : ''}`} aria-pressed={on === p.id}
            title={p.node ? `${p.name}: proseslər ${p.node}, oxlar ${p.edge}, sütunlar ${p.lane}` : 'Standart rənglər'}
            onClick={() => onApply(p)}>
            <Preview node={p.node} edge={p.edge} lane={p.lane} />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
