// SelectedText.jsx (2.2.10): in the Başlıq panel, the text of the selected shapes, editable right
// there (no double click on the diagram needed). One box per selected shape; typing works like the
// shape menu's Mətn field (lists with "1. " / "- ", Shift+Enter for a new line, tidied when left),
// and the shape's height follows its text.
import { autoNodeHeight } from '../nodeMeasure.js';
import { repackLanes } from '../laneRepack.js';
import { listKeyDown } from '../textEdit/listTyping.js';
import { cleanText } from '../textEdit/cleanText.js';
import { nodeView, SHAPE_LABEL } from '../nodeStyle.js';
import './selectedText.css';

const MAX = 8;   // more than this: the first eight (the rest stay editable on the diagram)

export default function SelectedText({ process, ids, updateProcess }) {
  const set = ids.map(String);
  const nodes = process.nodes.filter(n => set.includes(String(n.id))).slice(0, MAX);
  if (!nodes.length) return null;
  function patchText(id, value) {
    updateProcess(p => {
      const newNodes = p.nodes.map(n => String(n.id) === String(id)
        ? { ...n, text: value, h: autoNodeHeight(n, value) } : n);
      const r = repackLanes(p.lanes, newNodes);
      return { ...p, nodes: r.nodes, lanes: r.lanes };
    }, `node-${id}-text`);
  }
  return (
    <div className="sp-sec st">
      <p className="sp-lbl">{nodes.length > 1 ? 'Seçili formaların mətni' : 'Seçili formanın mətni'}</p>
      {nodes.map(n => (
        <label key={n.id} className="st-item">
          <span className="st-head"><b>#{n.id}</b> {SHAPE_LABEL[nodeView(n).shape] || ''}</span>
          <textarea className="sp-in" rows={2} value={n.text || ''}
            onChange={e => patchText(n.id, e.target.value)}
            onKeyDown={e => listKeyDown(e, v => patchText(n.id, v))}
            onBlur={e => { const c = cleanText(e.target.value); if (c !== (n.text || '')) patchText(n.id, c); }} />
        </label>
      ))}
      {set.length > MAX && <p className="sp-hint">İlk {MAX} forma göstərilir.</p>}
    </div>
  );
}
