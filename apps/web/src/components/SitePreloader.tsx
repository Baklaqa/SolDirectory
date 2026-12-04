import { useEffect, useLayoutEffect, useState } from 'react';
import './SitePreloader.css';

const MINIMUM_VISIBLE_MS = 150;
const EXIT_DURATION_MS = 280;

export default function SitePreloader() {
  const [phase, setPhase] = useState<'visible' | 'leaving' | 'hidden'>('visible');

  useLayoutEffect(() => {
    document.getElementById('initial-preloader')?.remove();
  }, []);

  // The loader leaves as soon as the app has drawn the page. It does not wait for the window's load event: that waits for every
  // photograph, which kept the page covered for seconds on a slow phone and counted against its speed score.
  useEffect(() => {
    let hiddenTimer: ReturnType<typeof setTimeout> | undefined;
    const exitTimer = setTimeout(() => {
      setPhase('leaving');
      hiddenTimer = setTimeout(() => setPhase('hidden'), EXIT_DURATION_MS);
    }, MINIMUM_VISIBLE_MS);
    return () => {
      clearTimeout(exitTimer);
      if (hiddenTimer) clearTimeout(hiddenTimer);
    };
  }, []);

  if (phase === 'hidden') return null;

  return (
    <div
      className={`site-preloader${phase === 'leaving' ? ' site-preloader--leaving' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Loading SolDirectory"
    >
      <div className="site-preloader__content">
        <img
          className="site-preloader__logo"
          src="/images/sol-directory-logo-black-transparent-v2-640.png"
          alt=""
          aria-hidden="true"
        />
        <div className="site-preloader__track" aria-hidden="true">
          <span />
        </div>
        <span className="visually-hidden">Loading SolDirectory</span>
      </div>
    </div>
  );
}