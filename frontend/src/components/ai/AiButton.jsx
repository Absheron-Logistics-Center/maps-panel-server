// AiButton.jsx
// Admin-only trigger. It renders nothing at all for viewers/editors, so the
// button simply doesn't exist for them — and the backend rejects /api/ai/*
// for non-admins too, so hiding it isn't the only line of defence.

import { Sparkles } from 'lucide-react';

// Gemini's mark: an astroid (a four-point star whose sides curve inward), drawn as a line
const ASTROID = 'M21.50 12.00 L21.44 12.00 L21.26 11.98 L20.96 11.93 L20.56 11.84 L20.07 11.68 L19.49 11.47 L18.85 11.18 L18.17 10.81 L17.46 10.37 L16.74 9.86 L16.04 9.28 L15.36 8.64 L14.72 7.96 L14.14 7.26 L13.63 6.54 L13.19 5.83 L12.82 5.15 L12.53 4.51 L12.32 3.93 L12.16 3.44 L12.07 3.04 L12.02 2.74 L12.00 2.56 L12.00 2.50 L12.00 2.56 L11.98 2.74 L11.93 3.04 L11.84 3.44 L11.68 3.93 L11.47 4.51 L11.18 5.15 L10.81 5.83 L10.37 6.54 L9.86 7.26 L9.28 7.96 L8.64 8.64 L7.96 9.28 L7.26 9.86 L6.54 10.37 L5.83 10.81 L5.15 11.18 L4.51 11.47 L3.93 11.68 L3.44 11.84 L3.04 11.93 L2.74 11.98 L2.56 12.00 L2.50 12.00 L2.56 12.00 L2.74 12.02 L3.04 12.07 L3.44 12.16 L3.93 12.32 L4.51 12.53 L5.15 12.82 L5.83 13.19 L6.54 13.63 L7.26 14.14 L7.96 14.72 L8.64 15.36 L9.28 16.04 L9.86 16.74 L10.37 17.46 L10.81 18.17 L11.18 18.85 L11.47 19.49 L11.68 20.07 L11.84 20.56 L11.93 20.96 L11.98 21.26 L12.00 21.44 L12.00 21.50 L12.00 21.44 L12.02 21.26 L12.07 20.96 L12.16 20.56 L12.32 20.07 L12.53 19.49 L12.82 18.85 L13.19 18.17 L13.63 17.46 L14.14 16.74 L14.72 16.04 L15.36 15.36 L16.04 14.72 L16.74 14.14 L17.46 13.63 L18.17 13.19 L18.85 12.82 L19.49 12.53 L20.07 12.32 L20.56 12.16 L20.96 12.07 L21.26 12.02 L21.44 12.00 L21.50 12.00Z';
export function GeminiMark({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"
      strokeLinejoin="round" aria-hidden="true"><path d={ASTROID} /></svg>
  );
}
import { useAi } from './AiHost.jsx';

export default function AiButton({ active, onClick, withLabel = false }) {
  const { busy, features } = useAi();
  if (localStorage.getItem('role') !== 'admin') return null;
  if (features && features.gemini === false) return null;     // switched off by the developer (1.9.20)
  return (
    <button
      className={`icon-btn ai-trigger ${withLabel ? 'with-label' : ''} ${active ? 'active' : ''} ${busy && !active ? 'working' : ''}`}
      title={busy && !active ? 'Gemini cavab yazır…' : 'Gemini'}
      onClick={onClick}
    >
      {withLabel ? <GeminiMark size={16} /> : <Sparkles size={17} />}
      {withLabel && <span>Gemini</span>}
      {busy && !active && <i className="ai-trigger-busy" aria-hidden="true" />}
    </button>
  );
}
