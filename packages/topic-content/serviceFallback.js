/**
 * The site has written guides for eight core services. The menu names many more ("Psychology", "Medication assistance"), whose own
 * pages live in the content service. When there is no such page, or the service cannot be reached, those names go to the closest
 * guide. The API (crawler pages) and the web app both read this, so they agree.
 */
export const CORE_SERVICE_SLUGS = ['support-coordination', 'personal-care', 'domestic-assistance', 'therapy-services', 'transport', 'housing-sda-and-sil', 'nursing', 'plan-management'];

// First match wins. A null target means no guide fits honestly, so the list of services is shown instead.
const RULES = [
  [/support coordination|support connection|psychosocial recovery/, 'support-coordination'],
  [/plan management/, 'plan-management'],
  [/interpret|translat|respite|short term|behaviour|equipment|assistive|modification|life skills|daily living|self management|financial|study|tenancy skills|skill building|group skills|life transition|employment|job /, null],
  [/\b(sda|sil|ilo|mta)\b|accommodation|housing|shared living|tenancy/, 'housing-sda-and-sil'],
  [/transport/, 'transport'],
  [/nurs|continence|enteral|medication/, 'nursing'],
  [/therap|physio|speech|psycholog|counsell|dietitian|podiatry|audiolog|exercise physiology|early childhood|social work|orientation/, 'therapy-services'],
  [/personal care|high intensity|overnight/, 'personal-care'],
  [/domestic|cleaning|household|meal|yard|gardening/, 'domestic-assistance'],
];

export function coreServiceSlugFor(slug) {
  if (CORE_SERVICE_SLUGS.includes(slug)) return slug;
  const name = String(slug).replace(/-/g, ' ');
  const hit = RULES.find(([pattern]) => pattern.test(name));
  return hit ? hit[1] : null;
}

/** Suburbs grouped by first letter, A to Z, one entry per slug: the full list of a state's suburb pages. */
export function suburbsByLetter(suburbs) {
  const seen = new Map();
  for (const s of suburbs) if (!seen.has(s.slug)) seen.set(s.slug, s);
  const groups = new Map();
  for (const s of [...seen.values()].sort((a, b) => a.suburb.localeCompare(b.suburb))) {
    const letter = /^[a-z]/i.test(s.suburb) ? s.suburb[0].toUpperCase() : '#';
    if (!groups.has(letter)) groups.set(letter, []);
    groups.get(letter).push(s);
  }
  return [...groups.entries()];
}
