import MobileBar from './mobile/MobileBar.jsx';
import { Home as HomeIcon, Search as SearchIcon, Sparkles, User as UserIcon } from 'lucide-react';
import { useState, useEffect } from 'react';
import { LogoFull } from './Logo.jsx';
import { api, setToken, logActivityLogout } from '../api/client.js';
import TitleEditButton from './TitleEditButton.jsx';
import HubHeader from './hubHeader/HubHeader.jsx';
import HubTile from './hubTiles/HubTile.jsx';
import { useHubCounts } from './hubTiles/hubCounts.js';
import { canSection, SECTION_KINDS } from '../access.js';

// the four sections, in the hub's order; names and subtitles can be changed by admins (settings)
const TILES = [
  { kind: 'diagrams', titleKey: 'hub_diagrams_title', title: 'İş Axışları', subKey: 'hub_diagrams_sub', sub: 'Proses xəritələri' },
  { kind: 'pdfs', titleKey: 'hub_pdf_title', title: 'Normativ Sənədlər', subKey: 'hub_pdf_sub', sub: 'Prosedurlar, prosesler, əsəsnamələr' },
  { kind: 'templates', titleKey: 'hub_tmpl_title', title: 'Şablonlar', subKey: 'hub_tmpl_sub', sub: 'Sənəd şablonları' },
  { kind: 'jobs', titleKey: 'hub_jobs_title', title: 'Vəzifə Təlimatları', subKey: 'hub_jobs_sub', sub: 'Struktur bölmələri üzrə vəzifələr' }
];

function fmtTime(d) {
  const h = d.getHours();
  const m = d.getMinutes().toString().padStart(2, '0');
  const period = h >= 12 ? 'PM' : 'AM';
  const hh = (h % 12 || 12).toString().padStart(2, '0');
  return `${hh}:${m} ${period}`;
}
function fmtDate(d) {
  const dd = d.getDate().toString().padStart(2, '0');
  const mm = (d.getMonth() + 1).toString().padStart(2, '0');
  return `${dd}.${mm}.${d.getFullYear()}`;
}

function DiagramTileIcon() {
  return (
    <svg viewBox="0 0 64 64" width="56" height="56" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="6"  y="10" width="18" height="14" rx="3" />
      <rect x="40" y="10" width="18" height="14" rx="3" />
      <rect x="6"  y="40" width="18" height="14" rx="3" />
      <rect x="40" y="40" width="18" height="14" rx="3" />
      <path d="M24 17h16" />
      <path d="M24 47h16" />
      <path d="M15 24v16" />
      <path d="M49 24v16" />
    </svg>
  );
}

function PdfTileIcon() {
  return (
    <svg viewBox="0 0 64 64" width="56" height="56" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14 6h24l12 12v34a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4Z" />
      <path d="M38 6v12h12" />
      <text x="32" y="44" textAnchor="middle" fontSize="11" fontWeight="800" stroke="none" fill="currentColor" fontFamily="inherit">PDF</text>
    </svg>
  );
}

function FileTileIcon_REMOVED() { return null; }

function TemplateTileIcon() {
  return (
    <svg viewBox="0 0 64 64" width="112" height="96" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="10" y="6" width="44" height="52" rx="4" />
      <path d="M10 20h44" />
      <path d="M18 30h12" />
      <path d="M18 38h20" />
      <path d="M18 46h16" />
      <path d="M40 30h6" />
    </svg>
  );
}

export default function SectionsHub({ onPick, onLogout }) {
  const [now, setNow] = useState(new Date());
  const [settings, setSettings] = useState(null);
  const counts = useHubCounts();
  const role = localStorage.getItem('role');
  const isAdmin = role === 'admin' || role === 'editor_2';

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    api.getSettings().then(setSettings).catch(() => setSettings({}));
  }, []);

  const s = settings || {};
  const t = (k, d) => (s[k] != null ? s[k] : d);

  async function saveSettings(patch) {
    const next = await api.updateSettings(patch);
    setSettings(next);
  }

  function logout() {
    logActivityLogout();
    setToken(null);
    localStorage.removeItem('role');
    localStorage.removeItem('username');
    onLogout();
  }

  return (
    <>
      {/* 1.9.31: the new hub bar (design A) with Light / Auto / Dark */}
      <HubHeader time={fmtTime(now)} date={fmtDate(now)} onLogout={logout} />
      {/* 2.2: phone layout (components/mobile): Hub, Axtar, Gemini, Mən (the top-right controls) */}
      <MobileBar items={[
        { key: 'hub', icon: <HomeIcon size={20} />, label: 'Hub', on: true, onClick: () => window.scrollTo({ top: 0, behavior: 'smooth' }) },
        { key: 'search', icon: <SearchIcon size={20} />, label: 'Axtar', onClick: () => { try { sessionStorage.setItem('mp-phone-search', '1'); } catch { /* private */ } onPick?.('diagrams'); } },
        { key: 'ai', icon: <Sparkles size={20} />, label: 'Gemini', onClick: () => window.dispatchEvent(new Event('mp-ai-show')) },
        { key: 'me', icon: <UserIcon size={20} />, label: 'Mən', kind: 'sheet' }
      ]} />
<br />
      <div className="home-wrap hub-wrap">
        <LogoFull size="large" />
        <h2 className="home-title">
          {t('org_title', 'ABŞERON LOGİSTİKA MƏRKƏZİ')}
          {isAdmin && settings && (
            <TitleEditButton
              heading="Başlığı dəyiş"
              nameLabel="Təşkilat adı"
              name0={t('org_title', 'ABŞERON LOGİSTİKA MƏRKƏZİ')}
              onSave={({ name }) => saveSettings({ org_title: name })}
            />
          )}
        </h2>

        {!SECTION_KINDS.some(canSection) && (
          <div className="hub-no-access">
            <b>Sizə hələ heç bir bölmə açılmayıb</b>
            <span>Hansı bölmələri görə biləcəyinizi developer seçir. Ona müraciət edin.</span>
          </div>
        )}
        <div className="sections-grid">
          {TILES.filter(x => canSection(x.kind)).map(x => (
            <HubTile key={x.kind} kind={x.kind}
              title={t(x.titleKey, x.title)} sub={t(x.subKey, x.sub)}
              count={counts[x.kind]} onPick={onPick}
              canEdit={isAdmin && !!settings} titleKey={x.titleKey} subKey={x.subKey}
              onSave={saveSettings} />
          ))}
        </div>
      </div>
    </>
  );
}
