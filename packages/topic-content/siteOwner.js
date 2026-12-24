/** The business SolDirectory belongs to, said the same way to readers and in structured data. */
export const OWNER = {
  name: 'Sol Business Consultant',
  legalName: 'Sol Business Consultant Pty Ltd',
  abn: '20 662 022 522',
  url: 'https://solbusinessconsultant.com.au/',
};

export const OWNER_LD = { '@type': 'Organization', name: OWNER.name, legalName: OWNER.legalName, url: OWNER.url };

const LINKS = [
  ['/find-a-provider', 'Find a provider'], ['/services', 'Services'], ['/locations', 'Locations'],
  ['/ndis-providers', 'NDIS provider register'], ['/aged-care-providers', 'Aged care provider register'],
  ['/independent-workers', 'Independent workers'], ['/support-coordinators', 'Support coordinators'],
  ['/providers', 'List your business'], ['/blog', 'Blog'], ['/guides', 'Guides'], ['/glossary', 'Glossary'],
  ['/about', 'About'], ['/contact', 'Contact'], ['/privacy', 'Privacy policy'], ['/terms', 'Terms of use'],
];

/** The foot of the server-written pages: the same main links and owner the visible footer shows, for readers without the app. */
export const SHELL_FOOTER = '<footer data-seo-footer style="max-width:860px;margin:0 auto;padding:0 16px 24px;font:14px/1.6 system-ui,sans-serif">'
  + `<nav aria-label="Site">${LINKS.map(([to, label]) => `<a href="${to}">${label}</a>`).join(' · ')}</nav>`
  + `<p>SolDirectory is a property of <a href="${OWNER.url}">${OWNER.name}</a>, operated by ${OWNER.legalName} (ABN ${OWNER.abn}).</p>`
  + '</footer>';
