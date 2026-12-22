// AiFeaturesSection.jsx: the developer's switches for every Gemini feature (1.9.20, design A).
//
// Two switches per feature:
//   İşləyir: off = the feature does not exist for admins (the server refuses it too)
//   Görünür: off = admins do not see its button, it keeps working in the background
// The switches apply to everyone, the developer too. Saved at once (backend/services/aiFeatures.js).

import { useEffect, useState } from 'react';
import {
  SlidersHorizontal, Sparkles, Paperclip, Camera, Eye, Brain, Cpu, Mic, Ear, Volume2,
  Workflow, FileText, History, GraduationCap, Gauge, AlertTriangle,
  Files, BriefcaseBusiness, Table2, MessageSquare, Zap
} from 'lucide-react';
import { systemApi } from '../../api/systemClient.js';
import './aiFeatures.css';

const GROUPS = [
  { title: null, rows: [
    ['gemini', Sparkles, 'Gemini', 'Hamısı: söndürsəniz adminlərdə Gemini düyməsi yoxdur']
  ] },
  { title: 'Yazı qutusu', rows: [
    ['attach', Paperclip, 'Fayl əlavə et', 'PDF, şəkil, Word, Excel'],
    ['snapshot', Camera, 'Diaqramın şəkli', 'Açıq diaqramı Gemini-yə göstərmək'],
    ['live', Eye, 'Canlı', 'Qurarkən kursoru ekranda görmək; gizlidirsə həmişə açıq'],
    ['deep', Brain, 'Dərin', 'Dərin düşünmə; gizlidirsə həmişə açıq'],
    ['model', Cpu, 'Model seçimi', 'Gizli və ya söndürülübsə həmişə Avtomatik']
  ] },
  { title: 'Səs', rows: [
    ['voice', Mic, 'Səsli söhbət', 'Mikrofon düyməsi'],
    ['wake', Ear, '"Hey Gemini"', 'Səslə çağırmaq; gizlidirsə düyməsi görünmür, yenə işləyir'],
    ['speak', Volume2, 'Səsli cavab', 'Gemini cavabı səslə deyir (ElevenLabs)']
  ] },
  { title: 'Gemini nə edə bilər', rows: [
    ['word', FileText, 'Word sənədi yazmaq', 'İş axınlarından sənəd'],
    ['quick', Zap, 'Sürətli əmrlər', '"Normativ sənədləri aç" kimi sadə əmrlər AI-sız, dərhal, 0 token'],
    ['voiceQuick', Zap, 'Səs yalnız sürətli əmrlərlə', 'Səslə deyilən və əmr olmayan söz Gemini-yə getmir (gözləmə yoxdur). Söndürsəniz səs Gemini ilə danışır']
  ] },
  { title: 'Panelin bölmələri', rows: [
    ['history', History, 'Tarixçə', 'Köhnə söhbətlər'],
    ['learn', GraduationCap, 'Öyrəndikləri', 'Gemini-nin qeydləri'],
    ['usage', Gauge, 'Model və istifadə', 'Limitlər, sorğular']
  ] }
];
// no button of their own: only "İşləyir"
const NO_BUTTON = new Set(['actions', 'word', 'readAll', 'quick', 'voiceQuick']);

// 1.9.21: per section, what Gemini may read and change: [title, icon, note, readKey, writeKey | null]
const SECTIONS = [
  ['İş Axışları', Workflow, 'Diaqramlar: yaratmaq, dəyişmək, köçürmək, silmək', 'diagramsRead', 'actions'],
  ['Normativ Sənədlər', FileText, 'Fayl əlavə etmək, köçürmək, ad / status, arxiv', 'pdfsRead', 'pdfsWrite'],
  ['Şablonlar', Files, 'Fayl əlavə etmək, köçürmək, ad / status, arxiv', 'templatesRead', 'templatesWrite'],
  ['Vəzifə Təlimatları', BriefcaseBusiness, 'Fayl əlavə etmək, köçürmək, ad / status, arxiv', 'jobsRead', 'jobsWrite'],
  ['Hesabat cədvəlləri', Table2, 'Sətir əlavə etmək, dəyişmək, silmək', 'hesabatRead', 'hesabatWrite'],
  ['Şərhlər', MessageSquare, 'Yalnız oxumaq', 'commentsRead', null]
];

function Switch({ on, disabled, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={!!on} aria-label={label} disabled={disabled}
      className={`aif-sw ${on ? 'on' : ''}`} onClick={() => onChange(!on)} />
  );
}

export default function AiFeaturesSection() {
  const [f, setF] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => { systemApi.aiFeatures().then(setF).catch(e => setErr(e.message)); }, []);
  if (!f) return err ? <div className="upd-section"><p className="upd-note bad"><AlertTriangle size={14} /> {err}</p></div> : null;

  async function save(patch) {
    const before = f;
    // shown at once; put back if the server refuses
    setF(cur => ({ ...cur, ...patch, show: { ...cur.show, ...(patch.show || {}) } }));
    setErr('');
    try {
      setF(await systemApi.saveAiFeatures(patch));
      window.dispatchEvent(new Event('mp-ai-features'));
    } catch (e) { setF(before); setErr(e.message); }
  }

  const allOff = f.gemini === false;
  return (
    <div className="upd-section aif">
      <h4 className="upd-h"><SlidersHorizontal size={14} /> Gemini funksiyaları</h4>
      <p className="upd-muted">
        <b>İşləyir</b> söndürülsə funksiya adminlərdə yoxdur. <b>Görünür</b> söndürülsə düyməsi adminlərdə görünmür,
        amma arxa planda işləyir. <b>Bölmələr</b>: Gemini hansı bölməni oxuya və dəyişə bilər (söndürülsə "icazə yoxdur" deyir).
        Açarlar hamıya, developer daxil, aiddir; bu səhifə həmişə açıqdır, söndürdüyünüzü burada geri açırsınız.
      </p>
      <div className="aif-cols" aria-hidden="true"><span /><span>İşləyir</span><span>Görünür</span></div>
      {GROUPS.map((g, gi) => (
        <div key={gi} className="aif-group">
          {g.title && <p className="aif-gtitle">{g.title}</p>}
          {g.rows.map(([k, Icon, title, note]) => {
            const works = f[k] !== false;
            const shows = f.show?.[k] !== false;
            const dim = k !== 'gemini' && allOff;
            return (
              <div key={k} className={`aif-row ${dim ? 'dim' : ''}`}>
                <Icon size={17} className="aif-ic" aria-hidden="true" />
                <div className="aif-t"><b>{title}</b><span>{note}</span></div>
                <Switch on={works} disabled={dim} label={`${title}: işləyir`} onChange={v => save({ [k]: v })} />
                {NO_BUTTON.has(k)
                  ? <span className="aif-na" title="Bunun ayrıca düyməsi yoxdur">—</span>
                  : <Switch on={works && shows} disabled={dim || !works} label={`${title}: adminlərdə görünür`}
                      onChange={v => save({ show: { [k]: v } })} />}
              </div>
            );
          })}
        </div>
      ))}
      {/* 1.9.21: what Gemini may read / change in each section */}
      <div className="aif-group">
        <p className="aif-gtitle">Bölmələr</p>
        <div className="aif-cols" aria-hidden="true"><span /><span>Oxuyur</span><span>Dəyişir</span></div>
        {SECTIONS.map(([title, Icon, note, rk, wk]) => {
          const reads = f[rk] !== false;
          const writes = wk ? f[wk] !== false : false;
          return (
            <div key={rk} className={`aif-row ${allOff ? 'dim' : ''}`}>
              <Icon size={17} className="aif-ic" aria-hidden="true" />
              <div className="aif-t"><b>{title}</b><span>{note}</span></div>
              <Switch on={reads} disabled={allOff} label={`${title}: Gemini oxuyur`}
                onChange={v => save(v ? { [rk]: true } : { [rk]: false, ...(wk ? { [wk]: false } : {}) })} />
              {wk
                ? <Switch on={reads && writes} disabled={allOff || !reads} label={`${title}: Gemini dəyişir`} onChange={v => save({ [wk]: v })} />
                : <span className="aif-na" title="Gemini şərh yazmır">—</span>}
            </div>
          );
        })}
      </div>
      {err && <p className="upd-note bad"><AlertTriangle size={14} /> {err}</p>}
    </div>
  );
}
