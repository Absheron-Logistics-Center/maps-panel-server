// VoiceMode.jsx: hands-free voice chat with Gemini (1.9.9).
//
// The admin talks; when they stop, the recording goes to the server, Gemini turns it into text and
// it is sent like a typed message. Gemini's answer is read aloud (ElevenLabs). A confirm window is
// answered by voice too: "bəli" runs the actions, "xeyr" cancels them. Then it listens again.
// Without an ElevenLabs key (or with its month used up) answers stay text, the rest still works.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mic, MicOff, X, Check, Volume2, VolumeX, Ear } from 'lucide-react';
import { aiApi } from '../../../api/aiClient.js';
import { listenOnce, closeMic, yesNo, isDone, watchVoice } from './micListener.js';
import { createRing } from './voiceRing.js';
import { earcon } from './earcons.js';
import { wakeSupported } from './wakeWord.js';
import './voice.css';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const GREETING = 'Salam! Sizə necə kömək edə bilərəm?';
let greetingAudio = null;          // the greeting is fetched once per page (it costs ElevenLabs characters)
let playCtx = null;                // measures how loud Gemini speaks, so the ring moves with its voice
function speakingMeter(audio) {
  try {
    playCtx = playCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (playCtx.state === 'suspended') playCtx.resume().catch(() => {});
    const src = playCtx.createMediaElementSource(audio);
    const an = playCtx.createAnalyser();
    an.fftSize = 512;
    src.connect(an); an.connect(playCtx.destination);
    const buf = new Float32Array(an.fftSize);
    return () => { an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.min(1, Math.sqrt(s / buf.length) / 0.18); };
  } catch { return null; }
}

const PHASE_TEXT = {
  start: 'Qoşulur…',
  paused: 'Mikrofon dayandırılıb: davam etmək üçün mikrofona toxunun',
  insecure: 'Mikrofon bu ünvanda bağlıdır',
  listen: 'Dinləyirəm, danışın…',
  hear: 'Eşitdim, yazıya çevirirəm…',
  think: 'Gemini düşünür…',
  speak: 'Gemini danışır…',
  sleep: 'Gözləyirəm: danışmaq üçün halqaya toxunun',
  error: 'Səsli söhbət dayandı'
};

/** What Gemini's answer sounds like: the reply, its question, and "Təsdiq edirsiniz?" when it waits. */
function spokenFor(m) {
  if (!m) return '';
  let t = String(m.content || '').trim();
  if (m.ask?.text) t += ` ${m.ask.text}${m.ask.options?.length ? ` Seçimlər: ${m.ask.options.slice(0, 4).join(', ')}.` : ''}`;
  if (m.actions?.length && m.actionsState === 'pending' && !/\?\s*$/.test(t)) t += ' Təsdiq edirsiniz?';
  if (m.dupes?.length) t += ' Bu adda diaqram artıq var, ekranda seçin.';
  return t.trim();
}

// which of the ring's animations each step shows (voiceRing.js)
const RING_MODE = { listen: 'listen', speak: 'speak', start: 'think', hear: 'think', think: 'think' };

/**
 * popup: opened by "Hey Gemini" (wakeWord.js): only the ring, at the top right of the page, no dimming.
 *   It closes by itself after 30 s of silence, or when the admin says they are done ("bitdi", "sağ ol").
 *   (Saying it also ends the voice chat in the panel.)
 * firstText: a promise of what was said right after the wake word ('' = nothing: greet and listen).
 */
export default function VoiceMode({ messages, busy, pending, onSend, onConfirm, onCancel, onClose, popup = false, firstText = null, wakeOn = false, onWakeToggle, speakOn = true, showMute = true }) {
  const [phase, setPhase] = useState('start');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const levelRef = useRef(0);        // 0..1: the voice that is heard right now (the admin's or Gemini's)
  const meterRef = useRef(null);     // reads Gemini's voice while it speaks
  const pausedRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const listenCtl = useRef(null);    // stops the current listening when the microphone is paused
  const ringRef = useRef(null);
  const [secs, setSecs] = useState(0);
  const [secureUrl, setSecureUrl] = useState(null);   // the panel's https address when this page is http
  const [heard, setHeard] = useState('');
  const [answer, setAnswer] = useState('');
  const [notice, setNotice] = useState('');
  const [muted, setMuted] = useState(false);

  // the loop reads the latest chat state through this ref
  const live = useRef({});
  live.current = { messages, busy, pending, onSend, onConfirm, onCancel, muted };
  const stopRef = useRef(null);      // AbortController of the whole voice chat
  const wakeRef = useRef(null);      // resolves the "sleep" wait
  const audioRef = useRef(null);     // the answer being read aloud
  const bargeRef = useRef(null);     // 1.9.27: the admin talked over the answer: listen at once
  const canSpeak = useRef(true);

  /* ---------- waiting for the chat ---------- */
  async function waitFor(test, signal, maxMs = 180000) {
    const t0 = Date.now();
    while (!signal.aborted && Date.now() - t0 < maxMs) {
      const v = test(live.current);
      if (v) return v;
      await sleep(200);
    }
    return null;
  }
  // the answer to what was just sent: the newest assistant message, finished (and its actions offered)
  const replyAfter = (len) => (s) => {
    if (s.busy) return null;
    const after = s.messages.slice(len);
    const a = [...after].reverse().find(m => m.role === 'assistant');
    const sys = [...after].reverse().find(m => m.role === 'system');
    if (a && !a.streaming && a.actionsState !== 'checking') {
      // actions offered: wait until the confirm window is really there (the live view may still draw)
      if (a.actions?.length && a.actionsState === 'pending' && !s.pending) return null;
      return a;
    }
    return sys || null;
  };
  const systemAfter = (len) => (s) => {
    if (s.busy) return null;
    return [...s.messages.slice(len)].reverse().find(m => m.role === 'system') || null;
  };

  /* ---------- speaking ---------- */
  async function say(text, signal, { greeting = false } = {}) {
    setAnswer(text);
    if (!text || live.current.muted || !canSpeak.current || !speakOn) { await sleep(600); return; }
    setPhase('speak');
    let blob;
    try { blob = greeting && greetingAudio ? greetingAudio : await aiApi.speak(text, { signal }); if (greeting) greetingAudio = blob; }
    catch (e) {
      if (signal.aborted) return;
      if (e.code === 'nokey' || e.code === 'quota') canSpeak.current = false;
      setNotice(e.message || 'Səsli cavab alınmadı: cavab yazı ilə göstərilir.');
      await sleep(600);
      return;
    }
    if (signal.aborted) return;
    await earcon('speak');
    if (signal.aborted) return;
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audioRef.current = audio;
    meterRef.current = speakingMeter(audio);
    // 1.9.27: talking over the answer stops it, and the listening starts at once (no sound, no room check)
    const barge = await watchVoice({ onSpeech: () => { bargeRef.current = { floor: barge?.floor }; audio.pause(); } });
    await new Promise(resolve => {
      const end = () => { audio.onended = null; resolve(); };
      audio.onended = end;
      audio.onerror = end;
      audio.onpause = end;                 // a tap on the circle stops it
      signal.addEventListener('abort', () => { audio.pause(); end(); }, { once: true });
      audio.play().catch(end);
    });
    barge.stop();
    if (bargeRef.current) bargeRef.current.floor = barge.floor;
    audioRef.current = null;
    meterRef.current = null;
    URL.revokeObjectURL(url);
  }

  /* ---------- the conversation ---------- */
  async function run(signal) {
    // the microphone is given only to secure pages: opened as http://<IP>, send the admin to https
    if (!window.isSecureContext) {
      let port = null;
      try { port = (await aiApi.voiceInfo())?.httpsPort || null; } catch { /* ignore */ }
      setSecureUrl(port ? `https://${window.location.hostname}:${port}${window.location.pathname}${window.location.search}` : '');
      setPhase('insecure');
      return;
    }
    // "Hey Gemini, …": what was said after the wake word is the first request
    let first = '';
    if (firstText) {
      setPhase('listen');
      earcon('listen');                                  // the ring appears: "Hey Gemini" was heard
      // the request after "Hey Gemini" is still being said / written down (wakeWord.js, at most 16 s)
      try { first = await Promise.race([firstText, sleep(17000).then(() => '')]) || ''; } catch { first = ''; }
      if (signal.aborted) return;
    }
    if (first.trim().length > 2) {
      setHeard(first);
      earcon('think');
      if (await handle(first, signal) === 'done') return;
    } else {
      // Gemini starts the conversation, like a person picking up the phone
      await say(GREETING, signal, { greeting: true });
    }
    while (!signal.aborted) {
      if (pausedRef.current) {
        setPhase('paused');
        await new Promise(r => { wakeRef.current = r; signal.addEventListener('abort', r, { once: true }); });
        wakeRef.current = null;
        continue;
      }
      setPhase('listen');
      const interrupted = bargeRef.current;
      bargeRef.current = null;
      if (!interrupted) await earcon('listen');        // played before recording, so it is not heard as speech
      if (signal.aborted) return;
      let rec = null;
      const lc = new AbortController();
      listenCtl.current = lc;
      const stopBoth = () => lc.abort();
      signal.addEventListener('abort', stopBoth, { once: true });
      try { rec = await listenOnce({ onLevel: v => { levelRef.current = v; }, signal: lc.signal, idleMs: popup ? 30000 : undefined, already: !!interrupted, floor0: interrupted?.floor }); }
      catch (e) { setNotice(e.message); setPhase('error'); return; }
      finally { signal.removeEventListener('abort', stopBoth); listenCtl.current = null; levelRef.current = 0; }
      if (signal.aborted) return;
      if (pausedRef.current) continue;
      if (!rec && popup) { finish(); return; }        // "Hey Gemini" card: 30 s of silence closes it
      if (!rec) {                                      // nobody spoke: wait for a tap
        setPhase('sleep');
        await new Promise(r => { wakeRef.current = r; signal.addEventListener('abort', r, { once: true }); });
        wakeRef.current = null;
        continue;
      }
      setPhase('hear');
      earcon('think');
      let text = '';
      try { text = (await aiApi.hear(rec.blob, { signal })).text || ''; }
      catch (e) { if (signal.aborted) return; setNotice(e.message); await sleep(1200); continue; }
      if (signal.aborted) return;
      if (!text.trim()) continue;
      setHeard(text);
      setNotice('');
      if (await handle(text, signal) === 'done') return;
    }
  }

  function finish() { earcon('end'); stopRef.current?.abort(); onClose(); }

  // one heard sentence: an answer to the confirm window, or a new request
  async function handle(text, signal) {
    const s = live.current;
    // "bitdi", "sağ ol", "bu qədər": say goodbye and close
    if (!s.pending && isDone(text)) {
      await say('Yaxşı, sağ olun!', signal);
      if (!signal.aborted) finish();
      return 'done';
    }
    // the confirm window is open: "bəli" runs it, "xeyr" closes it, anything else is a new request
    if (s.pending) {
      const yn = yesNo(text);
      if (yn === 'yes') {
        const len = s.messages.length;
        s.onConfirm();
        setPhase('think');
        const done = await waitFor(systemAfter(len), signal);
        if (signal.aborted) return;
        await say(done ? String(done.content || 'Hazırdır.') : 'Hazırdır.', signal);
        return;
      }
      if (yn === 'no') { s.onCancel(); await say('Yaxşı, ləğv etdim.', signal); return; }
      s.onCancel();
    }
    if (s.busy) { await waitFor(x => !x.busy, signal); if (signal.aborted) return; }
    const len = live.current.messages.length;
    live.current.onSend(text);
    setPhase('think');
    const reply = await waitFor(replyAfter(len), signal);
    if (signal.aborted) return;
    await say(spokenFor(reply) || 'Cavab gəlmədi.', signal);
  }

  useEffect(() => {
    const ctl = new AbortController();
    stopRef.current = ctl;
    aiApi.voiceInfo().then(i => {
      if (!i?.speak) { canSpeak.current = false; setNotice('Səsli cavab üçün ElevenLabs açarını Developer, Sistem yeniləməsi bölməsində əlavə edin: indilik cavablar yazı ilə.'); }
    }).catch(() => { /* the speak call says it later */ });
    run(ctl.signal);
    return () => { ctl.abort(); audioRef.current?.pause(); closeMic(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // the ring: it moves with the voice heard right now (voiceRing.js)
  useEffect(() => {
    let raf = 0;
    const ring = ringRef.current ? createRing(ringRef.current) : null;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const frame = () => {
      const meter = meterRef.current;
      const v = meter ? meter() : levelRef.current;
      ring?.draw(RING_MODE[phaseRef.current] || 'idle', v, still);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const tm = setInterval(() => setSecs(x => x + 1), 1000);
    return () => { cancelAnimationFrame(raf); clearInterval(tm); };
  }, []);

  useEffect(() => {
    if (!popup) return undefined;
    const key = (e) => { if (e.key === 'Escape') finish(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [popup]); // eslint-disable-line react-hooks/exhaustive-deps

  function tapStage() {
    if (phase === 'speak') { audioRef.current?.pause(); return; }
    if (phase === 'sleep') wakeRef.current?.();
  }
  function toggleMic() {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    if (next) { listenCtl.current?.abort(); audioRef.current?.pause(); }
    else wakeRef.current?.();
  }

  const mm = String(Math.floor(secs / 60)), ss = String(secs % 60).padStart(2, '0');
  const caption = phase === 'insecure' ? '' : phase === 'listen' || phase === 'hear' || phase === 'think'
    ? (heard && phase !== 'listen' ? `Siz: ${heard}` : answer || PHASE_TEXT[phase])
    : answer || PHASE_TEXT[phase];
  // "Hey Gemini": only the ring, at the top right; the page stays as it is.
  // A tap stops Gemini while it speaks, otherwise closes; confirming is by voice ("bəli" / "xeyr").
  if (popup) {
    return createPortal(
      <button className={`vsr vs-${phase}`}
        onClick={() => { if (phase === 'speak') audioRef.current?.pause(); else finish(); }}
        aria-label={phase === 'speak' ? 'Gemini-nin danışığını dayandır' : 'Gemini səsli söhbətini bağla'}>
        <canvas className="vs-ring vsr-ring" ref={ringRef} aria-hidden="true" />
        <span className="vsr-sr" aria-live="polite">{PHASE_TEXT[phase]}</span>
      </button>,
      document.body
    );
  }

  const screen = (
    <section className={`vs vs-${phase}`} aria-label="Gemini ilə səsli söhbət">
      <header className="vs-top">
        <span className="vs-title">Gemini · səsli söhbət</span>
        <span className="vs-time">{mm}:{ss}</span>
        {wakeSupported() && onWakeToggle && (
          <button className={`vs-wake ${wakeOn ? 'on' : ''}`} onClick={() => onWakeToggle(!wakeOn)} aria-pressed={wakeOn}
            title={wakeOn ? '"Hey Gemini" açıqdır: panel açıq olanda "Hey Gemini" deyin. Söndürmək üçün basın' : '"Hey Gemini" deyəndə səsli söhbət özü açılsın'}>
            <Ear size={14} /> Hey Gemini
          </button>
        )}
        {showMute && speakOn && <button className="vs-ib" onClick={() => { setMuted(v => !v); audioRef.current?.pause(); }}
          title={muted ? 'Səsli cavabı aç' : 'Səsli cavabı söndür (yalnız yazı)'} aria-pressed={muted}>
          {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>}
      </header>

      <button className="vs-stage" onClick={tapStage}
        aria-label={phase === 'speak' ? 'Gemini-nin danışığını dayandır' : phase === 'sleep' ? 'Yenidən dinlə' : PHASE_TEXT[phase]}>
        <canvas className="vs-ring" ref={ringRef} aria-hidden="true" />
      </button>

      <div className="vs-text">
        <div className="vs-state" aria-live="polite">{PHASE_TEXT[phase]}</div>
        {caption && <div className="vs-caption">{caption}</div>}
        {notice && <div className="vs-notice">{notice}</div>}
        {phase === 'insecure' && (
          <div className="vs-secure">
            <p>Brauzerlər mikrofonu yalnız təhlükəsiz (https://) ünvanda verir. Panel indi <b>{window.location.host}</b> ünvanında http ilə açılıb.</p>
            {secureUrl ? (
              <>
                <a className="vs-secure-btn" href={secureUrl}>Paneli https ilə aç</a>
                <p className="vs-secure-hint">İlk dəfə brauzer "bağlantı məxfi deyil" deyə bilər: "Ətraflı", sonra "davam et" seçin (və ya IT sertifikatı kompüterlərə quraşdırsın). Sonra yenidən daxil olub mikrofona basın.</p>
              </>
            ) : (
              <p className="vs-secure-hint">Serverdə HTTPS açıq deyil. Developer: Sistem yeniləməsi, "Gemini səsi" bölməsinə baxın.</p>
            )}
          </div>
        )}
        {pending && (
          <div className="vs-yesno">
            <button className="vs-yes" onClick={() => onConfirm()}><Check size={14} /> Bəli, təsdiq</button>
            <button className="vs-no" onClick={() => onCancel()}>Xeyr</button>
          </div>
        )}
      </div>

      <footer className="vs-btns">
        <button className={`vs-round ${paused ? 'off' : ''}`} onClick={toggleMic} aria-pressed={paused}
          title={paused ? 'Mikrofonu aç' : 'Mikrofonu dayandır'}>
          {paused ? <MicOff size={20} /> : <Mic size={20} />}
        </button>
        <button className="vs-round end" onClick={finish} title="Səsli söhbəti bitir" aria-label="Səsli söhbəti bitir">
          <X size={20} />
        </button>
      </footer>
    </section>
  );
  return screen;
}
