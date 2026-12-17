import { hasConsent } from './consent';

/**
 * Google Analytics 4, loaded only when:
 *  1. the site has a measurement ID (VITE_GA_MEASUREMENT_ID, public, looks like G-XXXXXXXXXX), and
 *  2. the visitor accepted "Analytics" in the cookie banner (lib/consent.ts).
 * With no ID nothing here runs, the tag is never downloaded and the banner does not mention analytics.
 *
 * Settings: Google signals and ad personalisation are off, cookies stay on this host only, and only the page path is sent (never the
 * query string, which can carry a token or an email address). Sign-in, dashboards, the request tracker and the admin area are never
 * counted: the same list as the Ahrefs snippet in index.html. Withdrawing consent stops the tag and deletes its cookies.
 */
const RAW_ID = String((import.meta as any).env?.VITE_GA_MEASUREMENT_ID ?? '').trim();
export const GA_ID = /^G-[A-Z0-9]{6,14}$/.test(RAW_ID) ? RAW_ID : '';
export const ANALYTICS_ENABLED = GA_ID !== '';

const PRIVATE_PATH =
  /^\/(admin|dashboard|leads|onboarding|plans|security|verification|provider|worker|find-providers|saved-providers|track|my-requests|login|signup|forgot-password|reset-password|confirm-capacity)(\/|$)/i;

let loaded = false;
let lastPath = '';

function ensureLoaded(): boolean {
  if (loaded) return true;
  if (!ANALYTICS_ENABLED) return false;
  const w = window as any;
  w.dataLayer = w.dataLayer || [];
  w.gtag = function () { w.dataLayer.push(arguments); };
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
  loaded = true;
  return true;
}

export function trackPageView(pathname: string): void {
  if (!ANALYTICS_ENABLED || !hasConsent('analytics') || PRIVATE_PATH.test(pathname) || /^\/providers\/./i.test(pathname)) return;
  if (pathname === lastPath) return;
  if (!ensureLoaded()) return;
  lastPath = pathname;
  const w = window as any;
  w[`ga-disable-${GA_ID}`] = false;
  w.gtag('event', 'page_view', { page_location: location.origin + pathname, page_path: pathname, page_title: document.title });
}

/** Stops counting and removes Google Analytics cookies from this browser. Safe to call any time. */
export function stopAnalytics(): void {
  if (!ANALYTICS_ENABLED) return;
  (window as any)[`ga-disable-${GA_ID}`] = true;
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
