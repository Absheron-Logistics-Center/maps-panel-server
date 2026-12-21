// pageNav.js: Gemini opens a page of the panel ("normativ sənədləri aç") (1.9.22).
// Opening only moves the screen, like a click in the menu, so it runs at once (no confirm window).

const APP_BASE = (import.meta.env.BASE_URL || '/').replace(/\/ui\/[^/]+\/?$/, '').replace(/\/+$/, '');

// page key -> [address, name]; the names Gemini may use are in backend/services/aiSchema.js
export const PAGES = {
  home: ['/', 'Əsas səhifə'],
  'is-axislari': ['/is-axislari', 'İş Axışları'],
  'normativ-senedler': ['/normativ-senedler', 'Normativ Sənədlər'],
  sablonlar: ['/sablonlar', 'Şablonlar'],
  'vezife-telimatlari': ['/vezife-telimatlari', 'Vəzifə Təlimatları']
};
// the same pages under the section keys Gemini knows from read_data / file actions
const ALIAS = { diagrams: 'is-axislari', pdfs: 'normativ-senedler', templates: 'sablonlar', jobs: 'vezife-telimatlari', hub: 'home' };

/** -> { path, label } or null */
export function pageFor(a) {
  const key = ALIAS[a.page] || a.page;
  const p = PAGES[key];
  if (!p) return null;
  const hesabat = !!a.hesabat && key !== 'home';
  return { path: hesabat ? `${p[0]}/hesabat` : p[0], label: hesabat ? `${p[1]}: hesabat` : p[1] };
}

/** opens it the way the menu does (no page reload) */
export function openPage(a) {
  const t = pageFor(a);
  if (!t) return null;
  const url = `${APP_BASE}${t.path === '/' ? '/' : t.path}${window.location.search}`;
  try {
    window.history.pushState({}, '', url);
    window.dispatchEvent(new PopStateEvent('popstate'));
  } catch { window.location.href = url; }
  return t.label;
}
