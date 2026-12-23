// devOnly.js (1.9.43): the developer's test folders.
// A root folder made by the developer with "Test qovluğu" on carries devOnly: true. That folder,
// every subfolder under it and everything inside them exist only for the developer: for everyone
// else the server leaves them out of every answer (lists, archive, reorder results, the report
// rows linked to them) and answers "not found" to any request that names them.
import { AsyncLocalStorage } from 'node:async_hooks';
import { getFile } from './store.js';
import { SECTIONS, homePath } from './paths.js';

/** The developer (the login token carries dev: true; the developer's role is "admin"). */
export const isDev = req => !!req?.user?.dev;

/** The ids of the test folders and of every folder under them. */
export function hiddenGroupIds(groups = []) {
  const hide = new Set(groups.filter(g => g && g.devOnly).map(g => Number(g.id)));
  if (!hide.size) return hide;
  let grew = true;
  while (grew) {
    grew = false;
    for (const g of groups) {
      if (!g || hide.has(Number(g.id))) continue;
      if (g.parentId != null && hide.has(Number(g.parentId))) { hide.add(Number(g.id)); grew = true; }
    }
  }
  return hide;
}

const pidOf = g => (g?.parentId == null || g.parentId === '' ? null : Number(g.parentId));

/**
 * What this person may see of a section (1.9.44: also an İstifadəçi's chosen folders).
 * Returns null when nothing is hidden, else { groupOk(id), itemOk(groupId), realNo }.
 *   test folders (devOnly) and their subfolders: only the developer
 *   an İstifadəçi limited to some folders: those folders and their subfolders with their items,
 *   plus the folders above them as a way in (without their own items)
 *   realNo: the folder's real number among its siblings, so a limited person sees "5" where the
 *   admins see "5" (sent only when the list is limited)
 */
export function viewFor(req, groups = [], kind) {
  if (isDev(req)) return null;
  const devHide = hiddenGroupIds(groups);
  const chosen = Array.isArray(req?.user?.folders?.[kind]) ? req.user.folders[kind].map(Number) : null;
  if (!chosen && !devHide.size) return null;
  let allowed = null, wayIn = null;
  if (chosen) {
    const kids = new Map();
    for (const g of groups) { const p = pidOf(g); if (!kids.has(p)) kids.set(p, []); kids.get(p).push(g); }
    allowed = new Set();
    const stack = chosen.filter(id => groups.some(g => Number(g.id) === id) && !devHide.has(id));
    while (stack.length) {
      const id = stack.pop();
      if (allowed.has(id) || devHide.has(id)) continue;
      allowed.add(id);
      for (const c of kids.get(id) || []) stack.push(Number(c.id));
    }
    wayIn = new Set();
    const byId = new Map(groups.map(g => [Number(g.id), g]));
    for (const id of allowed) {
      let p = pidOf(byId.get(id));
      for (let k = 0; p != null && k < 40; k++) { if (!allowed.has(p)) wayIn.add(p); p = pidOf(byId.get(p)); }
    }
  }
  const groupOk = id => {
    const n = Number(id);
    if (devHide.has(n)) return false;
    return allowed ? (allowed.has(n) || wayIn.has(n)) : true;
  };
  const itemOk = gid => {
    if (gid == null || gid === '') return !allowed;
    const n = Number(gid);
    if (devHide.has(n)) return false;
    return allowed ? allowed.has(n) : true;
  };
  let realNo = null;
  if (allowed) {
    realNo = new Map();
    const seen = new Map();
    for (const g of groups) {
      if (devHide.has(Number(g.id))) continue;
      const p = pidOf(g); const n = (seen.get(p) || 0) + 1; seen.set(p, n);
      realNo.set(Number(g.id), n);
    }
  }
  return { groupOk, itemOk, realNo };
}

/** A section's answer with only what this person may see. */
export function strip(body, view, listKey) {
  if (!body || typeof body !== 'object' || !view) return body;
  const out = { ...body };
  const itemOk = x => !x || view.itemOk(x.groupId);
  if (Array.isArray(out.groups)) {
    out.groups = out.groups.filter(g => view.groupOk(g?.id))
      .map(g => (view.realNo?.has(Number(g.id)) ? { ...g, realNo: view.realNo.get(Number(g.id)) } : g));
  }
  if (Array.isArray(out[listKey])) out[listKey] = out[listKey].filter(itemOk);
  if (Array.isArray(out.archived)) out.archived = out.archived.filter(itemOk);
  if (Array.isArray(out.items)) out.items = out.items.filter(itemOk);
  return out;
}

/**
 * Wires the hiding into one section router (processes, pdfs, templates, jobs).
 * Every JSON answer is stripped to what the person may see, and a request naming a hidden
 * item (:id) or folder (:gid) gets 404, as if it did not exist.
 */
export function guardSection(router, { readIdx, listKey, kind }) {
  router.use(async (req, res, next) => {
    if (isDev(req)) return next();
    try {
      const idx = await readIdx();
      const view = viewFor(req, idx?.groups || [], kind);
      if (view) {
        req.devHidden = { idx, view };
        const send = res.json.bind(res);
        res.json = body => send(strip(body, view, listKey));
      }
    } catch { /* no index yet: nothing to hide */ }
    next();
  });
  const notFound = res => res.status(404).json({ error: 'Tapılmadı' });
  router.param('id', (req, res, next, id) => {
    const h = req.devHidden;
    if (!h) return next();
    const item = (h.idx?.[listKey] || []).find(x => String(x.id) === String(id));
    if (item && !h.view.itemOk(item.groupId)) return notFound(res);
    next();
  });
  router.param('gid', (req, res, next, gid) => {
    const h = req.devHidden;
    if (h && !h.view.groupOk(gid)) return notFound(res);
    next();
  });
}

/** The ids of a section's items this person may not see (for the report rows). Empty: nothing hidden. */
export async function hiddenItemIdsFor(req, kind) {
  const sec = SECTIONS[kind];
  if (!sec || isDev(req)) return new Set();
  const c = (await getFile(homePath(kind)))?.content || {};
  const view = viewFor(req, Array.isArray(c.groups) ? c.groups : [], kind);
  if (!view) return new Set();
  const list = Array.isArray(c[sec.listKey]) ? c[sec.listKey] : [];
  return new Set(list.filter(x => x && !view.itemOk(x.groupId)).map(x => Number(x.id)));
}

/** Only the developer may mark a folder as a test folder, and only a top-level one. */
export function devOnlyFlag(req, parentId) {
  return isDev(req) && req.body?.devOnly === true && !parentId ? { devOnly: true } : {};
}

/** A section's home index without the test folders and their items (for Gemini's shared memory). */
export function homeWithoutHidden(home, listKey = 'processes') {
  if (!home || typeof home !== 'object') return home;
  const hide = hiddenGroupIds(Array.isArray(home.groups) ? home.groups : []);
  if (!hide.size) return home;
  return {
    ...home,
    groups: home.groups.filter(g => !hide.has(Number(g?.id))),
    [listKey]: (home[listKey] || []).filter(x => !(x && x.groupId != null && hide.has(Number(x.groupId))))
  };
}

// Gemini's live reading knows who is asking (routes/ai.js runs each request inside this)
export const askerContext = new AsyncLocalStorage();
export const askerIsDev = () => askerContext.getStore()?.dev === true;
