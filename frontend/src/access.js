// access.js: which sections this login may open.
// An "İstifadəçi" (viewer) account only sees what the developer ticked for it
// (each section's page and its hesabat are separate). Everyone else: everything.
// The server checks the same list on every request; this only keeps the screen tidy.
export const SECTION_KINDS = ['diagrams', 'pdfs', 'templates', 'jobs'];

export function myAccess() {
  try {
    if (localStorage.getItem('role') !== 'viewer') return null;
    const raw = localStorage.getItem('access');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
export function can(key) {
  const a = myAccess();
  return !a || a.includes(key);
}
export const canList = (kind) => can(kind);
export const canHesabat = (kind) => can(`${kind}-hesabat`);
export const canSection = (kind) => canList(kind) || canHesabat(kind);

/** Is this screen allowed? (view names as in App.jsx) */
export function canView(view, sheetsKind) {
  if (view === 'diagrams' || view === 'diagram') return canList('diagrams');
  if (view === 'sheets') return canHesabat(sheetsKind || 'diagrams');
  if (SECTION_KINDS.includes(view)) return canList(view);
  return true;
}
