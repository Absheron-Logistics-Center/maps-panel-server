// voiceRing.js: the teal ring of the voice chat (1.9.12, the design the user picked).
//
// A thick ring whose colours flow inside the band. No glow, no icon, no waves around it.
//   listen: the ring bends gently with the admin's voice
//   think:  the ring stays round, a light part circles around it
//   speak:  the ring grows and thickens with Gemini's voice
//   idle:   waiting / paused / stopped: still and faded

const BASE = ['#0B4F6C', '#1F7A99', '#13A9B5', '#2DD4CF', '#5CCFE6', '#1F7A99', '#0B4F6C'];
const OVER = ['#22D3EE', '#0E7490', '#2DD4BF', '#3B9EC2', '#22D3EE'];

export function createRing(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, t = 0, rot = 0, lvl = 0, env = 0, fade = 1;

  function fit() {
    const r = canvas.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    const cw = Math.max(1, Math.round(r.width * dpr)), ch = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    W = r.width; H = r.height;
  }

  function conic(a, cx, cy, stops) {
    const g = ctx.createConicGradient ? ctx.createConicGradient(a, cx, cy) : ctx.createLinearGradient(cx - 100, cy, cx + 100, cy);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    return g;
  }

  // the band between two wavy circles
  function band(cx, cy, R, w, amp, ph) {
    const pts = [];
    for (let a = 0; a <= Math.PI * 2 + 0.001; a += 0.03) {
      const wob = (Math.sin(3 * a + t * 1.8 + ph) * 0.6 + Math.sin(5 * a - t * 2.3 + ph * 1.7) * 0.4) * amp;
      pts.push([a, R + wob]);
    }
    ctx.beginPath();
    pts.forEach(([a, r], i) => {
      const x = cx + Math.cos(a) * (r + w / 2), y = cy + Math.sin(a) * (r + w / 2);
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    });
    ctx.closePath();
    for (let i = pts.length - 1; i >= 0; i--) {
      const [a, r] = pts[i];
      const x = cx + Math.cos(a) * (r - w / 2), y = cy + Math.sin(a) * (r - w / 2);
      if (i === pts.length - 1) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  /** mode: listen | think | speak | idle; level: 0..1 (the voice heard right now); still: reduced motion */
  function draw(mode, level = 0, still = false) {
    fit();
    if (!W || !H) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const k = Math.min(W, H) / 300;            // the design is drawn for a 300 px square
    const cx = W / 2, cy = H / 2;
    let R = 74, w = 28, amp = 0, want = 1;
    if (mode === 'listen') {
      lvl += (Math.min(1, level) - lvl) * 0.25;
      amp = 3 + lvl * 8; w = 27 + lvl * 6; rot += 0.014;
    } else if (mode === 'think') {
      lvl += (0 - lvl) * 0.1;
      amp = 1; w = 26; rot += 0.08;
    } else if (mode === 'speak') {
      env += (Math.min(1, level) - env) * 0.3;
      R = 72 + env * 12; w = 26 + env * 14; amp = 1.5 + env * 2; rot += 0.02;
    } else {
      lvl *= 0.9; env *= 0.9; amp = 1; w = 26; rot += 0.004; want = 0.35;
    }
    if (still) { amp = 0; }
    fade += (want - fade) * 0.08;
    R *= k; w *= k; amp *= k;

    ctx.globalAlpha = fade;
    band(cx, cy, R, w, amp, 0);
    ctx.fillStyle = conic(rot, cx, cy, BASE);
    ctx.fill('evenodd');

    band(cx, cy, R, w * 0.9, amp * 0.8, 1.4);
    ctx.globalAlpha = 0.45 * fade;
    ctx.fillStyle = conic(-rot * 1.3 + 1.2, cx, cy, OVER);
    ctx.fill('evenodd');
    ctx.globalAlpha = fade;

    if (mode === 'think' && ctx.createConicGradient) {
      band(cx, cy, R, w, amp, 0);
      const g = ctx.createConicGradient(rot * 1.6, cx, cy);
      g.addColorStop(0, 'rgba(170,240,235,0)');
      g.addColorStop(0.1, 'rgba(170,240,235,.7)');
      g.addColorStop(0.2, 'rgba(170,240,235,0)');
      g.addColorStop(1, 'rgba(170,240,235,0)');
      ctx.fillStyle = g;
      ctx.fill('evenodd');
    }

    // soft light on the upper inner edge: gives the band depth
    band(cx, cy, R - w * 0.2, w * 0.3, amp, 0);
    const hl = ctx.createLinearGradient(cx, cy - R - w, cx, cy + R + w);
    hl.addColorStop(0, 'rgba(255,255,255,.2)');
    hl.addColorStop(0.45, 'rgba(255,255,255,.03)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl;
    ctx.fill('evenodd');
    ctx.globalAlpha = 1;

    if (!still) t += 1 / 60;
  }

  return { draw };
}
