// api.js: the server side of pinned comments (backend/routes/comments.js)
import { getToken } from '../api/client.js';

const API_URL = import.meta.env.VITE_API_URL || '';

async function call(method, path, body) {
  const token = getToken();
  const res = await fetch(`${API_URL}/api/comments${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || 'Alınmadı, yenidən cəhd edin');
  return d;
}

export const listComments = async (pages) => (await call('GET', `?page=${encodeURIComponent(pages.join(','))}`)).threads || [];
export const addComment = (body) => call('POST', '', body);
export const replyComment = (id, text, color) => call('POST', `/${encodeURIComponent(id)}/reply`, { text, color });
export const patchComment = (id, body) => call('PATCH', `/${encodeURIComponent(id)}`, body);
export const deleteComment = (id) => call('DELETE', `/${encodeURIComponent(id)}`);
export const deleteReply = (id, rid) => call('DELETE', `/${encodeURIComponent(id)}/reply/${encodeURIComponent(rid)}`);
export const listPeople = async () => (await call('GET', '/people')).people || [];
