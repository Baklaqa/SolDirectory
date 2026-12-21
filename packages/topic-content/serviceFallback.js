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
