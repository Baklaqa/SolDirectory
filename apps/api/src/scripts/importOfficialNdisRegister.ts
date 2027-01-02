/**
 * Updates the NDIS listings from the NDIS Commission's own register file ("Download all provider register data (CSV)" on
 * https://www.ndiscommission.gov.au/provider-registration/find-registered-provider). See REGISTER_IMPORT.md.
 *
 *   npm run import:ndis -w apps/api -- "<path>/registered-providers.csv"
 *       REPORT ONLY. Nothing is changed. Prints the totals and saves the full lists as CSV files to look through.
 *
 *   npm run import:ndis -w apps/api -- "<path>/registered-providers.csv" --confirm --extra-supports=keep|drop [--remove-missing]
 *       Saves a copy of every NDIS listing first, then makes the changes in the report.
 *       --extra-supports   the register has no group for respite care, support workers, dementia, palliative or residential care.
 *                          "keep" leaves them on the listings that already show them; "drop" shows only what the register says.
 *       --remove-missing   also takes off the listings that were not found in the file. Without it they stay and are only reported.
 *
 *   npm run import:ndis -w apps/api -- --restore "<copy>.json.gz" --confirm
 *       Puts the NDIS listings back as they were in a saved copy.
 *
 * Never changed: claimed listings (only the "still on the register" date), listings with a claim waiting, aged care listings, page
 * addresses, and anything in the "check by hand" list. Businesses that asked to be taken off stay off.
 */
import 'dotenv/config';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import RegisterListing from '../models/RegisterListing.js';
import RegisterRemoval from '../models/RegisterRemoval.js';
import SuburbGeo from '../models/SuburbGeo.js';
import { MIN_SUBURB_LISTINGS } from '../services/registerNormalise.js';
import { afterPlan, buildPlan, countListings, readOfficialFile, type Blocked, type ListingIn, type OfficialProvider } from '../services/officialRegister.js';

const args = process.argv.slice(2);
const value = (name: string): string | undefined => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const KNOWN = /^--(confirm|remove-missing|restore|out|extra-supports=(keep|drop))$/;
const unknown = args.filter((a) => a.startsWith('--') && !KNOWN.test(a));
const confirm = args.includes('--confirm');
const removeMissing = args.includes('--remove-missing');
const extra = args.find((a) => a.startsWith('--extra-supports='))?.split('=')[1];
const restore = value('--restore');
const outArg = value('--out');
const file = args.find((a) => !a.startsWith('--') && a !== restore && a !== outArg);
const BATCH = 500;
const MAX_BAD_SHARE = 0.01;
const { EJSON } = mongoose.mongo.BSON;

const stop = (message: string): never => { console.error(`\nSTOPPED, nothing was changed: ${message}`); process.exit(1); };
const n = (v: number): string => v.toLocaleString('en-AU');
/** A cell starting with = + - or @ could run as a formula when the list is opened in Excel. */
const cell = (v: unknown): string => { const s = String(v ?? '').replace(/^([=+\-@])/, "'$1"); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

async function runRestore(copy: string): Promise<void> {
  const saved = EJSON.parse(zlib.gunzipSync(fs.readFileSync(copy)).toString('utf8')) as { takenAt: Date; listings: { _id: unknown }[]; removals: { _id: unknown }[] };
  if (!Array.isArray(saved.listings) || !saved.listings.length) stop('that file holds no listings.');
  await connectDB();
  const ids = saved.listings.map((l) => l._id);
  const addedSince = await RegisterListing.countDocuments({ type: 'ndis', _id: { $nin: ids } });
  console.log(`The copy from ${new Date(saved.takenAt).toISOString()} holds ${n(saved.listings.length)} NDIS listings. ${n(addedSince)} added since then would be deleted, and claims or edits made since then would be lost.`);
  if (!confirm) { console.log('\nReport only: nothing was changed. Add --confirm to restore.'); return; }
  for (let i = 0; i < saved.listings.length; i += BATCH) {
    await RegisterListing.collection.bulkWrite(saved.listings.slice(i, i + BATCH).map((d) => ({ replaceOne: { filter: { _id: d._id as never }, replacement: d as never, upsert: true } })));
  }
  await RegisterListing.deleteMany({ type: 'ndis', _id: { $nin: ids } });
  await RegisterRemoval.deleteMany({ createdAt: { $gte: saved.takenAt }, note: /^Official register/ });
  if (saved.removals?.length) await RegisterRemoval.collection.bulkWrite(saved.removals.map((d) => ({ replaceOne: { filter: { _id: d._id as never }, replacement: d as never, upsert: true } })));
  console.log('Restored.');
}

async function main(): Promise<void> {
  if (unknown.length) stop(`unknown option ${unknown.join(', ')}.`);
  if (restore) return runRestore(restore);
  if (!file) stop('give the path of the downloaded register file.');
  if (confirm && !extra) stop('add --extra-supports=keep or --extra-supports=drop (the report shows what each means).');

  console.log(`Reading ${file} ...`);
  const official = await readOfficialFile(file!);
  const approved = official.providers.filter((p) => p.approved);
  await connectDB();
  const listings = (await RegisterListing.find({ type: 'ndis' }).select('slug name abn website phone areas services supportCategories claimStatus').lean())
    .map((l: any): ListingIn => ({ ...l, areas: (l.areas ?? []).map((a: any) => ({ suburb: a.suburb, suburbSlug: a.suburbSlug, state: a.state })), services: l.services ?? [], supportCategories: l.supportCategories ?? [], claimStatus: l.claimStatus ?? 'unclaimed' }));
  const removals = (await RegisterRemoval.find({}).lean()) as unknown as Blocked[];
  const plan = buildPlan(listings, official, removals, { keepExtraSupports: extra === 'keep' });
  const before = countListings(listings.map((l) => ({ areas: l.areas, categories: l.supportCategories })), MIN_SUBURB_LISTINGS);
  const after = countListings(afterPlan(listings, plan, { removeMissing }), MIN_SUBURB_LISTINGS);
  const strict = countListings(afterPlan(listings, plan, { removeMissing: true }), MIN_SUBURB_LISTINGS);

  console.log(`\nTHE OFFICIAL FILE\n  ${n(official.rows)} rows. ${n(approved.length)} approved registrations; ${n(official.providers.length - approved.length)} revoked, which are never added.`);
  if (official.badRows) console.log(`  ${n(official.badRows)} row(s) could not be read.`);
  if (official.unreadAddresses) console.log(`  ${n(official.unreadAddresses)} address(es) had no usable suburb.`);
  for (const [g, c] of official.unknownGroups) console.log(`  NEW registration group not known to the site: "${g}" (${n(c)} businesses). It is left out until it is added to GROUPS in officialRegister.ts.`);

  const how = (h: string): number => plan.updates.filter((u) => u.how === h).length + 0;
  const shrink = plan.updates.filter((u) => u.lostAreas);
  console.log(`\nYOUR ${n(listings.length)} NDIS LISTINGS`);
  console.log(`  ${n(plan.updates.length)} matched and would be updated (by ABN ${n(how('ABN'))}, name and suburb ${n(how('name and suburb'))}, name and state ${n(how('name and state'))}, website ${n(how('website'))})`);
  console.log(`      ${n(shrink.length)} of them would lose ${n(shrink.reduce((t, u) => t + u.lostAreas, 0))} suburb(s) the register does not give`);
  console.log(`  ${n(plan.claimed.length)} claimed and still approved: only the date is refreshed`);
  console.log(`  ${n(plan.revoked.length)} REVOKED: would be taken off`);
  console.log(`  ${n(plan.missing.length)} NOT IN THE FILE: ${removeMissing ? 'would be taken off (--remove-missing)' : 'stay as they are unless you add --remove-missing'}`);
  console.log(`  ${n(plan.extra.length)} share a registration with another listing (often a branch): not changed`);
  console.log(`  ${n(plan.check.length)} need a person to check: not changed`);
  console.log(`\nNEW\n  ${n(plan.added.length)} approved businesses would be added (${n(plan.added.filter((a) => a.maybePerson).length)} look like a person's own name). ${n(plan.blocked.length)} left out because they were taken off on request or for a compliance action.`);

  const geo = new Set((await SuburbGeo.find({ failed: { $ne: true } }).select('state suburbSlug').lean()).map((g) => `${g.state}|${g.suburbSlug}`));
  const needGeo = new Set([...plan.updates.map((u) => u.areas), ...plan.added.map((a) => a.provider.areas)].flat().map((a) => `${a.state}|${a.suburbSlug}`).filter((k) => !geo.has(k)));
  console.log(`  ${n(needGeo.size)} suburb(s) have no map position yet, so distance searches miss them until geocodeSuburbs.ts has been run.`);

  console.log(`\nTOTALS                                  now   after this run   if the not-found ones also go`);
  const line = (label: string, a = 0, b = 0, c = 0): void => console.log(`  ${label.padEnd(34)} ${n(a).padStart(7)} ${n(b).padStart(16)} ${n(c).padStart(20)}`);
  line('NDIS listings', before.total, after.total, strict.total);
  line(`Suburbs with ${MIN_SUBURB_LISTINGS} or more`, before.suburbPages, after.suburbPages, strict.suburbPages);
  for (const c of Object.keys({ ...before.categories, ...after.categories }).sort((a, b) => (before.categories[b] ?? 0) - (before.categories[a] ?? 0))) line(c, before.categories[c], after.categories[c], strict.categories[c]);
  if (extra !== 'keep') console.log('  Respite care, support workers, dementia, palliative and residential care have no group on the register. Use --extra-supports=keep to see the totals with the existing ones left on.');

  const dir = path.resolve(outArg ?? path.join(os.homedir(), `ndis-register-report-${stamp}`));
  fs.mkdirSync(dir, { recursive: true });
  const save = (name: string, head: string[], rows: unknown[][]): void => fs.writeFileSync(path.join(dir, name), `\uFEFF${[head, ...rows].map((r) => r.map(cell).join(',')).join('\n')}\n`, { mode: 0o600 });
  const where = (l: { areas: { suburb: string; state: string }[] }): string => l.areas.slice(0, 5).map((a) => `${a.suburb} ${a.state}`).join('; ') + (l.areas.length > 5 ? ` and ${l.areas.length - 5} more` : '');
  const reg = (p?: OfficialProvider): unknown[] => (p ? [p.name, p.legalName, p.abn, p.approved ? 'Approved' : 'Revoked', p.until, where(p)] : ['', '', '', '', '', '']);
  const regHead = ['register name', 'legal name', 'register ABN', 'register status', 'registered until', 'register suburbs'];
  save('1-revoked.csv', ['page', 'name', 'ABN', 'suburbs', 'matched by', ...regHead], plan.revoked.map((r) => [r.listing.slug, r.listing.name, r.listing.abn, where(r.listing), r.how, ...reg(r.provider)]));
  save('2-not-in-the-file.csv', ['page', 'name', 'ABN', 'suburbs', 'website'], plan.missing.map((l) => [l.slug, l.name, l.abn, where(l), l.website]));
  save('3-check-by-hand.csv', ['page', 'name', 'ABN', 'suburbs', 'why', ...regHead], plan.check.map((c) => [c.listing.slug, c.listing.name, c.listing.abn, where(c.listing), c.why, ...reg(c.provider)]));
  save('4-same-registration.csv', ['page', 'name', 'suburbs', 'listing that is updated instead', ...regHead], plan.extra.map((e) => [e.listing.slug, e.listing.name, where(e.listing), e.kept, ...reg(e.provider)]));
  save('5-new.csv', ['page', 'looks like a person', 'supports', ...regHead], plan.added.map((a) => [a.slug, a.maybePerson ? 'yes' : '', a.provider.categories.join('; '), ...reg(a.provider)]));
  save('6-updated.csv', ['page', 'name', 'matched by', 'suburbs now', 'suburbs after', 'supports dropped', ...regHead], plan.updates.map((u) => [u.listing.slug, u.listing.name, u.how, u.listing.areas.length, u.areas.length, u.lostSupports.join('; '), ...reg(u.provider)]));
  console.log(`\nFull lists saved in ${dir}`);

  if (!confirm) { console.log('\nReport only: nothing was changed.'); return; }

  // ---- Safety checks: a half-downloaded or changed file must not empty the site ----
  if (official.badRows > official.rows * MAX_BAD_SHARE) stop(`${n(official.badRows)} rows could not be read, which is too many.`);
  if (approved.length < listings.length * 0.8) stop(`the file has only ${n(approved.length)} approved businesses against ${n(listings.length)} listings, so it looks incomplete.`);
  if (listings.length && plan.updates.length + plan.claimed.length + plan.extra.length < listings.length * 0.5) stop('fewer than half of your listings were matched, so something is wrong with the file or the matching.');

  const runStart = new Date();
  const copy = path.join(os.homedir(), `ndis-listings-before-${stamp}.json.gz`);
  const whole = { takenAt: runStart, listings: await RegisterListing.collection.find({ type: 'ndis' }).toArray(), removals: await RegisterRemoval.collection.find({}).toArray() };
  fs.writeFileSync(copy, zlib.gzipSync(EJSON.stringify(whole, { relaxed: false })), { mode: 0o600 });
  console.log(`\nCopy of all ${n(whole.listings.length)} NDIS listings saved to ${copy}`);

  const write = async (ops: unknown[]): Promise<void> => { for (let i = 0; i < ops.length; i += BATCH) await RegisterListing.bulkWrite(ops.slice(i, i + BATCH) as never, { ordered: false }); };
  // The status is in every filter, so a claim made while this runs is never overwritten.
  await write(plan.updates.map((u) => ({
    updateOne: {
      filter: { _id: u.listing._id, claimStatus: { $ne: 'claimed' } },
      update: { $set: {
        abn: u.provider.abn, areas: u.areas, areaCount: u.areas.length, states: [...new Set(u.areas.map((a) => a.state))].sort(),
        services: u.services, supportCategories: u.categories, lastSeenAt: runStart, sourceUpdatedAt: runStart,
        ...(!u.listing.website && u.provider.website ? { website: u.provider.website } : {}), ...(!u.listing.phone && u.provider.phone ? { phone: u.provider.phone } : {}),
      } },
    },
  })));
  await write(plan.claimed.map((c) => ({ updateOne: { filter: { _id: c.listing._id }, update: { $set: { lastSeenAt: runStart } } } })));
  await write(plan.added.map(({ slug, provider: p }) => ({
    updateOne: {
      filter: { type: 'ndis', slug }, upsert: true,
      update: { $setOnInsert: {
        name: p.name, nameLower: p.name.toLowerCase().replace(/^[^a-z0-9]+/, '') || p.name.toLowerCase(), abn: p.abn, areas: p.areas, areaCount: p.areas.length,
        states: [...new Set(p.areas.map((a) => a.state))].sort(), services: p.services, supportCategories: p.categories, claimStatus: 'unclaimed',
        importedAt: runStart, lastSeenAt: runStart, sourceUpdatedAt: runStart, ...(p.website ? { website: p.website } : {}), ...(p.phone ? { phone: p.phone } : {}),
      } },
    },
  })));

  // Recorded without the ABN: removals by ABN also apply to the aged care register, where the same business may be fine.
  const take = [...plan.revoked.map((r) => ({ l: r.listing, note: `Official register: shown as Revoked (ABN ${r.provider.abn})` })), ...(removeMissing ? plan.missing.map((l) => ({ l, note: 'Official register: not in the file' })) : [])];
  let removed = 0;
  for (let i = 0; i < take.length; i += BATCH) {
    const part = take.slice(i, i + BATCH);
    await RegisterRemoval.insertMany(part.map(({ l, note }) => ({ type: 'ndis', slug: l.slug, name: l.name, reason: 'no_longer_listed', note })));
    removed += (await RegisterListing.deleteMany({ _id: { $in: part.map(({ l }) => l._id) as never[] }, claimStatus: 'unclaimed' })).deletedCount ?? 0;
  }
  // A business that is back on the register must not be deleted again by an old "no longer listed" note.
  await RegisterRemoval.deleteMany({ type: 'ndis', reason: 'no_longer_listed', createdAt: { $lt: runStart }, slug: { $in: plan.added.map((a) => a.slug) } });
  console.log(`Done. ${n(plan.updates.length)} updated, ${n(plan.added.length)} added, ${n(removed)} taken off.`);
  console.log(`To undo it: npm run import:ndis -w apps/api -- --restore "${copy}" --confirm`);

  const { notifyRegisterImportCompleted } = await import('../services/n8nWebhook.js');
  const hook = await notifyRegisterImportCompleted();
  console.log(hook.sent ? `n8n told (${hook.status}).` : `n8n not told: ${hook.reason}`);
}

main().then(() => process.exit(0)).catch((err) => { console.error(`\nSTOPPED: ${err instanceof Error ? err.message : err}`); process.exit(1); });
