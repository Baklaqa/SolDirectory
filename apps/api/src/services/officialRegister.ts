/**
 * Reads the NDIS Commission's own register file and works out what it would change in the NDIS listings. Nothing in this file touches
 * the database: it takes plain data in and gives a plan back, so the report and the real run always agree
 * (see scripts/importOfficialNdisRegister.ts and scripts/testOfficialRegister.ts).
 *
 * The file ("Download all provider register data (CSV)" on the Commission's "Find a registered provider" page) has one row per outlet
 * and holds REVOKED providers as well as approved ones, so the status column decides everything.
 */
import fs from 'node:fs';
import { categoryOfLabel, normalisePhone, normaliseWebsite, safeProviderSlug, STATE_NAMES, type RegisterArea, type StateCode, type SupportCategory } from './registerNormalise.js';

// ---- Reading the file ----

const COLUMNS = {
  name: 'Provider business name', legal: 'Legal name', abn: 'ABN', head: 'Head office address', website: 'Website', status: 'Registration status',
  until: 'Period of registration in force until', groups: 'Approved registration groups', outlet: 'Outlet name', outletAddress: 'Outlet address', phone: 'Outlet phone',
} as const;

/** Registration group in the file -> [label shown on the page, support category]. */
const GROUPS: Record<string, [string, SupportCategory | null]> = {
  'household tasks': ['Household tasks', 'Domestic assistance'],
  'participation in community, social and civic activities': ['Participation in community, social and civic activities', 'Community access'],
  'group and centre based activities': ['Group and centre based activities', 'Community access'],
  'innovative community participation': ['Innovative community participation', 'Community access'],
  'assistance with travel/transport arrangements': ['Assistance with travel/transport arrangements', 'Transport'],
  'assistance with daily personal activities': ['Daily personal activities', 'Personal care'],
  'high intensity daily personal activities': ['High intensity daily personal activities', 'Personal care'],
  'development of daily living and life skills': ['Development of daily living and life skills', 'Life skills'],
  'assistance with daily life tasks in a group or shared living arrangement': ['Daily life tasks in a group or shared living arrangement', 'Housing (SDA & SIL)'],
  'supported independent living': ['Supported Independent Living (SIL)', 'Housing (SDA & SIL)'],
  'specialised disability accommodation': ['Specialist Disability Accommodation (SDA)', 'Housing (SDA & SIL)'],
  'accommodation/tenancy assistance': ['Accommodation and tenancy assistance', null],
  'assistance in coordinating or managing life stages, transitions and supports': ['Coordinating or managing life stages, transitions and supports', 'Support coordination'],
  'specialised support coordination': ['Specialist support coordination', 'Support coordination'],
  'management of funding for supports in participant plans': ['Plan management', 'Plan management'],
  'assistance to access and maintain employment or higher education': ['Assistance to access or maintain employment or education', 'Employment & education support'],
  'specialised supported employment': ['Specialised supported employment', 'Employment & education support'],
  'community nursing care': ['Community nursing care', 'Nursing'],
  'therapeutic supports': ['Therapeutic supports', 'Therapy services'],
  'early intervention supports for early childhood': ['Early childhood supports', 'Therapy services'],
  'exercise physiology and personal training': ['Exercise physiology and personal training', 'Therapy services'],
  'hearing services': ['Hearing services', 'Therapy services'],
  'specialised hearing services': ['Specialised hearing services', 'Therapy services'],
  'specialist positive behaviour support': ['Specialist behaviour support', 'Behaviour support'],
  'home modification': ['Home modifications', 'Home modifications'],
  'vehicle modifications': ['Vehicle modifications', 'Home modifications'],
  'assistive products for personal care and safety': ['Assistive products for personal care and safety', 'Assistive technology & equipment'],
  'assistive products for household tasks': ['Assistive products for household tasks', 'Assistive technology & equipment'],
  'assistive equipment for recreation': ['Assistive equipment for recreation', 'Assistive technology & equipment'],
  'personal mobility equipment': ['Personal mobility equipment', 'Assistive technology & equipment'],
  'communication and information equipment': ['Communication and information equipment', 'Assistive technology & equipment'],
  'vision equipment': ['Vision equipment', 'Assistive technology & equipment'],
  'hearing equipment': ['Hearing equipment', 'Assistive technology & equipment'],
  'customised prosthetics': ['Prosthetics and orthotics', 'Assistive technology & equipment'],
  'assistance animals': ['Assistance animals', 'Assistive technology & equipment'],
  'interpreting and translation': ['Interpreting and translation', 'Interpreting & translation'],
  'specialised driver training': ['Specialised driver training', null],
  'ndis digital platform': ['NDIS digital platform', null],
};

/** Supports some listings carry from the old source that the register has no group for. */
export const NOT_ON_REGISTER: SupportCategory[] = ['Respite care', 'Support workers', 'Dementia care', 'Palliative care', 'Residential aged care'];

export interface OfficialProvider {
  abn: string;
  name: string;
  legalName: string;
  approved: boolean;
  until: string;
  website?: string;
  phone?: string;
  areas: RegisterArea[];
  services: string[];
  categories: SupportCategory[];
  /** Every name the file gives it: business, legal and outlet names, as comparison keys. */
  keys: Set<string>;
  /** The business and legal names only. */
  ownKeys: Set<string>;
}

export interface OfficialFile { providers: OfficialProvider[]; rows: number; badRows: number; unknownGroups: Map<string, number>; unreadAddresses: number }

const SMALL = new Set(['and', 'of', 'the', 'for', 'in', 'to', 'at', 'by']);
const SHORT = new Set(['ndis', 'sda', 'sil', 'nsw', 'vic', 'qld', 'wa', 'sa', 'act', 'nt', 'tas', 'ot', 'abc']);

const plainText = (v: string): string => v.replace(/(\w)\?(s\b)/g, '$1’$2').replace(/\s+/g, ' ').trim();
/** The display name: no company suffix, and a name written in capitals is put in normal case. */
export function displayName(raw: string): string {
  const name = plainText(raw).replace(/[\s,]*\b(pty\.?\s*(ltd|limited)\.?|limited|ltd\.?)\s*$/i, '').trim() || plainText(raw);
  if (/[a-z]/.test(name) || !/[A-Z]{4}/.test(name)) return name.slice(0, 160);
  return name.toLowerCase().split(' ').map((w, i) => {
    if (SHORT.has(w)) return w.toUpperCase();
    if (i && SMALL.has(w)) return w;
    return w.replace(/(^|[-(/&.])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
  }).join(' ').slice(0, 160);
}

/** A name reduced to what matters for comparing: "ABC Care Pty Ltd" and "Abc Care" give the same key. */
export const nameKey = (raw: string): string => raw.toLowerCase().replace(/&/g, ' and ').replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9 ]/g, '')
  .replace(/\b(pty|ltd|limited|the trustee for|trust|inc|incorporated|the)\b/g, ' ').replace(/\s+/g, '');

const slug = (v: string): string => v.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const suburbSlug = (v: string): string => v.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const STATE_OF = new Map(Object.entries(STATE_NAMES).map(([code, name]) => [name.toLowerCase(), code as StateCode]));
const areaKey = (a: { state: string; suburbSlug: string }): string => `${a.state}|${a.suburbSlug}`;

/** "Surry Hills, New South Wales, 2010, AU" -> the suburb and state. The register gives no street address. */
export function readAddress(raw: string): RegisterArea | null {
  const parts = raw.split(',').map((p) => p.trim());
  const at = parts.findIndex((p) => STATE_OF.has(p.toLowerCase()));
  if (at < 1) return null;
  const given = plainText(parts[at - 1]);
  const s = suburbSlug(given);
  if (!s || /^\d+$/.test(s)) return null;
  const suburb = given === given.toUpperCase() || given === given.toLowerCase() ? given.toLowerCase().replace(/(^|[\s'’-])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase()) : given;
  return { suburb, suburbSlug: s, state: STATE_OF.get(parts[at].toLowerCase())! };
}

/** Reads CSV one record at a time, so the 58 MB file never has to sit in memory. */
export async function* csvRecords(file: string): AsyncGenerator<string[]> {
  let row: string[] = [], cell = '', quoted = false, quoteJustClosed = false;
  for await (const chunk of fs.createReadStream(file, { encoding: 'utf8' }) as AsyncIterable<string>) {
    for (let i = 0; i < chunk.length; i += 1) {
      const ch = chunk[i];
      if (quoted) { if (ch === '"') { quoted = false; quoteJustClosed = true; } else cell += ch; continue; }
      if (ch === '"') { if (quoteJustClosed) cell += '"'; quoted = true; quoteJustClosed = false; continue; }
      quoteJustClosed = false;
      if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); cell = ''; if (row.some(Boolean)) yield row; row = []; }
      else if (ch !== '\r' && ch !== '\uFEFF') cell += ch;
    }
  }
  if (quoted) throw new Error('The file stops in the middle of a record. It was probably not downloaded completely: download it again.');
  if (cell || row.length) { row.push(cell); yield row; }
}

export async function readOfficialFile(file: string): Promise<OfficialFile> {
  let col: Record<keyof typeof COLUMNS, number> | null = null;
  let width = 0, lastWidth = 0, rows = 0, badRows = 0, unreadAddresses = 0;
  const unknownGroups = new Map<string, number>();
  const byKey = new Map<string, OfficialProvider>();
  for await (const r of csvRecords(file)) {
    if (!col) {
      const header = r.map((h) => h.trim().toLowerCase());
      col = Object.fromEntries(Object.entries(COLUMNS).map(([k, h]) => [k, header.indexOf(h.toLowerCase())])) as Record<keyof typeof COLUMNS, number>;
      const missing = Object.entries(col).filter(([, i]) => i < 0).map(([k]) => COLUMNS[k as keyof typeof COLUMNS]);
      if (missing.length) throw new Error(`This is not the NDIS Commission register file, or its columns have changed. Missing: ${missing.join(', ')}`);
      width = r.length;
      continue;
    }
    rows += 1;
    lastWidth = r.length;
    const c = col;
    const get = (k: keyof typeof COLUMNS): string => (r[c[k]] ?? '').trim();
    const abn = get('abn').replace(/\D/g, '');
    const name = get('name') || get('legal');
    const status = get('status').toLowerCase();
    if (r.length !== width || abn.length !== 11 || !name || !status) { badRows += 1; continue; }
    // One business can have an approved and a revoked registration, so the status is part of the key.
    const approved = status === 'approved';
    const key = `${abn}|${nameKey(name)}|${approved}`;
    let p = byKey.get(key);
    if (!p) {
      const ownKeys = new Set([nameKey(name), nameKey(get('legal'))].filter((k) => k.length >= 4));
      p = { abn, name: displayName(name), legalName: get('legal'), approved, until: get('until'), website: normaliseWebsite(get('website')), areas: [], services: [], categories: [], keys: new Set(ownKeys), ownKeys };
      byKey.set(key, p);
      for (const g of new Set(get('groups').split(';').map((x) => x.trim()).filter(Boolean))) {
        const hit = GROUPS[g.toLowerCase()];
        if (!hit) { unknownGroups.set(g, (unknownGroups.get(g) ?? 0) + 1); continue; }
        if (!p.services.includes(hit[0])) p.services.push(hit[0]);
        if (hit[1] && !p.categories.includes(hit[1])) p.categories.push(hit[1]);
      }
    }
    const outletKey = nameKey(get('outlet'));
    if (outletKey.length >= 4 && outletKey !== 'headoffice') p.keys.add(outletKey);
    if (!p.phone) p.phone = normalisePhone(get('phone'));
    for (const raw of [get('head'), get('outletAddress')]) {
      if (!raw || raw === 'AU') continue;
      const area = readAddress(raw);
      if (!area) { unreadAddresses += 1; continue; }
      if (!p.areas.some((a) => areaKey(a) === areaKey(area))) p.areas.push(area);
    }
  }
  if (!col || !rows) throw new Error('The file is empty.');
  if (lastWidth !== width) throw new Error('The file stops in the middle of a record. It was probably not downloaded completely: download it again.');
  for (const p of byKey.values()) p.areas.sort((a, b) => a.state.localeCompare(b.state) || a.suburb.localeCompare(b.suburb));
  return { providers: [...byKey.values()], rows, badRows, unknownGroups, unreadAddresses };
}

// ---- Comparing it with the listings ----

export interface ListingIn {
  _id: unknown;
  slug: string;
  name: string;
  abn?: string;
  website?: string;
  phone?: string;
  areas: RegisterArea[];
  services: string[];
  supportCategories: string[];
  claimStatus: 'unclaimed' | 'requested' | 'claimed';
}

type Verdict =
  | { kind: 'match'; provider: OfficialProvider; how: 'ABN' | 'name and suburb' | 'name and state' | 'website' }
  | { kind: 'revoked'; provider: OfficialProvider; how: string }
  | { kind: 'check'; why: string; provider?: OfficialProvider }
  | { kind: 'missing' };

/** Sites many businesses share, so the address alone says nothing about who it is. */
const SHARED_SITE = /(^|\.)(facebook|instagram|linkedin|google|wixsite|weebly|squarespace|business\.site|linktr|yellowpages)\b/;
const host = (url?: string): string => (url ?? '').replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].toLowerCase();

export function makeMatcher(providers: OfficialProvider[]): (l: ListingIn) => Verdict {
  const byAbn = new Map<string, OfficialProvider[]>(), byName = new Map<string, OfficialProvider[]>(), bySite = new Map<string, OfficialProvider[]>();
  const byStart = new Map<string, string[]>();
  const add = <K>(m: Map<K, OfficialProvider[]>, k: K, p: OfficialProvider): void => { const list = m.get(k); if (list) list.push(p); else m.set(k, [p]); };
  for (const p of providers) {
    add(byAbn, p.abn, p);
    for (const k of p.keys) add(byName, k, p);
    const h = host(p.website);
    if (h && !SHARED_SITE.test(h)) add(bySite, h, p);
  }
  for (const k of byName.keys()) { const s = k.slice(0, 12); const l = byStart.get(s); if (l) l.push(k); else byStart.set(s, [k]); }

  const inSuburb = (p: OfficialProvider, l: ListingIn): boolean => p.areas.some((a) => l.areas.some((b) => areaKey(a) === areaKey(b)));
  const inState = (p: OfficialProvider, l: ListingIn): boolean => p.areas.some((a) => l.areas.some((b) => a.state === b.state));
  const abns = (list: OfficialProvider[]): number => new Set(list.map((p) => p.abn)).size;

  return (l) => {
    const key = nameKey(l.name);
    const abn = (l.abn ?? '').replace(/\D/g, '');
    const same = abn ? byAbn.get(abn) : undefined;
    if (same) {
      const live = same.filter((p) => p.approved);
      const p = live.find((x) => x.keys.has(key)) ?? live[0];
      if (p) return { kind: 'match', provider: p, how: 'ABN' };
      return { kind: 'revoked', provider: same[0], how: 'ABN' };
    }

    let found = key.length >= 4 ? byName.get(key) ?? [] : [];
    let cut = false;
    // The old source cut long names off, so a long name may be only the start of the real one. Used only within the same suburb.
    if (!found.length && key.length >= 12) {
      found = [...new Set((byStart.get(key.slice(0, 12)) ?? []).filter((k) => k.startsWith(key)).flatMap((k) => byName.get(k)!))].filter((p) => inSuburb(p, l));
      cut = true;
    }
    for (const [where, how] of [[inSuburb, 'name and suburb'], [inState, 'name and state']] as const) {
      const here = found.filter((p) => where(p, l));
      if (!here.length) continue;
      const live = here.filter((p) => p.approved);
      if (abns(live) > 1) return { kind: 'check', why: `${abns(live)} approved businesses share this name ${where === inSuburb ? 'in this suburb' : 'in this state'}` };
      if (live.length) return cut && abn ? { kind: 'check', why: 'similar name, but the ABN is different', provider: live[0] } : abn ? { kind: 'check', why: 'same name, but the ABN is not in the file', provider: live[0] } : { kind: 'match', provider: live[0], how };
      if (cut || abns(here) > 1 || found.some((p) => p.approved)) return { kind: 'check', why: 'the nearest match is revoked, but it is not certain it is this business', provider: here[0] };
      return { kind: 'revoked', provider: here[0], how };
    }

    const h = host(l.website);
    const site = h ? bySite.get(h) ?? [] : [];
    const liveSite = site.filter((p) => p.approved);
    if (abns(liveSite) === 1) {
      return inState(liveSite[0], l) && !abn ? { kind: 'match', provider: liveSite[0], how: 'website' } : { kind: 'check', why: 'same website as a registered business, but the state or ABN differs', provider: liveSite[0] };
    }
    if (site.length) return { kind: 'check', why: liveSite.length ? 'several registered businesses use this website' : 'same website as a business whose registration is revoked', provider: site[0] };
    if (found.length) return { kind: 'check', why: 'same name, but in a different state', provider: found.find((p) => p.approved) ?? found[0] };
    return { kind: 'missing' };
  };
}

export interface Blocked { slug?: string; abn?: string; name: string; reason: string; type?: string }
export interface Update { listing: ListingIn; provider: OfficialProvider; how: string; areas: RegisterArea[]; services: string[]; categories: string[]; lostAreas: number; lostSupports: string[] }
export interface NewListing { slug: string; provider: OfficialProvider; maybePerson: boolean }
export interface Plan {
  updates: Update[];
  claimed: { listing: ListingIn; provider: OfficialProvider }[];
  added: NewListing[];
  revoked: { listing: ListingIn; provider: OfficialProvider; how: string }[];
  missing: ListingIn[];
  /** A person has to decide. The import never changes these. */
  check: { listing: ListingIn; why: string; provider?: OfficialProvider }[];
  /** More than one listing for the same registration, often a branch. Only the closest one is updated. */
  extra: { listing: ListingIn; provider: OfficialProvider; kept: string }[];
  blocked: OfficialProvider[];
}

const COMPANY_WORD = /\b(pty|ltd|limited|inc|incorporated|trust|corporation|association|council|services?|care|supports?|group|health|therapy|disability|community|solutions?|home|plan|cleaning|nursing|psychology|physio\w*|clinic|australia)\b/i;

export function buildPlan(listings: ListingIn[], file: OfficialFile, blockedList: Blocked[], opts: { keepExtraSupports: boolean }): Plan {
  const plan: Plan = { updates: [], claimed: [], added: [], revoked: [], missing: [], check: [], extra: [], blocked: [] };
  const match = makeMatcher(file.providers);
  const groups = new Map<OfficialProvider, { listing: ListingIn; how: string }[]>();
  /** Registrations that may already be on the site under a listing nobody has decided on yet: adding them could make a second page for the same business. */
  const undecided = new Set<OfficialProvider>();

  for (const listing of listings) {
    const v = match(listing);
    const settled = listing.claimStatus === 'unclaimed';
    if (v.kind === 'match') {
      const list = groups.get(v.provider);
      if (list) list.push({ listing, how: v.how }); else groups.set(v.provider, [{ listing, how: v.how }]);
    } else if (v.kind === 'revoked') {
      if (settled) plan.revoked.push({ listing, provider: v.provider, how: v.how });
      else plan.check.push({ listing, why: `registration shown as revoked, and the listing is ${listing.claimStatus === 'claimed' ? 'claimed' : 'waiting for a claim to be checked'}`, provider: v.provider });
    } else if (v.kind === 'check') {
      plan.check.push({ listing, why: v.why, provider: v.provider });
      if (v.provider?.approved) undecided.add(v.provider);
    } else if (settled) plan.missing.push(listing);
    else plan.check.push({ listing, why: `not in the register file, and the listing is ${listing.claimStatus === 'claimed' ? 'claimed' : 'waiting for a claim to be checked'}` });
  }

  const rank = (x: { listing: ListingIn; how: string }, p: OfficialProvider): number =>
    (x.listing.claimStatus === 'claimed' ? 100 : x.listing.claimStatus === 'requested' ? 50 : 0) + (p.ownKeys.has(nameKey(x.listing.name)) ? 20 : 0) + (x.how === 'ABN' ? 10 : x.how === 'name and suburb' ? 5 : x.how === 'name and state' ? 2 : 0);
  for (const [p, list] of groups) {
    list.sort((a, b) => rank(b, p) - rank(a, p) || a.listing.slug.length - b.listing.slug.length || a.listing.slug.localeCompare(b.listing.slug));
    const [best, ...rest] = list;
    rest.forEach((r) => plan.extra.push({ listing: r.listing, provider: p, kept: best.listing.slug }));
    const l = best.listing;
    if (l.claimStatus === 'claimed') { plan.claimed.push({ listing: l, provider: p }); continue; }
    const keptLabels = opts.keepExtraSupports ? l.services.filter((s) => { const c = categoryOfLabel(s); return !!c && NOT_ON_REGISTER.includes(c); }) : [];
    const keptCats = opts.keepExtraSupports ? l.supportCategories.filter((c) => (NOT_ON_REGISTER as string[]).includes(c)) : [];
    const areas = p.areas.length ? p.areas : l.areas;
    const categories = p.services.length ? [...new Set([...p.categories, ...keptCats])] : l.supportCategories;
    const has = new Set(areas.map(areaKey));
    plan.updates.push({
      listing: l, provider: p, how: best.how, areas, categories, services: p.services.length ? [...new Set([...p.services, ...keptLabels])] : l.services,
      lostAreas: l.areas.filter((a) => !has.has(areaKey(a))).length, lostSupports: l.supportCategories.filter((c) => !categories.includes(c)),
    });
  }

  // Someone asked for these to be taken off, or they were removed for a compliance action: they never come back by themselves.
  const firm = blockedList.filter((b) => b.reason !== 'no_longer_listed' && b.type !== 'aged_care');
  const blockedAbns = new Set(firm.map((b) => b.abn).filter(Boolean));
  const blockedNames = new Set(firm.map((b) => nameKey(b.name)));
  const taken = new Set(listings.map((l) => l.slug));
  firm.forEach((b) => b.slug && taken.add(b.slug));
  for (const p of file.providers) {
    if (!p.approved || groups.has(p) || undecided.has(p)) continue;
    if (blockedAbns.has(p.abn) || [...p.ownKeys].some((k) => blockedNames.has(k))) { plan.blocked.push(p); continue; }
    const base = safeProviderSlug(slug(p.name).slice(0, 90).replace(/-+$/, '') || `ndis-provider-${p.abn}`);
    let s = base;
    if (taken.has(s) && p.areas[0]) s = `${base}-${p.areas[0].suburbSlug}`;
    for (let n = 2; taken.has(s); n += 1) s = `${base}-${n}`;
    taken.add(s);
    plan.added.push({ slug: s, provider: p, maybePerson: !COMPANY_WORD.test(`${p.name} ${p.legalName}`) && nameKey(p.name) === nameKey(p.legalName) && p.name.split(/[\s,]+/).length <= 4 });
  }
  return plan;
}

export interface Counts { total: number; categories: Record<string, number>; suburbPages: number; states: Record<string, number> }
export function countListings(rows: { areas: RegisterArea[]; categories: string[] }[], minSuburb: number): Counts {
  const categories: Record<string, number> = {}, states: Record<string, number> = {}, suburbs = new Map<string, number>();
  for (const r of rows) {
    new Set(r.categories).forEach((c) => { categories[c] = (categories[c] ?? 0) + 1; });
    new Set(r.areas.map((a) => a.state)).forEach((s) => { states[s] = (states[s] ?? 0) + 1; });
    new Set(r.areas.map(areaKey)).forEach((k) => suburbs.set(k, (suburbs.get(k) ?? 0) + 1));
  }
  return { total: rows.length, categories, states, suburbPages: [...suburbs.values()].filter((n) => n >= minSuburb).length };
}

/** What the listings would look like afterwards, so the report can show before and after side by side. */
export function afterPlan(listings: ListingIn[], plan: Plan, opts: { removeMissing: boolean }): { areas: RegisterArea[]; categories: string[] }[] {
  const changed = new Map(plan.updates.map((u) => [u.listing, u]));
  const gone = new Set<ListingIn>(plan.revoked.map((r) => r.listing));
  if (opts.removeMissing) plan.missing.forEach((m) => gone.add(m));
  return [
    ...listings.filter((l) => !gone.has(l)).map((l) => { const u = changed.get(l); return u ? { areas: u.areas, categories: u.categories } : { areas: l.areas, categories: l.supportCategories }; }),
    ...plan.added.map((a) => ({ areas: a.provider.areas, categories: a.provider.categories as string[] })),
  ];
}
