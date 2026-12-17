import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useConsent } from '../lib/consent';
import { ANALYTICS_ENABLED, stopAnalytics, trackPageView } from '../lib/analytics';

/** Counts each page the visitor opens, once, if the site has a Google Analytics ID and the visitor accepted analytics. */
export default function AnalyticsPageViews() {
  const { pathname } = useLocation();
  const accepted = useConsent()?.analytics === true;

  useEffect(() => {
    if (!ANALYTICS_ENABLED) return undefined;
    if (!accepted) { stopAnalytics(); return undefined; }
    // A moment's wait so the page has set its own title before it is read.
    const t = window.setTimeout(() => trackPageView(pathname), 300);
    return () => window.clearTimeout(t);
  }, [pathname, accepted]);

  return null;
}
