// HubBar.jsx: the top bar of the four section pages (İş Axışları, Normativ Sənədlər,
// Şablonlar, Vəzifə Təlimatları), in the look the owner sent on 17.12.2026:
//   left    Geri, then time | date in one box
//   middle  the four sections in one joined box (the open one is marked), to jump between them
//   right   the search field (always open), Gemini and open / close all
// When the page's big logo scrolls up under the bar it docks in the middle (1.8.20); the
// section switch steps aside for it and comes back when you scroll up again.
import { useState, useEffect } from 'react';
import { ChevronLeft, Search, Home as HomeIcon, FileSpreadsheet, Plus } from 'lucide-react';
import MobileBar, { openPhoneSearch } from '../mobile/MobileBar.jsx';
import { DockLogo } from '../Logo.jsx';
import HubStats from '../hubStats/HubStats.jsx';

// an İstifadəçi (viewer) login does not get the (i); admins and the developer do
const seesStats = () => { try { return localStorage.getItem('dev') === '1' || localStorage.getItem('role') !== 'viewer'; } catch { return false; } };
import AiButton from '../ai/AiButton.jsx';
import { canList } from '../../access.js';
import { useLabels } from '../../labels/LabelsContext.jsx';
import './hubBar.css';

export const HUBS = [
  { kind: 'diagrams', label: 'İş Axışları' },
  { kind: 'pdfs', label: 'Normativ Sənədlər' },
  { kind: 'templates', label: 'Şablonlar' },
  { kind: 'jobs', label: 'Vəzifə Təlimatları' }
];

// open / close all: three lines with up-and-down chevrons beside them (the owner's picture);
// when everything is open the chevrons point inward (close all)
function ListChevrons({ closing }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h9M3 12h9M3 18h9" />
      {closing
        ? <path d="M16 4l3 3 3-3M16 20l3-3 3 3" />
        : <path d="M16 9l3-3 3 3M16 15l3 3 3-3" />}
    </svg>
  );
}

export default function HubBar({
  current, onBack, onSwitch, time, date,
  query, setQuery, searchRef,
  aiOpen, setAiOpen,
  showCollapse, allOpen, onToggleCollapse,
  onReport, onNew
}) {
  const { tByText, rawByText, LabelPen } = useLabels();
  const [docked, setDocked] = useState(false);
  // 2.2: the hub's "Axtar" (phone) brings you here with the search open
  useEffect(() => {
    let go = false;
    try { go = sessionStorage.getItem('mp-phone-search') === '1'; sessionStorage.removeItem('mp-phone-search'); } catch { /* private */ }
    if (go && searchRef) openPhoneSearch(searchRef);
    return () => document.body.classList.remove('mb-search-open');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const hubs = HUBS.filter(h => h.kind === current || canList(h.kind));

  return (
    <div className={`topbar tb-list hub-bar ${docked ? 'is-docked' : ''}`}>
      {/* the big logo moves in here when it scrolls under the bar */}
      <DockLogo onDock={setDocked} />
      {/* statistics of the sections under (i), bottom left (not on hesabat) */}
      {/* the (i) statistics: admins and the developer, not İstifadəçi (viewer) logins */}
      {seesStats() && <HubStats current={current} />}
      <div className="top-left">
        {onBack && (
          <button className="hb-btn" onClick={onBack}>
            <ChevronLeft size={15} /><span>{tByText('Geri')}</span>
          </button>
        )}
        <div className="hb-clock" aria-label="Saat və tarix">
          <span>{time}</span><i aria-hidden="true" /><span>{date}</span>
        </div>
        {/* the comments control docks here (CommentsLayer) */}
        <span className="hb-comments" />
        {/* 2.2: on a phone the section's name stands here (the section switch and clock step aside) */}
        <b className="hb-title-m">{tByText((HUBS.find(h => h.kind === current) || {}).label || '')}</b>
      </div>
      {/* 2.2: phone layout: Hub, Axtar, Hesabat, Yeni (components/mobile) */}
      <MobileBar items={[
        onBack && { key: 'hub', icon: <HomeIcon size={20} />, label: 'Hub', onClick: onBack },
        searchRef && { key: 'search', icon: <Search size={20} />, label: 'Axtar', onClick: () => openPhoneSearch(searchRef) },
        onReport && { key: 'report', icon: <FileSpreadsheet size={20} />, label: 'Hesabat', onClick: onReport },
        onNew && { key: 'new', icon: <Plus size={20} />, label: 'Yeni', onClick: onNew }
      ]} />

      {onSwitch && hubs.length > 1 && (
        <nav className="hb-hubs" aria-label="Bölmələr">
          {hubs.map(h => (
            <button key={h.kind} type="button" data-live={`hub-${h.kind}`}
              className={h.kind === current ? 'on' : ''}
              aria-current={h.kind === current ? 'page' : undefined}
              onClick={() => h.kind !== current && onSwitch(h.kind)}>
              {tByText(h.label)}
            </button>
          ))}
        </nav>
      )}

      <div className="top-right">
        <label className="hb-search">
          <Search size={14} aria-hidden="true" />
          <input
            ref={searchRef}
            type="text"
            placeholder={rawByText('Ad və ya nömrə ilə axtar') + '…'}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') { setQuery(''); e.currentTarget.blur(); } }}
            onBlur={e => { if (!e.currentTarget.value) document.body.classList.remove('mb-search-open'); }}
          />
        </label>
        <LabelPen text="Ad və ya nömrə ilə axtar" />
        <AiButton active={aiOpen} onClick={() => setAiOpen(v => !v)} withLabel />
        {showCollapse && (
          <button
            className="icon-btn"
            title={allOpen ? 'Hamısını bağla' : 'Hamısını aç'}
            onClick={onToggleCollapse}
          >
            <ListChevrons closing={allOpen} />
          </button>
        )}
      </div>
    </div>
  );
}
