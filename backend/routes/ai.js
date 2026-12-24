import express, { Router } from 'express';
import {
  askLLM, pickProvider, providerInfo, allProviders, getUsage, allModels, parseModelId, diagnose
} from '../services/aiProvider.js';
import { buildSystemPrompt, parseModelJson, lintActions } from '../services/aiSchema.js';
import {
  recordUsage, readUsage, listChats, readChat, saveChat, hideChat,
  saveChatFile, loadChatFile, validHash, validId, extFor, saveOutput, loadOutput
} from '../services/aiStore.js';
import {
  promptKnowledge, findExamples, readDiagramCompact, addLesson, listLessons, removeLesson,
  getKnowledge, learnAll, readLog, findSources, resolveWordTargets, sourcesForTargets
} from '../services/aiLearn.js';
import { featuresFor, offNote, allowedActions, canRead } from '../services/aiFeatures.js';
import { readQuickWords } from '../services/quickWords.js';
import { catalogText, readOne, diagramDetails } from '../services/aiRead/index.js';
import { fillWordSections } from '../services/aiWordWriter.js';
import * as brain from '../services/aiBrain.js';
import { checkImport } from '../services/aiImport.js';
import { voiceInfo, transcribe, speak } from '../services/aiVoice.js';
import { askerContext, isDev } from '../services/devOnly.js';

const router = Router();
// 1.9.43: Gemini's live reading knows whether the developer is asking (test folders)
router.use((req, _res, next) => askerContext.run({ dev: isDev(req) }, next));
const isVercel = !!(process.env.VERCEL || process.env.VERCEL_ENV || process.env.NOW_REGION);

// Same guard style as processes.js / settings.js — requireAuth already ran in
// server.js, so req.user is populated here.
function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
  next();
}

router.use(requireAdmin);

// 1.9.20: the developer's switches (services/aiFeatures.js). The panel asks what is on; a feature
// switched off is refused here too, not only hidden.
router.get('/features', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(await featuresFor(req.user));
});
// 1.9.25: the developer's own words for the quick commands (services/quickWords.js)
router.get('/quick-words', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(await readQuickWords());
});
const OFF = { error: 'Bu funksiya developer tərəfindən söndürülüb.', code: 'feature-off' };
router.use(async (req, res, next) => {
  const f = await featuresFor(req.user);
  req.aiFeatures = f;
  if (!f.gemini) return res.status(403).json({ error: 'Gemini developer tərəfindən söndürülüb.', code: 'feature-off' });
  const p = req.path, m = req.method;
  if (p === '/limits' && !f.usage) return res.status(403).json(OFF);
  if (p === '/chats' && m === 'GET' && !f.history) return res.status(403).json(OFF);
  if (p === '/voice/hear' && !f.voice && !f.wake) return res.status(403).json(OFF);
  if (p === '/voice/speak' && !f.speak) return res.status(403).json(OFF);
  if ((p === '/learn' || p.startsWith('/lessons')) && !f.learn) return res.status(403).json(OFF);
  next();
});

/**
 * GET /api/ai/limits
 * Which provider is live, its published free-tier limits, and how much this
 * server instance has used. (Kept for the usage panel.)
 */
router.get('/limits', async (_req, res) => {
  const name = pickProvider();
  let stored = null;
  try { stored = await readUsage(); } catch { /* storage down */ }
  res.json({
    enabled: !!name,
    active: name ? providerInfo(name) : null,
    providers: allProviders(),
    usage: getUsage(),          // this server instance only
    stored,                     // saved in data/ai/usage.json — all PCs, survives restarts
    usageNote: 'Sayğaclar data/ai/usage.json faylında saxlanılır — bütün kompüterlərdə eynidir. Bir model cavab verməsə, növbəti model avtomatik sınanır.'
  });
});

/**
 * GET /api/ai/diag
 * Live check: which keys this deployment has, and what each provider really
 * answers to a one-word request. Shown in the panel when the chat fails, so
 * "works on the server but not on Vercel" has a visible reason.
 */
router.get('/diag', async (_req, res, next) => {
  try { res.json(await diagnose()); } catch (e) { next(e); }
});

/* ---------------- chat history (data/ai/) ---------------- */
router.get('/chats', async (_req, res, next) => {
  try { res.json(await listChats()); } catch (e) { next(e); }
});
router.get('/chats/:id', async (req, res, next) => {
  try {
    const c = await readChat(req.params.id);
    if (!c) return res.status(404).json({ error: 'Söhbət tapılmadı' });
    res.json(c);
  } catch (e) { next(e); }
});
router.put('/chats/:id', async (req, res, next) => {
  try { res.json(await saveChat(req.params.id, req.body || {}, req.user?.username)); }
  catch (e) { if (e.status) return res.status(e.status).json({ error: e.message }); next(e); }
});
router.delete('/chats/:id', async (req, res, next) => {
  try { res.json(await hideChat(req.params.id, req.user?.username)); }
  catch (e) { if (e.status) return res.status(e.status).json({ error: e.message }); next(e); }
});
// An original file from an earlier chat (preview on another PC).
router.get('/files/:hash', async (req, res, next) => {
  try {
    const kind = req.query.kind === 'pdf' ? 'pdf' : 'image';
    const mime = kind === 'pdf' ? 'application/pdf' : String(req.query.mime || 'image/png');
    if (!validHash(req.params.hash)) return res.status(400).json({ error: 'Yanlış fayl' });
    const buf = await loadChatFile(req.params.hash, kind, mime);
    if (!buf) return res.status(404).json({ error: 'Fayl tapılmadı' });
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.end(buf);
  } catch (e) { next(e); }
});

/* ---------------- voice chat (1.9.9): Gemini hears, ElevenLabs speaks ---------------- */
router.get('/voice', (req, res) => res.json(voiceInfo()));
router.post('/voice/hear', express.raw({ type: () => true, limit: '15mb' }), async (req, res) => {
  try { res.json(await transcribe(req.body, req.headers['content-type'])); }
  catch (e) { res.status(e.status || 502).json({ error: e.message }); }
});
router.post('/voice/speak', async (req, res) => {
  try {
    const { audio, chars } = await speak(req.body?.text);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('X-Spoken-Chars', String(chars));
    res.setHeader('Cache-Control', 'no-store');
    res.end(audio);
  } catch (e) { res.status(e.status || 502).json({ error: e.message, code: e.code || null }); }
});

/* ---------------- Word files ALM-AI made: kept on the server, downloadable again ---------------- */
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
router.post('/outputs', express.raw({ type: () => true, limit: '60mb' }), async (req, res, next) => {
  try {
    let name = 'Proses.docx';
    try { name = decodeURIComponent(String(req.headers['x-file-name'] || name)); } catch { /* keep default */ }
    const chatId = validId(req.headers['x-chat-id']) ? String(req.headers['x-chat-id']) : null;
    res.json(await saveOutput(req.body, { name, user: req.user?.username, chatId }));
  } catch (e) { if (e.status) return res.status(e.status).json({ error: e.message }); next(e); }
});
router.get('/outputs/:hash', async (req, res, next) => {
  try {
    const f = await loadOutput(req.params.hash);
    if (!f) return res.status(404).json({ error: 'Fayl tapılmadı' });
    res.setHeader('Content-Type', DOCX);
    res.setHeader('Content-Disposition', `attachment; filename="document.docx"; filename*=UTF-8''${encodeURIComponent(f.name)}`);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.end(f.buf);
  } catch (e) { next(e); }
});

/**
 * GET /api/ai/models[?fresh=1]
 * Every model the configured keys can use, fetched live from the providers.
 */
router.get('/models', async (req, res, next) => {
  try {
    const name = pickProvider();
    const groups = name ? await allModels({ fresh: req.query.fresh === '1' }) : [];
    const def = name ? parseModelId('') : null;
    res.json({
      enabled: !!name,
      // "auto" = try every model in turn until one answers (see aiProvider.js)
      defaultModel: name ? 'auto' : null,
      autoFirst: def ? `${def.provider}:${def.model}` : null,
      groups,
      // Vercel functions reject request bodies over ~4.5MB; the own server
      // takes 30MB (express.json limit in server.js).
      maxRequestBytes: isVercel ? 4 * 1024 * 1024 : 28 * 1024 * 1024,
      where: isVercel ? 'vercel' : 'server'
    });
  } catch (e) { next(e); }
});

/* ------------------------------------------------------------------ */

const KINDS = new Set(['image', 'pdf', 'text', 'note']);
const MAX_ATT_PER_MSG = 12;
const MAX_TEXT = 200000;

function cleanAttachment(a) {
  if (!a || !KINDS.has(a.kind)) return null;
  const out = { kind: a.kind, name: String(a.name || 'fayl').slice(0, 200) };
  if (a.source) out.source = String(a.source).slice(0, 20);
  if (validHash(a.hash)) out.hash = a.hash;
  if (a.kind === 'image') {
    if (typeof a.data !== 'string' || !a.data) return null;
    out.mime = /^image\/(png|jpe?g|webp|gif|heic|heif)$/i.test(a.mime || '') ? a.mime : 'image/png';
    out.data = a.data;
  } else if (a.kind === 'pdf') {
    if (typeof a.data === 'string' && a.data) out.data = a.data;
    out.pageCount = Number(a.pageCount) || (Array.isArray(a.pages) ? a.pages.length : 0);
    out.pages = (Array.isArray(a.pages) ? a.pages : []).slice(0, 60).map((p, i) => ({
      n: Number(p?.n) || i + 1,
      text: String(p?.text || '').slice(0, 20000),
      ...(typeof p?.image === 'string' && p.image ? { image: p.image } : {})
    }));
    if (!out.data && !out.pages.length) return null;
  } else {
    out.text = String(a.text || '').slice(0, MAX_TEXT);
    if (a.kind === 'note' && (a.fileKind === 'pdf' || a.fileKind === 'image')) {
      out.fileKind = a.fileKind;
      if (a.mime) out.mime = String(a.mime).slice(0, 40);
    }
    if (!out.text.trim() && !out.hash) return null;
  }
  return out;
}

// Keep every original file the admin sends (data/ai/files/), so the chat
// still works from another PC or after a refresh.
async function storeFiles(messages) {
  const jobs = [];
  for (const m of messages) {
    for (const a of m.attachments || []) {
      if (a.hash && a.data && (a.kind === 'pdf' || a.kind === 'image') && a.source !== 'preview') {
        jobs.push(saveChatFile(a.hash, a.kind, a.mime || (a.kind === 'pdf' ? 'application/pdf' : 'image/png'), a.data));
      }
    }
  }
  await Promise.allSettled(jobs);
}

// A file that came back only as a note (old chat, other PC, too big for the
// request) is loaded from data/ai/files/ for the two newest turns that had
// files, so the model really sees it again.
async function rehydrate(messages) {
  let turns = 0;
  for (let i = messages.length - 1; i >= 0 && turns < 2; i--) {
    const m = messages[i];
    if (m.role !== 'user' || !m.attachments?.length) continue;
    turns++;
    m.attachments = await Promise.all(m.attachments.map(async a => {
      if (a.kind !== 'note' || !a.hash || !a.fileKind) return a;
      const mime = a.fileKind === 'pdf' ? 'application/pdf' : (a.mime || 'image/png');
      const buf = await loadChatFile(a.hash, a.fileKind, mime);
      if (!buf) return a;
      const data = buf.toString('base64');
      return a.fileKind === 'pdf'
        ? { kind: 'pdf', name: a.name, hash: a.hash, data, pageCount: 0, pages: a.text ? [{ n: 1, text: a.text }] : [] }
        : { kind: 'image', name: a.name, hash: a.hash, mime, data };
    }));
  }
}

function cleanMessages(messages) {
  return messages
    .filter(m => m && (typeof m.content === 'string' || Array.isArray(m.attachments)))
    .slice(-40)
    .map(m => {
      const role = m.role === 'assistant' ? 'assistant' : 'user';
      const out = { role, content: String(m.content || '').slice(0, 120000) };
      if (role === 'user' && Array.isArray(m.attachments)) {
        const atts = m.attachments.slice(0, MAX_ATT_PER_MSG).map(cleanAttachment).filter(Boolean);
        if (atts.length) out.attachments = atts;
      }
      return out;
    })
    .filter(m => m.content.trim() || m.attachments?.length)
    // Providers want user/assistant turns to alternate and to start with the
    // user — merge neighbours of the same role (e.g. after a failed turn).
    .reduce((acc, m) => {
      const prev = acc[acc.length - 1];
      if (!prev && m.role === 'assistant') return acc;
      if (prev && prev.role === m.role) {
        prev.content = [prev.content, m.content].filter(Boolean).join('\n\n');
        if (m.attachments) prev.attachments = [...(prev.attachments || []), ...m.attachments];
        return acc;
      }
      acc.push(m);
      return acc;
    }, []);
}

/**
 * POST /api/ai/chat
 * body: { messages:[{role, content, attachments?}], context, model?, thinking?, stream? }
 *   stream=false -> JSON { reply, ask, actions, attachmentNotes, title, meta }
 *   stream=true  -> text/event-stream:
 *       event: delta    {t}            raw model text (JSON being written)
 *       event: thought  {t}            reasoning summary (Gemini / reasoning models)
 *       event: status   {type,...}     e.g. failover to another model
 *       event: reset    {}             discard streamed text (failover mid-stream)
 *       event: done     {reply, ask, actions, attachmentNotes, title, meta}
 *       event: error    {error}
 */
router.post('/chat', async (req, res, next) => {
  const startedAt = Date.now();
  const feat = req.aiFeatures || {};
  let { messages, context, model, thinking, stream, chatId } = req.body || {};
  // switched off by the developer: Dərin, model choice, attachments
  if (!feat.deep) thinking = 'low';
  else if (feat.show && feat.show.deep === false) thinking = 'high';     // hidden but working: always Dərin
  if (!feat.model || (feat.show && feat.show.model === false)) model = 'auto';
  if (!feat.attach && !feat.snapshot && Array.isArray(messages)) messages = messages.map(m => (m && m.attachments ? { ...m, attachments: undefined } : m));
  // İş Axışları not readable for Gemini: the page's diagram data is not sent to it either (1.9.21)
  if (feat.diagramsRead === false && context && typeof context === 'object') context = { view: context.view, note: 'İş Axışlarını oxumaq developer tərəfindən söndürülüb.' };
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'messages tələb olunur' });
  }
  const clean = cleanMessages(messages);
  if (!clean.length || clean[clean.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'Son mesaj istifadəçidən olmalıdır' });
  }

  // ---- SSE plumbing (no-op in JSON mode) ----
  if (stream) {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
  }
  // Home number of a diagram ("2.1"): the admin knows diagrams by it, not by the internal id
  const ctxNo = new Map((context?.processes || []).filter(p => p?.no).map(p => [String(p.id), String(p.no)]));
  const numberOf = id => ctxNo.get(String(id)) || brain.numberOf(id) || '';
  const send0 = (event, data) => {
    if (!stream || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  const send = (event, data) => {
    if (event === 'status' && data && data.id != null && data.id !== 'frame' && data.no == null) data = { ...data, no: numberOf(data.id) || null };
    send0(event, data);
  };
  // Keep proxies (IIS/nginx) from closing an idle stream while the model thinks.
  const ping = stream ? setInterval(() => { if (!res.writableEnded) res.write(': ping\n\n'); }, 10000) : null;

  // Headers go out first, so a slow database (cold Vercel function + Mongo)
  // shows up as "thinking" in the panel instead of a silent wait.
  if (stream) send('status', { type: 'prepare' });

  try { await storeFiles(clean); } catch (e) { console.warn('[ai] storeFiles failed:', e.message); }
  try { await rehydrate(clean); } catch (e) { console.warn('[ai] rehydrate failed:', e.message); }

  const level = thinking === 'high' ? 'high' : 'low';
  const user = req.user?.username || null;
  const track = (out, ok, err) => recordUsage({
    user, ok,
    provider: out?.provider, model: out?.model,
    tokensIn: out?.tokensIn, tokensOut: out?.tokensOut,
    attempts: out?.attempts || err?.attempts || []
  });
  const ctl = new AbortController();
  // Client hit "Dayandır" or closed the panel → stop paying for tokens.
  // Only a really gone client counts: some hosts emit 'close' on the request
  // side early, which used to cancel a perfectly good answer.
  res.on('close', () => {
    if (res.writableFinished) return;
    if (res.destroyed || req.socket?.destroyed || !res.writable) ctl.abort();
  });

  // ---- what the assistant has learned + the most similar team diagrams ----
  const last = clean[clean.length - 1];
  const query = [
    last.content,
    context?.diagram?.title,
    ...(last.attachments || []).map(a => (a.kind === 'pdf' ? (a.pages || []).map(p => p.text).join(' ') : a.text || '')).map(t => String(t || '').slice(0, 4000))
  ].filter(Boolean).join(' ');
  let knowledge = '', examples = [];
  try { knowledge = await promptKnowledge(); } catch (e) { console.warn('[ai] knowledge:', e.message); }
  // "#55 title" read like a number the admin talks about ("4 qrupa" -> #4): show the number on the
  // admin's screen first, the id only as the key for read_diagram
  knowledge = String(knowledge || '').replace(/^#(\d+) (.*)$/gm, (m, id, rest) => {
    const no = numberOf(id);
    return `- ${no ? `[nömrə ${no}] ` : ''}${rest} (processId ${id})`;
  });
  // own server: the folder map and the AI's own notes from ai-brain/
  try { const b = brain.promptText(); if (b) knowledge = [knowledge, b].filter(Boolean).join('\n\n'); } catch { /* optional */ }
  // 1.9.15: everything else in the panel (Normativ Sənədlər, Şablonlar, Vəzifə Təlimatları, hesabat tables,
  // comments, statuses), with the asking user's rights: Gemini reads them with read_data to answer questions
  try {
    const cat = await catalogText(req.user, { feat });
    if (cat) knowledge = [knowledge, `=== PANELİN BÜTÜN BÖLMƏLƏRİ (sual üçün "read_data" ilə oxu) ===\n${cat}`].filter(Boolean).join('\n\n');
  } catch (e) { console.warn('[ai] catalog:', e.message); }
  { const note = offNote(feat); if (note) knowledge = [knowledge, note].filter(Boolean).join('\n\n'); }
  // worked examples only when a diagram is being built / converted — not for small talk
  const building = (last.attachments || []).some(a => a.kind === 'pdf' || a.kind === 'image')
    || /(qur|yarat|köçür|çevir)(?!ma|mə)|bənzər diaqram|oxşar diaqram|nümunə götür|build|create|generate|convert/i.test(last.content || "");
  if (building) {
    try { examples = await findExamples(query, { limit: 2, exclude: context?.diagram?.id != null ? [context.diagram.id] : [] }); } catch { examples = []; }
  }

  // Word process document: the admin's shortcuts ("X prosesini düzəlt", "1.1 prosesini düzəlt",
  // "1 qrupun prosesini düzəlt") and "... Word ..." requests. The related İş axınları go to the
  // model as SMALL plain text to write from.
  let sourcesText = '';
  let wordTargets = [];
  const wordFlows = new Map();
  // a document is being built (sent now, or a few messages ago and the admin says "fix it / again")
  // pictures the app itself takes of the open diagram (source 'preview') are not documents; document pages ('page') are
  const docKinds = a => a && a.source !== 'preview' && (a.kind === 'pdf' || a.kind === 'image' || a.kind === 'diagramfile'
    || (a.kind === 'note' && (a.fileKind === 'pdf' || a.fileKind === 'image' || /\.(pdf|vsdx?|png|jpe?g)$/i.test(a.name || ''))));
  const docInPlay = clean.slice(-6).some(m => m.role === 'user' && (m.attachments || []).some(docKinds))
    && !/\b(word|wordu|docx|vord|reqlament)\b/i.test(last.content || '');
  {
    const msg = last.content || '';
    // a PDF / picture / Visio file sent to be BUILT, or "add it to folder 4", is never a Word document
    // unless Word is named: "düzəlt yenidən 4 qrupa əlavə et" + a PDF read 11 diagrams for a document
    const buildFrom = docInPlay;
    const placeInto = /(əlavə|elave|elavə|qoy|köçür|kocur|apar)\S*/i.test(msg)
      && /(qrup|qovluğ|qovlug|qovluq|şöbə|sobe|departament)\S*(a|ə|na|nə|ya|yə|una|ünə|ına|inə)\b/i.test(msg);
    // "3-cü qovluğu word olaraq yüklə" = the folder menu's ready report (export_folder), not a
    // document written by the model: a download ask never starts the Word writing
    const downloadAsk = /(yüklə|yukle|yüklə|endir|download|export|eksport)/i.test(msg)
      && /(pdf|json|visio|vsdx|excel|xlsx|word|wordu|docx|vord)/i.test(msg)
      && !/(hazırla|hazirla|yarat|tərtib|terib|yaz\b|yazın|düzəlt|duzelt)/i.test(msg);
    const explicitWord = !downloadAsk && /\b(word|wordu|docx|vord|reqlament)\b/i.test(msg);
    const verb = !downloadAsk && !((buildFrom || placeInto) && !explicitWord)
      && /(düzəlt|duzelt|düzəld|duzeld|hazırla|hazirla|yarat|tərtib|word|wordu|vord|docx)/i.test(msg);
    const wantsWord = explicitWord || (!((buildFrom || placeInto)) && (
      /(sənəd|reqlament)\S*\s+(yarat|hazırla|tərtib)/i.test(msg)
      || /(proses|porses|prses)\S*\s+(düzəlt|duzelt|düzəld|duzeld|hazırla|hazirla)/i.test(msg)));
    let targets = [];
    try { targets = resolveWordTargets(msg, context); } catch (e) { console.warn('[ai] targets:', e.message); }
    const bareTitle = targets.length === 1 && targets[0].kind === 'diagram' && msg.length <= targets[0].name.length + 14;
    if ((targets.length && (verb || wantsWord)) || bareTitle) {
      try {
        const r = await sourcesForTargets(targets);
        r.read.forEach(f => send('status', { type: 'read', id: f.id, title: f.title }));
        sourcesText = r.text;
        // put the Home number next to each id, so the model can name diagrams the way the admin does
        for (const id of targets.flatMap(t => t.diagramIds)) {
          const no = numberOf(id);
          if (no) sourcesText = sourcesText.split(`#${id} "`).join(`#${id} [nömrə ${no}] "`);
        }
        const memo = brain.notesFor(targets.flatMap(t => t.diagramIds));
        if (memo) sourcesText += `\n\n=== SƏNİN BU DİAQRAMLAR HAQQINDA ÖZ QEYDLƏRİN (ai-brain) ===\n${memo}`;
        wordTargets = targets;
        r.flows.forEach((f, id) => wordFlows.set(id, f));
      } catch (e) { console.warn('[ai] word sources:', e.message); }
    } else if (wantsWord) {
      try {
        const found = await findSources(msg, { limit: 3, include: [context?.diagram?.id] });
        for (const f of found) { send('status', { type: 'read', id: f.id, title: f.title }); if (f.flow) wordFlows.set(String(f.id), f.flow); }
        sourcesText = found.map(f => f.text).join('\n\n');
      } catch (e) { console.warn('[ai] sources:', e.message); }
    }
  }

  // a spoken question gets a quick answer: no long thinking, and no model may hold it up for minutes
  // (1.9.18: "what can you do" took 2 minutes while busy models were tried one after another)
  const quick = context?.voice ? { thinking: 'low', deadlineMs: 45000, attemptMs: 20000 } : { thinking: level };
  const ask = (system, msgs) => askLLM({
    system, messages: msgs, model, ...quick, signal: ctl.signal,
    ...(stream ? {
      onDelta: t => send('delta', { t }),
      onThought: t => send('thought', { t }),
      onReset: () => send('reset', {}),
      onStatus: st => send('status', st)
    } : {})
  });

  try {
    if (stream) send('status', { type: 'start', model: model || null });
    let msgs = clean;
    let toolResults = '';
    let parsed = null, out = null;
    let tokensIn = 0, tokensOut = 0;
    const attempts = [];
    const readIds = new Set();
    const dataReads = new Set();      // read_data already answered this turn
    let lintProblems = [], lintRounds = 0;

    for (let round = 0; round < 4; round++) {
      let system = buildSystemPrompt(context, { knowledge, examples, toolResults, sources: sourcesText });
      // voice chat: the "reply" is read aloud, so it is short and spoken, the actions stay as always
      if (context?.voice) {
        system += '\n\nSƏSLİ SÖHBƏT: admin səslə danışır və "reply" ona səslə oxunacaq. "reply"-i qısa (1-3 cümlə), '
          + 'danışıq dilində yaz: siyahı, cədvəl, markdown, ulduz, nömrələnmiş sətirlər YAZMA, rəqəmləri sözlə oxunacaq kimi sadə yaz. '
          + 'Əməliyyat təklif edirsənsə, sonda "Təsdiq edirsiniz?" de: admin "bəli" deyəndə əməliyyat icra olunur. '
          + 'Danışılan mətn səsdən tanınıb: kiçik tanınma səhvlərini mənasına görə düzəlt (diaqram, qovluq adlarını siyahıdakı ən yaxın adla tut).';
      }
      out = await ask(system, msgs);
      tokensIn += out.tokensIn || 0; tokensOut += out.tokensOut || 0;
      attempts.push(...(out.attempts || []));
      await track(out, true);
      try {
        parsed = parseModelJson(out.text);
      } catch {
        // A folder's Word document was asked for: a broken plan answer does not matter, the server makes the
        // document itself below (every part is written by its own calls). No retries, no error.
        if (wordTargets.length) {
          console.warn('[ai] word: plan answer unreadable' + (out.truncated ? ' (cut off)' : '') + ', the server makes the document');
          parsed = { reply: '', ask: null, actions: [] };
          send('reset', {});
          break;
        }
        // Not valid JSON → never show it; ask once more for the same answer as JSON.
        if (round >= 2) throw Object.assign(new Error('AI cavabı oxuna bilmədi (format xətası). Yenidən cəhd edin.'), { status: 502 });
        send('reset', {});
        send('status', { type: 'retry', reason: 'json' });
        msgs = [...clean, { role: 'assistant', content: String(out.text).slice(0, 20000) },
          { role: 'user', content: '[Sistem: əvvəlki cavabın etibarlı JSON deyildi. Eyni cavabı YALNIZ bir etibarlı JSON obyekti kimi yenidən yaz — başqa heç nə.]' }];
        continue;
      }

      if (feat.diagramsRead === false && parsed.actions) parsed.actions = parsed.actions.filter(a => a.type !== 'read_diagram');
      // read_diagram tool: open the requested diagrams and continue
      let reads = (parsed.actions || []).filter(a => a.type === 'read_diagram' && a.processId != null && !readIds.has(String(a.processId))).slice(0, 3);
      // read_data tool (1.9.15): a file of another section, a hesabat table, comments, a search
      const dataAsks = (parsed.actions || []).filter(a => a.type === 'read_data' && !dataReads.has(JSON.stringify([a.section, a.id, a.kind, a.page, a.processId, a.query]))).slice(0, 3);
      // building from a document: the document is the source, other diagrams are not read
      if (reads.length && docInPlay) {
        parsed.actions = (parsed.actions || []).filter(a => a.type !== 'read_diagram');
        reads = [];
      }
      if ((reads.length || dataAsks.length) && round < 3) {
        const got = [];
        for (const r of reads) {
          readIds.add(String(r.processId));
          const d = await readDiagramCompact(r.processId).catch(() => null);
          let more = '';
          if (d) { try { more = await diagramDetails(r.processId, req.user, { comments: canRead(feat, 'comments'), hesabat: canRead(feat, 'hesabat') }); } catch { /* optional */ } }
          got.push(d ? `#${r.processId} "${d.title}":\n${JSON.stringify(d).slice(0, 12000)}${more ? `\n${more.slice(0, 8000)}` : ''}` : `#${r.processId}: tapılmadı`);
          send('status', { type: 'read', id: r.processId, title: d?.title || null });
        }
        if (got.length) toolResults += `\n=== OXUDUĞUN DİAQRAMLAR (read_diagram nəticəsi) ===\n${got.join('\n\n')}\n`;
        const data = [];
        for (const a of dataAsks) {
          dataReads.add(JSON.stringify([a.section, a.id, a.kind, a.page, a.processId, a.query]));
          send('status', { type: 'read', kind: String(a.section || ''), id: `data:${dataReads.size}`, title: a.section === 'search' ? `Axtarış: ${a.query || ''}` : null });
          let r;
          try { r = await readOne(req.user, a, { feat }); } catch (e) { r = { title: String(a.section || ''), text: `Oxuna bilmədi: ${e.message}` }; }
          send('status', { type: 'read', kind: r.kind || String(a.section || ''), id: `data:${dataReads.size}`, title: r.title });
          data.push(`--- ${r.title} ---\n${r.text}`);
        }
        if (data.length) toolResults += `\n=== OXUDUĞUN MƏLUMAT (read_data nəticəsi) ===\n${data.join('\n\n')}\n`;
        send('reset', {});
        msgs = clean;
        continue;
      }

      // Self-check: invented folder ids, refs used before they exist, wrong
      // counts ("20 qovluq" but 12 made)… go back to the model once or twice
      // instead of letting a folder land in the wrong place.
      lintProblems = lintActions((parsed.actions || []).filter(a => a.type !== 'read_diagram' && a.type !== 'read_data'), context, last.content);
      // 2.2.15: an answer cut off at the length limit loses its last part (the arrows of a long diagram)
      if (out.truncated && (parsed.actions || []).some(a => a.type === 'create_diagram' || a.type === 'generate_diagram')) {
        lintProblems.unshift('Cavab uzunluq limitinə görə KƏSİLDİ — diaqramın sonu (oxlar) itdi. "general" və "risks" mətnlərini qısalt (hər biri ən çox 1 qısa cümlə) və TAM cavabı (bütün nodes VƏ edges) yenidən yaz.');
      }
      if (lintProblems.length && lintRounds < 2 && round < 3) {
        lintRounds++;
        send('reset', {});
        send('status', { type: 'retry', reason: 'lint', problems: lintProblems.slice(0, 6) });
        msgs = [...clean, { role: 'assistant', content: String(out.text).slice(0, 30000) },
          { role: 'user', content: '[Sistem yoxlaması: təklif etdiyin əməliyyatlarda səhv var — istifadəçiyə hələ göstərilməyib]\n' +
            lintProblems.slice(0, 20).map(p => '- ' + p).join('\n') +
            '\nHamısını düzəlt və TAM cavabı (reply + bütün actions) yenidən YALNIZ JSON kimi qaytar. Lazımi qovluq tapılmırsa "ask" ilə soruş.' }];
        continue;
      }
      break;
    }

    parsed.actions = (parsed.actions || []).filter(a => a.type !== 'read_diagram' && a.type !== 'read_data');
    // switched off by the developer (per section, 1.9.21): such actions are dropped and the answer says why
    {
      const { kept, dropped } = allowedActions(parsed.actions, feat);
      parsed.actions = kept;
      if (dropped.length) {
        const note = 'Bunu edə bilmirəm: bu əməliyyat üçün icazə yoxdur (developer söndürüb).';
        parsed.reply = parsed.reply ? `${parsed.reply}\n\n${note}` : note;
      }
    }
    if (stream) send('status', { type: 'phase', phase: 'plan-done' });

    // Word documents: every diagram of the asked folder/group goes in (the model may
    // drop some), then each İş axını is read in full and written on its own:
    // 2 clauses × 5 sentences per İş axını + its rows of the steps table.
    // The admin asked for a folder's Word document, but the plan answer came back cut off or without the
    // document (a long answer with many diagrams can break): the server makes the document for each folder
    // itself. Every part of it is written below by its own small calls, so nothing depends on that one answer.
    if (wordTargets.length && !parsed.actions.some(a => a.type === 'create_word_doc')) {
      const initials = n => String(n || '').split(/\s+/).filter(w => w.length > 2).map(w => w[0]).join('').toLocaleUpperCase('az').slice(0, 5) || 'PRC';
      for (const t of wordTargets) {
        const titles = t.diagramIds.map(id => (context?.processes || []).find(p => String(p.id) === String(id))?.title || wordFlows.get(String(id))?.title).filter(Boolean);
        parsed.actions.push({
          type: 'create_word_doc',
          title: `${t.name || t.label} fəaliyyətinin təşkili prosesi`.toLocaleUpperCase('az'),
          code: `ALC-IMS-PRC-${initials(t.name)}-1/1`,
          processIds: t.diagramIds.slice(),
          preparedBy: '', purpose: [], audience: '', responsibility: [],
          scope: titles.map((x, i) => `${String(x).toLocaleLowerCase('az').replace(/\s*üzrə iş axını\s*$/, '').replace(/[.;]+$/, '')}${i === titles.length - 1 ? '.' : ';'}`),
          definitions: [], abbreviations: [], inputs: [], outputs: [], records: [], monitoring: [], steps: [], sections: []
        });
      }
      const cut = parsed.reply && !/[.!?)»"]\s*$/.test(parsed.reply.trim());
      if (!parsed.reply || cut) parsed.reply = wordTargets.map(t => `${t.label}: ${t.diagramIds.length} iş axını bir Word sənədində hazırlanır.`).join('\n');
      parsed.ask = null;
      console.warn('[ai] word: plan answer had no document, made by the server for', wordTargets.map(t => t.label).join(', '));
    }
    const wordActs = parsed.actions.filter(a => a.type === 'create_word_doc');
    if (wordActs.length) {
      const known = new Set((context?.processes || []).map(p => String(p.id)));
      wordFlows.forEach((_f, id) => known.add(String(id)));
      // One folder/group = ONE document (the owner's rule). If the model split a target into several
      // documents, merge them back: the first keeps its frame, the others add their rows.
      const separateAsked = /(?<![\p{L}])(ayrı|ayrıca|ayrı-ayrı|hər biri|hərəsi)(?![\p{L}])/u.test(String(last.content || '').toLocaleLowerCase('az'));
      if (wordTargets.length && !separateAsked) {
        const owner = a => {
          const ids = (Array.isArray(a.processIds) ? a.processIds : []).map(String);
          let best = -1, hit = 0;
          wordTargets.forEach((t, k) => { const h = t.diagramIds.filter(x => ids.includes(String(x))).length; if (h > hit) { hit = h; best = k; } });
          return best >= 0 ? best : (wordTargets.length === 1 ? 0 : -1);
        };
        const byTarget = new Map();
        for (const a of wordActs) { const k = owner(a); if (k < 0) continue; if (!byTarget.has(k)) byTarget.set(k, []); byTarget.get(k).push(a); }
        const drop = new Set();
        let merged = 0;
        byTarget.forEach((acts, k) => {
          if (acts.length < 2) return;
          const [main, ...rest] = acts;
          const uniq = (arr, key) => { const seen = new Set(); return arr.filter(x => { const v = key(x); if (!v || seen.has(v)) return false; seen.add(v); return true; }); };
          const norm = v => String(v || '').toLocaleLowerCase('az').replace(/\s+/g, ' ').trim();
          const all = f => acts.flatMap(x => (Array.isArray(x[f]) ? x[f] : []));
          main.scope = uniq(all('scope'), norm);
          main.responsibility = uniq(all('responsibility'), norm);
          main.definitions = uniq(all('definitions'), d => norm(d?.term));
          main.abbreviations = uniq(all('abbreviations'), d => norm(d?.abbr));
          main.inputs = uniq(all('inputs'), r => norm(r?.input));
          main.outputs = uniq(all('outputs'), r => norm(r?.output));
          main.records = uniq(all('records'), r => norm(r?.info));
          main.monitoring = uniq(all('monitoring'), r => norm(r?.area));
          const name = String(wordTargets[k].name || '').trim();
          if (name) main.title = `${name} fəaliyyətinin təşkili prosesi`.toLocaleUpperCase('az');
          rest.forEach(x => drop.add(x));
          merged += rest.length;
        });
        if (drop.size) {
          parsed.actions = parsed.actions.filter(a => !drop.has(a));
          wordActs.splice(0, wordActs.length, ...wordActs.filter(a => !drop.has(a)));
          parsed.reply = `${parsed.reply || ''}\n\nQeyd: bir qrup bir sənəd olmalıdır, ona görə ${merged + byTarget.size} hissə TƏK Word sənədində birləşdirildi (qrupun bütün iş axınları ilə).`.trim();
        }
      }
      const usedTargets = new Set();
      wordActs.forEach((a, i) => {
        const ids = (Array.isArray(a.processIds) ? a.processIds : []).map(String);
        let best = -1, bestHit = 0;
        wordTargets.forEach((t, k) => {
          if (usedTargets.has(k)) return;
          const hit = t.diagramIds.filter(x => ids.includes(String(x))).length;
          if (hit > bestHit) { bestHit = hit; best = k; }
        });
        if (best < 0 && wordTargets.length === wordActs.length && !usedTargets.has(i)) best = i;
        if (best < 0 && wordTargets.length === 1 && !usedTargets.size) best = 0;
        if (best >= 0) { usedTargets.add(best); a.processIds = wordTargets[best].diagramIds.slice(); }
        else a.processIds = (Array.isArray(a.processIds) ? a.processIds : []).filter(x => x != null && known.has(String(x)));
      });
      const anyFlows = wordActs.some(a => a.processIds.length);
      if (anyFlows) {
        if (stream) send('reset', {});
        // each background-of-the-request call has its own time limit, so one slow model never holds the document
        const askOne = (system, msgs, { timeoutMs } = {}) => askLLM({
          system, messages: msgs, model, thinking: 'low',
          signal: timeoutMs ? AbortSignal.any([ctl.signal, AbortSignal.timeout(timeoutMs)]) : ctl.signal,
          ...(stream ? { onStatus: st => send('status', st) } : {})
        });
        const r = await fillWordSections(wordActs, {
          flows: wordFlows,
          ask: askOne,
          // own server: sections the brain already wrote for this exact version are used as they are
          cache: brain.brainEnabled() ? { get: brain.cachedSection, put: brain.storeSection, getFrame: brain.cachedFrame, putFrame: brain.storeFrame } : null,
          // Vercel stops a function after 120 s: leave time to answer; the own server has minutes
          deadline: startedAt + (isVercel ? 105000 : 9 * 60 * 1000),
          onStatus: st => send('status', st),
          onTokens: o => { tokensIn += o.tokensIn || 0; tokensOut += o.tokensOut || 0; attempts.push(...(o.attempts || [])); track(o, true); }
        });
        if (r.notes.length) console.warn('[ai] word sections:', r.notes.join(' | '));
        const fb = wordActs.reduce((s, a) => s + (a._fallback || 0), 0);
        wordActs.forEach(a => { delete a._fallback; });
        if (fb) parsed.reply = `${parsed.reply || ''}\n\nQeyd: ${fb} iş axınının izahı AI cavab vermədiyi üçün diaqramın özündən sadə mətnlə yazıldı; yenidən istəsəniz AI ilə yazılar.`.trim();
      }
    }
    // the reply names diagrams by their Home number, never "#124"
    if (parsed.reply) {
      parsed.reply = parsed.reply
        // "1.1 Mal qəbulu ... (#10)" or "(1.1)" after a line that already starts with 1.1: drop the repeat
        .split('\n').map(line => line.replace(/\s*\((?:#(\d+)|(\d+(?:\.\d+)+))\)/g, (m, id, no) => {
          const n = no || numberOf(id);
          return n && line.includes(`${n} `) ? '' : (n ? ` (${n})` : m);
        })).join('\n')
        .replace(/#(\d+)\b/g, (m, id) => numberOf(id) || m);
    }
    if (parsed.memo?.length) { try { await brain.addNotes(parsed.memo, { user, chatId }); } catch { /* own server only */ } }
    let lessonSaved = null;
    if (parsed.lesson) {
      try { lessonSaved = await addLesson(parsed.lesson, { user, chatId }); } catch { lessonSaved = null; }
    }
    const done = {
      ...parsed,
      meta: {
        provider: out.provider,
        model: out.model,
        tokensIn, tokensOut,
        truncated: !!out.truncated,
        attempts,
        usage: getUsage(),
        limits: providerInfo(out.provider)?.limits || null,
        read: [...readIds],
        numbers: Object.fromEntries([...new Set([...readIds, ...wordFlows.keys()])].map(id => [id, numberOf(id)]).filter(([, n]) => n)),
        examples: examples.map(e => ({ id: e.id, title: e.title })),
        lessonSaved: lessonSaved ? lessonSaved.text : null,
        lint: lintProblems.length ? lintProblems.slice(0, 10) : null,
        selfChecks: lintRounds
      }
    };
    if (stream) send('done', done);
    else res.json(done);
  } catch (e) {
    if (!ctl.signal.aborted) await track(null, false, e);
    if (stream) {
      send('error', { error: e.message || 'AI cavab vermədi', status: e.status || 500, where: isVercel ? 'vercel' : 'server' });
    } else if (e.status) {
      res.status(e.status >= 400 && e.status < 600 ? e.status : 502).json({ error: e.message });
    } else {
      next(e);
    }
  } finally {
    if (ping) clearInterval(ping);
    if (stream) res.end();
  }
});

/* ---------------- what it learned (data/ai/) ---------------- */
/**
 * POST /api/ai/import-check {draft, image?, model?}
 * ALM-AI looks at a diagram converted from a Visio / JSON / Excel file (and at the picture of the
 * original page) and answers with a list of fixes; the import window applies and shows them.
 */
router.post('/import-check', async (req, res) => {
  const { draft, image, model } = req.body || {};
  if (!draft || !Array.isArray(draft.nodes)) return res.status(400).json({ error: 'draft tələb olunur' });
  const img = typeof image === 'string' && image.length < 8_000_000 ? image.replace(/^data:image\/png;base64,/, '') : null;
  const ctl = new AbortController();
  res.on('close', () => { if (!res.writableEnded) ctl.abort(); });
  try {
    const { patch, out } = await checkImport({ draft, image: img, model, signal: ctl.signal });
    recordUsage({ user: req.user?.username || null, ok: true, provider: out.provider, model: out.model, tokensIn: out.tokensIn, tokensOut: out.tokensOut, attempts: out.attempts || [] });
    res.json({ patch, model: `${out.provider}:${out.model}` });
  } catch (e) {
    recordUsage({ user: req.user?.username || null, ok: false, attempts: e.attempts || [] });
    res.status(e.status || 500).json({ error: e.message || 'Gemini cavab vermədi' });
  }
});

router.get('/learn', async (_req, res, next) => {
  try {
    const [k, lessons, log] = await Promise.all([getKnowledge().catch(() => null), listLessons(), readLog(40)]);
    res.json({
      learnedAt: k?.learnedAt || null,
      stats: k?.stats || null,
      rules: k?.rules || [],
      diagrams: (k?.index || []).length,
      lessons,
      log,
      background: !isVercel,
      brain: await brain.status().catch(() => ({ enabled: false }))
    });
  } catch (e) { next(e); }
});
router.post('/learn', async (_req, res, next) => {
  try {
    const k = await learnAll({ reason: 'manual' });
    const b = await brain.rescan().catch(() => null);
    res.json({ ok: true, learnedAt: k.learnedAt, stats: k.stats, rules: k.rules, brain: b });
  } catch (e) { next(e); }
});
router.post('/lessons', async (req, res, next) => {
  try { res.json(await addLesson(req.body?.text, { user: req.user?.username })); } catch (e) { next(e); }
});
router.delete('/lessons/:id', async (req, res, next) => {
  try { res.json(await removeLesson(req.params.id, req.user?.username)); } catch (e) { next(e); }
});

export default router;
