// wakeAudio.js: the last few seconds of microphone sound, kept while "Hey Gemini" listens (1.9.16).
//
// Chrome's English recogniser spots "Hey Gemini" reliably but cannot write Azerbaijani. So the
// request said in the same breath ("Hey Gemini, Anbar diaqramını aç") is taken from this audio
// instead: from just before the wake word until the speaker stops, sent to Gemini (/voice/hear),
// which understands Azerbaijani. Nothing is sent before the wake word is heard; the sound stays in
// this tab's memory (8 s) and is thrown away all the time.

const KEEP_MS = 8000;

/**
 * Opens a second microphone stream with a rolling buffer.
 * Resolves to null when the browser does not allow it; the wake word then still works without it.
 */
export async function openRing() {
  let stream, ctx;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch { return null; }
  try { ctx = new AudioContext({ sampleRate: 16000 }); } catch { try { ctx = new AudioContext(); } catch { stream.getTracks().forEach(t => t.stop()); return null; } }
  const src = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(2048, 1, 1);
  const mute = ctx.createGain();
  mute.gain.value = 0;                      // processing needs an output; nothing is heard
  const chunks = [];                        // { t, d: Float32Array, rms }
  const listeners = new Set();
  proc.onaudioprocess = (e) => {
    const d = new Float32Array(e.inputBuffer.getChannelData(0));
    let s = 0;
    for (let i = 0; i < d.length; i++) s += d[i] * d[i];
    const c = { t: performance.now(), d, rms: Math.sqrt(s / d.length) };
    chunks.push(c);
    while (chunks.length && c.t - chunks[0].t > KEEP_MS) chunks.shift();
    listeners.forEach(fn => fn(c));
  };
  src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);

  // Chrome keeps a new AudioContext paused until the page is clicked once
  const wake = () => { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); };
  wake();
  window.addEventListener('pointerdown', wake, true);
  window.addEventListener('keydown', wake, true);

  return {
    get running() { return ctx.state === 'running' && chunks.length > 0; },
    rate: ctx.sampleRate,
    /**
     * Sound from `fromMs` (performance.now() time) until the speaker is quiet for a moment.
     * Resolves to a WAV Blob, or null when nothing was recorded.
     */
    captureFrom(fromMs, { silenceMs = 1300, maxMs = 12000, minMs = 900 } = {}) {
      return new Promise((resolve) => {
        const start = performance.now();
        const got = chunks.filter(c => c.t >= fromMs);
        // the room's quiet level, from what was heard before
        const levels = chunks.map(c => c.rms).sort((a, b) => a - b);
        const floor = levels.length ? levels[Math.floor(levels.length * 0.2)] : 0.005;
        const loud = Math.max(0.012, floor * 2.8);
        let lastLoud = got.some(c => c.rms > loud) ? performance.now() : start;
        const on = (c) => {
          got.push(c);
          if (c.rms > loud) lastLoud = c.t;
          const now = c.t;
          if ((now - start > minMs && now - lastLoud > silenceMs) || now - start > maxMs) {
            listeners.delete(on);
            resolve(got.length ? wav(got.map(x => x.d), ctx.sampleRate) : null);
          }
        };
        listeners.add(on);
        // the tab went to the background / audio stopped: give back what there is
        setTimeout(() => { if (listeners.has(on)) { listeners.delete(on); resolve(got.length ? wav(got.map(x => x.d), ctx.sampleRate) : null); } }, maxMs + 1500);
      });
    },
    close() {
      window.removeEventListener('pointerdown', wake, true);
      window.removeEventListener('keydown', wake, true);
      listeners.clear();
      try { proc.disconnect(); src.disconnect(); mute.disconnect(); } catch { /* already */ }
      ctx.close().catch(() => {});
      stream.getTracks().forEach(t => t.stop());
    }
  };
}

// 16-bit mono WAV
function wav(parts, rate) {
  const n = parts.reduce((a, p) => a + p.length, 0);
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 2, true);
  let o = 44;
  for (const p of parts) for (let i = 0; i < p.length; i++, o += 2) v.setInt16(o, Math.max(-1, Math.min(1, p[i])) * 0x7fff, true);
  return new Blob([buf], { type: 'audio/wav' });
}
