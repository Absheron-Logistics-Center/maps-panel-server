// routes/system.js — version + "install an update" for the own server.
//   GET    /api/system/version          (public) current version, for the reload toast
//   GET    /api/system/update           developer: version, pending update, status, history
//   POST   /api/system/update/upload    developer: body = the .zip (application/octet-stream)
//   DELETE /api/system/update/pending   developer: forget the uploaded file
//   POST   /api/system/update/install   developer: install the uploaded version
//   GET    /api/system/update/status    developer: progress of the install
//   POST   /api/system/update/rollback  developer: back to the version before the last update
import express, { Router } from 'express';
import {
  readVersion, makePlan, savePending, readPending, discardPending, readStatus, readHistory,
  startInstall, startRollback, isVercel, supervised, isRunning
} from '../services/updater.js';
import { forUser, switchUser, setAuto, listUi, setDraft, clearStaleDrafts, enabled as uiEnabled } from '../services/uiVersions.js';
import { githubInfo, saveGithubConfig, pushToGithub } from '../services/githubPush.js';
import { voiceSettings, saveVoiceSettings } from '../services/aiVoice.js';
import { certificatePem } from '../services/tlsCert.js';
import { readFeatures, saveFeatures } from '../services/aiFeatures.js';
import { readQuickWords, saveQuickWords } from '../services/quickWords.js';
import { broadcastAll } from './presence.js';
import { getFile, putFile } from '../services/store.js';

const router = Router();
const bootedAt = new Date().toISOString();

export function publicVersion(_req, res) {
  const v = readVersion();
  res.setHeader('Cache-Control', 'no-store');
  res.json({ version: v.version, date: v.date, title: v.title, where: isVercel ? 'vercel' : 'server', bootedAt });
}

// Installing versions is developer work: admins do not see or change it.
// Reading the progress stays open to admins, so a window opened before this
// rule existed can still see its install finish.
// Installing versions is developer work. Reading the progress stays open to
// admins, so a window opened by an older version can still see it finish.
function requireDev(req, res, next) {
  if (req.user?.dev) return next();
  if (req.method === 'GET' && req.user?.role === 'admin') return next();
  return res.status(403).json({ error: 'Yalnız developer' });
}
router.use(requireDev);

const wrap = fn => async (req, res, next) => {
  try { await fn(req, res); }
  catch (e) { if (e.status) return res.status(e.status).json({ error: e.message }); next(e); }
};

// GitHub: send this server's project (code + data/) to the repo as one commit.
//   GET  /api/system/github          state: repo, branch, last push, progress (never the token)
//   POST /api/system/github/config   developer: { token?, repo?, branch? }
//   POST /api/system/github/push     developer: { message? } starts it; GET above shows progress
router.get('/github', wrap(async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ...githubInfo(), where: isVercel ? 'vercel' : 'server' });
}));
router.post('/github/config', express.json({ limit: '20kb' }), wrap(async (req, res) => {
  if (isVercel) return res.status(400).json({ error: 'Bu yalnız öz serverinizdə işləyir.' });
  res.json(saveGithubConfig(req.body || {}));
}));
// ElevenLabs (Gemini's spoken answers): the key is kept in .mp-secrets/, never sent back
//   GET  /api/system/voice          { hasKey, last4, voiceId, usage }   ?fresh=1 reads the plan again
//   POST /api/system/voice/config   developer: { key?, voiceId?, remove? }
router.get('/voice', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(await voiceSettings({ fresh: req.query.fresh === '1' }));
}));
router.post('/voice/config', express.json({ limit: '10kb' }), wrap(async (req, res) => {
  if (isVercel) return res.status(400).json({ error: 'Bu yalnız öz serverinizdə işləyir.' });
  res.json(await saveVoiceSettings(req.body || {}));
}));
// 1.9.20: Gemini's features on / off for admins
router.get('/ai-features', wrap(async (_req, res) => { res.setHeader('Cache-Control', 'no-store'); res.json(await readFeatures()); }));
router.post('/ai-features', express.json({ limit: '10kb' }), wrap(async (req, res) => {
  const saved = await saveFeatures(req.body || {});
  // every open panel asks again right away (PresenceLayer -> AiHost), not only on focus / every 2 minutes
  try { broadcastAll('ai-features', {}); } catch { /* the 2-minute check still comes */ }
  res.json(saved);
}));
// 1.9.25: the developer's own words for Gemini's quick commands (developer page, "Sürətli əmrlər")
router.get('/quick-words', wrap(async (_req, res) => { res.setHeader('Cache-Control', 'no-store'); res.json(await readQuickWords()); }));
router.post('/quick-words', express.json({ limit: '400kb' }), wrap(async (req, res) => {
  const saved = await saveQuickWords(req.body || {});
  try { broadcastAll('ai-features', {}); } catch { /* panels read it again when opened */ }
  res.json(saved);
}));
// the HTTPS certificate, to install on the PCs as trusted (no browser warning, microphone allowed)
router.get('/tls/cert', wrap(async (_req, res) => {
  const pem = certificatePem();
  if (!pem) return res.status(404).json({ error: 'Sertifikat yoxdur (HTTPS bağlıdır).' });
  res.setHeader('Content-Type', 'application/x-x509-ca-cert');
  res.setHeader('Content-Disposition', 'attachment; filename="map-panel.crt"');
  res.end(pem);
}));
router.post('/github/push', express.json({ limit: '20kb' }), wrap(async (req, res) => {
  if (isVercel) return res.status(400).json({ error: 'Bu yalnız öz serverinizdə işləyir (Vercel-də data faylları yoxdur).' });
  const p = pushToGithub({ message: req.body?.message, who: req.user?.name || req.user?.username });
  p.catch(() => { /* kept in lastError, shown by GET /github */ });
  res.status(202).json({ started: true });
}));

router.get('/update', wrap(async (_req, res) => {
  const [pending, status, history] = await Promise.all([
    isVercel ? null : readPending(),
    isVercel ? { state: 'idle' } : readStatus(),
    isVercel ? [] : readHistory()
  ]);
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    current: readVersion(),
    where: isVercel ? 'vercel' : 'server',
    canUpdate: !isVercel,
    supervised: supervised(),
    bootedAt,
    pid: process.pid,
    pending, status, history,
    running: isRunning(),
    interfaces: uiEnabled() ? listUi().map(v => ({ version: v.version, date: v.date, legacy: !!v.legacy, draft: !!v.draft })) : []
  });
}));

router.post('/update/upload',
  express.raw({ type: () => true, limit: '250mb' }),
  wrap(async (req, res) => {
    if (isVercel) return res.status(400).json({ error: 'Vercel-də yeniləmə GitHub push ilə olur. Bu düymə yalnız öz serverdə işləyir.' });
    if (isRunning()) return res.status(409).json({ error: 'Yeniləmə gedir, bitməsini gözləyin.' });
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || !buf.length) return res.status(400).json({ error: 'Fayl göndərilmədi.' });
    const { plan } = await makePlan(buf);
    plan.fileName = String(req.headers['x-file-name'] || '').slice(0, 200) || null;
    plan.size = buf.length;
    plan.uploadedBy = req.user?.username || null;
    await savePending(buf, plan);
    res.json(plan);
  })
);

router.delete('/update/pending', wrap(async (_req, res) => {
  if (isRunning()) return res.status(409).json({ error: 'Yeniləmə gedir.' });
  await discardPending();
  res.json({ ok: true });
}));

router.post('/update/install', wrap(async (req, res) => {
  res.json(await startInstall(req.user?.name || req.user?.username));
}));

router.get('/update/status', wrap(async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ...(await readStatus()), running: isRunning(), current: readVersion().version, bootedAt });
}));

router.post('/update/rollback', wrap(async (req, res) => {
  res.json(await startRollback(req.user?.username));
}));

/* Self-check results, one per interface version (the developer's browser runs the checks after a
 * new version is opened and sends the summary here; see frontend/src/selfcheck/).
 *   GET  /selfcheck            { results: { <version>: { total, ok, warn, fail, ms, at, problems[] } } }
 *   POST /selfcheck  {...}     keep this version's result (the newest 15 versions are kept) */
const SELFCHECK = () => `${(process.env.DATA_PATH || 'data').replace(/^\/|\/$/g, '')}/system/selfcheck.json`;
router.get('/selfcheck', wrap(async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const doc = (await getFile(SELFCHECK()).catch(() => null))?.content;
  res.json({ results: doc?.results || {} });
}));
router.post('/selfcheck', express.json({ limit: '2mb' }), wrap(async (req, res) => {
  if (!req.user?.dev) return res.status(403).json({ error: 'Yalnız developer' });
  const b = req.body || {};
  const v = String(b.version || '').slice(0, 40);
  if (!v) return res.status(400).json({ error: 'Versiya yoxdur.' });
  const num = x => Math.max(0, Math.round(Number(x) || 0));
  const entry = {
    version: v, at: new Date().toISOString(), ms: num(b.ms), total: num(b.total), ok: num(b.ok), warn: num(b.warn), fail: num(b.fail), groups: num(b.groups),
    by: req.user.username,
    problems: (Array.isArray(b.problems) ? b.problems : []).slice(0, 400).map(p => ({
      group: String(p.group || '').slice(0, 200), name: String(p.name || '').slice(0, 200),
      status: p.status === 'warn' ? 'warn' : 'fail', detail: String(p.detail || '').slice(0, 400)
    }))
  };
  const doc = (await getFile(SELFCHECK()).catch(() => null))?.content || {};
  const results = { ...(doc.results || {}), [v]: entry };
  const keep = Object.values(results).sort((a, c) => String(c.at).localeCompare(String(a.at))).slice(0, 15);
  await putFile(SELFCHECK(), { results: Object.fromEntries(keep.map(r => [r.version, r])), updatedAt: new Date().toISOString() });
  res.json({ ok: true });
}));

/* Test versions: a newly installed interface is only the developer's until he decides.
 *   POST /update/publish { version }  everyone moves to it (their 10 s countdown)
 *   POST /update/cancel  { version }  it is undone: the files of the version before come back
 *                                     (server files included) and the test interface is removed */
router.post('/update/publish', express.json({ limit: '10kb' }), wrap(async (req, res) => {
  const v = String(req.body?.version || '');
  const hit = listUi().find(x => x.version === v);
  if (!hit) return res.status(404).json({ error: 'Bu versiya serverdə yoxdur.' });
  if (!hit.draft) { clearStaleDrafts(); return res.json({ ok: true, already: true }); }
  const instant = req.body?.instant === true;
  setDraft(v, false, { instant });
  clearStaleDrafts();   // older test versions are out of date now
  // 2.2.2: every open page hears it at once (not at its next minute check); with instant they
  // move to it straight away, otherwise they show their usual countdown
  try { broadcastAll('ui-published', { version: v, instant }); } catch { /* live notice is best-effort */ }
  res.json({ ok: true, instant });
}));
router.post('/update/cancel', express.json({ limit: '10kb' }), wrap(async (req, res) => {
  const v = String(req.body?.version || '');
  const hit = listUi().find(x => x.version === v);
  if (!hit?.draft) return res.status(400).json({ error: 'Bu versiya test rejimində deyil.' });
  const last = (await readHistory()).find(h => !h.rolledBack && h.backup);
  if (!last || last.version !== v) return res.status(400).json({ error: 'Ancaq ən son quraşdırılan test versiyası ləğv edilə bilər.' });
  res.json(await startRollback(req.user?.username));
}));

// leftovers from before 1.8.7: an old test version under a released one
try { if (uiEnabled()) clearStaleDrafts(); } catch { /* not fatal */ }

export default router;

/* ------------------------------------------------------------------ *
 * Each user's own interface version (every role, like a phone update).
 *   GET  /api/ui            { enabled, mine, latest, newer:[{version,date,notes}] }
 *   POST /api/ui {version}  switch me to that version
 *   POST /api/ui {auto}     my "update by itself" switch (developer only;
 *                           everyone else always updates by itself, see AutoUpdater)
 * ------------------------------------------------------------------ */
export const uiRouter = Router();
uiRouter.get('/', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!uiEnabled()) return res.json({ enabled: false });
  res.json(await forUser(req.user.username, { always: !req.user.dev }));
}));
uiRouter.post('/', wrap(async (req, res) => {
  if (!uiEnabled()) return res.status(400).json({ error: 'Bu serverdə interfeys versiyaları yoxdur.' });
  const b = req.body || {};
  const always = !req.user.dev;
  // only the developer has an "update by itself" switch; everyone else always updates
  if (b.version === undefined && b.auto !== undefined) {
    if (!always) await setAuto(req.user.username, b.auto);
    return res.json(await forUser(req.user.username, { always }));
  }
  if (b.auto !== undefined && !always) await setAuto(req.user.username, b.auto);
  await switchUser(req.user.username, String(b.version || ''), { preview: !always && b.preview === true });
  res.json(await forUser(req.user.username, { always }));
}));
