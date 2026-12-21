// micListener.js: one spoken turn from the microphone (1.9.9).
//
// Records while the admin talks and stops by itself after a short silence, like a person waiting
// for the other to finish. The noise of the room is measured first, so a fan or a quiet office
// does not count as speech. Resolves with the recording, or null when nobody spoke.

const SILENCE_MS = 1300;     // this long quiet after speech = the admin finished
const NO_SPEECH_MS = 25000;  // nobody spoke this long: the voice chat goes to sleep
const MAX_MS = 45000;        // one turn at most

let shared = null;           // the microphone stays open between turns (no permission prompt each time)

export async function openMic() {
  if (shared?.stream?.active) return shared;
  if (!window.isSecureContext) throw Object.assign(new Error('Mikrofon yalnız təhlükəsiz (https://) ünvanda işləyir.'), { insecure: true });
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Bu brauzer mikrofonu dəstəkləmir.');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    throw new Error(e?.name === 'NotAllowedError'
      ? 'Mikrofona icazə verilmədi. Brauzerin ünvan sətrindəki kilid nişanından mikrofona icazə verin.'
      : 'Mikrofon tapılmadı və ya açılmadı.');
  }
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  src.connect(analyser);
  shared = { stream, ctx, analyser };
  return shared;
}

export function closeMic() {
  if (!shared) return;
  try { shared.stream.getTracks().forEach(t => t.stop()); } catch { /* ignore */ }
  try { shared.ctx.close(); } catch { /* ignore */ }
  shared = null;
}

function level(analyser, buf) {
  analyser.getFloatTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / buf.length);
}

function pickMime() {
  const opts = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  return opts.find(m => window.MediaRecorder?.isTypeSupported?.(m)) || '';
}

/**
 * Listen for one turn. onLevel(0..1) feeds the orb; signal stops it (then resolves null).
 * Returns { blob, ms } or null (nobody spoke / stopped).
 */
export async function listenOnce({ onLevel, onSpeech, signal, idleMs = NO_SPEECH_MS } = {}) {
  const mic = await openMic();
  if (mic.ctx.state === 'suspended') { try { await mic.ctx.resume(); } catch { /* ignore */ } }
  const mime = pickMime();
  const rec = new MediaRecorder(mic.stream, mime ? { mimeType: mime } : undefined);
  const chunks = [];
  rec.ondataavailable = e => { if (e.data?.size) chunks.push(e.data); };
  const buf = new Float32Array(mic.analyser.fftSize);

  return new Promise(resolve => {
    const t0 = performance.now();
    let floor = 0.004, samples = 0, spoke = false, speechAt = 0, lastLoud = 0, done = false;
    const finish = (keep) => {
      if (done) return;
      done = true;
      clearInterval(tick);
      signal?.removeEventListener?.('abort', onAbort);
      rec.onstop = () => {
        if (!keep || !spoke) return resolve(null);
        resolve({ blob: new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' }), ms: Math.round(lastLoud - speechAt) });
      };
      try { rec.state !== 'inactive' ? rec.stop() : rec.onstop(); } catch { resolve(null); }
      onLevel?.(0);
    };
    const onAbort = () => finish(false);
    signal?.addEventListener?.('abort', onAbort);
    rec.start(250);
    const tick = setInterval(() => {
      const now = performance.now();
      const v = level(mic.analyser, buf);
      // the first half second: how loud the room is
      if (now - t0 < 500) { floor = (floor * samples + v) / (samples + 1); samples++; }
      const loud = v > Math.max(0.012, floor * 3.2);
      onLevel?.(Math.min(1, v / 0.12));
      if (loud) {
        if (!spoke) { spoke = true; speechAt = now; onSpeech?.(); }
        lastLoud = now;
      } else if (now - t0 > 500) {
        floor = floor * 0.98 + v * 0.02;          // the room may get quieter or louder
      }
      if (spoke && now - lastLoud > SILENCE_MS) finish(true);
      else if (!spoke && now - t0 > idleMs) finish(false);
      else if (now - t0 > MAX_MS) finish(true);
    }, 60);
  });
}

/** "bəli" / "xeyr" in the admin's words, for the confirm window. */
/** The admin ends the talk: "bitdi", "sağ ol", "bu qədər"… (a short sentence; "xeyr" alone when nothing waits) */
export function isDone(text) {
  const t = ` ${String(text || '').toLocaleLowerCase('az').replace(/[.,!?;:"“”]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  if (t.trim().split(' ').length > 6) return false;
  if (/^\s*(xeyr|yox|yoxdur|heç nə)\s*$/.test(t)) return true;
  return /\s(bitdi|bitir|bitirək|bitirdik|bağla|sağ ?ol|sağ olun|təşəkkür|təşəkkürlər|tamamdır|bu qədər|kifayətdir|başqa (heç )?nə (lazım )?deyil|hamısı bu|xudahafiz|görüşərik|that'?s all|thank you|thanks|goodbye|bye)\s/.test(t);
}

export function yesNo(text) {
  const t = ` ${String(text || '').toLocaleLowerCase('az').replace(/[.,!?;:"“”]/g, ' ')} `;
  if (/\s(xeyr|yox|ləğv|legv|imtina|lazım deyil|istəmirəm|dayan|etmə)\s/.test(t)) return 'no';
  if (/\s(bəli|beli|hə|he|həri|təsdiq|tesdiq|təsdiqlə|razıyam|ok|okey|olar|elə et|et|icra et|yarat|başla)\s/.test(t)) return 'yes';
  return null;
}
