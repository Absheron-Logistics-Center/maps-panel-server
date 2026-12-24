// accounts.js — login accounts made by the developer, plus the developer
// account itself. Stored like everything else (store.js → MongoDB + data/),
// so Vercel and the own server see the same accounts.
//
//   data/auth/accounts.json
//   {
//     users:    [ { username, name, role, hash, createdAt, createdBy, disabled, mustChange } ],
//     builtins: { "<built-in username>": { name, disabled } }   // overrides for routes/auth.js USERS
//   }
//
// Roles: developer | admin | viewer | editor_2.
// The developer is an admin everywhere (the token says role "admin" + dev: true),
// and is the only one who may install versions and manage accounts.
//
// Nothing is hard-deleted: an account is switched off (disabled) instead.

import crypto from 'crypto';
import { getFile, putFile } from './store.js';

const PATH = () => `${(process.env.DATA_PATH || 'data').replace(/^\/|\/$/g, '')}/auth/accounts.json`;

export const ROLES = ['admin', 'viewer', 'editor_2'];

// What an "İstifadəçi" (viewer) account may open. The developer ticks these per account.
// A section's own page and its hesabat are separate switches.
export const SECTIONS = [
  'diagrams', 'diagrams-hesabat',
  'pdfs', 'pdfs-hesabat',
  'templates', 'templates-hesabat',
  'jobs', 'jobs-hesabat'
];
export function cleanAccess(list) {
  if (!Array.isArray(list)) return null;
  return SECTIONS.filter(s => list.includes(s));
}
/** null = no limits (admin, developer, editor). A viewer without a saved list sees everything, as before. */
export function accessFrom(acc, { username, role, builtin }) {
  if (role !== 'viewer') return null;
  const rec = builtin ? acc.builtins?.[username] : acc.users.find(u => u.username === username);
  return Array.isArray(rec?.access) ? cleanAccess(rec.access) : [...SECTIONS];
}
export async function accessOf(user) {
  if (user?.role !== 'viewer') return null;
  return accessFrom(await readAccounts(), user);
}
// 1.9.44: which folders of each section an İstifadəçi may see. Missing / null = every folder
// (as before). { diagrams: [groupIds], pdfs: [...], templates: [...], jobs: [...] }; a chosen
// folder includes its subfolders (backend/services/devOnly.js does the hiding).
export const FOLDER_KINDS = ['diagrams', 'pdfs', 'templates', 'jobs'];
export function cleanFolders(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const out = {};
  for (const k of FOLDER_KINDS) {
    if (Array.isArray(obj[k])) out[k] = [...new Set(obj[k].map(Number).filter(Number.isFinite))];
  }
  return Object.keys(out).length ? out : null;
}
export function foldersFrom(acc, { username, role, builtin }) {
  if (role !== 'viewer') return null;
  const rec = builtin ? acc.builtins?.[username] : acc.users.find(u => u.username === username);
  return cleanFolders(rec?.folders);
}
export async function foldersOf(user) {
  if (user?.role !== 'viewer') return null;
  return foldersFrom(await readAccounts(), user);
}
export const DEV_USERNAME = 'developer';
// First login only: the developer must choose a new password right away.
// (Set DEV_PASSWORD in .env to use your own from the start instead.)
const DEV_BOOT_HASH = 'scrypt$xakq62TTY7GlPMymbX7TnQ==$fi2Aa2ShgiVPLMxUYFj/LFNw1U4z8WWmz+g7FTuGeNY=';

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('base64');
  const h = crypto.scryptSync(String(pw), salt, 32).toString('base64');
  return `scrypt$${salt}$${h}`;
}
export function checkPassword(pw, stored) {
  const [kind, salt, h] = String(stored || '').split('$');
  if (kind !== 'scrypt' || !salt || !h) return false;
  const got = crypto.scryptSync(String(pw), salt, 32);
  const want = Buffer.from(h, 'base64');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

/** 2.2.16: a name with a stray dot above "i" ("Şi̇ri̇n": i + U+0307, what a capital "İ" becomes when it is
 *  lower-cased without the Azerbaijani rule) shows as "i" with two dots. Clean it everywhere it is read or saved. */
export function cleanName(v) {
  if (typeof v !== 'string') return v;
  return v.normalize('NFC').replace(/i\u0307/g, 'i').replace(/I\u0307/g, 'İ').replace(/ı\u0307/g, 'i');
}

let cache = null, cacheAt = 0;
let chain = Promise.resolve();

export async function readAccounts({ fresh = false } = {}) {
  if (!fresh && cache && Date.now() - cacheAt < 15000) return cache;
  let doc = null;
  try { doc = (await getFile(PATH()))?.content || null; } catch { doc = cache; }
  const out = {
    users: (Array.isArray(doc?.users) ? doc.users : []).map(u => (u && typeof u.name === 'string' ? { ...u, name: cleanName(u.name) } : u)),
    builtins: doc?.builtins && typeof doc.builtins === 'object' ? doc.builtins : {}
  };
  for (const b of Object.values(out.builtins)) if (b && typeof b.name === 'string') b.name = cleanName(b.name);
  cache = out; cacheAt = Date.now();
  return out;
}

/** serialised read-modify-write */
export function updateAccounts(fn) {
  chain = chain.catch(() => {}).then(async () => {
    const cur = await readAccounts({ fresh: true });
    const next = await fn(structuredClone(cur));
    await putFile(PATH(), { ...next, updatedAt: new Date().toISOString() });
    cache = next; cacheAt = Date.now();
    return next;
  });
  return chain;
}

/** The developer account as stored, or the first-run one. */
export function developerOf(acc) {
  const stored = acc.users.find(u => u.username === DEV_USERNAME);
  if (stored) return stored;
  if (process.env.DEV_PASSWORD) {
    return { username: DEV_USERNAME, name: 'Developer', role: 'developer', plain: process.env.DEV_PASSWORD, mustChange: false };
  }
  return { username: DEV_USERNAME, name: 'Developer', role: 'developer', hash: DEV_BOOT_HASH, mustChange: true, boot: true };
}

export function validUsername(u) {
  return /^[a-z0-9._-]{3,32}$/i.test(String(u || ''));
}

/** what the token / UI see */
export function publicUser(u) {
  return {
    username: u.username,
    name: cleanName(u.name) || u.username,
    role: u.role,
    disabled: !!u.disabled,
    createdAt: u.createdAt || null,
    createdBy: u.createdBy || null,
    mustChange: !!u.mustChange,
    ...(u.role === 'viewer' ? { folders: cleanFolders(u.folders) } : {}),
    ...(u.role === 'viewer' ? { access: Array.isArray(u.access) ? cleanAccess(u.access) : [...SECTIONS] } : {})
  };
}

/** Is this login still allowed? (checked on every request, cached 15 s) */
export async function isDisabled(username, builtin) {
  const acc = await readAccounts();
  if (builtin) return !!acc.builtins?.[username]?.disabled;
  const u = acc.users.find(x => x.username === username);
  return !!u?.disabled;
}
