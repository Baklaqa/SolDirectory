/**
 * Who was told about each recent request, and whether the email really went out. Read only: it sends and changes nothing.
 * Prints no names or contact details of the people who asked.
 *
 *   npm run check:request-emails -w apps/api            # last 30 days
 *   npm run check:request-emails -w apps/api -- 90      # last 90 days
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Lead from '../models/Lead.js';
import LeadMatch from '../models/LeadMatch.js';
import Provider from '../models/Provider.js';
import RegisterListing from '../models/RegisterListing.js';
import RegisterLeadNotice from '../models/RegisterLeadNotice.js';
import EmailLog from '../models/EmailLog.js';
import { registerAudience } from '../services/leadFollowUp.service.js';
import { isGenuineMatch, scoreMatch } from '../services/matching.service.js';

const days = Math.max(1, Number(process.argv[2]) || 30);
await connectDB();
const noticesOn = process.env.REGISTER_LEAD_EMAILS === '1';
console.log(`Emails asking nearby businesses that have not joined to claim their profile: ${noticesOn ? 'ON' : 'OFF (REGISTER_LEAD_EMAILS is not 1)'}`);

const leads = await Lead.find({ status: { $ne: 'draft' }, createdAt: { $gte: new Date(Date.now() - days * 86400000) } }).sort({ createdAt: -1 }).limit(50).lean();
const members = await Provider.find({ accountStatus: 'active', listingPaused: { $ne: true } }).lean();
console.log(`${leads.length} request(s) in the last ${days} days${leads.length === 50 ? ' (newest 50 shown)' : ''}.`);

for (const lead of leads as any[]) {
  console.log(`\n${String(lead._id).slice(-8).toUpperCase()} | ${new Date(lead.createdAt).toISOString().slice(0, 10)} | ${lead.need}${lead.serviceContext ? ` (from ${lead.serviceContext})` : ''} | ${[lead.suburb, lead.state].filter(Boolean).join(' ')} | ${lead.fundingType}${lead.location?.coordinates?.length === 2 ? '' : ' | not placed on the map'}`);
  if (lead.preferredListing?.name) console.log(`  Asked for one business by name: ${lead.preferredListing.name}`);

  const matches = await LeadMatch.find({ leadId: lead._id }).lean();
  const told = new Map((await Provider.find({ _id: { $in: matches.map((m) => m.providerId) } }).select('tradingName legalEntityName intakeEmail').lean()).map((p: any) => [String(p._id), p]));
  for (const m of matches) {
    const p = told.get(String(m.providerId));
    const at = new Date(m.notifiedAt).getTime();
    const log = p?.intakeEmail ? await EmailLog.findOne({ to: p.intakeEmail, subject: /^New request/, createdAt: { $gte: new Date(at - 60000), $lte: new Date(at + 300000) } }).lean() : null;
    console.log(`  Member told: ${p ? p.tradingName || p.legalEntityName : 'deleted provider'} | email ${!p?.intakeEmail ? 'NOT SENT: no email on the profile' : log ? log.status : 'no record found'}`);
  }
  const eligible = members.filter((p) => isGenuineMatch(scoreMatch(lead, p as any))).length;
  console.log(`  Members told: ${matches.length}. Members that match today (support, 20 miles, funding, open): ${eligible}`);

  const audience = await registerAudience(lead);
  if (!audience) { console.log('  Businesses that have not joined: area not known, so none can be found'); continue; }
  const [near, reachable, sent] = await Promise.all([
    RegisterListing.countDocuments(audience.nearby), RegisterListing.countDocuments(audience.reachable),
    RegisterLeadNotice.countDocuments({ leadId: lead._id, delivered: true }),
  ]);
  console.log(`  Businesses on the register within 20 miles${audience.category ? ` offering ${audience.category}` : ' (support not known)'}: ${near}. With a checked email we may use: ${reachable}. Emailed: ${sent}`);
}
await mongoose.disconnect();
process.exit(0);
