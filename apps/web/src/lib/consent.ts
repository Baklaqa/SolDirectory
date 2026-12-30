import { useSyncExternalStore } from 'react';

/** Where the unfinished "Get matched" form is saved. The number goes up when the steps change, because a saved step position would then be wrong. */
export const MATCH_DRAFT_KEY = 'mw_draft_v6';
const OLD_MATCH_DRAFT_KEYS = ['mw_draft', 'mw_draft_v2', 'mw_draft_v3', 'mw_draft_v4', 'mw_draft_v5'];
export const removeOldMatchDrafts = () => OLD_MATCH_DRAFT_KEYS.forEach((key) => localStorage.removeItem(key));

/**
 * The visitor's privacy choices, kept in this browser only.
 *
 *  - essential: always on. Keeps you signed in, remembers this very choice and protects forms.
 *  - saveProgress: remembers answers in the "Get matched" form, on this device and (until sent) on our server, so a
 *    person can come back to an unfinished request. Off until the visitor says yes.
 *
 *  - analytics: Google Analytics (see lib/analytics.ts). Off until the visitor says yes, and only offered when the site has a
 *    measurement ID. Withdrawing it stops the tag and deletes its cookies.
 *
 * If more optional things are ever added they get their own switch here, and `hasConsent` is the single place code asks.
 */
export interface Consent {
  /** Bump when the wording or the categories change, so people are asked again. */
  version: 2;
  savedAt: string;
  saveProgress: boolean;
  analytics: boolean;
}

export type ConsentKey = 'saveProgress' | 'analytics';

const KEY = 'sd_consent_v2';
const LEGACY_KEY = 'sd_consent_v1';
const OPEN_EVENT = 'sd:open-consent';
const listeners = new Set<() => void>();
let cache: Consent | null | undefined;

function read(): Consent | null {
  if (cache !== undefined) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Consent) : null;
    // An older (version 1) choice had no analytics switch, so the visitor is asked again.
    cache = parsed && parsed.version === 2 && typeof parsed.saveProgress === 'boolean' && typeof parsed.analytics === 'boolean' ? parsed : null;
  } catch {
    cache = null;
  }
  return cache;
}

export function getConsent(): Consent | null {
  return read();
}

export function hasConsent(key: ConsentKey): boolean {
  return read()?.[key] === true;
}

export function setConsent(choices: { saveProgress: boolean; analytics: boolean }): void {
  const next: Consent = { version: 2, savedAt: new Date().toISOString(), saveProgress: choices.saveProgress, analytics: choices.analytics };
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    localStorage.removeItem(LEGACY_KEY);
    // Withdrawing consent also removes what was stored under it.
    if (!next.saveProgress) { localStorage.removeItem(MATCH_DRAFT_KEY); removeOldMatchDrafts(); }
  } catch { /* private mode etc.: the choice still applies for this visit */ }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { cache = undefined; listener(); } };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(listener); window.removeEventListener('storage', onStorage); };
}

export function useConsent(): Consent | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

/** Opens the privacy settings panel from anywhere (footer link, a note in the form …). */
export function openConsentSettings(): void {
  window.dispatchEvent(new Event(OPEN_EVENT));
}
export const CONSENT_OPEN_EVENT = OPEN_EVENT;
