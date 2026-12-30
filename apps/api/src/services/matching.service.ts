import type { LeadDoc } from '../models/Lead.js';
import type { ProviderDoc } from '../models/Provider.js';
import { categoryForNeed } from './needCategory.js';
import { MATCH_RADIUS_KM, distanceKm } from './nearby.js';

// Weighted match scoring between a lead (participant request) and a
// provider. No existing matching algorithm was found anywhere in
// this codebase to extend, so these weights are the ones your own
// spec proposed — they're a named constant specifically so they're
// easy to find and tune later, not buried in the calculation.
export const MATCH_WEIGHTS = {
  funding: 0.25,
  service: 0.30,
  condition: 0.25,
  location: 0.10,
  availability: 0.10,
} as const;

export interface MatchBreakdown {
  providerId: string;
  score: number; // 0-100
  breakdown: {
    funding: { score: number; matched: boolean };
    service: { score: number; matched: boolean };
    condition: { score: number; matchedCount: number; requiredCount: number; matchedConditions: string[] };
    location: { score: number; matched: boolean };
    availability: { score: number; status: string };
  };
  /** The published conditions ("How requests are matched" in the listing and ranking policy). A brief is sent only if all are true. */
  eligibility: { service: boolean; funding: boolean; registration: boolean; area: boolean; open: boolean };
  eligible: boolean;
  /** Distance from the request to where the provider is based, or null when either point is unknown. */
  distanceKm: number | null;
}

export function describeMatchReason(result: MatchBreakdown): string {
  const reasons: string[] = [];
  if (result.breakdown.service.matched) reasons.push('offers this service');
  if (result.breakdown.location.matched) reasons.push('serves this area');
  if (result.breakdown.condition.matchedCount > 0) {
    reasons.push(`experience with ${result.breakdown.condition.matchedCount}/${result.breakdown.condition.requiredCount} listed conditions`);
  }
  if (result.breakdown.funding.matched) reasons.push('accepts this funding type');
  return reasons.length > 0 ? reasons.join(', ') : 'partial match on availability/location only';
}

function scoreFunding(lead: LeadDoc, provider: ProviderDoc): { score: number; matched: boolean } {
  // A non-NDIS lead (Aged Care, Private, DVA, etc.) never has this
  // set — the wizard only asks NDIS plan-management style when the
  // broader funding type is 'NDIS'. That's genuinely "no data to
  // compare" here, not a missing value to treat as non-matching, so
  // this dimension is neutral (full score) rather than 0 — same
  // principle scoreCondition already uses when a lead has no
  // condition requirements at all.
  if (!lead.funding) return { score: 100, matched: false };
  const matched = (provider.acceptedFunding ?? []).includes(lead.funding);
  return { score: matched ? 100 : 0, matched };
}

// The wizard offers "Not sure yet" for the service step. That's "any
// service", not "a service nobody provides" — score it neutral so
// providers aren't all zeroed on the heaviest-weighted factor.
const SERVICE_NOT_SURE = 'not sure yet';

/**
 * Whether the provider delivers the support asked for; null when the request does not say which support. A person who did not
 * choose one but asked from a service page (or a search for a support) is matched on that, by support category.
 */
function deliversSupport(lead: LeadDoc, provider: ProviderDoc): boolean | null {
  const groups = provider.registrationGroups ?? [];
  const need = (lead.need ?? '').trim().toLowerCase();
  if (need && need !== SERVICE_NOT_SURE) return groups.some((g) => g.trim().toLowerCase() === need);
  const category = categoryForNeed(lead.serviceContext);
  return category ? groups.some((g) => categoryForNeed(g) === category) : null;
}

function scoreService(lead: LeadDoc, provider: ProviderDoc): { score: number; matched: boolean } {
  const delivers = deliversSupport(lead, provider);
  if (delivers === null) return { score: 50, matched: false };
  return { score: delivers ? 100 : 0, matched: delivers };
}

function scoreCondition(lead: LeadDoc, provider: ProviderDoc) {
  const required = lead.conditions ?? [];
  const providerConditions = new Set((provider.conditionExperience ?? []).map((c) => c.toLowerCase()));
  const matchedConditions = required.filter((c) => providerConditions.has(c.toLowerCase()));
  // No conditions specified on the lead means condition compatibility
  // isn't a differentiator for this match — full score rather than
  // penalizing a provider for something the participant didn't ask
  // about.
  const score = required.length === 0 ? 100 : Math.round((matchedConditions.length / required.length) * 100);
  return { score, matchedCount: matchedConditions.length, requiredCount: required.length, matchedConditions };
}

/** A real point, or null. A provider that was never placed on the map is stored as [0, 0]. */
function realPoint(value: unknown): [number, number] | null {
  return Array.isArray(value) && value.length === 2 && (value[0] !== 0 || value[1] !== 0) ? (value as [number, number]) : null;
}

function kmBetween(lead: LeadDoc, provider: ProviderDoc): number | null {
  const a = realPoint(lead.location?.coordinates);
  const b = realPoint(provider.location?.coordinates);
  return a && b ? distanceKm(a, b) : null;
}

// Beyond this, a suburb with the same name is taken to be a different place (used only when the provider's state for it is unknown).
const SAME_NAME_LIMIT_KM = 300;

function listsSuburb(lead: LeadDoc, provider: ProviderDoc): boolean {
  const suburb = lead.suburb?.trim().toLowerCase();
  if (!suburb || !(provider.serviceSuburbs ?? []).some((s) => s.trim().toLowerCase() === suburb)) return false;
  const state = lead.state?.trim().toUpperCase();
  if (!state) return true;
  const known = (provider.serviceSuburbStates ?? []).filter((s) => s.suburb?.trim().toLowerCase() === suburb);
  if (known.length > 0) return known.some((s) => s.state === state);
  const km = kmBetween(lead, provider);
  return km === null || km <= SAME_NAME_LIMIT_KM;
}

function scoreLocation(lead: LeadDoc, provider: ProviderDoc): { score: number; matched: boolean } {
  if (listsSuburb(lead, provider)) return { score: 100, matched: true };

  // Partial credit if within travel radius but not a listed suburb —
  // still real signal, just weaker than an exact suburb match. Distance
  // is measured between the lead's geocoded point and the provider's
  // real coordinates; lead.distanceKm (a field nothing in the app ever
  // populated) is kept only as a fallback. However far a provider says it
  // travels, a suburb it does not list must be within 20 miles of its base.
  const km = kmBetween(lead, provider) ?? lead.distanceKm;
  if (provider.travelRadiusKm && km != null && km <= Math.min(provider.travelRadiusKm, MATCH_RADIUS_KM)) {
    return { score: 60, matched: false };
  }
  return { score: 0, matched: false };
}

function scoreAvailability(provider: ProviderDoc): { score: number; status: string } {
  const map: Record<string, number> = { 'Open to referrals': 100, 'Limited capacity': 50, 'Waitlist only': 20, Closed: 0 };
  return { score: map[provider.intakeStatus] ?? 0, status: provider.intakeStatus };
}

const NDIS_FUNDING = ['Plan-managed', 'Self-managed', 'NDIA-managed'];
const OTHER_FUNDING = ['Aged Care', 'Privately funded', 'DVA / Veterans'];
/** The choices a provider can tick, and the values the family's answer is compared with. */
export const FUNDING_CHOICES = [...NDIS_FUNDING, ...OTHER_FUNDING];

function acceptsFunding(lead: LeadDoc, provider: ProviderDoc): boolean {
  const accepted = provider.acceptedFunding ?? [];
  const wanted = lead.funding || (OTHER_FUNDING.includes(lead.fundingType) ? lead.fundingType : null);
  if (wanted) {
    if (accepted.length > 0) return accepted.includes(wanted);
    // Profiles completed before funding was asked: the supports they list are NDIS supports, so NDIS requests still reach them.
    return NDIS_FUNDING.includes(wanted) && (provider.registrationGroups ?? []).length > 0;
  }
  // NDIS with the plan management not known: any NDIS arrangement will do. "Still applying" and "Not sure" rule nobody out.
  return lead.fundingType !== 'NDIS' || accepted.length === 0 || accepted.some((f) => NDIS_FUNDING.includes(f));
}

function checkEligibility(lead: LeadDoc, provider: ProviderDoc, locationScore: number): MatchBreakdown['eligibility'] {
  return {
    service: deliversSupport(lead, provider) !== false,
    funding: acceptsFunding(lead, provider),
    registration: lead.funding !== 'NDIA-managed' || provider.attestation?.registrationStatus === 'registered',
    area: locationScore > 0,
    open: provider.intakeStatus !== 'Closed' && provider.listingPaused !== true,
  };
}

/** Every published condition must be true. The score only describes how close a match is; it never lets a provider through. */
export function isGenuineMatch(result: { eligible: boolean }): boolean {
  return result.eligible;
}

/**
 * Computes a 0-100 match score plus a full breakdown. This is a
 * ranking signal to help a participant/admin compare options — not
 * a clinical suitability claim. The breakdown is returned so the UI
 * can show *why* a provider ranked where it did (e.g. "no condition
 * experience for Low vision") rather than a bare unexplained number.
 */
export function scoreMatch(lead: LeadDoc, provider: ProviderDoc): MatchBreakdown {
  const funding = scoreFunding(lead, provider);
  const service = scoreService(lead, provider);
  const condition = scoreCondition(lead, provider);
  const location = scoreLocation(lead, provider);
  const availability = scoreAvailability(provider);

  const score = Math.round(
    funding.score * MATCH_WEIGHTS.funding +
    service.score * MATCH_WEIGHTS.service +
    condition.score * MATCH_WEIGHTS.condition +
    location.score * MATCH_WEIGHTS.location +
    availability.score * MATCH_WEIGHTS.availability
  );

  const eligibility = checkEligibility(lead, provider, location.score);

  return {
    providerId: String(provider._id),
    score,
    eligibility,
    eligible: Object.values(eligibility).every(Boolean),
    distanceKm: kmBetween(lead, provider),
    breakdown: {
      funding,
      service,
      condition: { score: condition.score, matchedCount: condition.matchedCount, requiredCount: condition.requiredCount, matchedConditions: condition.matchedConditions },
      location,
      availability,
    },
  };
}
