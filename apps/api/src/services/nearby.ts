import type { FilterQuery } from 'mongoose';
import SuburbGeo from '../models/SuburbGeo.js';
import type { RegisterListingDoc } from '../models/RegisterListing.js';

/** How far from the person a provider may be suggested: 20 miles. One number for matching and for the directory search. */
export const MATCH_RADIUS_KM = 20 * 1.609344;
/** Listings with a service area this close come before those further out. */
const CLOSE_KM = 10;

/** Great-circle distance in km between two [lng, lat] points. */
export function distanceKm(a: [number, number], b: [number, number]): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * The point and state meant by a search: the coordinates sent with it, or else the centre of the named suburb when there is only one
 * it can mean ("Richmond" on its own is in several states). Null when the place is not known.
 */
export async function placePoint(place: { suburb?: string; state?: string; lat?: unknown; lng?: unknown }): Promise<{ point: [number, number]; state?: string } | null> {
  const lat = place.lat == null || place.lat === '' ? NaN : Number(place.lat);
  const lng = place.lng == null || place.lng === '' ? NaN : Number(place.lng);
  const state = place.state?.trim().toUpperCase() || undefined;
  if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { point: [lng, lat], state };
  const suburbSlug = (place.suburb ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!suburbSlug) return null;
  const known = await SuburbGeo.find({ suburbSlug, failed: { $ne: true }, ...(state ? { state } : {}) }).select('state location').limit(2).lean();
  return known.length === 1 ? { point: known[0].location.coordinates, state: known[0].state } : null;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Workers for a place. With radiusKm: those within that distance (never more than 20 miles), or living in the suburb itself.
 * Without it: only those in exactly that suburb, as the "in Parramatta" pages say. A place that is not known never matches everyone.
 */
export async function workerPlaceFilter(query: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 60) : '');
  const suburb = text(query.suburb);
  const radiusKm = Math.min(Number(query.radiusKm) || 0, MATCH_RADIUS_KM);
  const inSuburb = suburb ? { suburb: new RegExp(`^\\s*${escapeRegex(suburb)}\\s*$`, 'i') } : null;
  if (!(radiusKm > 0)) return inSuburb;
  const place = await placePoint({ suburb, state: text(query.state), lat: query.lat, lng: query.lng });
  if (!place) return inSuburb;
  const within = { location: { $geoWithin: { $centerSphere: [place.point, radiusKm / 6371] } } };
  if (!inSuburb) return within;
  return { $or: [within, place.state ? { ...inSuburb, state: { $in: [place.state, null, ''] } } : inSuburb] };
}

export interface NearArea { state: string; suburbSlug: string; km: number }

/** Every suburb whose centre is within the radius of a point, nearest first. */
export async function suburbsNear(point: [number, number], radiusKm: number): Promise<NearArea[]> {
  const geos = await SuburbGeo.find({
    failed: { $ne: true },
    location: { $geoWithin: { $centerSphere: [point, radiusKm / 6371] } },
  }).select('state suburbSlug location').lean();
  return geos
    .map((g) => ({ state: g.state, suburbSlug: g.suburbSlug, km: distanceKm(point, g.location.coordinates) }))
    .sort((a, b) => a.km - b.km);
}

type Filter = FilterQuery<RegisterListingDoc>;

function servesAny(areas: NearArea[]): Filter {
  const byState = new Map<string, string[]>();
  for (const a of areas) byState.set(a.state, [...(byState.get(a.state) ?? []), a.suburbSlug]);
  return { $or: [...byState].map(([state, slugs]) => ({ areas: { $elemMatch: { state, suburbSlug: { $in: slugs } } } })) } as Filter;
}

/**
 * The register listings to show for a place, as filters to page through in order: those that list the suburb itself, then those
 * with an area close by, then the rest within the radius. No listing is in two of them. `near` must be sorted nearest first.
 */
export function nearbyTiers(exact: { state: string; suburbSlug: string } | null, near: NearArea[]): Filter[] {
  const groups = [
    exact ? [{ ...exact, km: 0 }] : [],
    near.filter((a) => a.km <= CLOSE_KM),
    near,
  ].filter((g) => g.length > 0);
  // A group that adds no suburb to the one before it would always be empty.
  const distinct = groups.filter((g, i) => i === 0 || g.some((a) => !groups[i - 1].some((b) => b.state === a.state && b.suburbSlug === a.suburbSlug)));
  return distinct.map((g, i) => (i === 0 ? servesAny(g) : { $and: [servesAny(g), { $nor: distinct.slice(0, i).map(servesAny) }] } as Filter));
}
