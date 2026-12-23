// HubStats.jsx: the (i) at the bottom left of the four section pages (admins and the developer;
// HubBar does not show it to İstifadəçi / viewer logins). Hovering it shows the
// numbers of the section you are in (only that one, not all four): folders, sub-folders,
// items, each status and the archive. Plain text in SF Mono, labels lined up at the colon.
// Not on the hesabat pages. Read when first hovered, then kept for a minute.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import { api } from '../../api/client.js';
import { pdfsApi } from '../../api/pdfsClient.js';
import { templatesApi } from '../../api/templatesClient.js';
import { jobsApi } from '../../api/jobsClient.js';
import { PROCESS_STATUS_META, PROCESS_STATUS_ORDER, DOC_STATUS_META, DOC_STATUS_ORDER, JOB_STATUS_META, JOB_STATUS_ORDER } from '../Status.jsx';
import { canList } from '../../access.js';
import { useLabels } from '../../labels/LabelsContext.jsx';
import './hubStats.css';
import { MpLoader } from '../loader/MpLoader.jsx';

export const SECTIONS = [
  { kind: 'diagrams', titleKey: 'hub_diagrams_title', title: 'İş Axışları', items: 'İş axışları', load: () => api.listProcesses(), list: r => r.processes, meta: PROCESS_STATUS_META, order: PROCESS_STATUS_ORDER },
  { kind: 'pdfs', titleKey: 'hub_pdf_title', title: 'Normativ Sənədlər', items: 'Sənəd sayı', load: () => pdfsApi.list(), list: r => r.pdfs, meta: DOC_STATUS_META, order: DOC_STATUS_ORDER },
  { kind: 'templates', titleKey: 'hub_tmpl_title', title: 'Şablonlar', items: 'Şablon sayı', load: () => templatesApi.list(), list: r => r.pdfs || r.templates, meta: DOC_STATUS_META, order: DOC_STATUS_ORDER },
  { kind: 'jobs', titleKey: 'hub_jobs_title', title: 'Vəzifə Təlimatları', items: 'Təlimat sayı', load: () => jobsApi.list(), list: r => r.pdfs || r.jobs, meta: JOB_STATUS_META, order: JOB_STATUS_ORDER }
];

const KEEP_MS = 60000;
const cache = {};   // kind -> { at, data }

// the section you are in (all of them only if the page is none of the four)
const shownSections = (current) => {
  const mine = SECTIONS.filter(s => s.kind === current);
  return mine.length ? mine : SECTIONS;
};

export async function loadSections(list) {
  const out = {};
  await Promise.all(list.filter(s => canList(s.kind)).map(async (s) => {
    const c = cache[s.kind];
    if (c && Date.now() - c.at < KEEP_MS) { out[s.kind] = c.data; return; }
    try { out[s.kind] = await s.load(); cache[s.kind] = { at: Date.now(), data: out[s.kind] }; } catch { /* a section this login cannot read is left out */ }
  }));
  return out;
}

function sectionLines(s, r, t) {
  const groups = Array.isArray(r?.groups) ? r.groups : [];
  const items = (Array.isArray(s.list(r)) ? s.list(r) : []).filter(x => !x?.archived);
  const top = groups.filter(g => g.parentId == null || g.parentId === 0).length;
  const lines = [
    ['Qrup sayı', top],
    ['Alt qrup sayı', groups.length - top],
    [s.items, items.length]
  ];
  for (const k of s.order) {
    const m = s.meta[k];
    lines.push([t(m.id, m.default), items.filter(x => x.status === k).length]);
  }
  lines.push(['Statussuz', items.filter(x => !x.status || !s.meta[x.status]).length]);
  lines.push(['Arxivdə', Array.isArray(r?.archived) ? r.archived.length : 0]);
  return lines;
}

// SF Mono has no "ə": each one gets a box exactly one character wide, so the columns stay straight
function Mono({ text }) {
  const parts = String(text).split(/([əƏ])/);
  return parts.map((p, i) => (/^[əƏ]$/.test(p) ? <span key={i} className="hs-ch">{p}</span> : p));
}

export default function HubStats({ current }) {
  const { t } = useLabels();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);

  async function show() {
    setOpen(true);
    if (busy) return;
    setBusy(true);
    try { const d = await loadSections(shownSections(current)); if (live.current) setData(d); } finally { if (live.current) setBusy(false); }
  }

  const order = shownSections(current);
  const blocks = data ? order.filter(s => data[s.kind]).map(s => ({ title: t(s.titleKey, s.title), lines: sectionLines(s, data[s.kind], t) })) : [];
  const width = Math.max(0, ...blocks.flatMap(b => b.lines.map(([l]) => String(l).length)));

  return createPortal(
    <div className="hub-stats">
      {open && (
        <div className="hs-text" role="tooltip">
          {!blocks.length && <div className="hs-line"><MpLoader size={13} label="Yüklənir…" /></div>}
          {blocks.map((b, bi) => (
            <div key={bi} className="hs-block">
              <div className="hs-title"><Mono text={`${b.title}:`} /></div>
              {b.lines.map(([label, value], i) => (
                <div key={i} className="hs-line"><Mono text={`${String(label).padStart(width, ' ')}: ${value}`} /></div>
              ))}
            </div>
          ))}
        </div>
      )}
      <button type="button" className="hs-i" aria-label="Statistika"
        onMouseEnter={show} onMouseLeave={() => setOpen(false)} onFocus={show} onBlur={() => setOpen(false)}>
        <Info size={14} />
      </button>
    </div>,
    document.body
  );
}
