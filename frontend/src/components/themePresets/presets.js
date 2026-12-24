// presets.js (2.2.14): the ready-made colour themes of the Rəng Seçimi panel.
// Each sets the three diagram colours at once: shapes (node), arrows (edge), lanes (lane).
// "Standart" has no colours: it takes the theme off (the app's own colours).
export const THEME_PRESETS = [
  { id: 'std', name: 'Standart' },
  { id: 'blue', name: 'Mavi', node: '#2563eb', edge: '#0e7490', lane: '#1f4456' },
  { id: 'dark', name: 'Tünd', node: '#1f4456', edge: '#3a7894', lane: '#1f4456' },
  { id: 'green', name: 'Yaşıl', node: '#059669', edge: '#475569', lane: '#0d9488' },
  { id: 'violet', name: 'Bənövşəyi', node: '#7c3aed', edge: '#4f46e5', lane: '#4f46e5' },
  { id: 'orange', name: 'Narıncı', node: '#ea580c', edge: '#475569', lane: '#d97706' },
  { id: 'grey', name: 'Boz', node: '#475569', edge: '#111827', lane: '#475569' },
  { id: 'contrast', name: 'Kontrast', node: '#111827', edge: '#dc2626', lane: '#111827' },
  { id: 'red', name: 'Qırmızı', node: '#dc2626', edge: '#475569', lane: '#1f4456' },
  // 2.2.26: more, after Visio's theme set (two-colour sets: the arrows in a second colour)
  { id: 'turquoise', name: 'Firuzəyi', node: '#0891b2', edge: '#db2777', lane: '#0e7490' },
  { id: 'navy', name: 'Lacivərd', node: '#1e3a8a', edge: '#3b82f6', lane: '#172554' },
  { id: 'brown', name: 'Qəhvəyi', node: '#9a3412', edge: '#57534e', lane: '#78716c' },
  { id: 'lightblue', name: 'Açıq mavi', node: '#60a5fa', edge: '#475569', lane: '#3b82f6' },
  { id: 'bluegreen', name: 'Göy-yaşıl', node: '#2563eb', edge: '#16a34a', lane: '#1d4ed8' },
  { id: 'darkgreen', name: 'Tünd yaşıl', node: '#134e4a', edge: '#b91c1c', lane: '#134e4a' },
  { id: 'indigo', name: 'İndiqo', node: '#4f46e5', edge: '#818cf8', lane: '#3730a3' },
  { id: 'greyteal', name: 'Boz-firuzəyi', node: '#64748b', edge: '#0d9488', lane: '#475569' },
  { id: 'gold', name: 'Sarı', node: '#ca8a04', edge: '#475569', lane: '#a16207' }
];

const lc = v => String(v || '').toLowerCase();
/** the preset the diagram's theme is now, or null (colours set by hand) */
export function activePreset(theme) {
  const t = theme || {};
  if (!t.node && !t.edge && !t.lane) return 'std';
  const p = THEME_PRESETS.find(x => x.node && lc(x.node) === lc(t.node) && lc(x.edge) === lc(t.edge) && lc(x.lane) === lc(t.lane));
  return p ? p.id : null;
}
