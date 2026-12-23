// HubHeader.jsx (1.9.31): the hub page's top bar, design A of 22.12.2026, with the same
// 30px boxes and 5px corners as the section pages' bar (hubBar/HubBar.jsx):
//   left   time | date in one box
//   right  name chip (role and version), the developer's Hesablar / Fəaliyyət / version,
//          Light / Auto / Dark, sound, Çıxış
import { UpdateButton, HubAccount } from '../UpdateCenter.jsx';
import { AccountsButton } from '../AccountsCenter.jsx';
import { ActivityButton } from '../ActivityCenter.jsx';
import FeelToggle from '../../feel/FeelToggle.jsx';
import ThemeToggle from '../../theme/ThemeToggle.jsx';
import { LogOut } from '../icons.jsx';
import { useLabels } from '../../labels/LabelsContext.jsx';
import '../hubBar/hubBar.css';
import './hubHeader.css';

export default function HubHeader({ time, date, onLogout }) {
  const { t } = useLabels();
  return (
    <div className="topbar hub-top">
      <div className="top-left">
        <div className="hb-clock" aria-label="Saat və tarix">
          <span>{time}</span><i aria-hidden="true" /><span>{date}</span>
        </div>
      </div>
      <div className="top-right">
        <HubAccount />
        <AccountsButton />
        <ActivityButton />
        <UpdateButton />
        <ThemeToggle />
        <FeelToggle />
        <button className="logout-btn" onClick={onLogout}>
          <LogOut size={15} /><span>{t('topbar.logout', 'Çıxış')}</span>
        </button>
      </div>
    </div>
  );
}
