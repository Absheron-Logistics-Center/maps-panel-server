// InkSection.jsx (2.2.29, design A2): the Çək panel. Tools in one row, pen and marker colours in
// their own rows, five thicknesses, Geri al / Hamısını sil, where the drawing is shown.
import { PenLine, Highlighter, Eraser, MousePointer2, Undo2, Trash2 } from 'lucide-react';
import { useInk, inkSet, PEN_COLORS, MARKER_COLORS, WIDTHS } from './inkStore.js';
import './ink.css';

const TOOLS = [['pen', 'Qələm', PenLine], ['marker', 'Marker', Highlighter], ['eraser', 'Pozan', Eraser], ['select', 'Seç', MousePointer2]];

export default function InkSection({ process, updateProcess }) {
  const st = useInk();
  const ink = Array.isArray(process.ink) ? process.ink : [];
  const setInk = (fn, tag) => updateProcess(p => ({ ...p, ink: fn(Array.isArray(p.ink) ? p.ink : []) }), tag);
  return (
    <>
      <div className="sp-sec">
        <p className="sp-hint">Diaqramın üstündə sərbəst çəkin. Çəkilənlər ayrıca qatdadır, formaları dəyişmir. Panel bağlananda çəkmə dayanır.</p>
        <div className="ik-seg" role="radiogroup" aria-label="Alət">
          {TOOLS.map(([k, label, Icon]) => (
            <button key={k} type="button" role="radio" aria-checked={st.tool === k} className={st.tool === k ? 'on' : ''} onClick={() => inkSet({ tool: k, selected: null })}>
              <Icon size={14} />{label}
            </button>
          ))}
        </div>
      </div>
      {/* 2.2.29: the same swatches as Rəng Seçimi (pens round, markers square) + "Başqa rəng seç" */}
      <div className="sp-sec">
        <p className="sp-lbl">Qələm rəngi
          <span className="sp-cur"><span className="sp-cur-chip ik-round" style={{ background: st.pen }} />{st.pen}</span>
        </p>
        <div className="sp-swatches">
          {PEN_COLORS.map(c => (
            <button key={c} type="button" className={`sp-sw ik-round ${st.pen === c ? 'on' : ''}`} style={{ background: c }} title={c} aria-label={`Qələm ${c}`}
              onClick={() => inkSet({ pen: c, tool: 'pen' })} />
          ))}
          <label className={`sp-sw pick ik-round ${!PEN_COLORS.includes(st.pen) ? 'on' : ''}`} title="Başqa rəng seç">
            <input type="color" value={/^#[0-9a-f]{6}$/i.test(st.pen) ? st.pen : '#dc2626'} onChange={e => inkSet({ pen: e.target.value, tool: 'pen' })} />
          </label>
        </div>
      </div>
      <div className="sp-sec">
        <p className="sp-lbl">Marker rəngi
          <span className="sp-cur"><span className="sp-cur-chip" style={{ background: st.marker }} />{st.marker}</span>
        </p>
        <div className="sp-swatches">
          {MARKER_COLORS.map(c => (
            <button key={c} type="button" className={`sp-sw ${st.marker === c ? 'on' : ''}`} style={{ background: c }} title={c} aria-label={`Marker ${c}`}
              onClick={() => inkSet({ marker: c, tool: 'marker' })} />
          ))}
          <label className={`sp-sw pick ${!MARKER_COLORS.includes(st.marker) ? 'on' : ''}`} title="Başqa rəng seç">
            <input type="color" value={/^#[0-9a-f]{6}$/i.test(st.marker) ? st.marker : '#fde047'} onChange={e => inkSet({ marker: e.target.value, tool: 'marker' })} />
          </label>
        </div>
      </div>
      <div className="sp-sec">
        <p className="sp-lbl">Qalınlıq</p>
        <div className="ik-seg" role="radiogroup" aria-label="Qalınlıq">
          {WIDTHS.map(w => (
            <button key={w} type="button" role="radio" aria-checked={st.width === w} className={st.width === w ? 'on' : ''} title={`${w} px`} onClick={() => inkSet({ width: w })}>
              <span className="ik-thk" style={{ height: w }} />
            </button>
          ))}
        </div>
      </div>
      <div className="sp-sec">
        <div className="ik-acts">
          <button type="button" className="sp-btn" disabled={!ink.length} onClick={() => setInk(list => list.slice(0, -1), `ink-undo-${Date.now()}`)}><Undo2 size={14} /> Geri al</button>
          <button type="button" className="sp-btn" disabled={!ink.length} onClick={() => { inkSet({ selected: null }); setInk(() => [], 'ink-clear'); }}><Trash2 size={14} /> Hamısını sil</button>
        </div>
        <label className="ik-chk"><input type="checkbox" checked={process.inkShow !== false} onChange={e => updateProcess(p => ({ ...p, inkShow: e.target.checked }), 'ink-show')} /><span>Baxış rejimində göstər</span></label>
        <label className="ik-chk"><input type="checkbox" checked={process.inkPrint !== false} onChange={e => updateProcess(p => ({ ...p, inkPrint: e.target.checked }), 'ink-print')} /><span>Çapda və PDF-də göstər</span></label>
      </div>
    </>
  );
}
