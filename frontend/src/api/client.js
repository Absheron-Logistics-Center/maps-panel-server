const API_URL = import.meta.env.VITE_API_URL || '';

let token = localStorage.getItem('auth_token') || null;

export function getToken() { return token; }

export function setToken(t) {
  token = t;
  if (t) localStorage.setItem('auth_token', t);
  else localStorage.removeItem('auth_token');
}

async function request(method, path, body) {
  // editor_2 may only change interface text. Any content mutation (diagrams,
  // groups, settings, pdfs, templates, status, archive, delete, reorder…) is a
  // silent no-op — it never reaches the server, so nothing is saved, added,
  // archived or deleted. Only label writes (/api/labels) and reads go through.
  if (
    method !== 'GET' &&
    localStorage.getItem('role') === 'editor_2' &&
    !path.startsWith('/api/labels') && !path.startsWith('/api/activity') &&
    path !== '/api/login' && path !== '/api/me' && path !== '/api/account/password'
  ) {
    return null;
  }

  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  // this computer's clock: the server checks its own clock against the office computers
  headers['X-Client-Time'] = String(Date.now());
  // which open window sent it (so a "diagram saved" notice skips the sender)
  try { const c = sessionStorage.getItem('presence-cid'); if (c) headers['X-MP-Cid'] = c; } catch { /* ignore */ }

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });

  // 401 -> the token is stale/invalid (e.g. server restarted with a new
  // JWT_SECRET, or the session just expired). Clearing the token alone isn't
  // enough: whichever screen is currently mounted has no reason to know to
  // bail out, so it keeps rendering with whatever partial data it already
  // had — that's what was crashing instead of cleanly returning to login.
  // A hard reload is the simplest thing that's always correct here: next
  // boot, App.jsx's own check finds no token and shows Login directly.
  // (a wrong password on the login form is a normal error, not a reload)
  if (res.status === 401 && path !== '/api/login') {
    setToken(null);
    localStorage.removeItem('role');
    localStorage.removeItem('username');
    if (path !== '/api/me') window.location.reload();
    const err = new Error('Unauthorized');
    err.status = 401;
    throw err;
  }

  let data = null;
  const text = await res.text();
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }

  if (!res.ok) {
    const msg = (data && data.error) || `Request failed: ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

/** "Çıxış": write it to the developer's activity log first (keepalive: it survives the page change). */
export function logActivityLogout() {
  const t = getToken();
  if (!t || localStorage.getItem('dev') === '1') return;
  try {
    fetch(`${API_URL}/api/activity/logout`, { method: 'POST', headers: { Authorization: `Bearer ${t}` }, keepalive: true }).catch(() => {});
  } catch { /* ignore */ }
}

export const api = {
  login: (username, password) => request('POST', '/api/login', { username, password }),
  // screen time and the developer's activity log (routes/activity.js)
  activityBeat: (page) => request('POST', '/api/activity/beat', { page }),
  activity: (days) => request('GET', `/api/activity?days=${days}`),
  activityRepair: (hours, apply = false) => request('POST', '/api/activity/repair', { hours, apply }),
  me:    () => request('GET',  '/api/me'),
  changePassword: (current, next) => request('POST', '/api/account/password', { current, next }),
  // developer only
  listUsers: () => request('GET', '/api/users'),
  createUser: (data) => request('POST', '/api/users', data),
  updateUser: (username, patch) => request('PUT', `/api/users/${encodeURIComponent(username)}`, patch),
  getHealth: () => request('GET', '/api/health'),
  // Returns { groups, processes }
  listProcesses: () => request('GET', '/api/processes'),
  getProcess:    (id) => request('GET', `/api/processes/${id}`),
  createProcess: (data) => request('POST', '/api/processes', data),
  updateProcess: (id, data) => request('PUT', `/api/processes/${id}`, data),
  updateProcessMeta: (id, data) => request('PUT', `/api/processes/${id}/meta`, data),
  deleteProcess: (id) => request('DELETE', `/api/processes/${id}`),
  archiveProcess: (id) => request('POST', `/api/processes/${id}/archive`),
  unarchiveProcess: (id, target = {}) => request('POST', `/api/processes/${id}/unarchive`, target),
  deleteArchivedProcess: (id) => request('DELETE', `/api/processes/archived/${id}`),
  setProcessStatus: (id, status) => request('PUT', `/api/processes/${id}/status`, { status }),

  // Diagram groups
  createGroup: (name, parentId, devOnly = false) => request('POST', '/api/processes/group', { name, parentId: parentId ?? null, ...(devOnly ? { devOnly: true } : {}) }),
  renameGroup: (gid, name) => request('PUT', `/api/processes/group/${gid}`, { name }),
  moveGroup: (gid, parentId) => request('PUT', `/api/processes/group/${gid}`, { parentId }),
  deleteGroup: (gid) => request('DELETE', `/api/processes/group/${gid}`),

  // Ordering (drag & drop)
  reorderGroups: (order) => request('PUT', '/api/processes/groups/reorder', { order }),
  reorderProcesses: (groupId, order) => request('PUT', '/api/processes/reorder', { groupId, order }),

  // Settings (editable section titles)
  getSettings: () => request('GET', '/api/settings'),
  updateSettings: (patch) => request('PUT', '/api/settings', patch),

  // Hesabat (report table) per section — separate from Home, nothing syncs.
  // kind: 'diagrams' | 'pdfs' | 'templates'
  listSheets: (kind = 'diagrams') => request('GET', `/api/sheets/${kind}`),
  createSheet: (kind, data) => request('POST', `/api/sheets/${kind}`, data),
  createSheets: (kind, rows) => request('POST', `/api/sheets/${kind}/bulk`, { rows }),
  updateSheet: (kind, id, data) => request('PUT', `/api/sheets/${kind}/${id}`, data),
  deleteSheet: (kind, id) => request('DELETE', `/api/sheets/${kind}/${id}`),
  archiveSheet: (kind, id) => request('POST', `/api/sheets/${kind}/${id}/archive`),
  listSheetArchive: (kind) => request('GET', `/api/sheets/${kind}/archive`),
  archiveAllSheets: (kind) => request('POST', `/api/sheets/${kind}/all/archive`),
  deleteAllSheets: (kind) => request('DELETE', `/api/sheets/${kind}/all`),
  deleteArchivedSheet: (kind, id) => request('DELETE', `/api/sheets/${kind}/archive/${id}`),
  unlinkAllSheets: (kind) => request('POST', `/api/sheets/${kind}/all/unlink`),
  linkAllSheets: (kind, ids) => request('POST', `/api/sheets/${kind}/all/link`, ids ? { ids } : {}),
  linkCandidates: (kind) => request('GET', `/api/sheets/${kind}/all/link`),
  restoreSheet: (kind, id) => request('POST', `/api/sheets/${kind}/archive/${id}/restore`),
  // Optional link from a Hesabat row to a Home item
  getSheetLink: (kind, id) => request('GET', `/api/sheets/${kind}/${id}/link`),
  setSheetLink: (kind, id, itemId) => request('PUT', `/api/sheets/${kind}/${id}/link`, { itemId }),
  applySheetLink: (kind, id, choices) => request('POST', `/api/sheets/${kind}/${id}/link/apply`, { choices }),

  // Interface-text labels (editor_2 role only writes; everyone reads)
  getLabels: () => request('GET', '/api/labels'),
  setLabel: (id, text) => request('PUT', '/api/labels', { id, text }),
  resetLabel: (id) => request('DELETE', `/api/labels/${encodeURIComponent(id)}`)
};

// File upload (PDFs/templates) only works on the self-hosted server — Vercel's
// serverless functions can't reliably handle it. `/api/health` reports which
// mode we're in; components that render an upload button should check this
// (via the useUploadsEnabled hook below) and hide/disable it when false.
export let uploadsEnabled = true;
// Max upload size reported by the backend (3MB on Vercel, 20MB on the server).
export let maxUploadBytes = 20 * 1024 * 1024;
export const uploadsEnabledReady = api.getHealth()
  .then((h) => { uploadsEnabled = h?.uploadsEnabled !== false; if (h?.maxUploadBytes) maxUploadBytes = h.maxUploadBytes; return uploadsEnabled; })
  .catch(() => true); // if health check fails for some other reason, don't block uploads on that
