// CheckView.jsx: how much of the sentence library the panel really understands (1.9.29).
// Takes a random sample from every command type (quickSentences.js), checks each with the real matcher and
// shows the share understood, with the sentences that were not (a click puts one into "Sına").

import { useMemo, useRef, useState } from 'react';
import { Play, Square, Check, X } from 'lucide-react';
import { buildTemplates, fits } from './quickSentences.js';
import { classify } from './quickDryRun.js';

const fmt = v => Math.round(v).toLocaleString('az').replace(/,/g, ' ');

export default function CheckView({ env, extras, onTry }) {
  const built = useMemo(() => (env ? buildTemplates(env) : null), [env, extras]);
  const [per, setPer] = useState(300);
  const [res, setRes] = useState(null);                // { [id]: { ok, n, bad: [] } }
  const [running, setRunning] = useState(false);
  const stopRef = useRef(false);
  if (!built) return <p className="upd-muted">Siyahı yüklənir…</p>;

  async function run() {
    stopRef.current = false; setRunning(true);
    const out = {};
    for (const t of built.templates) {
      out[t.id] = { ok: 0, n: 0, bad: [] };
      const n = Math.min(per, t.size);
      for (let k = 0; k < n && !stopRef.current; k++) {
        const s = t.at(n >= t.size ? k : Math.floor(Math.random() * t.size));
        const got = classify(s.text, env, extras);
        out[t.id].n++;
        if (fits(got, s)) out[t.id].ok++; else if (out[t.id].bad.length < 5) out[t.id].bad.push({ text: s.text, got, expect: s.expect });
        if (k % 50 === 49) { setRes({ ...out }); await new Promise(r => setTimeout(r, 0)); }
      }
      setRes({ ...out });
      if (stopRef.current) break;
    }
    setRunning(false);
  }
  const all = res ? Object.values(res).reduce((a, r) => ({ ok: a.ok + r.ok, n: a.n + r.n }), { ok: 0, n: 0 }) : null;
  const est = res ? built.templates.reduce((sum, t) => sum + (res[t.id]?.n ? t.size * res[t.id].ok / res[t.id].n : 0), 0) : null;

  return (
    <div>
      <p className="upd-muted">Hər əmr növündən təsadüfi cümlələr götürülür və panelin özü ilə yoxlanır. Nəticə: neçə faizi düz başa düşülür, başa düşülməyənlər aşağıda.</p>
      <div className="qcw-tools">
        <label className="qcs-hint" htmlFor="qcw-per" style={{ margin: 0 }}>Hər növdən</label>
        <select id="qcw-per" value={per} onChange={e => setPer(Number(e.target.value))}>
          {[100, 300, 1000, 3000].map(n => <option key={n} value={n}>{fmt(n)} cümlə</option>)}
        </select>
        {running
          ? <button type="button" className="upd-btn" onClick={() => { stopRef.current = true; }}><Square size={13} /> Dayan</button>
          : <button type="button" className="upd-btn" onClick={run}><Play size={13} /> Yoxla</button>}
      </div>
      {all && (
        <div className="qcs-stats" aria-live="polite">
          <div><b>{fmt(all.n)}</b><span>cümlə yoxlandı</span></div>
          <div><b>{all.n ? (100 * all.ok / all.n).toFixed(1) : 0}%</b><span>düz başa düşüldü</span></div>
          <div><b>≈ {fmt(est)}</b><span>başa düşülən cümlə forması</span></div>
        </div>
      )}
      {built.templates.map(t => {
        const r = res?.[t.id];
        const pct = r?.n ? (100 * r.ok / r.n) : null;
        return (
          <div key={t.id} className="qcw-check">
            <div className="qcw-check-head">
              <b>{t.label}</b><span className="qcs-hint" style={{ margin: 0 }}>{fmt(t.size)} forma</span>
              <span className="qcw-bar"><i style={{ width: `${pct ?? 0}%` }} className={pct != null && pct < 90 ? 'low' : ''} /></span>
              <span className="qcw-pct">{pct == null ? '—' : `${pct.toFixed(1)}%`}</span>
            </div>
            {r?.bad.map((b, i) => (
              <button key={i} type="button" className="qcw-bad" onClick={() => onTry?.(b.text)} title="Sınağa qoy">
                <X size={12} aria-hidden="true" /> {b.text} <span>gözlənilən {b.expect} · alınan {b.got || 'Gemini'}</span>
              </button>
            ))}
            {r && !r.bad.length && r.n > 0 && <p className="qcs-hint good"><Check size={12} /> hamısı düz</p>}
          </div>
        );
      })}
    </div>
  );
}
