// earcons.js: short sounds of the voice chat (1.9.12). Made in the browser (Web Audio), no files.
//   listen: two notes going up    (Gemini starts listening: speak now)
//   think:  one soft low note      (heard you, working on it)
//   speak:  one light high note    (the answer comes)
//   end:    two notes going down   (the voice chat closed)

let ctx = null;
function audio() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

// [frequency Hz, start s, length s]
const SOUNDS = {
  listen: [[784, 0, 0.13], [1175, 0.09, 0.2]],
  think: [[523, 0, 0.16]],
  speak: [[1047, 0, 0.12]],
  end: [[1047, 0, 0.12], [698, 0.09, 0.22]]
};
const VOLUME = 0.14;

/** Plays the sound; resolves when it has finished (so the microphone does not record it). */
export function earcon(kind) {
  const notes = SOUNDS[kind];
  const ac = notes && audio();
  if (!ac) return Promise.resolve();
  const t0 = ac.currentTime + 0.01;
  let end = 0;
  for (const [f, at, len] of notes) {
    const osc = ac.createOscillator();
    const soft = ac.createOscillator();      // a quiet octave above: rounder than a bare sine
    const g = ac.createGain();
    osc.type = 'sine'; soft.type = 'sine';
    osc.frequency.value = f; soft.frequency.value = f * 2;
    const sg = ac.createGain(); sg.gain.value = 0.18;
    const s = t0 + at, e = s + len;
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(VOLUME, s + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, e);
    osc.connect(g); soft.connect(sg); sg.connect(g); g.connect(ac.destination);
    osc.start(s); soft.start(s); osc.stop(e + 0.02); soft.stop(e + 0.02);
    end = Math.max(end, at + len);
  }
  return new Promise(r => setTimeout(r, Math.round(end * 1000) + 60));
}
