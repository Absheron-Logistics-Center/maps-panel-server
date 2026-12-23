import { useEffect, useState } from 'react';
import LogoLight from '../header-logo.svg';
// dark look: the same logo with light lettering (theme/theme.js)
import LogoDark from '../header-logo-dark.svg';
import { shownTheme, subscribe } from '../theme/theme.js';

export function useLogo() {
  const [t, setT] = useState(shownTheme());
  useEffect(() => subscribe(s => setT(s.theme)), []);
  return t === 'dark' ? LogoDark : LogoLight;
}

export function LogoMark({ size = 44 }) {
  return (
    <div className="logo-mark" style={{ width: size, height: size }} aria-hidden />
  );
}

export function LogoFull({ size = 'normal' }) {
  const LogoSvg = useLogo();
  return (
    <div className="logo-row">
      <img 
        src={LogoSvg} 
        alt="Abşeron Logistika Mərkəzi" 
        className="logo-full"
        style={{ maxWidth: size === 'large' ? '600px' : '280px' }}
      />
    </div>
  );
}
/**
 * In the top bar: the page's big logo moves into the bar when it scrolls up under it
 * (shown once less than half of the big logo is still visible below the bar).
 */
export function DockLogo({ onDock } = {}) {
  const LogoSvg = useLogo();
  const [on, setOn] = useState(false);
  useEffect(() => { if (onDock) onDock(on); }, [on, onDock]);
  useEffect(() => {
    let io = null, raf = 0;
    const attach = () => {
      const el = document.querySelector('.home-wrap .logo-full');
      if (!el) { raf = requestAnimationFrame(attach); return; }
      const h = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h')) || 56;
      io = new IntersectionObserver(([en]) => setOn(en.intersectionRatio < 0.5),
        { rootMargin: `-${h}px 0px 0px 0px`, threshold: [0, 0.5, 1] });
      io.observe(el);
    };
    attach();
    return () => { if (io) io.disconnect(); cancelAnimationFrame(raf); };
  }, []);
  return <img src={LogoSvg} alt="" aria-hidden="true" className={`top-logo ${on ? 'on' : ''}`} draggable={false} />;
}
