// clock.js: the panel keeps the right time even when the server's own clock is wrong.
//
// Every browser sends its time with each request (header X-Client-Time). Office PCs keep
// their clocks right (Windows syncs them), so when several different computers agree that
// the server is behind or ahead by more than 3 minutes, the whole server uses the corrected
// time: Date.now() and new Date() (activity, comments, uploads, versions, logins...).
//
// It corrects itself in both directions: once the server's Windows clock is fixed, the
// computers agree with it again and the correction goes back to 0.
//
//   CLOCK_FIX=0          turn the correction off
//   CLOCK_OFFSET_MS=...  force a fixed correction (milliseconds), no measuring
//
// Durations (timers, "how long ago") are not affected: the correction is the same number
// added to every reading, and it only changes when it moves by more than a minute.

const RealDate = Date;
const realNow = () => RealDate.now();

const OFF = String(process.env.CLOCK_FIX || '').trim() === '0';
const FORCED = Number(process.env.CLOCK_OFFSET_MS);
let offset = Number.isFinite(FORCED) && process.env.CLOCK_OFFSET_MS !== '' && process.env.CLOCK_OFFSET_MS != null ? FORCED : 0;
const forced = offset !== 0;

const MIN = 60000;
const MAX_SKEW = 3 * 24 * 3600000;   // a sample further off than 3 days is a broken PC clock
const KEEP = 30 * MIN;               // samples older than this are forgotten
const samples = new Map();           // computer (ip) -> { skew, at }
let changedAt = null;

function median(a) {
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function recompute() {
  const now = realNow();
  for (const [k, v] of samples) if (now - v.at > KEEP) samples.delete(k);
  if (samples.size < 2) return;                       // one computer alone never moves the clock
  const vals = [...samples.values()].map(v => v.skew);
  const m = median(vals);
  const agree = vals.filter(v => Math.abs(v - m) <= 2 * MIN).length;
  if (agree < 2 || agree < vals.length / 2) return;   // the computers disagree with each other: leave it
  const target = Math.abs(m) > 3 * MIN ? Math.round(m / 1000) * 1000 : 0;
  if (Math.abs(target - offset) > MIN) {
    console.warn(`[clock] server clock is ${fmt(target)} off the office computers; using the corrected time`);
    offset = target;
    changedAt = realNow();
  }
}

function fmt(ms) {
  const sign = ms < 0 ? '-' : '+';
  const m = Math.round(Math.abs(ms) / MIN);
  return `${sign}${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m`;
}

/** Called for every request: one sample per computer. */
export function noteClientTime(req) {
  if (OFF || forced) return;
  const ct = Number(req.headers['x-client-time']);
  if (!Number.isFinite(ct) || ct <= 0) return;
  const skew = ct - realNow();
  if (Math.abs(skew) > MAX_SKEW) return;
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim() || 'unknown';
  samples.set(ip, { skew, at: realNow() });
  recompute();
}

/** For the developer: how far the server clock is off and whether it is being corrected. */
export function clockInfo() {
  return {
    offsetMs: offset,
    forced,
    off: OFF,
    computers: samples.size,
    serverClock: new RealDate(realNow()).toISOString(),
    correctedClock: new RealDate(realNow() + offset).toISOString(),
    changedAt: changedAt ? new RealDate(changedAt).toISOString() : null
  };
}

export const clockOffset = () => offset;

// ---- the corrected Date for the whole server ----
function FixedDate(...args) {
  if (!new.target) return new RealDate(realNow() + offset).toString();
  if (args.length === 0) return Reflect.construct(RealDate, [realNow() + offset], new.target);
  return Reflect.construct(RealDate, args, new.target);
}
FixedDate.prototype = RealDate.prototype;
Object.setPrototypeOf(FixedDate, RealDate);
FixedDate.now = () => realNow() + offset;
FixedDate.parse = RealDate.parse;
FixedDate.UTC = RealDate.UTC;

if (!OFF && !globalThis.__mpClock) {
  globalThis.__mpClock = true;
  globalThis.Date = FixedDate;
}
