import { Routes, Route, Navigate, Link, useLocation, useParams } from 'react-router-dom';
import { lazy, Suspense, useLayoutEffect, type ReactElement, type ReactNode } from 'react';
import { resetSeoTags } from '../lib/seo';
import { useAuth } from '../context/AuthContext';
import { CPT_ROUTES } from '../lib/cptRouteConfig';
import type { Role } from '@soldirectory/shared-types';

// Every page is its own chunk: a visitor downloads the code for the page they open, not the whole site.
const AppShell = lazy(() => import('../components/layout/AppShell'));
const Home = lazy(() => import('../pages/public/Home'));
const Directory = lazy(() => import('../pages/public/Directory'));
const Services = lazy(() => import('../pages/public/Services'));
const Locations = lazy(() => import('../pages/public/Locations'));
const ForProviders = lazy(() => import('../pages/public/ForProviders'));
const IndependentWorkers = lazy(() => import('../pages/public/IndependentWorkers'));
const Login = lazy(() => import('../pages/auth/Login'));
const Signup = lazy(() => import('../pages/auth/Signup'));
const ConfirmCapacity = lazy(() => import('../pages/ConfirmCapacity'));
const ForgotPassword = lazy(() => import('../pages/auth/AccountRecovery').then((m) => ({ default: m.ForgotPassword })));
const ResetPassword = lazy(() => import('../pages/auth/AccountRecovery').then((m) => ({ default: m.ResetPassword })));
const LegalPage = lazy(() => import('../pages/public/LegalPage'));
const ContactPage = lazy(() => import('../pages/public/ContactPage'));
const AboutPage = lazy(() => import('../pages/public/AboutPage'));
const PhotoCredits = lazy(() => import('../pages/public/PhotoCredits'));
const GlossaryPage = lazy(() => import('../pages/public/GlossaryPage'));
const EditorialStandards = lazy(() => import('../pages/public/EditorialStandards'));
const GuidePage = lazy(() => import('../pages/public/GuidePage'));
const GuidesHubPage = lazy(() => import('../pages/public/GuidePage').then((m) => ({ default: m.GuidesHubPage })));
const BlogPage = lazy(() => import('../pages/public/BlogPage'));
const Dashboard = lazy(() => import('../pages/Dashboard'));
const WorkerDirectory = lazy(() => import('../pages/workers/WorkerDirectory'));
const WorkerProfile = lazy(() => import('../pages/workers/WorkerProfile'));
const Leads = lazy(() => import('../pages/Leads'));
const LeadDetailPage = lazy(() => import('../pages/LeadDetailPage'));
const Plans = lazy(() => import('../pages/Plans'));
const Security = lazy(() => import('../pages/Security'));
const Onboarding = lazy(() => import('../pages/Onboarding'));
const Verification = lazy(() => import('../pages/Verification'));
const AdminProviders = lazy(() => import('../pages/admin/AdminProviders'));
const AdminProviderDetail = lazy(() => import('../pages/admin/AdminProviderDetail'));
const AdminWorkers = lazy(() => import('../pages/admin/AdminWorkers'));
const AdminWorkerDetail = lazy(() => import('../pages/admin/AdminWorkerDetail'));
const AdminUsers = lazy(() => import('../pages/admin/AdminUsers'));
const AdminMemberPlans = lazy(() => import('../pages/admin/AdminMemberPlans'));
const AdminServices = lazy(() => import('../pages/admin/AdminServices'));
const AdminConditions = lazy(() => import('../pages/admin/AdminConditions'));
const AdminDiagnostics = lazy(() => import('../pages/admin/AdminDiagnostics'));
const AdminOperations = lazy(() => import('../pages/admin/AdminOperations'));
const AdminEnquiries = lazy(() => import('../pages/admin/AdminEnquiries'));
const AdminReports = lazy(() => import('../pages/admin/AdminReports'));
const AdminContent = lazy(() => import('../pages/admin/AdminContent'));
const TrackRequest = lazy(() => import('../pages/public/TrackRequest'));
const PersonRequests = lazy(() => import('../pages/public/PersonRequests'));
const AdminClaims = lazy(() => import('../pages/admin/AdminClaims'));
const AdminRegisterListings = lazy(() => import('../pages/admin/AdminRegisterListings'));
const AdminWorkerReviews = lazy(() => import('../pages/admin/AdminWorkerReviews'));
const ProviderPublicPage = lazy(() => import('../pages/public/ProviderPublicPage'));
const WorkerFinder = lazy(() => import('../pages/public/WorkerFinder'));
const WorkerPublicProfile = lazy(() => import('../pages/public/WorkerPublicProfile'));
const MyWorkerProfilePage = lazy(() => import('../pages/workers/MyWorkerProfile'));
const MyListingPage = lazy(() => import('../pages/providers/MyListing'));
const ProviderListingPage = lazy(() => import('../pages/public/ProviderListingPage'));
const ConditionsHubPage = lazy(() => import('../pages/public/ProviderListingPage').then((m) => ({ default: m.ConditionsHubPage })));
const FundingTopicPage = lazy(() => import('../pages/public/FundingTopicPage'));
const FundingHubPage = lazy(() => import('../pages/public/FundingTopicPage').then((m) => ({ default: m.FundingHubPage })));
const LanguageTopicPage = lazy(() => import('../pages/public/LanguageTopicPage'));
const LanguageHubPage = lazy(() => import('../pages/public/LanguageTopicPage').then((m) => ({ default: m.LanguageHubPage })));
const SupportCoordinators = lazy(() => import('../pages/public/SupportCoordinators'));
const ProviderDirectory = lazy(() => import('../pages/providers/ProviderDirectory'));
const ProviderProfilePage = lazy(() => import('../pages/providers/ProviderProfilePage'));
const SavedProviders = lazy(() => import('../pages/providers/SavedProviders'));
const AdminUserDetail = lazy(() => import('../pages/admin/AdminUserDetail'));
const ServiceLocationPage = lazy(() => import('../pages/public/ServiceLocationPage'));
const WordPressCPTPage = lazy(() => import('../pages/wordpress/WordPressCPTPage'));
const WordPressCatchAllPage = lazy(() => import('../pages/wordpress/WordPressCatchAllPage'));
const RegisterHubRoute = lazy(() => import('../pages/public/register/RegisterRoutes').then((m) => ({ default: m.RegisterHubRoute })));
const RegisterSingleRoute = lazy(() => import('../pages/public/register/RegisterRoutes').then((m) => ({ default: m.RegisterSingleRoute })));
const RegisterSuburbRoute = lazy(() => import('../pages/public/register/RegisterRoutes').then((m) => ({ default: m.RegisterSuburbRoute })));

/** Old /directory/for/:condition path -> new permalink-style /condition/:slug/. */
function RedirectToCondition() {
  const { condition = '' } = useParams<{ condition: string }>();
  return <Navigate to={`/condition/${condition}`} replace />;
}

/** /directory -> /find-a-provider, preserving ?service=/?suburb= — a plain <Navigate to="/find-a-provider" /> drops the query string, which would silently break every old ?service= deep link (Services.tsx, ProviderPublicPage.tsx chips, ...). */
function RedirectToFindAProvider() {
  const location = useLocation();
  return <Navigate to={`/find-a-provider${location.search}`} replace />;
}

function LegacyServiceLocationRoute() {
  const { serviceSlug = '' } = useParams<{ serviceSlug: string }>();
  if (serviceSlug === 'response-time-data') {
    return <Navigate to="/support-coordinators#provider-checks" replace />;
  }
  return <ServiceLocationPage />;
}

/** Sends a signed-out visitor to the login page, and brings them back to this page after they sign in. */
function LoginRedirect() {
  const location = useLocation();
  const back = `${location.pathname}${location.search}`;
  return <Navigate to={`/login?returnTo=${encodeURIComponent(back)}`} replace />;
}

function RequireAuth({ children }: { children: ReactElement }) {
  const { user, loading } = useAuth();
  // Prevents a flash of protected content before we know whether a
  // stored token is actually valid — item 36 in the spec.
  if (loading) return <div style={{ padding: 60, textAlign: 'center' }}>Loading…</div>;
  if (!user) return <LoginRedirect />;
  return children;
}

// Real role guards on the routes that actually exist — leads/plans/
// onboarding were always provider-oriented in this build, and
// verification was always admin-only. /workers was previously
// unrestricted (a real gap — see below); it's now closed to workers,
// since browsing the worker directory was never a worker's own
// purpose in this product. Only /dashboard stays open to any
// authenticated role for now.
/** The screen for someone signed in whose account type cannot use a section: a real page (main landmark, one h1) and an in-app link back. */
function NotAvailable({ children }: { children: ReactNode }) {
  return (
    <main id="main-content" style={{ padding: '80px 20px', textAlign: 'center', maxWidth: 560, margin: '0 auto' }}>
      <h1 style={{ fontSize: 26, marginBottom: 12 }}>Not available for your account type</h1>
      <p>{children} <Link to="/dashboard">Back to dashboard</Link></p>
    </main>
  );
}

function RequireRole({ roles, children }: { roles: Role[]; children: ReactElement }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 60, textAlign: 'center' }}>Loading…</div>;
  if (!user) return <LoginRedirect />;
  if (!roles.includes(user.role)) {
    return <NotAvailable>This section isn't part of your role.</NotAvailable>;
  }
  return children;
}

// Mirrors the backend's requireAdminOrProProvider exactly — admin
// always gets in, a provider only on the 'pro' plan, everyone else
// (including coordinator/participant, who used to have access
// before this rule changed) is turned away. This is a UX
// convenience only; the real enforcement is the matching backend
// middleware on the /api/workers routes.
function RequireAdminOrProProvider({ children }: { children: ReactElement }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 60, textAlign: 'center' }}>Loading…</div>;
  if (!user) return <LoginRedirect />;
  const allowed = user.role === 'admin' || (user.role === 'provider' && user.plan === 'pro');
  if (!allowed) {
    return <NotAvailable>{user.role === 'provider' ? 'The worker directory is available on the Connect Plus plan.' : "This section isn't part of your role."}</NotAvailable>;
  }
  return children;
}

/**
 * Sign-in and account pages do not set their own search tags (they are not for search engines), but every page still needs a title that
 * says where you are: it is what a screen reader announces on arrival and what the browser tab and history show. Longest prefix first.
 */
const PRIVATE_PAGE_TITLES: [string, string][] = [
  ['/provider/listing', 'Your provider listing'], ['/worker/profile', 'Your worker profile'], ['/confirm-capacity', 'Confirm your capacity'],
  ['/forgot-password', 'Reset your password'], ['/reset-password', 'Choose a new password'], ['/saved-providers', 'Saved providers'],
  ['/find-providers', 'Find providers'], ['/verification', 'Verification queue'], ['/onboarding', 'Set up your provider profile'],
  ['/dashboard', 'Dashboard'], ['/security', 'Account security'], ['/workers', 'Worker directory'], ['/signup', 'Create your account'],
  ['/login', 'Log in'], ['/leads', 'Requests'], ['/plans', 'Plans and billing'],
  ['/admin/worker-reviews', 'Admin: worker reviews'], ['/admin/diagnostics', 'Admin: diagnostics'], ['/admin/operations', 'Admin: operations'],
  ['/admin/conditions', 'Admin: conditions'], ['/admin/enquiries', 'Admin: enquiries'], ['/admin/providers', 'Admin: providers'],
  ['/admin/register', 'Admin: register'], ['/admin/services', 'Admin: services'], ['/admin/content', 'Admin: content'],
  ['/admin/workers', 'Admin: workers'], ['/admin/reports', 'Admin: reports'], ['/admin/claims', 'Admin: claims'],
  ['/admin/users', 'Admin: users'], ['/admin/plans', 'Admin: plans'], ['/admin', 'Admin'],
];
function privatePageTitle(pathname: string): string | null {
  const hit = PRIVATE_PAGE_TITLES.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return hit ? `${hit[1]} | SolDirectory` : null;
}

export default function AppRoutes() {
  // Layout effects run before every child's useEffect, so this reset lands
  // before the new page writes its own tags.
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    resetSeoTags();
    const title = privatePageTitle(pathname);
    if (title) document.title = title; // a page that sets its own tags afterwards simply replaces this
  }, [pathname]);

  return (
    <Suspense fallback={<div style={{ minHeight: '70vh' }} aria-busy="true" />}>
    <Routes>
      {/* Public marketing pages */}
      <Route path="/" element={<Home />} />
      <Route path="/find-a-provider" element={<Directory />} />
      {/* Permalink moved from /directory (kept as a redirect: it was the
          nav's "Find a provider" link and may be bookmarked or indexed).
          /directory/:slug (profiles) and /directory/in/:suburb stay put —
          only the search/list page itself moved. */}
      <Route path="/directory" element={<RedirectToFindAProvider />} />
      <Route path="/services" element={<Services />} />
      <Route path="/locations" element={<Locations />} />
      <Route path="/providers" element={<ForProviders />} />
      <Route path="/independent-workers" element={<IndependentWorkers />} />
      <Route path="/independent-workers/find" element={<WorkerFinder />} />
      <Route path="/independent-workers/:slug" element={<WorkerPublicProfile />} />
      <Route path="/directory/in/:suburb" element={<ProviderListingPage mode="area" />} />
      {/* Permalink-style: its own top-level category prefix, not nested under /directory. Old path redirected below. */}
      <Route path="/condition" element={<ConditionsHubPage />} />
      <Route path="/condition/:condition" element={<ProviderListingPage mode="condition" />} />
      <Route path="/directory/for" element={<Navigate to="/condition" replace />} />
      <Route path="/directory/for/:condition" element={<RedirectToCondition />} />
      <Route path="/funding" element={<FundingHubPage />} />
      <Route path="/funding/:slug" element={<FundingTopicPage />} />
      <Route path="/language" element={<LanguageHubPage />} />
      <Route path="/language/:slug" element={<LanguageTopicPage />} />
      <Route path="/support-coordinators" element={<SupportCoordinators />} />
      <Route path="/track/:id" element={<TrackRequest />} />
      <Route path="/my-requests/:id" element={<PersonRequests />} />
      <Route path="/blog" element={<BlogPage />} />
      <Route path="/blog/:slug" element={<BlogPage />} />
      <Route path="/directory/:slug" element={<ProviderPublicPage />} />
      {/* Real, register-backed pages: one per (service, suburb) with genuine
          register demand (see computeServiceSuburbs / sitemap-services-N.xml).
          :state disambiguates same-named suburbs across states, same as
          /ndis-providers/:state/:suburb below. */}
      <Route path="/services/:serviceSlug/:state/:suburb" element={<ServiceLocationPage />} />
      {/* Older two-segment shape: still used by a few illustrative mega-menu
          links (coordinator/language tabs) that don't have real content of
          their own yet — kept working as-is, not part of the real page set
          above and not indexed. */}
        <Route path="/services/:serviceSlug/:suburb" element={<LegacyServiceLocationRoute />} />
      {/* Public-register pages (data from the NDIS Commission / My Aged Care registers). */}
      <Route path="/ndis-providers" element={<RegisterHubRoute path="ndis-providers" />} />
      <Route path="/ndis-providers/:first" element={<RegisterSingleRoute path="ndis-providers" />} />
      <Route path="/ndis-providers/:state/:suburb" element={<RegisterSuburbRoute path="ndis-providers" />} />
      <Route path="/aged-care-providers" element={<RegisterHubRoute path="aged-care-providers" />} />
      <Route path="/aged-care-providers/:first" element={<RegisterSingleRoute path="aged-care-providers" />} />
      <Route path="/aged-care-providers/:state/:suburb" element={<RegisterSuburbRoute path="aged-care-providers" />} />
      {/* New WordPress-backed dynamic content routes — single-segment,
          so they never collide with the two-segment route above or
          the exact marketing pages. */}
      {CPT_ROUTES.map((cfg) => (
        <Route key={cfg.pathPrefix} path={`/${cfg.pathPrefix}/:slug`} element={<WordPressCPTPage config={cfg} />} />
      ))}

      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/privacy" element={<LegalPage slug="privacy" />} />
      <Route path="/terms" element={<LegalPage slug="terms" />} />
      <Route path="/photo-credits" element={<PhotoCredits />} />
      <Route path="/glossary" element={<GlossaryPage />} />
      <Route path="/editorial-standards" element={<EditorialStandards />} />
      <Route path="/provider-agreement" element={<LegalPage slug="provider-agreement" />} />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/collection-notice" element={<LegalPage slug="collection-notice" />} />
      <Route path="/cookies" element={<LegalPage slug="cookies" />} />
      <Route path="/worker-terms" element={<LegalPage slug="worker-terms" />} />
      <Route path="/complaints" element={<LegalPage slug="complaints" />} />
      <Route path="/statement-of-rights" element={<LegalPage slug="statement-of-rights" />} />
      <Route path="/listing-and-ranking-policy" element={<LegalPage slug="listing-and-ranking-policy" />} />
      <Route path="/editorial-policy" element={<LegalPage slug="editorial-policy" />} />
      <Route path="/accessibility" element={<LegalPage slug="accessibility" />} />
      <Route path="/data-sources" element={<LegalPage slug="data-sources" />} />
      {/* The old enquiry disclaimer is now part of the terms of use (what SolDirectory is, and isn't). */}
      <Route path="/lead-disclaimer" element={<Navigate to="/terms" replace />} />
      <Route path="/guides" element={<GuidesHubPage />} />
      <Route path="/guides/ndis-price-guide" element={<GuidePage slug="ndis-price-guide" />} />
      <Route path="/guides/choosing-a-provider" element={<GuidePage slug="choosing-a-provider" />} />
      <Route path="/guides/plan-management-basics" element={<GuidePage slug="plan-management-basics" />} />
      <Route path="/guides/aged-care-support" element={<GuidePage slug="aged-care-support" />} />
      {/* Public — the weekly capacity confirmation email link's token
          IS the credential, same principle as password-reset links. */}
      <Route path="/confirm-capacity" element={<ConfirmCapacity />} />

      {/* Authenticated app */}
      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/security" element={<Security />} />
        <Route
          path="/workers"
          element={
            <RequireAdminOrProProvider>
              <WorkerDirectory />
            </RequireAdminOrProProvider>
          }
        />
        <Route
          path="/workers/:id"
          element={
            <RequireAdminOrProProvider>
              <WorkerProfile />
            </RequireAdminOrProProvider>
          }
        />
        <Route path="/provider/listing" element={<RequireRole roles={['provider']}><MyListingPage /></RequireRole>} />
        <Route path="/worker/profile" element={<RequireRole roles={['worker']}><MyWorkerProfilePage /></RequireRole>} />
        <Route path="/leads" element={<RequireRole roles={['provider']}><Leads /></RequireRole>} />
        <Route path="/leads/:id" element={<RequireRole roles={['provider']}><LeadDetailPage /></RequireRole>} />
        <Route path="/plans" element={<RequireRole roles={['provider']}><Plans /></RequireRole>} />
        <Route path="/onboarding" element={<RequireRole roles={['provider']}><Onboarding /></RequireRole>} />
        <Route path="/verification" element={<RequireRole roles={['admin']}><Verification /></RequireRole>} />
        <Route path="/admin/reports" element={<RequireRole roles={['admin']}><AdminReports /></RequireRole>} />
        <Route path="/admin/providers" element={<RequireRole roles={['admin']}><AdminProviders /></RequireRole>} />
        <Route path="/admin/providers/:id" element={<RequireRole roles={['admin']}><AdminProviderDetail /></RequireRole>} />
        <Route path="/admin/workers" element={<RequireRole roles={['admin']}><AdminWorkers /></RequireRole>} />
        <Route path="/admin/workers/:id" element={<RequireRole roles={['admin']}><AdminWorkerDetail /></RequireRole>} />
        <Route path="/admin/users" element={<RequireRole roles={['admin']}><AdminUsers /></RequireRole>} />
        <Route path="/find-providers" element={<RequireRole roles={['coordinator', 'participant', 'admin']}><ProviderDirectory /></RequireRole>} />
        <Route path="/providers/:slug" element={<RequireRole roles={['coordinator', 'participant', 'admin']}><ProviderProfilePage /></RequireRole>} />
        <Route path="/saved-providers" element={<RequireRole roles={['coordinator', 'participant']}><SavedProviders /></RequireRole>} />
        <Route path="/admin/users/:id" element={<RequireRole roles={['admin']}><AdminUserDetail /></RequireRole>} />
        <Route path="/admin/plans" element={<RequireRole roles={['admin']}><AdminMemberPlans /></RequireRole>} />
        <Route path="/admin/services" element={<RequireRole roles={['admin']}><AdminServices /></RequireRole>} />
        <Route path="/admin/conditions" element={<RequireRole roles={['admin']}><AdminConditions /></RequireRole>} />
        <Route path="/admin/enquiries" element={<RequireRole roles={['admin']}><AdminEnquiries /></RequireRole>} />
        <Route path="/admin/operations" element={<RequireRole roles={['admin']}><AdminOperations /></RequireRole>} />
        <Route path="/admin/content" element={<RequireRole roles={['admin']}><AdminContent /></RequireRole>} />
        <Route path="/admin/diagnostics" element={<RequireRole roles={['admin']}><AdminDiagnostics /></RequireRole>} />
        <Route path="/admin/claims" element={<RequireRole roles={['admin']}><AdminClaims /></RequireRole>} />
        <Route path="/admin/register" element={<RequireRole roles={['admin']}><AdminRegisterListings /></RequireRole>} />
        <Route path="/admin/worker-reviews" element={<RequireRole roles={['admin']}><AdminWorkerReviews /></RequireRole>} />
      </Route>

      <Route path="/index.html" element={<Navigate to="/" replace />} />
      <Route path="*" element={<WordPressCatchAllPage />} />
    </Routes>
    </Suspense>
  );
}
