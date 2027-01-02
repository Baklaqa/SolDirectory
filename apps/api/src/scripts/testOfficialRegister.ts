import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterPlan, buildPlan, countListings, displayName, nameKey, readAddress, readOfficialFile, type Blocked, type ListingIn } from '../services/officialRegister.js';

/**
 * Checks how the official NDIS register file is read and matched to the listings. No database.
 *   npm run test:official-register -w apps/api
 */
const HEAD = '"Provider business name","Legal name",ABN,"Head office address",Website,"Registration status","Period of registration in force until","Approved registration groups","Conditions of registration","Outlet name","Outlet address","Outlet phone"';
const row = (name: string, abn: string, suburb: string, o: { legal?: string; status?: string; groups?: string; site?: string; outlet?: string; at?: string } = {}): string =>
  `"${name}","${o.legal ?? name}",${abn},"${suburb}, AU",${o.site ?? ''},${o.status ?? 'Approved'},"22 September 2029","${o.groups ?? 'Household Tasks'}","A condition, with ""quotes""","${o.outlet ?? 'Head Office'}","${o.at ?? suburb}, AU",+611300368993`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'official-register-'));
const write = (name: string, rows: string[], end = '\n'): string => { const f = path.join(dir, name); fs.writeFileSync(f, [HEAD, ...rows].join('\n') + end); return f; };
const SURRY = 'Surry Hills, New South Wales, 2010', PERTH = 'PERTH, Western Australia, 6000', GLEN = 'Glenelg South, South Australia, 5045';
let id = 0;
const listing = (name: string, suburbSlug: string, state: string, o: Partial<ListingIn> = {}): ListingIn => ({
  _id: ++id, slug: nameKey(name), name, areas: [{ suburb: suburbSlug, suburbSlug, state: state as never }], services: ['Cleaning', 'Respite care'], supportCategories: ['Domestic assistance', 'Respite care'], claimStatus: 'unclaimed', ...o,
});
let passed = 0;
const test = async (name: string, fn: () => void | Promise<void>): Promise<void> => { await fn(); passed += 1; console.log(`PASS  ${name}`); };

const file = await readOfficialFile(write('ok.csv', [
  row('Alpha Care Pty Ltd', '11111111111', SURRY, { groups: 'Household Tasks; Community Nursing Care; Something New' }),
  row('Alpha Care Pty Ltd', '11111111111', SURRY, { outlet: 'Alpha Perth', at: PERTH, groups: 'Household Tasks; Community Nursing Care; Something New' }),
  row('GONE SUPPORT PTY LTD', '22222222222', SURRY, { status: 'Revoked' }),
  row('Twin Care', '33333333333', SURRY), row('Twin Care', '44444444444', SURRY),
  row('Far Away Care', '55555555555', PERTH),
  row('Big Church Organisation Ltd', '66666666666', SURRY, { site: 'https://www.bigchurch.org.au/disability' }),
  row('Brightside Support Services SLES Employment', '77777777777', GLEN),
  row('NEW HORIZON CARE PTY LTD', '88888888888', GLEN),
  row('Asked Off Care', '99999999999', GLEN),
  row('Jane Citizen', '10101010101', GLEN, { legal: 'JANE CITIZEN' }),
  row('Claimed Care', '12121212121', SURRY),
]));
const plan = (listings: ListingIn[], blocked: Blocked[] = [], keep = false) => buildPlan(listings, file, blocked, { keepExtraSupports: keep });
const byName = (name: string) => file.providers.find((p) => p.name === name)!;

await test('reads quotes, several outlets, both addresses and supports', () => {
  const a = byName('Alpha Care');
  assert.equal(file.rows, 12); assert.equal(file.badRows, 0);
  assert.deepEqual(a.areas.map((x) => `${x.suburb} ${x.state}`), ['Surry Hills NSW', 'Perth WA']);
  assert.deepEqual(a.categories, ['Domestic assistance', 'Nursing']);
  assert.equal(file.unknownGroups.get('Something New'), 1);
});
await test('refuses a cut-off file and a file with other columns', async () => {
  await assert.rejects(readOfficialFile(write('cut.csv', [row('A Care', '11111111111', SURRY).slice(0, 30)], '')), /stops in the middle/);
  const other = path.join(dir, 'other.csv'); fs.writeFileSync(other, 'name,abn\nA,1\n');
  await assert.rejects(readOfficialFile(other), /columns have changed/);
});
await test('names and addresses are tidied', () => {
  assert.equal(displayName('GOLDEN CHOICE SUPPORT SERVICES PTY LTD'), 'Golden Choice Support Services');
  assert.equal(displayName('REFOCUS Aboriginal Services Limited'), 'REFOCUS Aboriginal Services');
  assert.equal(displayName('Dr Alfred?s Home Care'), 'Dr Alfred’s Home Care');
  assert.equal(readAddress('AU'), null); assert.equal(readAddress('Queensland, 4814, AU'), null);
  assert.equal(readAddress('Staplyton, Queensland, AU')?.state, 'QLD');
});
await test('matches by ABN, by name and suburb, by name and state, by a cut-off name and by website', () => {
  const p = plan([
    listing('Trading As Something Else', 'nowhere', 'QLD', { abn: '55 555 555 555' }), listing('Alpha Care', 'perth', 'WA'), listing('New Horizon Care', 'adelaide', 'SA'),
    listing('Brightside Support Services SLES Emplo', 'glenelg-south', 'SA'), listing('Uniting Branch', 'dubbo', 'NSW', { website: 'https://bigchurch.org.au' }),
  ]);
  assert.deepEqual(p.updates.map((u) => u.how).sort(), ['ABN', 'name and state', 'name and suburb', 'name and suburb', 'website']);
  assert.equal(p.check.length + p.missing.length + p.revoked.length, 0);
});
await test('a revoked business is taken off and never added', () => {
  const p = plan([listing('Gone Support', 'surry-hills', 'NSW')]);
  assert.equal(p.revoked.length, 1); assert.ok(!p.added.some((a) => a.provider.abn === '22222222222'));
});
await test('unclear cases are left for a person, and are not added a second time', () => {
  const p = plan([listing('Twin Care', 'surry-hills', 'NSW'), listing('Far Away Care', 'cairns', 'QLD'), listing('New Horizon Care', 'glenelg-south', 'SA', { abn: '98765432109' })]);
  assert.equal(p.check.length, 3); assert.equal(p.updates.length, 0);
  assert.ok(!p.added.some((a) => ['55555555555', '88888888888'].includes(a.provider.abn)));
});
await test('a listing that is not in the file is only reported', () => {
  const l = [listing('1300rubbish', 'bondi-junction', 'NSW')], p = plan(l);
  assert.equal(p.missing.length, 1);
  assert.equal(afterPlan(l, p, { removeMissing: false }).length, p.added.length + 1);
  assert.equal(afterPlan(l, p, { removeMissing: true }).length, p.added.length);
});
await test('claimed listings and waiting claims are never changed or taken off', () => {
  const p = plan([listing('Claimed Care', 'surry-hills', 'NSW', { claimStatus: 'claimed' }), listing('Gone Support', 'surry-hills', 'NSW', { claimStatus: 'claimed' }), listing('Unknown Pty', 'perth', 'WA', { claimStatus: 'requested' })]);
  assert.equal(p.claimed.length, 1); assert.equal(p.updates.length, 0); assert.equal(p.revoked.length, 0); assert.equal(p.missing.length, 0); assert.equal(p.check.length, 2);
});
await test('two listings for one registration: one is updated, the other is reported', () => {
  const p = plan([listing('Alpha Perth', 'perth', 'WA'), listing('Alpha Care', 'surry-hills', 'NSW')]);
  assert.equal(p.updates.length, 1); assert.equal(p.updates[0].listing.name, 'Alpha Care'); assert.equal(p.extra[0].listing.name, 'Alpha Perth');
});
await test('a business that asked to be taken off stays off, one that had only left the register may return', () => {
  const p = plan([], [{ type: 'ndis', slug: 'asked-off-care', name: 'Asked Off Care', reason: 'removal_request' }, { type: 'ndis', slug: 'new-horizon-care', name: 'New Horizon Care', reason: 'no_longer_listed' }]);
  assert.equal(p.blocked.length, 1); assert.ok(!p.added.some((a) => a.provider.name === 'Asked Off Care')); assert.ok(p.added.some((a) => a.slug === 'new-horizon-care'));
});
await test('new pages never reuse an address, and personal names are flagged', () => {
  const p = plan([listing('Other', 'hobart', 'TAS', { slug: 'new-horizon-care' })]);
  assert.ok(p.added.some((a) => a.slug === 'new-horizon-care-glenelg-south'));
  assert.equal(new Set(p.added.map((a) => a.slug)).size, p.added.length);
  assert.deepEqual(p.added.filter((a) => a.maybePerson).map((a) => a.provider.name), ['Jane Citizen']);
});
await test('supports the register has no group for are kept or dropped as asked', () => {
  const l = () => [listing('Alpha Care', 'surry-hills', 'NSW')];
  assert.deepEqual(plan(l()).updates[0].lostSupports, ['Respite care']);
  const kept = plan(l(), [], true).updates[0];
  assert.deepEqual(kept.categories, ['Domestic assistance', 'Nursing', 'Respite care']); assert.ok(kept.services.includes('Respite care'));
});
await test('totals count each listing once per support and state', () => {
  const a = byName('Alpha Care');
  assert.deepEqual(countListings([{ areas: a.areas, categories: a.categories }], 1), { total: 1, categories: { 'Domestic assistance': 1, Nursing: 1 }, states: { NSW: 1, WA: 1 }, suburbPages: 2 });
});
fs.rmSync(dir, { recursive: true });
console.log(`\n${passed} checks passed.`);
