// aiVoice.js: voice chat with Gemini (1.9.9).
//
//   transcribe(audio) -> text   Gemini hears the admin's speech (Azerbaijani), the same GEMINI_API_KEY
//   speak(text)       -> mp3    ElevenLabs reads Gemini's answer aloud (key: Developer page or .env)
//
// The ElevenLabs key is set on the Developer page (Sistem yeniləməsi, kept in .mp-secrets/) or in
// .env. Without it (or when its monthly characters are used up) the answer stays text and the panel says so.

import fs from 'node:fs';
import path from 'node:path';
import { listModels, forgetCatalogue } from './aiProvider.js';
import { ROOT } from './updater.js';
import { httpsState } from './tlsCert.js';

// the key can be set on the developer page (kept in .mp-secrets/, never sent back to the browser,
// never in update packages or GitHub pushes) or in .env; the developer page wins
const SECRET_FILE = path.join(ROOT, '.mp-secrets', 'elevenlabs.json');
function readSecret() { try { return JSON.parse(fs.readFileSync(SECRET_FILE, 'utf8')); } catch { return {}; } }
function elevenKey() { return readSecret().key || process.env.ELEVENLABS_API_KEY || ''; }
function elevenVoice() { return readSecret().voiceId || process.env.ELEVENLABS_VOICE_ID || VOICE_DEFAULT; }

// Groq Whisper (1.9.19): writes the admin's speech down first (free key, its own limits, Azerbaijani);
// Gemini is the backup. Key from the developer page (.mp-secrets/groq.json) or GROQ_API_KEY.
const GROQ_FILE = path.join(ROOT, '.mp-secrets', 'groq.json');
function readGroq() { try { return JSON.parse(fs.readFileSync(GROQ_FILE, 'utf8')); } catch { return {}; } }
const ENV_GROQ = process.env.GROQ_API_KEY || '';          // the .env key, kept apart from the panel's
function groqKey() { return readGroq().key || ENV_GROQ; }
// the chat uses the same key: when Gemini is at its limit it can answer with Groq's models (1.9.19)
function shareGroqWithChat() {
  const k = groqKey();
  if (k) process.env.GROQ_API_KEY = k; else delete process.env.GROQ_API_KEY;
  try { forgetCatalogue('groq'); } catch { /* optional */ }
}
shareGroqWithChat();
const GROQ = () => `${process.env.GROQ_API_BASE || 'https://api.groq.com'}/openai/v1`;
const GROQ_MODEL = () => process.env.GROQ_VOICE_MODEL || 'whisper-large-v3';
let groqRestUntil = 0;

const ELEVEN = 'https://api.elevenlabs.io/v1';
const VOICE_DEFAULT = 'JBFqnCBsd6RMkjVDRZzb';      // a multilingual ElevenLabs voice
const MODEL_DEFAULT = 'eleven_v3';                  // 70+ languages, Azerbaijani among them
const MAX_SPOKEN = 700;                             // characters read aloud per answer (saves credits)

function err(msg, status = 502, code) { const e = new Error(msg); e.status = status; if (code) e.code = code; return e; }

export function voiceInfo() {
  return {
    hear: !!(process.env.GEMINI_API_KEY || groqKey()),
    speak: !!elevenKey(),
    voice: elevenVoice(),
    model: process.env.ELEVENLABS_MODEL || MODEL_DEFAULT,
    // the microphone needs a secure page: the panel's HTTPS port (tlsCert.js)
    httpsPort: httpsState.running ? httpsState.port : null
  };
}

/* ---------- developer page: the ElevenLabs key ---------- */
let usageCache = null;   // { at, data }
async function fetchUsage(key) {
  const r = await fetch(`${ELEVEN}/user/subscription`, { headers: { 'xi-api-key': key } });
  const j = await r.json().catch(() => null);
  if (r.status === 401) {
    const d = j?.detail;
    const msg = (typeof d === 'string' ? d : d?.message) || '';
    // a key may be made without the right to read its own plan: it still speaks
    if (/permission|missing/i.test(msg + ' ' + (d?.status || ''))) return { noRead: true };
    return { bad: true };
  }
  if (!r.ok) return { error: (j?.detail?.message || j?.detail || `ElevenLabs ${r.status}`) };
  return {
    tier: j.tier || null,
    used: j.character_count ?? null,
    limit: j.character_limit ?? null,
    resetAt: j.next_character_count_reset_unix ? new Date(j.next_character_count_reset_unix * 1000).toISOString() : null
  };
}

/** What the developer page shows: never the key itself, only its last 4 characters. */
export async function voiceSettings({ fresh = false } = {}) {
  const sec = readSecret();
  const key = elevenKey();
  const out = {
    hasKey: !!key,
    from: sec.key ? 'panel' : process.env.ELEVENLABS_API_KEY ? 'env' : null,
    last4: key ? key.slice(-4) : null,
    voiceId: elevenVoice(),
    voiceDefault: VOICE_DEFAULT,
    model: process.env.ELEVENLABS_MODEL || MODEL_DEFAULT,
    hear: !!(process.env.GEMINI_API_KEY || groqKey()),
    groq: (() => { const k = groqKey(); return { hasKey: !!k, from: readGroq().key ? 'panel' : ENV_GROQ ? 'env' : null, last4: k ? k.slice(-4) : null, model: GROQ_MODEL() }; })(),
    https: { port: httpsState.port, running: httpsState.running, error: httpsState.error, selfMade: httpsState.selfMade, names: httpsState.names },
    usage: null
  };
  if (key) {
    if (!fresh && usageCache && Date.now() - usageCache.at < 60000 && usageCache.key === key.slice(-6)) out.usage = usageCache.data;
    else {
      try { out.usage = await fetchUsage(key); } catch (e) { out.usage = { error: 'ElevenLabs-ə qoşulmaq olmadı: serverin internetə çıxışını yoxlayın.' }; }
      usageCache = { at: Date.now(), key: key.slice(-6), data: out.usage };
    }
  }
  return out;
}

async function checkGroq(k) {
  const r = await fetch(`${GROQ()}/models`, { headers: { Authorization: `Bearer ${k}` } });
  if (r.status === 401 || r.status === 403) return 'bad';
  return r.ok ? 'ok' : 'unknown';
}
function saveGroq(next) {
  fs.mkdirSync(path.dirname(GROQ_FILE), { recursive: true });
  fs.writeFileSync(GROQ_FILE, JSON.stringify(next, null, 2), { mode: 0o600 });
  shareGroqWithChat();
}

export async function saveVoiceSettings({ key, voiceId, remove, groqKey: gk, groqRemove } = {}) {
  // the Groq key has its own file; one call may change either key
  if (groqRemove) { const g = readGroq(); delete g.key; saveGroq(g); }
  else if (gk != null && String(gk).trim()) {
    const k = String(gk).trim();
    if (!/^[\w-]{20,200}$/.test(k)) { const e = new Error('Groq açarı düzgün görünmür: adətən "gsk_" ilə başlayır.'); e.status = 400; throw e; }
    let ok = 'unknown';
    try { ok = await checkGroq(k); } catch { /* no internet: saved, checked on use */ }
    if (ok === 'bad') { const e = new Error('Groq bu açarı qəbul etmədi. Açarı console.groq.com, API Keys bölməsindən yenidən kopyalayın.'); e.status = 400; throw e; }
    saveGroq({ ...readGroq(), key: k });
  }
  if (key == null && voiceId == null && !remove) return voiceSettings({ fresh: true });
  const cur = readSecret();
  const next = { ...cur };
  if (remove) { delete next.key; }
  else if (key != null && String(key).trim()) {
    const k = String(key).trim();
    if (!/^[\w-]{20,200}$/.test(k)) { const e = new Error('Açar düzgün görünmür: ElevenLabs açarı adətən "sk_" ilə başlayır.'); e.status = 400; throw e; }
    const u = await fetchUsage(k).catch(() => null);
    if (u?.bad) { const e = new Error('ElevenLabs bu açarı qəbul etmədi. Açarı ElevenLabs hesabından yenidən kopyalayın.'); e.status = 400; throw e; }
    next.key = k;
  }
  if (voiceId != null) {
    const v = String(voiceId).trim();
    if (v && !/^[\w-]{8,60}$/.test(v)) { const e = new Error('Səs ID-si düzgün görünmür.'); e.status = 400; throw e; }
    if (v) next.voiceId = v; else delete next.voiceId;
  }
  fs.mkdirSync(path.dirname(SECRET_FILE), { recursive: true });
  fs.writeFileSync(SECRET_FILE, JSON.stringify(next, null, 2), { mode: 0o600 });
  usageCache = null;
  return voiceSettings({ fresh: true });
}

// Which Gemini model turns speech into text (1.9.15): not one fixed name any more. The flash models
// from Google's list are tried in order; a model Google refuses ("no longer available", "not found",
// does not take audio …) is skipped from then on and the next one is used, so a retired model never
// stops the voice chat. GEMINI_VOICE_MODEL (env) is tried first when set.
let hearModel = null;
const refused = new Set();
// a model that answered "too many requests" (429) / "overloaded" (503) rests until this time (1.9.17):
// every model has its own limit, so the next one is used meanwhile
const resting = new Map();
const restingNow = m => (resting.get(m) || 0) > Date.now();
const RETIRED = /no longer available|not found|is not supported|unsupported|deprecated|not available|does not support|retired|invalid model|unknown model/i;
async function hearCandidates() {
  const list = [];
  if (process.env.GEMINI_VOICE_MODEL) list.push(process.env.GEMINI_VOICE_MODEL);
  if (hearModel) list.push(hearModel);
  try {
    const ms = await listModels('gemini');
    const ok = m => !/image|tts|live|embed|native-audio/i.test(m.id);
    for (const m of ms.filter(m => m.tier === 'flash' && ok(m))) list.push(m.id);
    for (const m of ms.filter(m => m.tier !== 'flash' && ok(m))) list.push(m.id);
  } catch { /* the list could not be fetched: the fallbacks below */ }
  list.push('gemini-flash-latest', 'gemini-2.5-flash');
  const all = [...new Set(list)].filter(m => !refused.has(m));
  const awake = all.filter(m => !restingNow(m));
  return awake.length ? awake : all;      // all resting: try anyway, the soonest first
}
// "retryDelay": "37s" in Google's answer, else a minute
function restFor(j) {
  const d = (j?.error?.details || []).find(x => x?.retryDelay)?.retryDelay;
  const s = d ? parseFloat(d) : NaN;
  return Number.isFinite(s) ? Math.min(600, Math.max(10, s)) * 1000 : 60000;
}

// Whisper sometimes "hears" these in silence or noise
const WHISPER_NOISE = /^(thank you\.?|thanks for watching!?|subtitles by.*|altyazı.*|altyazılar.*|abunə olun.*|you|\.+)$/i;
const EXT = { 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3' };

async function groqTranscribe(buf, mime, key) {
  const type = String(mime || 'audio/webm').split(';')[0];
  const form = new FormData();
  form.append('file', new Blob([buf], { type }), `speech.${EXT[type] || 'webm'}`);
  form.append('model', GROQ_MODEL());
  const lang = process.env.GROQ_VOICE_LANGUAGE ?? 'az';           // '' = let Whisper guess
  if (lang) form.append('language', lang);
  form.append('temperature', '0');
  form.append('response_format', 'json');
  // words of this panel, so they are spelt right
  form.append('prompt', 'Map-Panel, iş axını, diaqram, qovluq, Anbar logistikası, Normativ Sənədlər, Şablonlar, Vəzifə Təlimatları, hesabat, Gemini.');
  const r = await fetch(`${GROQ()}/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw err(j?.error?.message || `Groq ${r.status}`, r.status);
  const text = String(j?.text || '').trim();
  return { text: WHISPER_NOISE.test(text) ? '' : text, model: `groq:${GROQ_MODEL()}` };
}

/** The admin's speech -> text, word for word, in the language spoken (usually Azerbaijani). */
export async function transcribe(buf, mime = 'audio/webm') {
  if (!buf?.length) return { text: '' };
  // 1.9.19: Groq Whisper first (fast, free, its own limits); Gemini when Groq is missing or busy
  const gk = groqKey();
  let groqErr = null;
  if (gk && Date.now() > groqRestUntil) {
    try { return await groqTranscribe(buf, mime, gk); }
    catch (e) {
      groqErr = e;
      if (e.status === 429 || e.status >= 500 || !e.status) groqRestUntil = Date.now() + 60000;
      console.warn(`[voice] Groq: ${String(e.message).slice(0, 120)}${process.env.GEMINI_API_KEY ? ': Gemini writes it' : ''}`);
    }
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    if (groqErr) throw err(`Səs tanınmadı (Groq): ${groqErr.message}`, groqErr.status === 429 ? 429 : 502);
    throw err('Səsi tanımaq üçün açar lazımdır: Developer səhifəsində Groq açarı və ya serverdə GEMINI_API_KEY.', 503);
  }
  const body = {
    contents: [{
      role: 'user',
      parts: [
        { text: 'Bu səs yazısında danışılanı olduğu kimi, söz-söz yaz (adətən Azərbaycan dilindədir, '
          + 'Azərbaycan əlifbası ilə: ə, ı, ö, ü, ş, ç, ğ). Proses, diaqram, qovluq, addım adlarını düzgün yaz. '
          + 'Yalnız danışılan mətni qaytar, heç bir izah yazma. Danışıq yoxdursa və ya anlaşılmırsa boş cavab qaytar.' },
        { inlineData: { mimeType: String(mime).split(';')[0] || 'audio/webm', data: buf.toString('base64') } }
      ]
    }],
    generationConfig: { temperature: 0, maxOutputTokens: 2048 }
  };
  let last = null;
  for (const model of (await hearCandidates()).slice(0, 6)) {
    const url = `${process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com'}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    if (r.ok) {
      hearModel = model;
      resting.delete(model);
      const text = (j?.candidates?.[0]?.content?.parts || []).map(p => (p.thought ? '' : p.text || '')).join('').trim();
      return { text: text.replace(/^["“]|["”]$/g, '').trim(), model };
    }
    const msg = j?.error?.message || String(r.status);
    last = { msg, status: r.status };
    // a retired / unknown model, or one that does not take audio: never again, try the next one
    if (r.status === 404 || (r.status === 400 && RETIRED.test(msg)) || RETIRED.test(msg)) {
      refused.add(model);
      if (hearModel === model) hearModel = null;
      console.warn(`[voice] ${model} refused (${msg.slice(0, 120)}): trying the next model`);
      continue;
    }
    // too many requests / overloaded: this model rests, the next one is tried
    if (r.status === 429 || r.status === 503 || /quota|rate.?limit|exhaust|overload|resource has been/i.test(msg)) {
      resting.set(model, Date.now() + restFor(j));
      if (hearModel === model) hearModel = null;
      console.warn(`[voice] ${model} busy (${r.status}): trying the next model`);
      continue;
    }
    break;                                     // a key / network problem: another model will not help
  }
  if (last?.status === 429 || /quota|rate.?limit|exhaust/i.test(last?.msg || '')) {
    throw err('Səs tanınmadı: Gemini-nin limiti doldu (çox sorğu). Bir dəqiqə sonra yenidən danışın; davam edərsə gündəlik pulsuz limit bitib.', 429);
  }
  throw err(`Səs tanınmadı: ${last?.msg || 'uyğun model tapılmadı'}`, 502);
}

/** What is read aloud: the answer without markdown, lists, ids in brackets; at most MAX_SPOKEN chars. */
export function spokenText(text) {
  let t = String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*|__|[*_#>]/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length > MAX_SPOKEN) {
    const cut = t.slice(0, MAX_SPOKEN);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
    t = (end > 200 ? cut.slice(0, end + 1) : cut) + ' Qalanı ekranda yazılıb.';
  }
  return t;
}

/** Gemini's answer -> mp3 by ElevenLabs. code 'nokey' / 'quota' tell the panel to stay with text. */
export async function speak(text) {
  const key = elevenKey();
  if (!key) throw err('Səsli cavab üçün ElevenLabs açarını Developer, Sistem yeniləməsi bölməsində əlavə edin.', 503, 'nokey');
  const t = spokenText(text);
  if (!t) throw err('Oxunacaq mətn yoxdur.', 400, 'empty');
  const { voice, model } = voiceInfo();
  const r = await fetch(`${ELEVEN}/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text: t, model_id: model, language_code: 'az' })
  });
  if (!r.ok) {
    const j = await r.json().catch(() => null);
    const d = j?.detail;
    const msg = (typeof d === 'string' ? d : d?.message) || `ElevenLabs ${r.status}`;
    const status = d?.status || '';
    if (/quota|credits|limit/i.test(status + ' ' + msg)) throw err('ElevenLabs bu ayın simvol limiti bitib: cavablar yazı ilə davam edir.', 402, 'quota');
    if (r.status === 401) throw err('ElevenLabs açarı qəbul olunmadı: Developer bölməsində açarı yoxlayın.', 401, 'nokey');
    // language_code is not accepted by every model: try once without it
    if (r.status === 400 && /language/i.test(msg)) {
      const r2 = await fetch(`${ELEVEN}/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_64`, {
        method: 'POST',
        headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
        body: JSON.stringify({ text: t, model_id: model })
      });
      if (r2.ok) return { audio: Buffer.from(await r2.arrayBuffer()), chars: t.length };
    }
    throw err(`Səsli cavab alınmadı: ${msg}`, 502);
  }
  return { audio: Buffer.from(await r.arrayBuffer()), chars: t.length };
}
