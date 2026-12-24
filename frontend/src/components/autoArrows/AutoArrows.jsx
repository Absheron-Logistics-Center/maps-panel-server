// AutoArrows.jsx (2.2.21, design B): "Avtomatik oxlar" at the top of the Oxlar panel.
// Picture tiles for the order the shapes are joined in (Avtomatik, Nömrə, Hərf; the side each arrow
// leaves from comes from where the shapes stand), two choices
// (keep the arrows already there; only the selected shapes), the count and one button.
// One undo step (Ctrl+Z) takes the whole run back.
import { useMemo, useState } from 'react';
import { GitCommitHorizontal } from 'lucide-react';
import { planArrows } from './autoArrows.js';
import { portsFor } from '../ai/aiBuild.js';
import './autoArrows.css';

const box = (x, y, t) => (
  <g key={`${x}-${y}`}>
    <rect x={x} y={y} width="22" height="13" rx="3" className="aa-node" />
    {t ? <text x={x + 11} y={y + 9.3} className="aa-t">{t}</text> : null}
  </g>
);
const line = (d) => <path d={d} className="aa-line" markerEnd="url(#aa-m)" />;
const DEFS = (
  <defs><marker id="aa-m" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5Z" className="aa-head" /></marker></defs>
);
const MODES = [
  { k: 'auto', name: 'Avtomatik', sub: 'rəqəm və hərf', pic: <>{box(4, 8, '1')}{box(39, 8, '2')}{box(74, 8, '3')}{box(4, 30, 'A')}{box(39, 30, 'B')}{line('M26 14.5 H38')}{line('M61 14.5 H73')}{line('M26 36.5 H38')}</> },
  { k: 'number', name: 'Nömrə', sub: '1 → 2 → 3.1', pic: <>{box(4, 8, '1')}{box(39, 8, '2')}{box(74, 8, '3')}{box(74, 30, '3.1')}{line('M26 14.5 H38')}{line('M61 14.5 H73')}{line('M85 21 V29')}</> },
  { k: 'letter', name: 'Hərf', sub: 'A → B → B.1', pic: <>{box(4, 8, 'A')}{box(39, 8, 'B')}{box(74, 8, 'C')}{box(39, 30, 'B.1')}{line('M26 14.5 H38')}{line('M61 14.5 H73')}{line('M50 21 V29')}</> }
];

export default function AutoArrows({ process, updateProcess, selectedIds = [] }) {
  const [mode, setMode] = useState('auto');
  const [keep, setKeep] = useState(true);
  const [onlySel, setOnlySel] = useState(false);
  const [msg, setMsg] = useState('');
  const canSel = selectedIds.length >= 2;
  const ids = onlySel && canSel ? selectedIds : null;
  const plan = useMemo(() => planArrows(process, { mode, keep, ids }), [process, mode, keep, ids]);

  function run() {
    if (!plan.add.length && !plan.drop.length) return;
    updateProcess(p => {
      const pl = planArrows(p, { mode, keep, ids });
      const drop = new Set(pl.drop);
      const byId = new Map(p.nodes.map(n => [String(n.id), n]));
      const added = pl.add.map(([a, b]) => {
        const { s, t } = portsFor(byId.get(String(a)), byId.get(String(b)));
        return { from: a, to: b, s, e: t, dashed: false };
      });
      return { ...p, edges: [...p.edges.filter((_, i) => !drop.has(i)), ...added] };
    }, 'auto-arrows');
    setMsg(`${plan.add.length} ox əlavə olundu${plan.drop.length ? `, ${plan.drop.length} köhnə ox silindi` : ''}. Ctrl+Z ilə geri ala bilərsiniz.`);
  }

  const count = plan.add.length
    ? <><b>{plan.add.length}</b> yeni ox{plan.drop.length ? <>, <b>{plan.drop.length}</b> silinəcək</> : null}</>
    : plan.drop.length ? <><b>{plan.drop.length}</b> ox yenidən çəkiləcək</> : 'Əlavə olunacaq ox yoxdur';

  return (
    <div className="sp-sec">
      <p className="sp-lbl">Avtomatik oxlar</p>
      <div className="aa-tiles" role="radiogroup" aria-label="Necə birləşdirək">
        {MODES.map(m => (
          <button key={m.k} type="button" role="radio" aria-checked={mode === m.k} className={`aa-tile ${mode === m.k ? 'on' : ''}`}
            onClick={() => { setMode(m.k); setMsg(''); }} title={`${m.name}: ${m.sub}`}>
            <svg viewBox="0 0 100 50" aria-hidden="true">{DEFS}{m.pic}</svg>
            <b>{m.name}</b><span>{m.sub}</span>
          </button>
        ))}
      </div>
      <label className="aa-chk"><input type="checkbox" checked={keep} onChange={e => { setKeep(e.target.checked); setMsg(''); }} /><span>Mövcud oxları saxla</span></label>
      <label className={`aa-chk ${canSel ? '' : 'off'}`} title={canSel ? '' : 'Əvvəlcə ən azı iki forma seçin (Shift + klik)'}>
        <input type="checkbox" checked={onlySel && canSel} disabled={!canSel} onChange={e => { setOnlySel(e.target.checked); setMsg(''); }} /><span>Yalnız seçilmiş formalar{canSel ? ` (${selectedIds.length})` : ''}</span>
      </label>
      <div className="aa-go">
        <span className="aa-count">{count}</span>
        <button type="button" className="sp-btn pri" onClick={run} disabled={!plan.add.length && !plan.drop.length}>
          <GitCommitHorizontal size={15} /> Oxları yarat
        </button>
      </div>
      {msg && <div className="sp-msg">{msg}</div>}
    </div>
  );
}
