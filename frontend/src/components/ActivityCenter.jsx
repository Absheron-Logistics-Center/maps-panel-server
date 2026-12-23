// ActivityCenter.jsx: the developer's activity page. Who used the panel, when and for
// how long: screen time per person, when they sat at it (sittings on a day line), which
// sections they used, and the log of logins and logouts. Data: backend/routes/activity.js.
// Only the developer sees the button; the server refuses everyone else.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Activity, X, ArrowLeft, LogIn, LogOut, RefreshCw, Clock, MonitorUp, MonitorOff, AlertTriangle } from 'lucide-react';
// 1.9.36: the app's own loader in place of the spinning circle
import Loader2 from './loader/MpLoader.jsx';
import { api } from '../api/client.js';
import './activity.css';

const RANGES = [
  { days: 1, label: 'Bu gün' },
  { days: 7, label: '7 gün' },
  { days: 30, label: '30 gün' }
];
const ROLE = { admin: 'Admin', viewer: 'İstifadəçi', editor_2: 'Mətn redaktoru' };
const SECTION = {
  hub: 'Əsas səhifə',
  diagrams: 'İş axışları',
  diagram: 'Diaqram (içində)',
  'diagrams-hesabat': 'İş axışları hesabatı',
  pdfs: 'Normativ sənədlər',
  'pdfs-hesabat': 'Normativ sənədlər hesabatı',
  templates: 'Şablonlar',
  'templates-hesabat': 'Şablonlar hesabatı',
  jobs: 'Vəzifə təlimatları',
  'jobs-hesabat': 'Vəzifə təlimatları hesabatı'
};
const COLORS = ['#F7CF5B', '#6B7A99', '#7DD3FC', '#F7900A', '#4CAF6A', '#E0218A', '#1A73E8', '#8B5CF6', '#14B8A6', '#EF4444'];
function colorFor(username) {
  let h = 0;
  for (const c of String(username)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}
function textOn(hex) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 160 ? '#1f2937' : '#fff';
}
const initials = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();

export function fmtDur(min) {
  const m = Math.round(min || 0);
  if (m < 60) return `${m} dəq`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} saat ${r} dəq` : `${h} saat`;
}
const pad = n => String(n).padStart(2, '0');
const hm = iso => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const dayLabel = (date) => {
  const [y, m, d] = date.split('-');
  const today = new Date();
  const iso = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const yest = new Date(Date.now() - 86400000);
  const isoY = `${yest.getFullYear()}-${pad(yest.getMonth() + 1)}-${pad(yest.getDate())}`;
  if (date === iso) return 'Bu gün';
  if (date === isoY) return 'Dünən';
  return `${d}.${m}.${y}`;
};
const localDay = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const shortDay = (date) => { const [, m, d] = date.split('-'); return `${d}.${m}`; };
function datesBetween(from, to) {
  const out = [];
  for (let t = Date.parse(from + 'T00:00:00Z'); ; t += 86400000) {
    const d = new Date(t).toISOString().slice(0, 10);
    out.push(d);
    if (d >= to || out.length > 400) break;
  }
  return out;
}
const minutesOf = (s) => Math.max(1, Math.round((Date.parse(s.end) - Date.parse(s.start)) / 60000));

export function ActivityButton() {
  const [open, setOpen] = useState(false);
  const dev = typeof localStorage !== 'undefined' && localStorage.getItem('dev') === '1';
  if (!dev) return null;
  return (
    <>
      <button type="button" className="pill-chip upd-chip" onClick={() => setOpen(true)} title="Kim, nə vaxt, nə qədər işləyib">
        <Activity size={15} /><span>Fəaliyyət</span>
      </button>
      {open && <ActivityCenter onClose={() => setOpen(false)} />}
    </>
  );
}

function ActivityCenter({ onClose }) {
  const [days, setDays] = useState(7);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [who, setWho] = useState(null);       // username in detail

  async function load(d = days) {
    setBusy(true); setError('');
    try { setData(await api.activity(d)); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  useEffect(() => { load(days); /* eslint-disable-next-line */ }, [days]);
  useEffect(() => {
    const k = e => { if (e.key === 'Escape') { if (who) setWho(null); else onClose(); } };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [who, onClose]);

  const people = useMemo(() => (data?.people || []).map(p => {
    const minutes = p.days.reduce((a, d) => a + (d.minutes || 0), 0);
    const events = p.days.flatMap(dayEntries);
    // how many times the person came to the panel: opened it (or logged in when nothing else is known)
    const opens = events.filter(e => e.type === 'open').length;
    const logins = opens || events.filter(e => e.type === 'login').length;
    const sessions = p.days.flatMap(d => d.sessions || []);
    const lastSeen = [...sessions.map(s => s.end), ...events.map(e => e.t)].sort().pop() || null;
    return { ...p, minutes, logins, lastSeen, color: colorFor(p.username) };
  }).sort((a, b) => b.minutes - a.minutes || String(b.lastSeen).localeCompare(String(a.lastSeen))), [data]);

  const person = who ? people.find(p => p.username === who) : null;

  return createPortal(
    <div className="upd-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="upd-sheet act-sheet" role="dialog" aria-modal="true" aria-label="Fəaliyyət">
        <div className="upd-head">
          {person
            ? <button type="button" className="act-back" onClick={() => setWho(null)} aria-label="Geri"><ArrowLeft size={17} /></button>
            : <span className="upd-head-icon"><Activity size={17} /></span>}
          <h3>{person ? person.name : 'Fəaliyyət'}</h3>
          <div className="act-range" role="tablist" aria-label="Müddət">
            {RANGES.map(r => (
              <button key={r.days} type="button" role="tab" aria-selected={days === r.days}
                className={days === r.days ? 'on' : ''} onClick={() => setDays(r.days)}>{r.label}</button>
            ))}
          </div>
          <button type="button" className="upd-x" onClick={() => load()} title="Yenilə" aria-label="Yenilə">
            {busy ? <Loader2 size={16} className="spin" /> : <RefreshCw size={16} />}
          </button>
          <button type="button" className="upd-x" onClick={onClose} aria-label="Bağla"><X size={17} /></button>
        </div>
        <div className="upd-body act-body">
          {error && <div className="act-error">{error}</div>}
          {!data && !error && <div className="act-empty"><Loader2 size={18} className="spin" /> Yüklənir…</div>}
          {data && !person && <ClockCheck clock={data.clock} onFixed={() => load()} />}
          {data && !people.length && (
            <div className="act-empty">
              <b>Bu müddətdə heç kim işləməyib</b>
              <span>Kimsə daxil olub paneldə işlədikcə ekran vaxtı və girişlər burada görünəcək.</span>
            </div>
          )}
          {data && people.length > 0 && (person
            ? <PersonView p={person} from={data.from} to={data.to} days={days} />
            : <Overview people={people} from={data.from} to={data.to} days={days} onPick={setWho} />)}
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------ server clock ------------------------------ */
// The server measures its clock against the office computers (backend/services/clock.js). When it is
// off, the panel already writes the right time; this box says so and moves the old records.
const fmtShift = (ms) => {
  const m = Math.round(Math.abs(ms) / 60000), h = Math.floor(m / 60), r = m % 60;
  return [h ? `${h} saat` : '', r ? `${r} dəq` : ''].filter(Boolean).join(' ') || '0 dəq';
};
function ClockCheck({ clock, onFixed }) {
  const off = Number(clock?.offsetMs) || 0;
  const wrong = Math.abs(off) >= 3 * 60000;
  const [open, setOpen] = useState(false);
  const [hours, setHours] = useState(() => (wrong ? String(Math.round((off / 3600000) * 4) / 4) : ''));
  const [prev, setPrev] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
  if (!clock) return null;
  async function run(apply) {
    setBusy(true); setErr(''); setDone('');
    try {
      const r = await api.activityRepair(Number(String(hours).replace(',', '.')) || 0, apply);
      if (apply) { setDone(`${r.files} günün qeydləri düzəldildi. Köhnələri ehtiyat nüsxədə qalır.`); setPrev(null); onFixed?.(); }
      else setPrev(r);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }
  const repair = (
    <div className="act-clock-fix">
      <label>
        Köhnə qeydləri neçə saat sürüşdürmək
        <input type="text" inputMode="decimal" value={hours} placeholder="məs. 12" onChange={e => { setHours(e.target.value); setPrev(null); }} />
        <small>Server geri qalırdısa müsbət (12), irəli gedirdisə mənfi (-12).</small>
      </label>
      <div className="act-clock-btns">
        <button type="button" className="act-btn" disabled={busy || !hours} onClick={() => run(false)}>{busy && !prev ? <Loader2 size={14} className="spin" /> : null}Yoxla</button>
        {prev && prev.files > 0 && <button type="button" className="act-btn primary" disabled={busy} onClick={() => run(true)}>{busy ? <Loader2 size={14} className="spin" /> : null}{prev.files} günü düzəlt</button>}
      </div>
      {prev && (prev.files
        ? <ul className="act-clock-list">{prev.preview.slice(0, 12).map(x => <li key={x.date + x.username}>{shortDay(x.date)} · {x.name} · {fmtDur(x.minutes)}</li>)}{prev.files > 12 && <li>və daha {prev.files - 12}</li>}</ul>
        : <p className="act-clock-note">Səhv vaxtla yazılmış qeyd tapılmadı (iş gecəyə düşən gün yoxdur).</p>)}
      {done && <p className="act-clock-ok">{done}</p>}
      {err && <p className="act-error">{err}</p>}
    </div>
  );
  if (wrong) {
    return (
      <section className="act-clock warn">
        <div className="act-clock-head"><AlertTriangle size={17} /><b>Serverin saatı {fmtShift(off)} {off > 0 ? 'geri qalır' : 'irəli gedir'}</b></div>
        <p>Ofis kompüterlərinin saatı ilə müqayisə edildi. Panel bunu özü düzəldir: yeni qeydlər artıq düzgün vaxtla yazılır.
          Serverin özündə də düzəldin: Windows-da <b>Tarix və saat</b> → Saat qurşağı <b>(UTC+04:00) Bakı</b> və <b>Saatı avtomatik təyin et</b> açıq olsun.</p>
        {repair}
      </section>
    );
  }
  return (
    <section className="act-clock">
      <button type="button" className="act-clock-toggle" onClick={() => setOpen(v => !v)}>
        <Clock size={14} /> Server saatı: {clock.computers >= 2 ? 'düzdür' : 'yoxlanır (azı 2 kompüter lazımdır)'} · köhnə qeydləri düzəltmək
      </button>
      {open && repair}
    </section>
  );
}

/* ------------------------------ overview ------------------------------ */
function Overview({ people, from, to, days, onPick }) {
  const total = people.reduce((a, p) => a + p.minutes, 0);
  const logins = people.reduce((a, p) => a + p.logins, 0);
  const max = Math.max(1, ...people.map(p => p.minutes));
  const log = useMemo(() => people.flatMap(p => p.days.flatMap(d => dayEntries(d).map(e => ({ ...e, p })))).sort((a, b) => b.t.localeCompare(a.t)).slice(0, 150), [people]);

  return (
    <>
      <p className="act-lead">
        {days === 1 ? 'Bu gün' : `Son ${days} gündə`} <b>{people.length}</b> nəfər paneldə <b>{fmtDur(total)}</b> işləyib, <b>{logins}</b> dəfə daxil olub.
        <span> Ekran vaxtı yalnız səhifə qabaqda olanda və son 5 dəqiqədə siçan və ya klaviatura işlənəndə sayılır.</span>
      </p>

      <section className="act-sec">
        <h4>Ekran vaxtı</h4>
        <div className="act-people">
          {people.map(p => (
            <button key={p.username} type="button" className="act-person" onClick={() => onPick(p.username)}>
              <span className="act-av" style={{ background: p.color, color: textOn(p.color) }}>{initials(p.name)}</span>
              <span className="act-who">
                <b>{p.name}</b>
                <small>{ROLE[p.role] || p.role}{p.lastSeen ? `, son dəfə ${dayLabel(localDay(p.lastSeen)).toLowerCase()} ${hm(p.lastSeen)}` : ''}</small>
              </span>
              <span className="act-bar" title={fmtDur(p.minutes)}>
                <i style={{ width: `${Math.max(p.minutes ? 2 : 0, (p.minutes / max) * 100)}%` }} />
              </span>
              <span className="act-val">{fmtDur(p.minutes)}</span>
              <span className="act-logins" title="Girişlərin sayı"><LogIn size={13} />{p.logins}</span>
            </button>
          ))}
        </div>
      </section>

      {days === 1 ? (
        <section className="act-sec">
          <h4>Bu gün kim nə vaxt paneldə olub</h4>
          <DayLines people={people} date={to} />
        </section>
      ) : (
        <section className="act-sec">
          <h4>Hər gün ümumi ekran vaxtı</h4>
          <DayColumns dates={datesBetween(from, to)} valueOf={d => people.reduce((a, p) => a + (p.days.find(x => x.date === d)?.minutes || 0), 0)} />
        </section>
      )}

      <section className="act-sec">
        <h4>Girişlər və çıxışlar</h4>
        <LogList items={log.map(e => ({ ...e, name: e.p.name, color: e.p.color }))} withName />
      </section>
    </>
  );
}

/* ------------------------------ one person ------------------------------ */
function PersonView({ p, from, to, days }) {
  const dates = datesBetween(from, to);
  const active = p.days.filter(d => d.minutes > 0);
  const [day, setDay] = useState(() => (active[active.length - 1] || p.days[p.days.length - 1])?.date || to);
  const pages = {};
  p.days.forEach(d => Object.entries(d.pages || {}).forEach(([k, v]) => { pages[k] = (pages[k] || 0) + v; }));
  const secs = Object.entries(pages).sort((a, b) => b[1] - a[1]);
  const maxSec = Math.max(1, ...secs.map(s => s[1]));
  const sel = p.days.find(d => d.date === day);
  const items = [
    ...(sel ? dayEntries(sel) : []),
    ...(sel?.sessions || []).map(s => ({ t: s.start, type: 'session', end: s.end }))
  ].sort((a, b) => b.t.localeCompare(a.t));

  return (
    <>
      <div className="act-facts">
        <div><span>Ekran vaxtı</span><b>{fmtDur(p.minutes)}</b></div>
        <div><span>Gündə orta hesabla</span><b>{fmtDur(active.length ? p.minutes / active.length : 0)}</b><small>{active.length} işlədiyi gün</small></div>
        <div><span>Girişlər</span><b>{p.logins}</b></div>
        <div><span>Son dəfə</span><b>{p.lastSeen ? hm(p.lastSeen) : '—'}</b><small>{p.lastSeen ? dayLabel(localDay(p.lastSeen)) : ''}</small></div>
      </div>

      {days > 1 && (
        <section className="act-sec">
          <h4>Hər gün ekran vaxtı <em>günə toxunun: aşağıda o günün təfərrüatı</em></h4>
          <DayColumns dates={dates} valueOf={d => p.days.find(x => x.date === d)?.minutes || 0} selected={day} onPick={setDay} />
        </section>
      )}

      <section className="act-sec">
        <h4>{dayLabel(day)}: paneldə olduğu vaxtlar</h4>
        <DayLines people={[p]} date={day} single />
      </section>

      {secs.length > 0 && (
        <section className="act-sec">
          <h4>Hansı bölmələrdə</h4>
          <div className="act-secs">
            {secs.map(([k, v]) => (
              <div key={k} className="act-secrow">
                <span>{SECTION[k] || k}</span>
                <span className="act-bar" title={fmtDur(v)}><i style={{ width: `${(v / maxSec) * 100}%` }} /></span>
                <span className="act-val">{fmtDur(v)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="act-sec">
        <h4>{dayLabel(day)}: jurnal</h4>
        <LogList items={items} />
      </section>
    </>
  );
}

/* ------------------------------ charts ------------------------------ */
// One column per day (single colour: the amount is the only thing it shows)
function DayColumns({ dates, valueOf, selected, onPick }) {
  const vals = dates.map(d => ({ d, v: valueOf(d) }));
  const max = Math.max(1, ...vals.map(x => x.v));
  const [hover, setHover] = useState(null);
  const step = dates.length > 16 ? Math.ceil(dates.length / 8) : 1;
  return (
    <div className="act-cols" onMouseLeave={() => setHover(null)}>
      <div className="act-cols-plot">
        {vals.map(({ d, v }, i) => (
          <button key={d} type="button"
            className={`act-col ${selected === d ? 'sel' : ''} ${onPick ? 'pick' : ''}`}
            onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)}
            onClick={() => onPick?.(d)}
            aria-label={`${dayLabel(d)}: ${fmtDur(v)}`}>
            <i style={{ height: `${v ? Math.max(3, (v / max) * 100) : 0}%` }} />
            {hover === i && <span className="act-tip"><b>{fmtDur(v)}</b>{dayLabel(d)}</span>}
          </button>
        ))}
      </div>
      <div className="act-cols-axis">
        {vals.map(({ d }, i) => <span key={d}>{i % step === 0 || (i === vals.length - 1 && i % step >= step / 2) ? shortDay(d) : ''}</span>)}
      </div>
    </div>
  );
}

// The day from 00:00 to 24:00, with every sitting drawn where it was
function DayLines({ people, date, single }) {
  const [hover, setHover] = useState(null);
  const rows = people.map(p => ({ p, sessions: (p.days.find(d => d.date === date)?.sessions || []) })).filter(r => single || r.sessions.length);
  const dayStart = new Date(`${date}T00:00:00`).getTime();
  const pos = iso => Math.min(100, Math.max(0, ((Date.parse(iso) - dayStart) / 86400000) * 100));
  if (!rows.length || rows.every(r => !r.sessions.length)) return <div className="act-none">Bu gün paneldə işləməyib.</div>;
  return (
    <div className="act-lines">
      {rows.map(({ p, sessions }) => (
        <div key={p.username} className="act-line">
          {!single && <span className="act-line-name">{p.name}</span>}
          <div className="act-track">
            {[6, 12, 18].map(h => <i key={h} className="act-hour" style={{ left: `${(h / 24) * 100}%` }} />)}
            {sessions.map((s, i) => {
              const l = pos(s.start), w = Math.max(0.4, pos(s.end) - l);
              const k = `${p.username}:${i}`;
              return (
                <span key={k} className="act-seg" style={{ left: `${l}%`, width: `${w}%` }}
                  onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)}>
                  {hover === k && <span className="act-tip"><b>{hm(s.start)}–{hm(s.end)}</b>{fmtDur(minutesOf(s))}</span>}
                </span>
              );
            })}
          </div>
        </div>
      ))}
      <div className="act-line act-line-axis">
        {!single && <span className="act-line-name" />}
        <div className="act-hours"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
      </div>
    </div>
  );
}

/**
 * The lines of one person's day: Daxil ol / Çıxış (buttons), panelə girdi / paneldən çıxdı (the own server
 * records opening the first tab and closing the last one). A day without those (older days, Vercel) gets them
 * from its work periods: start = came in, end = left (only once the period is over, 6 min with no use).
 */
const GAP_MS = 6 * 60000;
export function dayEntries(d) {
  const ev = Array.isArray(d?.events) ? d.events : [];
  if (ev.some(e => e.type === 'open' || e.type === 'close')) return ev;
  const derived = [];
  for (const s of Array.isArray(d?.sessions) ? d.sessions : []) {
    if (s.start) derived.push({ t: s.start, type: 'open', derived: true });
    if (s.end && Date.now() - Date.parse(s.end) > GAP_MS) derived.push({ t: s.end, type: 'close', derived: true });
  }
  return [...ev, ...derived];
}
const LABEL = { login: 'daxil oldu', logout: 'çıxış etdi', open: 'panelə girdi', close: 'paneldən çıxdı' };

function LogList({ items, withName }) {
  if (!items.length) return <div className="act-none">Qeyd yoxdur.</div>;
  return (
    <ul className="act-log">
      {items.map((e, i) => (
        <li key={i}>
          <span className={`act-ico ${e.type}`}>
            {e.type === 'login' ? <LogIn size={14} /> : e.type === 'logout' ? <LogOut size={14} />
              : e.type === 'open' ? <MonitorUp size={14} /> : e.type === 'close' ? <MonitorOff size={14} /> : <Clock size={14} />}
          </span>
          <span className="act-log-main">
            {withName && <b style={{ '--c': e.color }}>{e.name}</b>}
            {LABEL[e.type] || `paneldə işlədi: ${hm(e.t)}–${hm(e.end)} (${fmtDur(minutesOf({ start: e.t, end: e.end }))})`}
            {(e.device || e.ip) && <small>{[e.device, e.ip].filter(Boolean).join(', ')}</small>}
          </span>
          <time>{withName ? `${dayLabel(localDay(e.t))} ` : ''}{hm(e.t)}</time>
        </li>
      ))}
    </ul>
  );
}
