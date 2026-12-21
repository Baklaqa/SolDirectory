import LeadMatch from '../models/LeadMatch.js';
import type { LeadDoc } from '../models/Lead.js';
import { isGenuineMatch, scoreMatch, type MatchBreakdown } from './matching.service.js';

// Providers within the same band count as equally close, so they can take turns.
const BAND_KM = 10;

/**
 * The published order: "chosen by distance and then rotated fairly so the same providers aren't always first". Nearest band first;
 * within a band, whoever was told about a request longest ago (never told comes first).
 */
export function orderForNotice<T extends { result: MatchBreakdown }>(matches: T[], lastTold: Map<string, number>): T[] {
  const band = (m: T) => (m.result.distanceKm === null ? Number.MAX_SAFE_INTEGER : Math.floor(m.result.distanceKm / BAND_KM));
  const told = (m: T) => lastTold.get(m.result.providerId) ?? 0;
  return [...matches].sort((a, b) => band(a) - band(b) || told(a) - told(b) || b.result.score - a.result.score);
}

/** The providers to tell about a request: every one that meets the published conditions, in the published order, up to the limit. */
export async function chooseProviders<P>(lead: LeadDoc, providers: P[], limit: number): Promise<{ provider: P; result: MatchBreakdown }[]> {
  const matches = providers
    .map((provider) => ({ provider, result: scoreMatch(lead, provider as any) }))
    .filter(({ result }) => isGenuineMatch(result));
  if (matches.length === 0) return [];
  const rows = await LeadMatch.aggregate<{ _id: unknown; at: Date }>([
    { $group: { _id: '$providerId', at: { $max: '$notifiedAt' } } },
  ]);
  const lastTold = new Map(rows.map((r) => [String(r._id), r.at ? new Date(r.at).getTime() : 0]));
  return orderForNotice(matches, lastTold).slice(0, limit);
}
