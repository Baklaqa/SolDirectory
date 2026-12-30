/** The published matching conditions, checked against the real scoring code. No database needed: npm run test:matching */
import { scoreMatch } from '../services/matching.service.js';
import { orderForNotice } from '../services/matchSelection.js';

let failures = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures += 1;
};

const BANKSTOWN = [151.0342, -33.9173];
const lead = (over: Record<string, unknown> = {}): any => ({ need: 'Personal care', fundingType: 'NDIS', funding: 'Plan-managed', suburb: 'Bankstown', state: 'NSW', location: { coordinates: BANKSTOWN }, conditions: [], ...over });
const provider = (over: Record<string, unknown> = {}): any => ({ _id: 'p', registrationGroups: ['Personal care'], acceptedFunding: ['Plan-managed'], serviceSuburbs: ['Bankstown'], serviceSuburbStates: [{ suburb: 'Bankstown', state: 'NSW' }], location: { coordinates: BANKSTOWN }, intakeStatus: 'Open to referrals', conditionExperience: [], ...over });
const ok = (l: any, p: any) => scoreMatch(l, p).eligible;

check(ok(lead(), provider()), 'a provider that meets every condition is told');
check(!ok(lead(), provider({ registrationGroups: ['Transport'] })), 'not told: does not deliver the support');
check(ok(lead({ need: 'Not sure yet' }), provider({ registrationGroups: ['Transport'] })), 'support not known: not ruled out for the support');
check(!ok(lead(), provider({ acceptedFunding: ['Self-managed'] })), 'not told: does not accept the funding type');
check(!ok(lead({ fundingType: 'Aged Care', funding: undefined }), provider()), 'not told: aged care request, NDIS only provider');
check(!ok(lead({ fundingType: 'DVA / Veterans', funding: undefined }), provider({ acceptedFunding: [] })), 'not told: veterans request, no funding recorded');
check(ok(lead(), provider({ acceptedFunding: [] })), 'profile from before funding was asked still gets plan-managed requests');
check(ok(lead({ fundingType: 'Not sure', funding: undefined }), provider({ acceptedFunding: ['Aged Care'] })), 'funding not known: not ruled out for funding');
const ndia = lead({ funding: 'NDIA-managed' });
check(!ok(ndia, provider({ acceptedFunding: ['NDIA-managed'], attestation: { registrationStatus: 'not_registered' } })), 'not told: NDIA-managed, not registered');
check(!ok(ndia, provider({ acceptedFunding: ['NDIA-managed'] })), 'not told: NDIA-managed, registration never declared');
check(ok(ndia, provider({ acceptedFunding: ['NDIA-managed'], attestation: { registrationStatus: 'registered' } })), 'told: NDIA-managed and registered');
check(!ok(lead(), provider({ intakeStatus: 'Closed' })), 'not told: closed to new people');
check(!ok(lead(), provider({ listingPaused: true })), 'not told: listing paused');
check(!ok(lead({ state: 'VIC', location: { coordinates: [144.96, -37.81] } }), provider()), 'not told: same suburb name in another state');
check(!ok(lead({ state: 'VIC', location: { coordinates: [144.96, -37.81] } }), provider({ serviceSuburbStates: [] })), 'not told: same name, state not stored, far away');
check(ok(lead(), provider({ serviceSuburbStates: [], location: { coordinates: [0, 0] } })), 'told: never placed on the map, suburb listed');
check(ok(lead(), provider({ serviceSuburbs: ['Yagoona'], serviceSuburbStates: [], travelRadiusKm: 20 })), 'told: inside the travel radius');
check(!ok(lead(), provider({ serviceSuburbs: ['Penrith'], location: { coordinates: [150.69, -33.75] }, travelRadiusKm: 5 })), 'not told: outside the area');

// 20 miles is about 32.2 km. One degree of latitude is about 111.2 km.
const north = (km: number) => [BANKSTOWN[0], BANKSTOWN[1] + km / 111.195];
const elsewhere = (km: number, travelRadiusKm?: number) => provider({ serviceSuburbs: ['Elsewhere'], serviceSuburbStates: [], location: { coordinates: north(km) }, travelRadiusKm });
check(ok(lead(), elsewhere(31, 50)), 'told: 31 km away, travels 50 km');
check(!ok(lead(), elsewhere(34, 50)), 'not told: beyond 20 miles, even though it travels 50 km');
check(!ok(lead(), elsewhere(15, 10)), 'not told: within 20 miles but further than it travels');
check(!ok(lead(), provider({ registrationGroups: ['Transport'], travelRadiusKm: 20 })), 'not told: next door but a different support');
check(ok(lead(), provider({ location: { coordinates: north(60) } })), 'told: based further away but lists the suburb');
const fromPage = (serviceContext: string) => lead({ need: 'Not sure yet', serviceContext });
check(!ok(fromPage('Personal Care'), provider({ registrationGroups: ['Transport'] })), 'not told: asked from the personal care page, provider only does transport');
check(ok(fromPage('Personal Care'), provider()), 'told: asked from the personal care page, provider does personal care');
check(ok(fromPage('Something else'), provider({ registrationGroups: ['Transport'] })), 'service page that fits no support rules nobody out');

const m = (id: string, km: number | null) => ({ result: { providerId: id, distanceKm: km, score: 80 } as any });
const order = orderForNotice([m('far', 40), m('recent', 2), m('unknown', null), m('waiting', 7)], new Map([['recent', 5000], ['waiting', 100]])).map((x) => x.result.providerId);
check(order.join() === 'waiting,recent,far,unknown', `nearest first, then whoever has waited longest (${order.join()})`);

console.log(failures ? `${failures} failed` : 'All matching checks passed.');
process.exit(failures ? 1 : 0);
