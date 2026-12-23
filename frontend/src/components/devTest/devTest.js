// devTest.js (1.9.43): the developer's test folders on screen (design A of 23.12.2026).
// The server sends them only to the developer (backend/services/devOnly.js); here they are
// put after the normal folders and numbered on their own: T1, T2 … (T1.1 for a folder inside),
// so the admins' numbers 1, 2, 3 … never shift or clash.
import './devTest.css';

export const meIsDev = () => { try { return localStorage.getItem('dev') === '1'; } catch { return false; } };

/** Top-level folders: the normal ones first, then the test folders. */
export function orderRoots(list) {
  return [...list.filter(g => !g?.devOnly), ...list.filter(g => g?.devOnly)];
}

/** The number of a top-level folder: 1, 2 … for normal ones, T1, T2 … for test folders. */
export function rootNumber(g, roots) {
  if (g?.devOnly) return `T${roots.filter(r => r?.devOnly).findIndex(r => r.id === g.id) + 1}`;
  return String(roots.filter(r => !r?.devOnly).findIndex(r => r.id === g.id) + 1);
}

/** Is this folder a test folder, or inside one? */
export function inTestFolder(g, groups) {
  const byId = new Map(groups.map(x => [Number(x.id), x]));
  let cur = g;
  for (let k = 0; cur && k < 30; k++) {
    if (cur.devOnly) return true;
    cur = cur.parentId == null || cur.parentId === '' ? null : byId.get(Number(cur.parentId));
  }
  return false;
}
