import 'dotenv/config';
import './middleware/asyncErrors.js'; // before any router exists: errors in async handlers must never end the process
import express from 'express';
import cors from 'cors';
import { connectDB } from './config/db.js';
import { ensureDefaultPlans } from './models/PlanConfig.js';
import { securityHeaders } from './middleware/securityHeaders.js';

import authRoutes from './routes/auth.routes.js';
import workersRoutes from './routes/workers.routes.js';
import providersRoutes from './routes/providers.routes.js';
import leadsRoutes from './routes/leads.routes.js';
import referralsRoutes from './routes/referrals.routes.js';
import conditionsRoutes from './routes/conditions.routes.js';
import shortlistRoutes from './routes/shortlist.routes.js';
import servicesRoutes from './routes/services.routes.js';
import plansRoutes from './routes/plans.routes.js';
import onboardingRoutes from './routes/onboarding.routes.js';
import verificationRoutes from './routes/verification.routes.js';
import webhooksRoutes from './routes/webhooks.routes.js';
import stripeRoutes from './routes/stripe.routes.js';
import wpRoutes from './routes/wp.routes.js';
import matchRequestsRoutes from './routes/matchRequests.routes.js';
import requestsRoutes from './routes/requests.routes.js';
import notificationsRoutes from './routes/notifications.routes.js';
import sitemapRoutes from './routes/sitemap.routes.js';
import registerRoutes from './routes/register.routes.js';
import emailRoutes from './routes/email.routes.js';
import automationRoutes from './routes/automation.routes.js';
import { publicContent } from './controllers/automation.controller.js';
import adminClaimsRoutes from './routes/admin.claims.routes.js';
import adminRegisterRoutes from './routes/admin.register.routes.js';
import adminReviewsRoutes from './routes/admin.reviews.routes.js';
import { registerShell } from './controllers/registerShell.controller.js';
import contactRoutes from './routes/contact.routes.js';
import { getSitemapPart } from './controllers/sitemap.controller.js';
import adminRoutes from './routes/admin.routes.js';
import adminDashboardRoutes from './routes/admin.dashboard.routes.js';
import adminPlansRoutes from './routes/admin.plans.routes.js';
import adminServicesRoutes from './routes/admin.services.routes.js';
import adminConditionsRoutes from './routes/admin.conditions.routes.js';
import adminDiagnosticsRoutes from './routes/admin.diagnostics.routes.js';
import adminLeadsRoutes from './routes/admin.leads.routes.js';
import adminReportsRoutes from './routes/admin.reports.routes.js';
import adminContentRoutes from './routes/admin.content.routes.js';
import adminEmailLogsRoutes from './routes/admin.emailLogs.routes.js';
import capacityRoutes from './routes/capacity.routes.js';
import statsRoutes from './routes/stats.routes.js';
import searchAlertsRoutes from './routes/searchAlerts.routes.js';

// Signing sign-in tokens needs a real secret. Without one every login fails with a vague 500 and, worse, a short or guessable secret lets
// anyone forge a token. In production the API refuses to start; elsewhere it says so loudly.
const jwtSecret = process.env.JWT_SECRET ?? '';
if (jwtSecret.length < 16) {
  const message = 'JWT_SECRET is missing or shorter than 16 characters. Set a long random value in apps/api/.env (for example: openssl rand -hex 32).';
  if (process.env.NODE_ENV === 'production') { console.error(`[startup] ${message}`); process.exit(1); }
  console.error(`[startup] WARNING: ${message} Signing in will not work until it is set.`);
}

const app = express();
// Behind nginx: take the visitor's address from X-Forwarded-For so consent, unlock and view records log the real one.
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(securityHeaders);

app.use(cors({ origin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173' }));
// Stripe signs the raw request body, so its webhook is mounted BEFORE express.json() parses it.
// Crawlers fetch this data to draw the public pages (see robots.txt); the data itself must never be listed as a search result.
app.use('/api', (_req, res, next) => { res.set('X-Robots-Tag', 'noindex'); next(); });
app.use('/api/stripe', stripeRoutes);
app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.use('/api/auth', authRoutes);
app.use('/api/workers', workersRoutes);
app.use('/api/providers', providersRoutes);
app.use('/api/leads', leadsRoutes);
app.use('/api/referrals', referralsRoutes);
app.use('/api/conditions', conditionsRoutes);
app.use('/api/shortlists', shortlistRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/plans', plansRoutes);
app.use('/api/onboarding', onboardingRoutes);
app.use('/api/verification', verificationRoutes);
app.use('/api/webhooks', webhooksRoutes);
app.use('/api/wp', wpRoutes);
app.use('/api/match-requests', matchRequestsRoutes);
app.use('/api/requests', requestsRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin/dashboard', adminDashboardRoutes);
app.use('/api/admin/plans', adminPlansRoutes);
app.use('/api/admin/services', adminServicesRoutes);
app.use('/api/admin/conditions', adminConditionsRoutes);
// These three existed as real files but were never actually mounted
// here — found by directly comparing the deployed routes/ directory
// against this file, not assumed.
app.use('/api/admin/diagnostics', adminDiagnosticsRoutes);
app.use('/api/admin/leads', adminLeadsRoutes);
app.use('/api/admin/reports', adminReportsRoutes);
app.use('/api/admin/content', adminContentRoutes);
app.use('/api/admin/email-logs', adminEmailLogsRoutes);
app.use('/api/admin/claims', adminClaimsRoutes);
app.use('/api/admin/register', adminRegisterRoutes);
app.use('/api/admin/worker-reviews', adminReviewsRoutes);
app.use('/api/capacity', capacityRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/search-alerts', searchAlertsRoutes);
app.use('/api/register', registerRoutes);
app.use('/api/email', emailRoutes);
app.use('/api/automation', automationRoutes);
app.get('/api/page-content', (req, res, next) => { publicContent(req, res).catch(next); });
// Crawler-readable HTML for the register pages; nginx routes /ndis-providers/* here (deploy/nginx-soldirectory.conf).
app.get('/seo-shell/*', (req, res, next) => { registerShell(req, res).catch(next); });
app.use('/sitemap.xml', sitemapRoutes);
app.get('/sitemap-:name.xml', (req, res, next) => { getSitemapPart(req, res).catch(next); });

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  if (res.headersSent) return;
  // A deliberate 4xx (bad JSON, body too large, ...) keeps its message; anything else is a bug on our side and must not leak internals.
  const status = Number(err?.status ?? err?.statusCode) >= 400 && Number(err?.status ?? err?.statusCode) < 500 ? Number(err.status ?? err.statusCode) : 500;
  res.status(status).json({ error: status === 500 ? 'Something went wrong on our side. Please try again.' : (err.message ?? 'Bad request') });
});

// A stray rejected promise (for example in background work that nobody awaits) is logged, not allowed to end the API process.
process.on('unhandledRejection', (reason) => console.error('[unhandledRejection]', reason));

const PORT = process.env.PORT || 4000;

connectDB()
  .then(() => ensureDefaultPlans())
  .then(() => {
    app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('Failed to start:', err.message);
    process.exit(1);
  });
