import mongoose from 'mongoose';
import RegisterListing from '../models/RegisterListing.js';
import SuburbGeo from '../models/SuburbGeo.js';
import Provider from '../models/Provider.js';
import { searchRegister } from '../controllers/register.controller.js';
import Worker from '../models/Worker.js';
import { workerPlaceFilter } from '../services/nearby.js';
import { listWorkers } from '../controllers/workers.controller.js';
import { buildProviderFilter } from '../controllers/providers.controller.js';

/**
 * The directory search by place: only listings within 20 miles that offer the support, nearest first.
 * Runs on a local throwaway database: npm run test:nearby -w apps/api -- mongodb://127.0.0.1:27099/nearby-test
 */
const uri = process.argv[2] ?? '';
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/[\w-]*test[\w-]*$/.test(uri)) {
  console.error('Give a local database with "test" in its name. It is emptied.');
  process.exit(1);
}
let failures = 0;
const check = (ok: boolean, label: string, detail: unknown = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `: ${JSON.stringify(detail)}`}`);
  if (!ok) failures += 1;
};

const PARRA: [number, number] = [151.0, -33.815];
const north = (km: number): [number, number] => [PARRA[0], PARRA[1] + km / 111.195];
async function search(query: Record<string, string>): Promise<any> {
  let status = 200; let body: any;
  const res: any = { set: () => res, status: (s: number) => { status = s; return res; }, json: (b: unknown) => { body = b; return res; } };
  await searchRegister({ query: { type: 'ndis', ...query } } as any, res);
  return { status, ...body };
}
const names = (r: any) => r.items.map((i: any) => i.name).join(',');

await mongoose.connect(uri);
await mongoose.connection.dropDatabase();
await Promise.all([RegisterListing.init(), SuburbGeo.init(), Provider.init()]);
const places: [string, string, string, [number, number]][] = [
  ['Parramatta', 'parramatta', 'NSW', PARRA], ['Westmead', 'westmead', 'NSW', north(3)], ['Midway', 'midway', 'NSW', north(20)],
  ['Edge', 'edge', 'NSW', north(31.5)], ['Beyond', 'beyond', 'NSW', north(33)],
  ['Richmond', 'richmond', 'VIC', [145.0, -37.82]], ['Richmond', 'richmond', 'NSW', [150.75, -33.6]],
];
await SuburbGeo.insertMany(places.map(([suburb, suburbSlug, state, coordinates]) => ({ suburb, suburbSlug, state, location: { type: 'Point', coordinates } })));
const area = (slug: string, state = 'NSW') => ({ suburb: slug[0].toUpperCase() + slug.slice(1), suburbSlug: slug, state });
const listing = (name: string, areas: any[], supportCategories = ['Personal care']) => ({
  type: 'ndis', slug: name.toLowerCase(), name, nameLower: name.toLowerCase(), areas, areaCount: areas.length, states: [...new Set(areas.map((a) => a.state))], supportCategories,
});
await RegisterListing.insertMany([
  listing('Aedge', [area('edge')]), listing('Bmid', [area('midway')]), listing('Cwest', [area('beyond'), area('westmead')]),
  listing('Dparra', [area('beyond'), area('parramatta')]), listing('Efar', [area('beyond')]), listing('Fvic', [area('richmond', 'VIC')]),
  listing('Gtransport', [area('parramatta')], ['Transport']),
]);

const here = { suburb: 'parramatta', state: 'NSW', lat: String(PARRA[1]), lng: String(PARRA[0]), radiusKm: '32.18688', category: 'Personal care' };
const all = await search(here);
check(names(all) === 'Dparra,Cwest,Aedge,Bmid', 'only within 20 miles, only that support: the suburb, then close by, then the rest', names(all));
check(all.total === 4, 'the total counts only those', all.total);
check(all.items[0].areas[0].suburb === 'Parramatta' && all.items[0].nearestArea.exact, 'the card leads with the suburb searched', all.items[0]);
check(all.items[1].nearestArea.suburb === 'Westmead' && all.items[1].nearestArea.km === 3, 'and says how far the nearest area is', all.items[1].nearestArea);
const pages = [];
for (const page of ['1', '2', '3', '4', '5']) pages.push(names(await search({ ...here, limit: '1', page })));
check(pages.join('|') === 'Dparra|Cwest|Aedge|Bmid|', 'pages follow the same order with nothing repeated or missed', pages);
const { lat: _a, lng: _b, state: _c, ...nameOnly } = here;
check(names(await search(nameOnly)) === names(all), 'suburb name alone finds the same listings', names(await search(nameOnly)));
check((await search({ suburb: 'nowhere', radiusKm: '32' })).total === 0, 'an unknown place finds nothing, never the whole country');
check(names(await search({ suburb: 'richmond', state: 'VIC', radiusKm: '32' })) === 'Fvic', 'the right Richmond');
check((await search({ ...here, radiusKm: '5000' })).total === 4, 'nobody can ask for more than 20 miles');
check((await search({})).total === 7, 'no place chosen: everything, as before');
check(names(await search({ suburb: 'parramatta', state: 'NSW' })) === 'Dparra,Gtransport', 'suburb pages (no radius) are unchanged');

const member = (tradingName: string, over: Record<string, unknown>) => ({
  tradingName, slug: tradingName, accountStatus: 'active', registrationGroups: ['Personal care'], serviceSuburbs: [], serviceSuburbStates: [], location: { type: 'Point', coordinates: [0, 0] }, ...over,
});
await Provider.collection.insertMany([
  member('near', { location: { type: 'Point', coordinates: north(30) } }), member('far', { location: { type: 'Point', coordinates: north(34) } }),
  member('lists', { serviceSuburbs: ['Parramatta'], serviceSuburbStates: [{ suburb: 'Parramatta', state: 'NSW' }] }),
  member('otherstate', { serviceSuburbs: ['Parramatta'], serviceSuburbStates: [{ suburb: 'Parramatta', state: 'VIC' }] }),
  member('unplaced', { serviceSuburbs: ['Parramatta '] }), member('othersupport', { registrationGroups: ['Transport'], serviceSuburbs: ['Parramatta'] }),
] as any[]);
const found = await Provider.find(buildProviderFilter({ ...here, suburb: 'Parramatta', service: 'Personal care' } as any)).sort({ slug: 1 }).lean();
check(found.map((p: any) => p.slug).join() === 'lists,near,unplaced', 'members: within 20 miles or listing the suburb in this state, and only that support', found.map((p: any) => p.slug));

// Workers follow the same 20 miles.
const worker = (firstName: string, suburb: string, state: string | undefined, at: [number, number] = [0, 0], services = ['Personal care']) => ({
  userId: new mongoose.Types.ObjectId(), firstName, lastName: 'T', suburb, state, services, published: true, accountStatus: 'active', location: { type: 'Point', coordinates: at },
});
await Worker.init();
await Worker.insertMany([
  worker('Ann', 'Westmead', 'NSW', north(3)), worker('Bob', 'Edge', 'NSW', north(31.5)), worker('Cat', 'Beyond', 'NSW', north(33)),
  worker('Dan', ' parramatta ', 'NSW'), worker('Eve', 'Parramatta', 'VIC'), worker('Fay', 'Westmead', 'NSW', north(3), ['Transport']),
]);
const workers = async (query: Record<string, unknown>) => {
  const place = await workerPlaceFilter(query);
  return (await Worker.find(place ?? {}).sort({ firstName: 1 }).lean()).map((w) => w.firstName).join();
};
const nearParra = { suburb: 'Parramatta', state: 'NSW', lat: String(PARRA[1]), lng: String(PARRA[0]), radiusKm: '32.18688' };
check(await workers(nearParra) === 'Ann,Bob,Dan,Fay', 'workers: within 20 miles, or living in the suburb in this state', await workers(nearParra));
check(await workers({ ...nearParra, radiusKm: '5000' }) === 'Ann,Bob,Dan,Fay', 'workers: nobody can ask for more than 20 miles');
check(await workers({ suburb: 'Westmead', radiusKm: '32' }) === 'Ann,Bob,Cat,Fay', 'workers: a suburb name alone is placed on the map', await workers({ suburb: 'Westmead', radiusKm: '32' }));
check(await workers({ suburb: 'Nowhere', radiusKm: '32' }) === '', 'workers: an unknown place finds nobody, never everyone');
check(await workers({ suburb: 'Westmead' }) === 'Ann,Fay', 'workers: suburb pages (no radius) list that suburb only');
let signedIn: any;
await listWorkers({ query: { ...nearParra, service: 'Personal care' } } as any, { json: (b: unknown) => { signedIn = b; } } as any);
check(signedIn.items.map((w: any) => w.firstName).sort().join() === 'Ann,Bob,Dan', 'workers: the signed-in search applies the place and the support together', signedIn.items.map((w: any) => w.firstName));

await mongoose.connection.dropDatabase();
await mongoose.disconnect();
console.log(failures ? `${failures} failed` : 'All nearby search checks passed.');
process.exit(failures ? 1 : 0);
