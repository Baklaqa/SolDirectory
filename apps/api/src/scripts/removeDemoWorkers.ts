/**
 * Removes the made-up workers created by the two demo scripts (src/seed/seed.ts and src/seed/seedAdminDemo.ts), and nobody else.
 *
 * A worker is a demo one only when its account email (or, if the account is already gone, the email on the profile) is exactly one those
 * scripts generate: worker<N>.demo.<timestamp>@example.com.au, or a name from the seed lists at example.com.au. The seed saved no email on
 * the profiles in its verification queue, so one whose account is gone is recognised by the queue's exact name, role and suburb together,
 * and only when there is no account and no email at all. A demo worker that has
 * uploaded documents is kept and listed, because the demo scripts never upload any. Every worker that would stay is listed too, so
 * anything odd can be looked at by a person. The verification audit trail is permanent and is left alone.
 *
 *   npm run remove:demo-workers -w apps/api                # report only: nothing is changed
 *   npm run remove:demo-workers -w apps/api -- --confirm   # save a copy, then delete
 */
import 'dotenv/config';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import Worker from '../models/Worker.js';
import WorkerPhoto from '../models/WorkerPhoto.js';
import WorkerReview from '../models/WorkerReview.js';
import ContactRequest from '../models/ContactRequest.js';
import DocumentAsset from '../models/DocumentAsset.js';
// @ts-expect-error — plain JS reference data
import { WORKERS } from '../seed/workers.reference.js';
// @ts-expect-error
import { VERIFY_QUEUE } from '../seed/fixtures.reference.js';

const GENERATED = /^worker\d+\.demo\.\d+@example\.com\.au$/i;
const SEEDED = new Set<string>([
  ...(WORKERS as any[]).map((w) => `${w.first}.${w.last}@example.com.au`),
  ...(VERIFY_QUEUE as any[]).map((v) => `${v.name.replace(/\s+/g, '.')}@example.com.au`),
].map((e) => e.toLowerCase()));
const QUEUE = new Set<string>((VERIFY_QUEUE as any[]).map((v) => `${v.name}|${v.role}|${v.suburb}`.toLowerCase()));
const isDemo = (email?: string | null) => !!email && (GENERATED.test(email) || SEEDED.has(email.toLowerCase()));

await connectDB();
const workers = await Worker.find().lean();
const users = new Map((await User.find({ _id: { $in: workers.map((w) => w.userId) } }).select('email role').lean()).map((u: any) => [String(u._id), u]));
const emailOf = (w: any): string => users.get(String(w.userId))?.email ?? w.email ?? '';
const withDocuments = new Set((await DocumentAsset.find({ ownerType: 'Worker', ownerId: { $in: workers.map((w) => w._id) } }).select('ownerId').lean()).map((d: any) => String(d.ownerId)));

const isQueueLeftover = (w: any) => !users.has(String(w.userId)) && !w.email && QUEUE.has(`${w.firstName} ${w.lastName}|${w.role}|${w.suburb}`.toLowerCase());
const demo = workers.filter((w) => (isDemo(emailOf(w)) || isQueueLeftover(w)) && !withDocuments.has(String(w._id)));
const kept = workers.filter((w) => !demo.includes(w));
const line = (w: any) => `  ${w.firstName} ${w.lastName} | ${w.role || '-'} | ${w.suburb || '-'} | ${emailOf(w) || 'no email'}${users.has(String(w.userId)) ? '' : ' | account already gone'}${withDocuments.has(String(w._id)) ? ' | has uploaded documents' : ''}`;
console.log(`DUMMY workers (${demo.length}):`);
demo.forEach((w) => console.log(line(w)));
console.log(`\nSTAYING (${kept.length}):`);
kept.forEach((w) => console.log(line(w)));

if (!process.argv.includes('--confirm')) {
  console.log('\nReport only: nothing was changed. Add --confirm to delete the dummy workers.');
} else if (demo.length) {
  const ids = demo.map((w) => w._id);
  const userIds = demo.map((w) => w.userId).filter((id) => users.get(String(id))?.role === 'worker');
  const byWorker = { workerId: { $in: ids } };
  const contact = { targetType: 'Worker', targetId: { $in: ids } };
  const [accounts, reviews, contacts] = await Promise.all([
    User.find({ _id: { $in: userIds } }).lean(), WorkerReview.find(byWorker).lean(), ContactRequest.find(contact).lean(),
  ]);
  const file = path.join(os.homedir(), `demo-workers-backup-${Date.now()}.json`);
  fs.writeFileSync(file, JSON.stringify({ workers: demo, accounts, reviews, contacts }, null, 1), { mode: 0o600 });
  await Promise.all([WorkerPhoto.deleteMany(byWorker), WorkerReview.deleteMany(byWorker), ContactRequest.deleteMany(contact)]);
  const w = await Worker.deleteMany({ _id: { $in: ids } });
  const u = await User.deleteMany({ _id: { $in: userIds } });
  console.log(`\nDeleted ${w.deletedCount} dummy worker(s) and ${u.deletedCount} account(s). Copy saved to ${file}`);
}
await mongoose.disconnect();
process.exit(0);
