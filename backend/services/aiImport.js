// aiImport.js: ALM-AI checks a diagram that was converted from a Visio / JSON / Excel file.
// It gets the converted draft (steps, lanes, arrows) and, for Visio, a picture of the original
// page, and answers with a small list of fixes. The browser applies them and shows each one,
// so the admin can undo them before saving. It never invents new steps.
import { askLLM } from './aiProvider.js';

export const SHAPES = ['pill', 'rect', 'diamond', 'parallelogram', 'subprocess', 'manualinput', 'document', 'preparation', 'delay', 'trapezoid', 'triangledown', 'roundright',
  'circle', 'offpage', 'database', 'documents', 'display', 'looplimit', 'annotation', 'extract', 'storage', 'card', 'papertape', 'directdata', 'processes', 'msgto', 'msgfrom'];

const SYSTEM = `Sən Map-Panel-in Gemini köməkçisisən. Bir proses xəritəsi Visio (və ya JSON / Excel) faylından avtomatik çevrilib.
Sənə çevrilmiş qaralama (addımlar, panellər/zolaqlar, oxlar) və mümkünsə orijinal səhifənin şəkli verilir.
Vəzifən: yalnız açıq-aydın səhv olanı düzəltmək. Yeni addım uydurma, addım silmə, mətnin dilini dəyişmə.

Nəyə bax:
1. Forma növü: başlanğıc/son ("Start", "End", "Başla", "Son", "Bitir") → "pill"; sual və ya şərt ("...?", "var?", "təsdiqlənib?") → "diamond"; sənəd → "document"; verilənlər bazası → "database"; çoxlu sənəd → "documents"; ekran → "display"; başqa səhifəyə keçid → "offpage"; istinad dairəsi → "circle"; qeyd/şərh → "annotation". Mövcud növlər: ${SHAPES.join(', ')}. "offpage" (boş beşbucaq: axın növbəti səhifədə davam edir) və "circle" formalarını dəyişmə.
2. Mətn: Visio sətir bölgüsündən qırılmış sözləri birləşdir ("sifari- şin" → "sifarişin"), artıq boşluqları sil. Mənanı dəyişmə.
3. Panellər: adı boş və ya "Panel 1" kimi olan paneli şəkildəki başlığa görə adlandır. Faylda zolaq yoxdursa və addımların mətni açıq şəkildə fərqli icraçılar/şöbələr göstərirsə, ən çox 8 panel təklif et və hər addımı birinə ver. Əmin deyilsənsə panelə toxunma.
4. Oxlar: şəkildə aydın görünən, amma qaralamada olmayan oxu əlavə et; şərtdən çıxan oxların "Bəli"/"Xeyr" (və ya orijinal dildə) etiketi şəkildədirsə yaz. Yalnız mövcud addım nömrələri arasında.
5. Qeydlər (notes): səhifədəki sərbəst mətnlərdən hansı addıma aid olduğu aydındırsa, onu həmin addımın qeydinə əlavə et.

YALNIZ bu JSON-u qaytar (heç bir izah mətni olmadan):
{
  "nodes": [{"id": 3, "type": "diamond", "text": "..."}],
  "lanes": [{"id": "lane-1", "label": "..."}],
  "newLanes": [{"key": "a", "label": "..."}],
  "assign": [{"id": 5, "lane": "lane-2 və ya newLanes key"}],
  "edgesAdd": [{"from": 2, "to": 3, "label": "Bəli"}],
  "edgesLabel": [{"from": 3, "to": 4, "label": "Xeyr"}],
  "nodeNotes": [{"id": 4, "note": "..."}],
  "summary": ["Azərbaycan dilində qısa cümlələr: nəyi niyə dəyişdin"]
}
Dəyişiklik lazım deyilsə boş massivlər və "summary": ["Düzəliş lazım deyil."] qaytar. "nodes" içində yalnız dəyişən sahələri yaz.`;

function firstJson(text) {
  let s = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try { return JSON.parse(s); } catch { /* fall through */ }
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch { /* ignore */ } }
  return null;
}

const arr = (v, n = 200) => (Array.isArray(v) ? v.slice(0, n) : []);
const str = (v, n = 500) => (v == null ? '' : String(v).slice(0, n));

/** Keep only well-formed fixes that point at real steps / lanes. */
export function cleanPatch(p, draft) {
  const ids = new Set((draft.nodes || []).map(n => String(n.id)));
  const laneIds = new Set((draft.lanes || []).map(l => String(l.id)));
  const newKeys = new Set();
  const out = { nodes: [], lanes: [], newLanes: [], assign: [], edgesAdd: [], edgesLabel: [], nodeNotes: [], summary: [] };
  for (const n of arr(p?.nodes)) {
    if (!ids.has(String(n?.id))) continue;
    const o = { id: n.id };
    if (SHAPES.includes(n.type)) o.type = n.type;
    if (typeof n.text === 'string' && n.text.trim()) o.text = str(n.text).trim();
    if (o.type || o.text) out.nodes.push(o);
  }
  for (const l of arr(p?.lanes, 30)) if (laneIds.has(String(l?.id)) && str(l.label, 120).trim()) out.lanes.push({ id: String(l.id), label: str(l.label, 120).trim() });
  for (const l of arr(p?.newLanes, 8)) {
    const key = str(l?.key, 20).trim(), label = str(l?.label, 120).trim();
    if (key && label && !newKeys.has(key)) { newKeys.add(key); out.newLanes.push({ key, label }); }
  }
  for (const a of arr(p?.assign)) if (ids.has(String(a?.id)) && (laneIds.has(String(a.lane)) || newKeys.has(String(a.lane)))) out.assign.push({ id: a.id, lane: String(a.lane) });
  for (const e of arr(p?.edgesAdd, 60)) if (ids.has(String(e?.from)) && ids.has(String(e?.to)) && String(e.from) !== String(e.to)) out.edgesAdd.push({ from: e.from, to: e.to, ...(str(e.label, 80).trim() ? { label: str(e.label, 80).trim() } : {}) });
  for (const e of arr(p?.edgesLabel, 60)) if (ids.has(String(e?.from)) && ids.has(String(e?.to)) && str(e.label, 80).trim()) out.edgesLabel.push({ from: e.from, to: e.to, label: str(e.label, 80).trim() });
  for (const n of arr(p?.nodeNotes, 60)) if (ids.has(String(n?.id)) && str(n.note).trim()) out.nodeNotes.push({ id: n.id, note: str(n.note).trim() });
  out.summary = arr(p?.summary, 12).map(x => str(x, 300)).filter(Boolean);
  return out;
}

/**
 * draft: { title, lanes:[{id,label}], nodes:[{id,type,text,lane,x,y}], edges:[{from,to,label}], notes:[], warnings:[] }
 * image: base64 PNG of the original page (optional)
 */
export async function checkImport({ draft, image, model, signal }) {
  const text = `Fayl: ${str(draft.fileName, 200)}\nBaşlıq: ${str(draft.title, 200)}\n\nÇevrilmiş qaralama (JSON):\n${JSON.stringify({
    lanes: draft.lanes, nodes: draft.nodes, edges: draft.edges, notes: draft.notes, warnings: draft.warnings
  }).slice(0, 60000)}`;
  const attachments = image ? [{ kind: 'image', name: 'orijinal-sehife.png', mime: 'image/png', data: image }] : [];
  const out = await askLLM({ system: SYSTEM, messages: [{ role: 'user', content: text, attachments }], model, thinking: 'low', json: true, signal });
  const parsed = firstJson(out.text);
  if (!parsed) { const e = new Error('Gemini cavabı oxunmadı.'); e.status = 502; e.out = out; throw e; }
  return { patch: cleanPatch(parsed, draft), out };
}
