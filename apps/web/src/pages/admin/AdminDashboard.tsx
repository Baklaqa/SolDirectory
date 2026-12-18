import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  getDashboardOverview, getRecentProviders, getRecentWorkers, getRecentActivity, getUserGrowth,
  getProviderByState, getWorkerBreakdowns, getProviderActivityTable, searchAdmin,
  type DashboardOverview, type RecentProvider, type RecentWorker, type ActivityItem, type GrowthPoint, type SearchResults,
} from '../../api/adminDashboardResources';
import { ApiError } from '../../api/client';
import Counter from '../../components/Counter';
import RoleDonutChart from '../../components/charts/RoleDonutChart';
import UserGrowthChart from '../../components/charts/UserGrowthChart';
import DailyBarChart from '../../components/charts/DailyBarChart';
import { useOperations } from '../../hooks/useOperations';
import AdminAnalytics, { ExportMenu } from './AdminAnalytics';
import { timeAgo, pct } from './adminFormat';
import './AdminDashboard.css';
import './AdminOperations.css';

const PERIODS = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: '1y', label: 'This year' },
  { value: 'all', label: 'All time' },
];

const FUNNEL_LABELS: Record<string, string> = {
  org: 'Organisation details', insurance: 'Insurance & registration', areas: 'Service areas & capacity',
  team: 'Team & clearances', policy: 'Incident & complaints', billing: 'Subscription & leads',
};

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function StatCard({ label, value, tone = 'default', added }: { label: string; value: number; tone?: 'default' | 'warn'; added?: { n: number; period: string } }) {
  return (
    <div className={`adm-stat-card ${tone === 'warn' ? 'adm-stat-card-warn' : ''}`}>
      <p className="adm-stat-value"><Counter value={value} /></p>
      <p className="adm-stat-label">{label}</p>
      {added && <p className={`adm-stat-added ${added.n > 0 ? 'adm-stat-added-up' : ''}`}>{added.n > 0 ? `+${added.n}` : 'No change'} {added.period}</p>}
    </div>
  );
}

function SearchGroup({ title, items }: { title: string; items: { id: string; label: string; sublabel: string; linkTo: string }[] }) {
  const navigate = useNavigate();
  return (
    <div className="adm-search-group">
      <p className="adm-search-group-title">{title.toUpperCase()}</p>
      {items.map((r) => (
        <button key={r.id} className="adm-search-result" onMouseDown={() => navigate(`/admin/${r.linkTo}/${r.id}`)}>
          <span>{r.label}</span>
          <span className="adm-search-result-sub">{r.sublabel}</span>
        </button>
      ))}
    </div>
  );
}

export default function AdminDashboard() {
  const [period, setPeriod] = useState('30d');
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [providers, setProviders] = useState<RecentProvider[]>([]);
  const [workers, setWorkers] = useState<RecentWorker[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [growth, setGrowth] = useState<GrowthPoint[]>([]);
  const [stateBreakdown, setStateBreakdown] = useState<Record<string, number>>({});
  const [workerBreakdowns, setWorkerBreakdowns] = useState<{ byService: { label: string; count: number }[]; bySuburb: { label: string; count: number }[] }>({ byService: [], bySuburb: [] });
  const [providerActivity, setProviderActivity] = useState<{ id: string; name: string; views: number; shortlists: number; callbackRequests: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const { data: ops } = useOperations(30_000);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  function loadAll(silent = false) {
    if (!silent) { setLoading(true); setError(''); }
    Promise.allSettled([
      getDashboardOverview(period),
      getRecentProviders(),
      getRecentWorkers(),
      getRecentActivity(),
      getUserGrowth(period === 'today' || period === 'all' ? '30d' : period),
      getProviderByState(),
      getWorkerBreakdowns(),
      getProviderActivityTable(),
    ])
      .then(([ov, rp, rw, ra, ug, sb, wb, pa]) => {
        if (ov.status === 'rejected') throw ov.reason;
        setOverview(ov.value);
        if (rp.status === 'fulfilled') setProviders(rp.value.items);
        if (rw.status === 'fulfilled') setWorkers(rw.value.items);
        if (ra.status === 'fulfilled') setActivity(ra.value.items);
        if (ug.status === 'fulfilled') setGrowth(ug.value.series);
        if (sb.status === 'fulfilled') setStateBreakdown(sb.value.counts);
        if (wb.status === 'fulfilled') setWorkerBreakdowns(wb.value);
        if (pa.status === 'fulfilled') setProviderActivity(pa.value.items);

        const failed = [rp, rw, ra, ug, sb, wb, pa].filter((result) => result.status === 'rejected');
        if (failed.length > 0) {
          console.error(`[AdminDashboard] ${failed.length} dashboard request(s) failed`, failed);
        }
      })
      .catch((err) => {
        if (silent) return; // a failed background refresh keeps showing the last good numbers
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setError('Your admin session is no longer valid. Log out, sign in again, and reload this dashboard.');
          return;
        }
        setError(err instanceof ApiError ? err.message : 'Unable to load dashboard statistics.');
      })
      .finally(() => { setLoading(false); setUpdatedAt(new Date().toISOString()); });
  }

  // Loads once, then quietly refreshes every 30 seconds (not while the browser tab is hidden) so the numbers stay live.
  useEffect(() => {
    loadAll();
    const id = setInterval(() => { if (!document.hidden) loadAll(true); }, 30_000);
    return () => clearInterval(id);
  }, [period]);

  useEffect(() => {
    if (searchQuery.trim().length < 2) { setSearchResults(null); return; }
    const t = setTimeout(() => { searchAdmin(searchQuery).then(setSearchResults).catch(() => {}); }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  if (loading && !overview) {
    return (
      <div className="adm-page">
        <div className="adm-skel-header" />
        <div className="adm-stat-grid">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="adm-skel-card" />)}</div>
        <div className="adm-skel-block" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="adm-error-state">
        <p className="adm-error-title">Unable to load provider statistics.</p>
        <p>{error}</p>
        <button className="adm-btn-primary" onClick={() => loadAll()}>Try again</button>
      </div>
    );
  }

  if (!overview) return null;
  const periodLabel = PERIODS.find((p) => p.value === period)?.label.toLowerCase() ?? '';
  const added = (n?: number) => (n === undefined ? undefined : { n, period: period === 'today' ? 'today' : `in ${periodLabel}` });
  const maxFunnel = Math.max(1, ...overview.onboardingFunnel.map((f) => f.completedCount));

  return (
    <div className="adm-page">
      <div className="adm-header-row">
        <div>
          <h1 className="adm-heading">{greeting()}, Admin</h1>
          <p className="adm-subheading">Here's what's happening across SolDirectory.</p>
          <p className="adm-live"><span className="adm-live-dot" /> Live · refreshes every 30 seconds{updatedAt ? ` · updated ${timeAgo(updatedAt)}` : ''}</p>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', position: 'relative' }}>
          <div className="adm-search-wrap">
            <input
              className="adm-search-input" aria-label="Search users, providers and workers"
              placeholder="Search users, providers, workers…"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
            />
            {searchOpen && searchResults && (
              <div className="adm-search-dropdown">
                {searchResults.users.length === 0 && searchResults.providers.length === 0 && searchResults.workers.length === 0 ? (
                  <p className="adm-search-empty">No matches.</p>
                ) : (
                  <>
                    {searchResults.users.length > 0 && <SearchGroup title="Users" items={searchResults.users} />}
                    {searchResults.providers.length > 0 && <SearchGroup title="Providers" items={searchResults.providers} />}
                    {searchResults.workers.length > 0 && <SearchGroup title="Workers" items={searchResults.workers} />}
                  </>
                )}
              </div>
            )}
          </div>
          <select className="adm-period-select" aria-label="Time period" value={period} onChange={(e) => setPeriod(e.target.value)}>
            {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
          <ExportMenu period={period} periodLabel={PERIODS.find((p) => p.value === period)?.label ?? ''} />
        </div>
      </div>

      {ops && (
        <Link to="/admin/operations" className={`adm-attn-strip ${ops.alerts.some((a) => a.severity === 'critical') ? 'adm-attn-strip-critical' : ops.alerts.length > 0 ? 'adm-attn-strip-warn' : 'adm-attn-strip-ok'}`}>
          <span>
            {ops.alerts.length === 0
              ? 'All systems running normally.'
              : `${ops.alerts.length} item${ops.alerts.length === 1 ? '' : 's'} need attention${ops.alerts.some((a) => a.severity === 'critical') ? ' — including a critical one' : ''}.`}
          </span>
          <span className="adm-attn-strip-link">Open Operations →</span>
        </Link>
      )}

      {/* Top stats */}
      <div className="adm-stat-grid">
        <StatCard label="Total users" value={overview.totalUsers} added={added(overview.newInPeriod?.users)} />
        <StatCard label="Providers" value={overview.roleDistribution.provider} added={added(overview.newInPeriod?.providers)} />
        <StatCard label="NDIS workers" value={overview.roleDistribution.worker} added={added(overview.newInPeriod?.workers)} />
        <StatCard label="Support coordinators" value={overview.roleDistribution.coordinator} />
        <StatCard label="Participants / families" value={overview.roleDistribution.participant} />
        <StatCard label="Pending verifications" value={overview.pendingVerifications} tone="warn" />
        <StatCard label="Active providers" value={overview.providers.active} />
        <StatCard label="Open leads" value={overview.leads.open} />
        {ops && <StatCard label="Enquiries, last 14 days" value={ops.enquiries.daily.reduce((n, d) => n + d.count, 0)} />}
        {ops && <StatCard label="Emails sent, last 24h" value={ops.email.last24h.sent} />}
        {ops && <StatCard label="Emails failed, last 24h" value={ops.email.last24h.failed} tone={ops.email.last24h.failed > 0 ? 'warn' : 'default'} />}
      </div>
      <p className="adm-stat-footnote">Totals are current and update every 30 seconds. The green "+N" shows how many were added in the selected period; activity panels further down follow that period.</p>

      {/* Live graphs */}
      <div className="adm-two-col">
        <section className="adm-panel">
          <h2 className="adm-panel-title">Enquiries per day</h2>
          {ops
            ? <DailyBarChart dates={ops.enquiries.daily.map((d) => d.date)} series={[{ label: 'Enquiries', values: ops.enquiries.daily.map((d) => d.count), color: '#1769E0' }]} noun="enquiries" />
            : <div className="adm-skel-block" style={{ height: 190 }} />}
          <p className="adm-growth-caption">Last 14 days, by date received</p>
        </section>
        <section className="adm-panel">
          <h2 className="adm-panel-title">User growth</h2>
          <UserGrowthChart series={growth} />
          <p className="adm-growth-caption">Daily registrations, {growth.length} days shown</p>
        </section>
      </div>

      <div className="adm-two-col">
        <section className="adm-panel">
          <h2 className="adm-panel-title">Email delivery</h2>
          {ops
            ? <DailyBarChart dates={ops.email.daily.map((d) => d.date)} series={[{ label: 'Sent', values: ops.email.daily.map((d) => d.sent), color: '#1F9D63' }, { label: 'Failed', values: ops.email.daily.map((d) => d.failed), color: '#D64545' }]} noun="emails" />
            : <div className="adm-skel-block" style={{ height: 190 }} />}
          <p className="adm-growth-caption">Last 14 days · {ops?.email.last7d.sent ?? 0} sent and {ops?.email.last7d.failed ?? 0} failed in the last 7 days</p>
        </section>
        <section className="adm-panel">
          <h2 className="adm-panel-title">User role distribution</h2>
          <RoleDonutChart data={overview.roleDistribution} />
        </section>
      </div>

      {ops && (
        <div className="adm-two-col">
          <section className="adm-panel">
            <h2 className="adm-panel-title">Where enquiries end up <span className="ao-dim">(last 30 days)</span></h2>
            <div className="adm-bar-list">
              {[
                { label: 'Submitted', n: ops.enquiries.pipeline.submitted },
                { label: 'Matched to providers', n: ops.enquiries.pipeline.matched },
                { label: 'Opened by a provider', n: ops.enquiries.pipeline.viewed },
                { label: 'Answered by a provider', n: ops.enquiries.pipeline.responded },
              ].map((r) => (
                <div key={r.label}>
                  <div className="adm-bar-row"><span>{r.label}</span><span className="adm-bar-count">{r.n} <span className="ao-dim">({pct(r.n, ops.enquiries.pipeline.submitted)}%)</span></span></div>
                  <div className="adm-bar-track"><div className="adm-bar-fill" style={{ width: `${pct(r.n, ops.enquiries.pipeline.submitted)}%` }} /></div>
                </div>
              ))}
            </div>
          </section>
          <section className="adm-panel">
            <h2 className="adm-panel-title">Latest enquiries <span className="adm-live-badge"><span className="adm-live-dot" /> live</span></h2>
            {ops.enquiries.recent.length === 0 ? <p className="adm-empty-note">No enquiries yet.</p> : (
              <div className="adm-feed">
                {ops.enquiries.recent.slice(0, 6).map((e) => (
                  <div key={e.id} className="adm-feed-row">
                    <div className="adm-feed-main">
                      <span className="adm-feed-title">{e.need}</span>
                      <span className="adm-feed-sub">{e.location} · <span className="ao-mono">{e.ref}</span></span>
                    </div>
                    <div className="adm-feed-side">
                      <span className={`ao-pill ${e.responded ? 'ao-pill-ok' : e.viewed ? 'ao-pill-running' : e.matched === 0 ? 'ao-pill-never_run' : 'ao-pill-overdue'}`}>
                        {e.responded ? 'Answered' : e.viewed ? 'Opened' : e.matched === 0 ? 'Not matched' : 'Waiting'}
                      </span>
                      <span className="ao-dim">{timeAgo(e.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <AdminAnalytics period={period} periodLabel={PERIODS.find((p) => p.value === period)?.label ?? ''} />

      <div className="adm-two-col">
        {/* Provider overview */}
        <section className="adm-panel">
          <h2 className="adm-panel-title">Provider overview</h2>
          <div className="adm-mini-stat-grid">
            <div><span className="adm-mini-value">{overview.providers.total}</span><span className="adm-mini-label">Total</span></div>
            <div><span className="adm-mini-value">{overview.providers.active}</span><span className="adm-mini-label">Active</span></div>
            <div><span className="adm-mini-value">{overview.providers.suspended}</span><span className="adm-mini-label">Suspended</span></div>
            <div><span className="adm-mini-value">{overview.providers.acceptingClients}</span><span className="adm-mini-label">Accepting referrals</span></div>
            <div><span className="adm-mini-value">{overview.providers.atCapacity}</span><span className="adm-mini-label">At capacity</span></div>
            <div><span className="adm-mini-value">{overview.providers.incompleteOnboarding}</span><span className="adm-mini-label">Incomplete onboarding</span></div>
          </div>
        </section>

        {/* Worker overview */}
        <section className="adm-panel">
          <h2 className="adm-panel-title">Worker overview</h2>
          <div className="adm-mini-stat-grid">
            <div><span className="adm-mini-value">{overview.workers.total}</span><span className="adm-mini-label">Total</span></div>
            <div><span className="adm-mini-value">{overview.workers.approved}</span><span className="adm-mini-label">Verified</span></div>
            <div><span className="adm-mini-value">{overview.workers.awaitingReview}</span><span className="adm-mini-label">Pending verification</span></div>
            <div><span className="adm-mini-value">{overview.workers.rejected}</span><span className="adm-mini-label">Rejected</span></div>
            <div><span className="adm-mini-value">{overview.workers.published}</span><span className="adm-mini-label">Published</span></div>
          </div>
        </section>
      </div>

      {/* Verification queue */}
      <section className="adm-panel adm-verification-panel">
        <div>
          <h2 className="adm-panel-title">Verification requires attention</h2>
          <p className="adm-panel-sub">{overview.pendingVerifications} worker{overview.pendingVerifications === 1 ? '' : 's'} awaiting review.</p>
        </div>
        <Link to="/verification" className="adm-btn-primary">Open verification queue →</Link>
      </section>

      {/* Leads & shortlists */}
      <div className="adm-two-col">
        <section className="adm-panel">
          <h2 className="adm-panel-title">Leads / matching activity</h2>
          <div className="adm-mini-stat-grid">
            <div><span className="adm-mini-value">{overview.leads.total}</span><span className="adm-mini-label">Total leads</span></div>
            <div><span className="adm-mini-value">{overview.leads.matched}</span><span className="adm-mini-label">Matched (open)</span></div>
            <div><span className="adm-mini-value">{overview.leads.unlocked}</span><span className="adm-mini-label">Unlocked</span></div>
            <div><span className="adm-mini-value">{overview.leads.closed}</span><span className="adm-mini-label">Closed</span></div>
            <div><span className="adm-mini-value">{overview.leads.viewed}</span><span className="adm-mini-label">Viewed by a provider</span></div>
            <div><span className="adm-mini-value">{overview.leads.notViewed}</span><span className="adm-mini-label">Not yet viewed</span></div>
          </div>
        </section>
        <section className="adm-panel">
          <h2 className="adm-panel-title">Shortlist activity</h2>
          <div className="adm-mini-stat-grid">
            <div><span className="adm-mini-value">{overview.shortlists.total}</span><span className="adm-mini-label">Total shortlists</span></div>
          </div>
        </section>
      </div>

      {/* Onboarding funnel */}
      <section className="adm-panel">
        <h2 className="adm-panel-title">Onboarding funnel</h2>
        <div className="adm-bar-list">
          {overview.onboardingFunnel.map((f) => (
            <div key={f.step}>
              <div className="adm-bar-row"><span>{FUNNEL_LABELS[f.step] ?? f.step}</span><span className="adm-bar-count">{f.completedCount}</span></div>
              <div className="adm-bar-track"><div className="adm-bar-fill" style={{ width: `${(f.completedCount / maxFunnel) * 100}%` }} /></div>
            </div>
          ))}
        </div>
      </section>

      {/* Providers by state */}
      <div className="adm-two-col">
        <section className="adm-panel">
          <h2 className="adm-panel-title">Providers by state</h2>
          <div className="adm-bar-list">
            {Object.entries(stateBreakdown).filter(([, c]) => c > 0).sort(([, a], [, b]) => b - a).map(([state, count]) => (
              <div key={state}>
                <div className="adm-bar-row"><span>{state}</span><span className="adm-bar-count">{count}</span></div>
                <div className="adm-bar-track"><div className="adm-bar-fill" style={{ width: `${(count / Math.max(1, ...Object.values(stateBreakdown))) * 100}%` }} /></div>
              </div>
            ))}
            {Object.values(stateBreakdown).every((c) => c === 0) && <p className="adm-empty-note">No provider location data yet.</p>}
          </div>
        </section>

        <section className="adm-panel">
          <h2 className="adm-panel-title">Workers by support type</h2>
          <div className="adm-bar-list">
            {workerBreakdowns.byService.slice(0, 8).map((r) => (
              <div key={r.label}>
                <div className="adm-bar-row"><span>{r.label}</span><span className="adm-bar-count">{r.count}</span></div>
                <div className="adm-bar-track"><div className="adm-bar-fill" style={{ width: `${(r.count / Math.max(1, workerBreakdowns.byService[0]?.count ?? 1)) * 100}%` }} /></div>
              </div>
            ))}
            {workerBreakdowns.byService.length === 0 && <p className="adm-empty-note">No worker service data yet.</p>}
          </div>
        </section>
      </div>

      {/* Provider profile activity — real view/shortlist counts */}
      <section className="adm-panel">
        <h2 className="adm-panel-title">Most active provider profiles</h2>
        {providerActivity.length === 0 ? (
          <p className="adm-empty-note">No provider profile activity recorded yet.</p>
        ) : (
          <div className="adm-table">
            <div className="adm-table-row adm-table-head" style={{ gridTemplateColumns: '2fr 1fr 1fr 1fr' }}>
              <span>Provider</span><span>Profile views</span><span>Shortlists</span><span>Callbacks</span>
            </div>
            {providerActivity.map((p) => (
              <div key={p.id} className="adm-table-row" style={{ gridTemplateColumns: '2fr 1fr 1fr 1fr' }}>
                <span>{p.name}</span><span>{p.views}</span><span>{p.shortlists}</span><span>{p.callbackRequests}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Needs attention */}
      <section className="adm-panel">
        <h2 className="adm-panel-title">Needs attention</h2>
        <div className="adm-attention-list">
          {overview.pendingVerifications > 0 && (
            <div className="adm-attention-row">
              <span>{overview.pendingVerifications} worker{overview.pendingVerifications === 1 ? '' : 's'} awaiting verification</span>
              <Link to="/verification" className="adm-attention-action">Review</Link>
            </div>
          )}
          {overview.providers.incompleteOnboarding > 0 && (
            <div className="adm-attention-row">
              <span>{overview.providers.incompleteOnboarding} provider{overview.providers.incompleteOnboarding === 1 ? '' : 's'} with incomplete onboarding</span>
              <Link to="/admin/providers" className="adm-attention-action">Review</Link>
            </div>
          )}
          {overview.providers.suspended > 0 && (
            <div className="adm-attention-row">
              <span>{overview.providers.suspended} suspended provider account{overview.providers.suspended === 1 ? '' : 's'}</span>
              <Link to="/admin/providers?status=suspended" className="adm-attention-action">Review</Link>
            </div>
          )}
          {overview.pendingVerifications === 0 && overview.providers.incompleteOnboarding === 0 && overview.providers.suspended === 0 && (
            <p className="adm-empty-note">Nothing needs attention right now.</p>
          )}
        </div>
      </section>

      {/* Quick actions */}
      <section className="adm-panel">
        <h2 className="adm-panel-title">Quick actions</h2>
        <div className="adm-quick-actions">
          <Link to="/verification" className="adm-quick-action">Review verification</Link>
          <Link to="/admin/providers" className="adm-quick-action">Manage providers</Link>
          <Link to="/admin/workers" className="adm-quick-action">Manage workers</Link>
          <Link to="/admin/users" className="adm-quick-action">Coordinators & participants</Link>
          <Link to="/admin/register" className="adm-quick-action">Directory inventory</Link>
          <Link to="/admin/claims" className="adm-quick-action">Listing claims</Link>
          <Link to="/admin/diagnostics" className="adm-quick-action">Email &amp; system diagnostics</Link>
        </div>
      </section>

      {/* Recently registered providers */}
      <section className="adm-panel">
        <h2 className="adm-panel-title">Recently registered providers</h2>
        {providers.length === 0 ? <p className="adm-empty-note">No providers registered yet.</p> : (
          <div className="adm-table">
            <div className="adm-table-row adm-table-head"><span>Provider</span><span>Location</span><span>Services</span><span>Status</span><span>Registered</span><span></span></div>
            {providers.map((p) => (
              <div key={p.id} className="adm-table-row">
                <span>{p.name}</span>
                <span>{p.suburbs.slice(0, 2).join(', ') || '—'}</span>
                <span>{p.services.slice(0, 2).join(', ') || '—'}</span>
                <span><span className={`adm-status-pill adm-status-pill-${p.accountStatus}`}>{p.accountStatus}</span></span>
                <span>{new Date(p.createdAt).toLocaleDateString()}</span>
                <span><Link to={`/admin/providers/${p.id}`} className="adm-table-link">View</Link></span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recently registered workers */}
      <section className="adm-panel">
        <h2 className="adm-panel-title">Recently registered workers</h2>
        {workers.length === 0 ? <p className="adm-empty-note">No workers registered yet.</p> : (
          <div className="adm-table">
            <div className="adm-table-row adm-table-head"><span>Name</span><span>Role</span><span>Location</span><span>Verification</span><span>Registered</span><span></span></div>
            {workers.map((w) => (
              <div key={w.id} className="adm-table-row">
                <span>{w.name}</span>
                <span>{w.role || '—'}</span>
                <span>{w.suburb || '—'}</span>
                <span style={{ textTransform: 'capitalize' }}>{w.verificationStatus.replace('_', ' ')}</span>
                <span>{new Date(w.createdAt).toLocaleDateString()}</span>
                <span><Link to={`/admin/workers/${w.id}`} className="adm-table-link">View</Link></span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent activity */}
      <section className="adm-panel">
        <h2 className="adm-panel-title">Recent activity</h2>
        {activity.length === 0 ? <p className="adm-empty-note">No activity recorded yet.</p> : (
          <div className="adm-activity-list">
            {activity.map((a) => (
              <div key={a.id} className="adm-activity-row">
                <span>{a.summary}</span>
                <span className="adm-activity-time">{new Date(a.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
