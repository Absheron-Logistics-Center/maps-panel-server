// QuickCommandsSection.jsx: the "Sürətli əmrlər" card on the developer page (1.9.29, design B).
// Shows the numbers and opens the quick commands' own window (QuickCommandsWorkspace.jsx).

import { useEffect, useState } from 'react';
import { Zap, ArrowUpRight } from 'lucide-react';
import { systemApi } from '../../api/systemClient.js';
import { CATALOG } from '../ai/quick/quickWords.js';
import { setQuickExtras } from '../ai/quick/quickCommands.js';
import { sentenceForms, wordCount } from './quickCategories.js';
import { loadEnv } from './quickDryRun.js';
import { buildTemplates } from './quickSentences.js';
import QuickCommandsWorkspace from './QuickCommandsWorkspace.jsx';
import './quickCommands.css';

const fmt = v => Math.round(v).toLocaleString('az').replace(/,/g, ' ');

export default function QuickCommandsSection() {
  const [extras, setExtras] = useState(null);
  const [open, setOpen] = useState(false);
  const [total, setTotal] = useState(null);
  useEffect(() => { systemApi.quickWords().then(x => { setExtras(x || {}); setQuickExtras(x || {}); }).catch(() => setExtras({})); }, []);
  useEffect(() => { if (extras) loadEnv('list').then(env => setTotal(buildTemplates(env).total)); }, [extras]);
  if (!extras) return null;
  return (
    <div className="upd-section qcs">
      <h4 className="upd-h"><Zap size={14} /> Sürətli əmrlər</h4>
      <div className="qcs-stats">
        <div><b>{CATALOG.length}</b><span>əmr növü</span></div>
        <div><b>{fmt(wordCount(extras))}</b><span>söz və ifadə</span></div>
        <div title="Hər fel × hər isim × sonluqlar × səhifədəki nömrə və adlar"><b>≈ {fmt(total ?? sentenceForms(extras))}</b><span>cümlə forması</span></div>
      </div>
      <p className="upd-muted">AI-sız, dərhal işləyən əmrlər: sınamaq, bütün əmrlər, sözlər, öz cümlələriniz, milyonlarla cümlə və onların yoxlanması ayrı pəncərədədir.</p>
      <button type="button" className="upd-btn qcs-open" onClick={() => setOpen(true)}>Sürətli əmrləri aç <ArrowUpRight size={14} /></button>
      {open && <QuickCommandsWorkspace onClose={() => setOpen(false)} onSaved={x => setExtras(x)} />}
    </div>
  );
}
