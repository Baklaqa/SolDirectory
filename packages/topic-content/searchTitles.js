/**
 * Titles, headings and descriptions of the service x suburb pages, in the words people type into Google (Search Console, December
 * 2026: "ndis accommodation marden", "sil provider kilcoy", "ndis home care lidcombe"). The API's crawler page and the web app both
 * read this file, so they always agree. "NDIS" is only used when the page has NDIS register listings.
 */
const WORDS = {
  'Support coordination': { ndis: ['NDIS support coordinators'], text: 'support coordination' },
  'Personal care': { ndis: ['NDIS home care and personal care', 'NDIS personal care'], text: 'personal care' },
  'Domestic assistance': { ndis: ['NDIS cleaning and home help', 'NDIS home help'], text: 'domestic assistance (cleaning and home help)' },
  'Therapy services': { ndis: ['NDIS therapy providers', 'NDIS therapy'], text: 'therapy services' },
  Transport: { ndis: ['NDIS transport providers', 'NDIS transport'], text: 'transport' },
  'Housing (SDA & SIL)': { ndis: ['NDIS accommodation (SIL & SDA)', 'NDIS SIL & SDA'], text: 'SIL or SDA accommodation' },
  Nursing: { ndis: ['NDIS nursing providers', 'NDIS nursing'], text: 'nursing' },
  'Plan management': { ndis: ['NDIS plan managers'], text: 'plan management' },
};

const SITE = ' | SolDirectory';

function candidates(service, hasNdis) {
  const words = WORDS[service];
  return hasNdis && words ? words.ndis : [`${service} providers`, service];
}

/** A title of at most 61 characters: with the site name when it fits, without it for long suburb names. */
export function serviceSuburbTitle(service, suburb, stateCode, hasNdis) {
  const options = candidates(service, hasNdis).map((words) => `${words} in ${suburb}, ${stateCode}`);
  const withName = options.find((o) => o.length <= 46);
  if (withName) return withName + SITE;
  const alone = options.find((o) => o.length <= 60);
  if (alone) return alone;
  const last = options[options.length - 1];
  return `${last.slice(0, 59).replace(/\s+\S*$/, '')}…`;
}

export function serviceSuburbHeading(service, suburb, stateName, hasNdis) {
  return `${candidates(service, hasNdis)[0]} in ${suburb}, ${stateName}`;
}

export function serviceSuburbDescription(service, suburb, stateCode, total) {
  const what = WORDS[service]?.text ?? service.toLowerCase();
  const who = total === 1 ? '1 registered provider lists' : `${Number(total).toLocaleString('en-AU')} registered providers list`;
  return `${who} ${what} in ${suburb}, ${stateCode}. See their supports and areas, then get matched free. No account needed.`;
}

/**
 * An approved (automation) title is used only when it fits whole and names the place. Cut to 46 characters it lost the place (about a
 * third of suburb pages shared "NDIS Commission register of registered…"), so those pages use the plain title people search for.
 */
export function usableApprovedTitle(seoTitle, place) {
  const t = (seoTitle ?? '').trim();
  if (!t || t.length > 46 || !t.toLowerCase().includes(place.toLowerCase())) return null;
  if (/register/i.test(t) && !/provider/i.test(t)) return null;
  return t;
}
