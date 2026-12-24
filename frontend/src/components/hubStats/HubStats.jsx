// HubStats.jsx: the (i) at the bottom left of the four section pages (admins and the developer;
// HubBar does not show it to İstifadəçi / viewer logins). Hovering it shows the
// numbers of the section you are in (only that one, not all four): folders, sub-folders,
// items, each status and the archive. 2.2.12: shown as a box in the side panel's style (design A2):
// a head, four number tiles and the statuses as the list's status badges.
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

// 2.2.12: the numbers of one section, for the box (design A2): four tiles and the statuses
function sectionData(s, r, t) {
  const groups = Array.isArray(r?.groups) ? r.groups : [];
  const items = (Array.isArray(s.list(r)) ? s.list(r) : []).filter(x => !x?.archived);
  const top = groups.filter(g => g.parentId == null || g.parentId === 0).length;
  const tiles = [
    [s.items, items.length],
    ['Qrup', top],
    ['Alt qrup', groups.length - top],
    ['Arxivdə', Array.isArray(r?.archived) ? r.archived.length : 0, 'muted']
  ];
  const statuses = s.order.map(k => {
    const m = s.meta[k];
    return { label: t(m.id, m.default), cls: m.cls, n: items.filter(x => x.status === k).length };
  });
  statuses.push({ label: 'Statussuz', cls: 'none', n: items.filter(x => !x.status || !s.meta[x.status]).length });
  return { tiles, statuses };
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
  const blocks = data ? order.filter(s => data[s.kind]).map(s => ({ title: t(s.titleKey, s.title), ...sectionData(s, data[s.kind], t) })) : [];

  return createPortal(
    <div className="hub-stats">
      {open && (
        <div className="hs-box" role="tooltip">
          {!blocks.length && <div className="hs-wait"><MpLoader size={13} label="Yüklənir…" /></div>}
          {blocks.map((b, bi) => (
            <div key={bi} className="hs-block">
              <div className="hs-head">{b.title}<span>Statistika</span></div>
              <div className="hs-sec">
                <div className="hs-k">Ümumi</div>
                <div className="hs-tiles">
                  {b.tiles.map(([label, n, tone]) => (
                    <div key={label} className="hs-tile"><div className={`hs-n ${tone || ''}`}>{n}</div><div className="hs-l">{label}</div></div>
                  ))}
                </div>
              </div>
              <div className="hs-sec">
                <div className="hs-k">Status</div>
                {b.statuses.map(x => (
                  <div key={x.label} className="hs-row"><span className={`hs-badge st-${x.cls}`}>{x.label}</span><span className="hs-c">{x.n}</span></div>
                ))}
              </div>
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
