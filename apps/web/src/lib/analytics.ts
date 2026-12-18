import { hasConsent } from './consent';

/**
 * Google Analytics 4 and Google Tag Manager, loaded only when:
 *  1. the site has a measurement ID (VITE_GA_MEASUREMENT_ID, G-XXXXXXXXXX) and/or a container ID (VITE_GTM_ID, GTM-XXXXXXX), both public, and
 *  2. the visitor accepted "Analytics" in the cookie banner (lib/consent.ts).
 * With neither ID nothing here runs, no Google script is downloaded and the banner does not mention analytics.
 *
 * Google Analytics is sent from here directly. The Tag Manager container is loaded as well and receives a "sd_page_view" event on every
 * page (page_path, page_location, page_title), so other tags can be added there. DO NOT add a second GA4 tag for the same measurement ID
 * in the container, or every visit is counted twice. Consent mode starts as denied and is switched to granted only for analytics storage;
 * withdrawing consent switches it back, stops page views and deletes the _ga cookies.
 *
 * Only the page path is sent (never the query string, which can carry a token or an email address). Google signals and ad
 * personalisation are off, and cookies stay on this host. Sign-in, dashboards, the request tracker and the admin area are never
 * counted: the same list as the Ahrefs snippet in index.html.
 */
const rawGa = String((import.meta as any).env?.VITE_GA_MEASUREMENT_ID ?? '').trim();
const rawGtm = String((import.meta as any).env?.VITE_GTM_ID ?? '').trim();
export const GA_ID = /^G-[A-Z0-9]{6,14}$/.test(rawGa) ? rawGa : '';
export const GTM_ID = /^GTM-[A-Z0-9]{4,12}$/.test(rawGtm) ? rawGtm : '';
export const ANALYTICS_ENABLED = GA_ID !== '' || GTM_ID !== '';

const PRIVATE_PATH =
  /^\/(admin|dashboard|leads|onboarding|plans|security|verification|provider|worker|find-providers|saved-providers|track|my-requests|login|signup|forgot-password|reset-password|confirm-capacity)(\/|$)/i;

let loaded = false;
let lastPath = '';

function gtagFn(): (...args: unknown[]) => void {
  return (window as any).gtag;
}

function ensureLoaded(): boolean {
  if (loaded) return true;
  if (!ANALYTICS_ENABLED) return false;
  const w = window as any;
  w.dataLayer = w.dataLayer || [];
  w.gtag = function () { w.dataLayer.push(arguments); };
  // Nothing is stored or measured until the line below says so; it runs only because the visitor accepted analytics.
  w.gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' });
  w.gtag('consent', 'update', { analytics_storage: 'granted' });
  if (GA_ID) {
    w.gtag('js', new Date());
    w.gtag('config', GA_ID, {
      send_page_view: false, // sent by trackPageView, so single-page navigation is counted once and without the query string
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_domain: location.hostname,
    });
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
    document.head.appendChild(s);
  }
  if (GTM_ID) {
    w.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
    const g = document.createElement('script');
    g.async = true;
    g.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}`;
    document.head.appendChild(g);
  }
  loaded = true;
  return true;
}

export function trackPageView(pathname: string): void {
  if (!ANALYTICS_ENABLED || !hasConsent('analytics') || PRIVATE_PATH.test(pathname) || /^\/providers\/./i.test(pathname)) return;
  if (pathname === lastPath) return;
  if (!ensureLoaded()) return;
  lastPath = pathname;
  const w = window as any;
  if (GA_ID) w[`ga-disable-${GA_ID}`] = false;
  const params = { page_location: location.origin + pathname, page_path: pathname, page_title: document.title };
  if (GA_ID) gtagFn()('event', 'page_view', params);
  if (GTM_ID) w.dataLayer.push({ event: 'sd_page_view', ...params });
}

/** Stops counting and removes Google Analytics cookies from this browser. Safe to call any time. */
export function stopAnalytics(): void {
  if (!ANALYTICS_ENABLED) return;
  const w = window as any;
  if (GA_ID) w[`ga-disable-${GA_ID}`] = true;
  if (loaded) gtagFn()('consent', 'update', { analytics_storage: 'denied' });
  lastPath = '';
  const parts = location.hostname.split('.');
  const domains = ['', location.hostname, ...parts.slice(1).map((_, i) => '.' + parts.slice(i + 1).join('.'))];
  document.cookie.split(';').forEach((c) => {
    const name = c.split('=')[0].trim();
    if (name !== '_ga' && !name.startsWith('_ga_')) return;
    domains.forEach((d) => {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ''}`;
    });
  });
}
