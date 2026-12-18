// activityRepair.js: put right the activity records written while the server clock was wrong.
//
// A day file whose work happened mostly at night (20:00-07:00 Baku) and would fall in working
// hours (07:00-20:00) once shifted by the clock error is one written by the wrong clock. Every time
// in it moves by the shift, each sitting/line goes to the day file of its real date, and the old
// files are kept untouched under data/activity-backup/<time>/ first. A file that was put right is
// marked (clockFixed) so pressing the button again never moves it twice.
import { getFile, putFile, deleteFile, listJson } from './store.js';

const H = 3600000;
const bakuDate = (ms) => new Date(ms + 4 * H).toISOString().slice(0, 10);
const bakuHour = (ms) => new Date(ms + 4 * H).getUTCHours() + new Date(ms + 4 * H).getUTCMinutes() / 60;
const isDay = (ms) => { const h = bakuHour(ms); return h >= 7 && h < 20; };
const ROOT = () => (process.env.DATA_PATH || 'data').replace(/^\/|\/$/g, '');
const DIR = () => `${ROOT()}/activity/`;
const safe = (u) => String(u || '').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 60);
const docPath = (date, username) => `${DIR()}${date}__${safe(username)}.json`;

/** Minutes of a day file as (time, weight) points: sittings by their minutes, lone lines count 1. */
function points(d) {
  const out = [];
  for (const s of d.sessions || []) {
    const a = Date.parse(s.start), b = Date.parse(s.end);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    for (let t = a; t <= b; t += 60000) out.push(t);
  }
  if (!out.length) for (const e of d.events || []) { const t = Date.parse(e.t); if (Number.isFinite(t)) out.push(t); }
  return out;
}

function looksShifted(d, shift) {
  const pts = points(d);
  if (!pts.length) return false;
  const night = pts.filter(t => !isDay(t)).length / pts.length;
  const dayAfter = pts.filter(t => isDay(t + shift)).length / pts.length;
  return night >= 0.6 && dayAfter >= 0.6;
}

const iso = (s, shift) => new Date(Date.parse(s) + shift).toISOString();

async function readAll() {
  const dir = DIR();
  const paths = (await listJson(dir)).filter(p => p.startsWith(dir) && p.endsWith('.json'));
  const docs = [];
  for (let i = 0; i < paths.length; i += 25) {
    const part = await Promise.all(paths.slice(i, i + 25).map(p => getFile(p).then(r => ({ p, d: r?.content })).catch(() => null)));
    part.forEach(x => { if (x?.d && typeof x.d === 'object' && x.d.username && x.d.date) docs.push(x); });
  }
  return docs;
}

/**
 * shift: milliseconds to add (e.g. +12 h when the server was 12 h behind).
 * apply=false only says what would change.
 */
export async function repairActivity({ shift, apply = false }) {
  if (!Number.isFinite(shift) || Math.abs(shift) < 3 * 60000 || Math.abs(shift) > 3 * 24 * H) {
    throw Object.assign(new Error('Sürüşmə 3 dəqiqə ilə 3 gün arasında olmalıdır.'), { status: 400 });
  }
  const docs = await readAll();
  const wrong = docs.filter(x => !x.d.clockFixed && looksShifted(x.d, shift));
  const preview = wrong.map(x => ({ date: x.d.date, username: x.d.username, name: x.d.name || x.d.username, minutes: x.d.minutes || 0 }));
  if (!apply || !wrong.length) return { shiftMs: shift, files: preview.length, preview };

  // 1) keep the old files as they are
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  for (const x of wrong) await putFile(`${ROOT()}/activity-backup/${stamp}/${x.p.slice(DIR().length)}`, x.d);

  // 2) move every time, one person at a time, into the day of its real date
  const byKey = new Map();          // path -> new doc being built
  const existing = new Map(docs.filter(x => !wrong.includes(x)).map(x => [x.p, x.d]));
  const target = (date, src) => {
    const p = docPath(date, src.username);
    if (!byKey.has(p)) {
      const base = existing.get(p);
      byKey.set(p, base
        ? { ...base, sessions: [...(base.sessions || [])], events: [...(base.events || [])], pages: { ...(base.pages || {}) } }
        : { date, username: src.username, name: src.name, role: src.role, minutes: 0, pages: {}, sessions: [], events: [], lastMinute: null });
    }
    return byKey.get(p);
  };
  for (const { d } of wrong) {
    const sessions = (d.sessions || []).map(s => ({ ...s, start: iso(s.start, shift), end: iso(s.end, shift) }));
    const events = (d.events || []).map(e => ({ ...e, t: iso(e.t, shift) }));
    // the day's minutes and page counts go with its sittings, in proportion
    const per = new Map();
    let all = 0;
    for (const s of sessions) {
      const m = Math.max(1, Math.round((Date.parse(s.end) - Date.parse(s.start)) / 60000));
      const day = bakuDate(Date.parse(s.start));
      per.set(day, (per.get(day) || 0) + m); all += m;
    }
    if (!all) per.set(bakuDate(Date.parse(d.date + 'T12:00:00Z') + shift), 1), all = 1;
    const days = [...per.keys()];
    let leftMin = d.minutes || 0;
    const leftPages = { ...(d.pages || {}) };
    days.forEach((day, i) => {
      const t = target(day, d);
      const share = per.get(day) / all;
      const last = i === days.length - 1;
      const m = last ? leftMin : Math.round((d.minutes || 0) * share);
      t.minutes = (t.minutes || 0) + m; leftMin -= m;
      for (const [k, v] of Object.entries(d.pages || {})) {
        const n = last ? leftPages[k] : Math.round(v * share);
        t.pages[k] = (t.pages[k] || 0) + n; leftPages[k] -= n;
      }
      t.clockFixed = shift;
    });
    for (const s of sessions) target(bakuDate(Date.parse(s.start)), d).sessions.push(s);
    for (const e of events) target(bakuDate(Date.parse(e.t)), d).events.push(e);
  }

  // 3) write the new days, remove old files nothing was written back to
  for (const [p, doc] of byKey) {
    doc.sessions.sort((a, b) => String(a.start).localeCompare(String(b.start)));
    doc.events.sort((a, b) => String(a.t).localeCompare(String(b.t)));
    doc.lastMinute = null;
    doc.clockFixed = doc.clockFixed || shift;
    await putFile(p, doc);
  }
  for (const x of wrong) if (!byKey.has(x.p)) await deleteFile(x.p).catch(() => {});

  return { shiftMs: shift, files: preview.length, preview, applied: true, backup: `${ROOT()}/activity-backup/${stamp}/` };
}
