// QuickCommandsWorkspace.jsx: the developer's own window for the quick commands (1.9.29, design B).
// Opened from the card on the developer page (QuickCommandsSection.jsx). Left menu: Sına, Əmr növləri,
// Sözlər, Öz cümlələrim, Cümlələr (every sentence form, numbered: SentencesView.jsx), Yoxlama (CheckView.jsx).
//
//   Sına: type a sentence and see what the panel would do with it (nothing is run). Tested on the real list of the
//         page chosen (İş Axışları or a section), with the developer's words included.
//   Əmrlər: every command the panel understands without Gemini, with examples (a click puts one into "Sına").
//   Sözlər: each word list; built-in words grey, the developer's own green with ×; add more.
//   Öz cümlələrim: a whole sentence tied to a sentence the panel already understands ("qanunlar" → "normativ sənədləri aç").
// Saved at once to data/system/quick-words.json (backend/services/quickWords.js); open panels read it again.

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Zap, Check, X, Plus, Search, AlertTriangle, ArrowRight, MessageCircleQuestion, ShieldCheck, FlaskConical, ListTree, BookA, Quote, Rows3, Gauge } from 'lucide-react';
import { systemApi } from '../../api/systemClient.js';
import { CATALOG } from '../ai/quick/quickWords.js';
import { setQuickExtras, clean } from '../ai/quick/quickCommands.js';
import { dryRun, loadEnv } from './quickDryRun.js';
import SentencesView from './SentencesView.jsx';
import CheckView from './CheckView.jsx';
import { buildTemplates } from './quickSentences.js';
import { CATEGORIES, mineOf, withMine, sentenceForms, wordCount } from './quickCategories.js';
import './quickCommands.css';

const PAGES = [['list', 'İş Axışları'], ['pdfs', 'Normativ Sənədlər'], ['templates', 'Şablonlar'], ['jobs', 'Vəzifə Təlimatları']];
const howOf = c => (/təsdiq/.test(c.does) ? 'təsdiq' : /soruşur/i.test(c.does) ? 'soruşur' : 'dərhal');

const MENU = [
  ['test', FlaskConical, 'Sına'], ['cmds', ListTree, 'Əmr növləri'], ['words', BookA, 'Sözlər'],
  ['phrases', Quote, 'Öz cümlələrim'], ['sentences', Rows3, 'Cümlələr'], ['check', Gauge, 'Yoxlama']
];

export default function QuickCommandsWorkspace({ onClose, onSaved }) {
  const [extras, setExtras] = useState(null);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState(false);
  const [tab, setTab] = useState('test');
  const [page, setPage] = useState('list');
  const [env, setEnv] = useState({ ctx: null });
  const [test, setTest] = useState('hüquq dep qovluğunu aç');
  const [cmdQ, setCmdQ] = useState('');
  const [catPath, setCatPath] = useState('verbs.delete');
  const [catQ, setCatQ] = useState('');
  const [newWord, setNewWord] = useState('');
  const [alias, setAlias] = useState(['', '']);
  const [phrase, setPhrase] = useState(['', '']);

  useEffect(() => { systemApi.quickWords().then(x => { setExtras(x || {}); setQuickExtras(x || {}); }).catch(e => setErr(e.message)); }, []);
  // the real list of the chosen page, so "4.2-ni sil" is tested with the numbers on screen
  useEffect(() => { let gone = false; loadEnv(page).then(e => { if (!gone) setEnv(e); }); return () => { gone = true; }; }, [page]);
  const [listEnv, setListEnv] = useState(null);           // the İş Axışları list, for "Cümlələr" and "Yoxlama"
  useEffect(() => { loadEnv('list').then(setListEnv); }, []);
  useEffect(() => { const k = e => { if (e.key === 'Escape') onClose?.(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  const result = useMemo(() => (extras ? dryRun(test, env, extras) : null), [test, env, extras]);
  const cat = CATEGORIES.find(c => c.path === catPath) || CATEGORIES[0];
  const mine = extras ? mineOf(extras, cat) : [];
  const groups = useMemo(() => [...new Set(CATEGORIES.map(c => c.group))], []);
  const cmds = useMemo(() => {
    const q = clean(cmdQ);
    return CATALOG.filter(c => !q || clean(`${c.group} ${c.say} ${c.does}`).includes(q));
  }, [cmdQ]);
  const catMatches = useMemo(() => {
    const q = clean(catQ);
    if (!q) return null;
    return CATEGORIES.filter(c => clean(`${c.label} ${c.base.join(' ')} ${extras ? mineOf(extras, c).join(' ') : ''}`).includes(q));
  }, [catQ, extras]);

  if (!extras) return err ? <div className="upd-section"><p className="upd-note bad"><AlertTriangle size={14} /> {err}</p></div> : null;

  async function save(next) {
    const before = extras;
    setExtras(next); setQuickExtras(next); setErr(''); setSaved(false);
    try {
      const s = await systemApi.saveQuickWords(next);
      setExtras(s); setQuickExtras(s); setSaved(true);
      window.dispatchEvent(new Event('mp-quick-words'));
      onSaved?.(s);
      setTimeout(() => setSaved(false), 1800);
    } catch (e) { setExtras(before); setQuickExtras(before); setErr(e.message); }
  }
  function addWord() {
    if (cat.aliases) {
      const [k, v] = alias.map(s => s.trim());
      if (!k || !v) return;
      save(withMine(extras, cat, [...mine.filter(x => x.split('=')[0].trim() !== k), `${k} = ${v}`]));
      setAlias(['', '']);
      return;
    }
    const w = newWord.trim();
    if (!w || mine.includes(w)) { setNewWord(''); return; }
    save(withMine(extras, cat, [...mine, w]));
    setNewWord('');
  }
  const removeWord = w => save(withMine(extras, cat, mine.filter(x => x !== w)));
  const phrases = extras.phrases || [];
  const phraseCheck = phrase[1].trim() ? dryRun(phrase[1], env, extras) : null;
  function addPhrase() {
    const [say, run] = phrase.map(s => s.trim());
    if (!say || !run) return;
    save({ ...extras, phrases: [...phrases.filter(p => p.say !== say), { say, run }] });
    setPhrase(['', '']);
  }
  const mineCount = CATEGORIES.reduce((n, c) => n + mineOf(extras, c).length, 0);
  const sizes = env.ctx ? { groups: env.ctx.groups.length, items: env.ctx.processes.length } : env.sectionData ? { groups: (env.sectionData.groups || []).length, items: (env.sectionData.pdfs || []).length } : undefined;
  const fmt = v => Math.round(v).toLocaleString('az').replace(/,/g, ' ');

  return createPortal(
    <div className="qcw-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="qcw-win qcs" role="dialog" aria-modal="true" aria-label="Sürətli əmrlər">
        <div className="qcw-head">
          <span className="qcw-icon"><Zap size={16} /></span>
          <h3>Sürətli əmrlər</h3>
          {saved && <span className="qcs-saved"><Check size={12} /> Saxlanıldı</span>}
          <button type="button" className="upd-x" onClick={onClose} aria-label="Bağla"><X size={17} /></button>
        </div>
        <div className="qcw-main">
          <nav className="qcw-side" aria-label="Bölmələr">
            {MENU.map(([k, Icon, l]) => (
              <button key={k} type="button" className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>
                <Icon size={15} aria-hidden="true" /> {l}
                {k === 'cmds' && <span className="qcw-n">{CATALOG.length}</span>}
                {k === 'phrases' && phrases.length > 0 && <span className="qcw-n">{phrases.length}</span>}
                {k === 'words' && mineCount > 0 && <span className="qcw-n mine">+{mineCount}</span>}
              </button>
            ))}
          </nav>
          <div className="qcw-body">
            <div className="qcs-stats">
        <div><b>{CATALOG.length}</b><span>əmr növü</span></div>
        <div><b>{fmt(wordCount(extras))}</b><span>söz və ifadə</span></div>
        <div title="Siyahıların birləşməsi: hər fel × hər isim × sonluqlar × səhifədəki nömrə və adlar. Səhv yazılar da əlavə olunur. Nümunə yoxlamada 97-100% düz başa düşülür.">
          <b>≈ {fmt(listEnv ? buildTemplates(listEnv).total : sentenceForms(extras, sizes))}</b><span>cümlə forması</span></div>
      </div>
            {tab === 'test' && (
              <>
                <p className="upd-muted">
                  Gemini paneli bu əmrləri özü, AI-sız və dərhal başa düşür (0 token): səhv yazı, sonluq, latın hərfləri, ingilis, türk və rus sözləri də.
                  Burada nə başa düşdüyünü sınayın; öz sözləriniz və cümlələriniz yaşıl görünür.
                </p>
      {/* Sına */}
      <div className="qcs-test">
        <div className="qcs-test-head">
          <span>Sına: yazın, nə edəcəyini görün (heç nə icra olunmur)</span>
          <select value={page} onChange={e => setPage(e.target.value)} aria-label="Hansı səhifədə sınansın">
            {PAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <input className="qcs-input" value={test} onChange={e => setTest(e.target.value)} placeholder="Məs.: 3.2-ni təsdiqlənmiş et" aria-label="Sınaq cümləsi" />
        {result && (
          result.ok ? (
            <div className="qcs-res ok" aria-live="polite">
              <Check size={14} aria-hidden="true" />
              <div><b>{result.layer}</b> · {result.what}{result.reply && result.reply !== result.what ? <span className="qcs-reply"> "{result.reply}"</span> : null}
                <span className="qcs-how">{result.how === 'təsdiq kartı' ? <><ShieldCheck size={12} /> təsdiq kartı</> : result.how === 'soruşur' ? <><MessageCircleQuestion size={12} /> soruşur</> : result.how} · 0 token</span>
                {result.via && <span className="qcs-via">{result.via}</span>}
              </div>
            </div>
          ) : (
            <div className="qcs-res no" aria-live="polite"><ArrowRight size={14} aria-hidden="true" /><div>Sürətli əmr deyil: <b>Gemini-yə gedir</b>. Bu belə də olmalıdırsa, "Öz cümlələrim"-də bir əmrə bağlayın.</div></div>
          )
        )}
      </div>

              </>
            )}
      {tab === 'cmds' && (
        <div>
          <div className="qcs-search"><Search size={14} aria-hidden="true" /><input value={cmdQ} onChange={e => setCmdQ(e.target.value)} placeholder="Əmrlərdə axtar…" aria-label="Əmrlərdə axtar" /></div>
          <div className="qcs-list">
          {cmds.map(c => (
            <div key={c.id} className="qcs-row">
              <span className="qcs-tag">{c.group}</span>
              <div className="qcs-say">
                {c.say.split(' · ').map((s, i) => (
                  <button key={i} type="button" className="qcs-ex" title="Sınağa qoy" onClick={() => setTest(s.replace(/\s*\(.*?\)\s*/g, '').replace(/^"|"$/g, '').split(' → ')[0])}>{s}</button>
                ))}
                <span className="qcs-does">{c.does}</span>
              </div>
              <span className={`qcs-how2 ${howOf(c)}`}>{howOf(c)}</span>
            </div>
          ))}
          {!cmds.length && <p className="upd-muted">Tapılmadı.</p>}
          </div>
        </div>
      )}

      {tab === 'words' && (
        <div>
          <div className="qcs-cat">
            <select value={catPath} onChange={e => setCatPath(e.target.value)} aria-label="Söz siyahısı">
              {groups.map(g => (
                <optgroup key={g} label={g}>
                  {CATEGORIES.filter(c => c.group === g).map(c => {
                    const n = mineOf(extras, c).length;
                    return <option key={c.path} value={c.path}>{c.label}{n ? ` (+${n})` : ''}</option>;
                  })}
                </optgroup>
              ))}
            </select>
            <div className="qcs-search"><Search size={14} aria-hidden="true" /><input value={catQ} onChange={e => setCatQ(e.target.value)} placeholder="Söz axtar: hansı siyahıdadır?" aria-label="Söz axtar" /></div>
          </div>
          {catMatches && (
            <div className="qcs-found">
              {catMatches.length ? catMatches.slice(0, 12).map(c => (
                <button key={c.path} type="button" className="qcs-ex" onClick={() => { setCatPath(c.path); setCatQ(''); }}>{c.group}: {c.label}</button>
              )) : <span className="upd-muted">Heç bir siyahıda yoxdur: əlavə edə bilərsiniz.</span>}
            </div>
          )}
          <p className="qcs-lbl">{cat.group}: {cat.label}</p>
          <div className="qcs-chips">
            {cat.base.map(w => <span key={`b-${w}`} className="qcs-chip">{w}</span>)}
            {mine.map(w => (
              <span key={`m-${w}`} className="qcs-chip mine">{w}
                <button type="button" aria-label={`"${w}" sözünü sil`} onClick={() => removeWord(w)}><X size={11} /></button>
              </span>
            ))}
          </div>
          {cat.aliases ? (
            <div className="qcs-add">
              <input value={alias[0]} onChange={e => setAlias([e.target.value, alias[1]])} placeholder="Qısa ad (məs. HR)" aria-label="Qısa ad" />
              <span className="qcs-eq">=</span>
              <input value={alias[1]} onChange={e => setAlias([alias[0], e.target.value])} onKeyDown={e => e.key === 'Enter' && addWord()} placeholder="Tam adın sözləri (məs. insan resursları)" aria-label="Tam ad" />
              <button type="button" className="upd-btn" onClick={addWord}><Plus size={14} /> Əlavə et</button>
            </div>
          ) : (
            <div className="qcs-add">
              <input value={newWord} onChange={e => setNewWord(e.target.value)} onKeyDown={e => e.key === 'Enter' && addWord()} placeholder="Yeni söz və ya ifadə əlavə et…" aria-label="Yeni söz" />
              <button type="button" className="upd-btn" onClick={addWord}><Plus size={14} /> Əlavə et</button>
            </div>
          )}
          <p className="qcs-hint">Sözü sonluqsuz yazın ("sənədlərə" yox, "sənəd"). Sonluqlar, ə/e, ş/s və bir-iki hərf səhvi özü başa düşülür.</p>
        </div>
      )}

      {tab === 'phrases' && (
        <div>
          <p className="qcs-hint" style={{ marginTop: 4 }}>Bir cümləni panelin artıq başa düşdüyü əmrə bağlayın. Deyiləndə həmin əmr işləyir.</p>
          {phrases.map(p => (
            <div key={p.say} className="qcs-row">
              <span className="qcs-psay">"{p.say}"</span>
              <ArrowRight size={13} className="qcs-arrow" aria-hidden="true" />
              <span className="qcs-prun">{p.run}</span>
              <button type="button" className="qcs-x" aria-label={`"${p.say}" cümləsini sil`} onClick={() => save({ ...extras, phrases: phrases.filter(x => x.say !== p.say) })}><X size={13} /></button>
            </div>
          ))}
          <div className="qcs-add">
            <input value={phrase[0]} onChange={e => setPhrase([e.target.value, phrase[1]])} placeholder='Deyilən (məs. "səhər işi")' aria-label="Deyilən cümlə" />
            <ArrowRight size={13} className="qcs-arrow" aria-hidden="true" />
            <input value={phrase[1]} onChange={e => setPhrase([phrase[0], e.target.value])} onKeyDown={e => e.key === 'Enter' && addPhrase()} placeholder="Nə etsin (məs. iş axışlarının hesabatını aç)" aria-label="Hansı əmr" />
            <button type="button" className="upd-btn" onClick={addPhrase}><Plus size={14} /> Əlavə et</button>
          </div>
          {phraseCheck && (
            <p className={`qcs-hint ${phraseCheck.ok ? 'good' : 'bad'}`}>
              {phraseCheck.ok ? <><Check size={12} /> Başa düşür: {phraseCheck.what}</> : <><AlertTriangle size={12} /> Bu ikinci cümləni sürətli əmr kimi başa düşmür: başqa cür yazın.</>}
            </p>
          )}
        </div>
      )}
            {tab === 'sentences' && <SentencesView env={listEnv} extras={extras} onTry={t => { setTest(t); setPage('list'); setTab('test'); }} />}
            {tab === 'check' && <CheckView env={listEnv} extras={extras} onTry={t => { setTest(t); setPage('list'); setTab('test'); }} />}
            {err && <p className="upd-note bad"><AlertTriangle size={14} /> {err}</p>}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
