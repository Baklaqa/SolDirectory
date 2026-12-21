import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PublicHeader, PublicFooter } from '../PublicLayout';
import Pagination from '../../../components/ui/Pagination';
import Combobox, { type ComboItem } from '../../../components/ui/Combobox';
import ProviderMap from '../../../components/ProviderMap';
import { getApprovedPageCopy, getAreaLocal, getRegisterHub, searchRegister, type ApprovedPageCopy, type RegisterHub, type RegisterListItem, type RegisterSearchResult } from '../../../api/registerApi';
import { MIN_INDEXABLE, MIN_INDEXABLE_SERVICE_LOCATION, absoluteUrl, registerPath, stateBySlug, type RegisterKind } from '../../../lib/registerMeta';
import { applySeoTags, setJsonLd } from '../../../lib/seo';
import { isIndexableSuburb, metaDescription, registerAreaDetail, registerAreaFaqs, type AreaLocalData, usableApprovedTitle, suburbsByLetter } from '@soldirectory/topic-content';
import RegisterCard from './RegisterCard';
import { slugify } from '../../../data/slugHelpers';
import { SERVICES } from '../../../data/providers';
import LocationWorkers from './LocationWorkers';
import { Breadcrumbs, GetMatchedCta, VerifyNote, formatCount, titleCase, trimTo } from './RegisterParts';
import '../Home.css';
import '../Directory.css';
import './register.css';
import RelatedArticles from '../../../components/blog/RelatedArticles';
import ApprovedCopy from '../../../components/topic/ApprovedCopy';

const PAGE_SIZE = 12;
const NEARBY_SUBURBS = 18;

interface Props { kind: RegisterKind; stateSlug: string; suburbSlug?: string }

/**
 * A state page (/ndis-providers/nsw) or a suburb page
 * (/ndis-providers/nsw/parramatta): the listings for that area, paginated,
 * with real per-area counts of which supports are listed. Kept out of
 * search results while thin or filtered (see the noindex rule below).
 */
export default function RegisterListPage({ kind, stateSlug, suburbSlug }: Props) {
  const navigate = useNavigate();
  const state = stateBySlug(stateSlug);
  const [params, setParams] = useSearchParams();
  const category = params.get('category') ?? '';
  const q = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const [text, setText] = useState(q);
  const [data, setData] = useState<RegisterSearchResult | null>(null);
  const [facets, setFacets] = useState<{ category: string; count: number }[]>([]);
  const [hub, setHub] = useState<RegisterHub | null>(null);
  const [areaLocal, setAreaLocal] = useState<AreaLocalData | null>(null);
  // Scored copy from the content automation, if this page has any (page 1 of the unfiltered list only, as in the crawler HTML).
  const [approved, setApproved] = useState<ApprovedPageCopy | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [suggestions, setSuggestions] = useState<RegisterListItem[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const facetsFor = useRef('');

  const areaKey = `${kind.type}|${stateSlug}|${suburbSlug ?? ''}`;

  const setParam = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) { if (v) next.set(k, v); else next.delete(k); }
    setParams(next, { replace: true });
  };

  // Debounce the name box into the URL (and back to page 1).
  useEffect(() => {
    if (text.trim() === q) return;
    const t = setTimeout(() => setParam({ q: text.trim() || null, page: null }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  useEffect(() => { setText(q); }, [areaKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Faster, small autocomplete request alongside the paginated results query.
  // It uses the same state/suburb/category filters, so every suggestion really
  // belongs to the page the person is searching.
  useEffect(() => {
    if (!state || text.trim().length < 2) {
      setSuggestions([]);
      setSuggestionsLoading(false);
      return;
    }
    let alive = true;
    setSuggestions([]);
    setSuggestionsLoading(true);
    const timer = setTimeout(() => {
      searchRegister({
        type: kind.type,
        state: state.code,
        suburb: suburbSlug,
        category: category || undefined,
        q: text.trim(),
        limit: 8,
      })
        .then((result) => { if (alive) setSuggestions(result.items); })
        .catch(() => { if (alive) setSuggestions([]); })
        .finally(() => { if (alive) setSuggestionsLoading(false); });
    }, 150);
    return () => { alive = false; clearTimeout(timer); };
  }, [kind.type, state, suburbSlug, category, text]);

  // Who is listed in this area: reach, supports, nearest suburbs, rank. Page 1 of an unfiltered list only, as in the crawler HTML.
  useEffect(() => {
    setAreaLocal(null);
    if (!state || category || q) return undefined;
    let alive = true;
    getAreaLocal(kind.type, state.code, suburbSlug).then((r) => { if (alive) setAreaLocal(r); }).catch(() => {});
    return () => { alive = false; };
  }, [kind.type, state, suburbSlug, category, q]);

  useEffect(() => {
    setApproved(null);
    if (!state || category || q || page > 1) return undefined;
    let alive = true;
    getApprovedPageCopy(registerPath(kind, stateSlug, suburbSlug)).then((r) => { if (alive) setApproved(r); });
    return () => { alive = false; };
  }, [kind, state, stateSlug, suburbSlug, category, q, page]);

  // Suburb links for internal navigation (cached server-side).
  useEffect(() => {
    let alive = true;
    getRegisterHub(kind.type).then((h) => { if (alive) setHub(h); }).catch(() => {});
    return () => { alive = false; };
  }, [kind.type]);

  useEffect(() => {
    if (!state) return;
    let alive = true;
    setLoading(true);
    setFailed(false);
    const wantFacets = facetsFor.current !== areaKey;
    searchRegister({ type: kind.type, state: state.code, suburb: suburbSlug, category: category || undefined, q: q || undefined, page, limit: PAGE_SIZE, facets: wantFacets })
      .then((r) => {
        if (!alive) return;
        setData(r);
        if (r.categories) { setFacets(r.categories); facetsFor.current = areaKey; }
      })
      .catch(() => { if (alive) setFailed(true); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaKey, category, q, page]);

  const suburbName = useMemo(() => {
    if (!suburbSlug || !state) return '';
    for (const item of data?.items ?? []) {
      const hit = item.areas.find((a) => a.suburbSlug === suburbSlug && a.state === state.code);
      if (hit) return hit.suburb;
    }
    return hub?.suburbs.find((s) => s.slug === suburbSlug && s.state === state.code)?.suburb ?? titleCase(suburbSlug);
  }, [data, hub, suburbSlug, state]);

  const areaName = suburbSlug ? `${suburbName}, ${state?.code ?? ''}` : state?.name ?? '';
  const areaDetail = registerAreaDetail(kind, areaName, state?.name ?? '', suburbSlug ? suburbName : null, page === 1 ? areaLocal : null);
  const filtered = !!(category || q);
  const total = data?.total ?? 0;
  const pageFaqs = approved && approved.faqs.length ? approved.faqs : [...registerAreaFaqs(kind, areaName, total), ...areaDetail.faqs];
  const basePath = registerPath(kind, stateSlug, suburbSlug);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const topFacets = facets.slice(0, 3);
  const suggestionItems: ComboItem[] = suggestions.map((item) => ({
    key: item.slug,
    label: item.name,
    hint: item.supportCategories[0] ?? item.states.join(', '),
  }));

  // A page is worth indexing only if it's a real, unfiltered list. Suburb
  // pages also need a few genuine listings — below that it's a near-empty
  // page that exists only to carry a keyword.
  const noindex = !state || (data !== null && (total === 0 || filtered || (!!suburbSlug && (total < MIN_INDEXABLE || (!approved && !isIndexableSuburb(state.code, suburbName, total, undefined, !!areaLocal?.census))))));

  useEffect(() => {
    // A failed request keeps the tags the page was served with.
    if (!state || loading || failed) return;
    // Keep in step with the server-rendered title (registerShell.controller.ts).
    const approvedTitle = usableApprovedTitle(approved?.seoTitle, areaName);
    const title = approvedTitle ? `${approvedTitle} | SolDirectory` : `${kind.label} providers in ${areaName === 'Australian Capital Territory' ? 'the ACT' : areaName}${page > 1 ? ` (page ${page})` : ''} | SolDirectory`;
    applySeoTags({
      title,
      description: approved ? metaDescription(approved.metaDescription, 160) : metaDescription(
        `${formatCount(total)} ${kind.plain} ${total === 1 ? 'provider is' : 'providers are'} listed on the ${kind.register} for ${areaName}. See the supports listed and service areas, then get matched for free.`,
        158
      ),
      canonicalUrl: absoluteUrl(page > 1 && !filtered ? `${basePath}?page=${page}` : basePath),
      noindex,
    });
    const crumbs = [
      { name: 'Home', path: '/' },
      { name: `${kind.label} providers`, path: registerPath(kind) },
      { name: state.name, path: registerPath(kind, stateSlug) },
      ...(suburbSlug ? [{ name: suburbName, path: basePath }] : []),
    ];
    setJsonLd('register-breadcrumbs', {
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: absoluteUrl(c.path) })),
    });
    // The list itself, as the crawler HTML has it (registerShell.controller.ts): a collection page with its listings.
    setJsonLd('register-area', {
      '@type': 'CollectionPage',
      name: `${kind.label} providers in ${areaName}`,
      url: absoluteUrl(basePath),
      inLanguage: 'en-AU',
      isPartOf: { '@type': 'WebSite', name: 'SolDirectory', url: absoluteUrl('/') },
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: total,
        itemListElement: (data?.items ?? []).map((item, i) => ({
          '@type': 'ListItem', position: (page - 1) * PAGE_SIZE + i + 1, name: item.name, url: absoluteUrl(registerPath(kind, item.slug)),
        })),
      },
    });
    setJsonLd('register-faq', total > 0 && !filtered ? {
      '@type': 'FAQPage',
      mainEntity: pageFaqs.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })),
    } : null);
    return () => { setJsonLd('register-breadcrumbs', null); setJsonLd('register-area', null); setJsonLd('register-faq', null); };
  }, [state, loading, failed, kind, areaName, page, total, filtered, noindex, basePath, stateSlug, suburbSlug, suburbName, data, areaLocal, approved]);

  if (!state) {
    return (
      <>
        <PublicHeader />
        <main className="reg-page"><div className="dir-empty"><h1>State not found</h1><p><Link to={registerPath(kind)}>Browse {kind.plain} providers by state</Link></p></div></main>
        <PublicFooter />
      </>
    );
  }

  const nearby = (hub?.suburbs ?? []).filter((s) => s.state === state.code && s.slug !== suburbSlug).slice(0, NEARBY_SUBURBS);
  // Same links as the server page (registerShell.controller.ts): a suburb's own service pages, and every indexed suburb on a state page.
  const serviceLinks = suburbSlug && !filtered && page === 1 ? facets.filter((f) => SERVICES.includes(f.category) && f.count >= MIN_INDEXABLE_SERVICE_LOCATION) : [];
  const everySuburb = !suburbSlug && !filtered && page === 1
    ? suburbsByLetter((hub?.suburbs ?? []).filter((s) => s.state === state.code && s.count >= MIN_INDEXABLE && isIndexableSuburb(state.code, s.suburb, s.count)))
    : [];

  return (
    <>
      <PublicHeader />

      <div className="directory-page-header">
        <div className="directory-page-header-inner">
          <span className="eyebrow eyebrow-light"><span className="eyebrow-rule" />Provider register</span>
          <h1 className="section-heading section-heading-light">{kind.label} providers in {areaName}</h1>
          <p className="directory-page-subtitle">
            {loading && !data
              ? 'Loading the register…'
              : total > 0 && !filtered
                ? `${formatCount(total)} ${total === 1 ? 'provider is' : 'providers are'} listed on the ${kind.register} for ${areaName}.`
                : `Providers listed on the ${kind.register} for ${areaName}.`}
          </p>
          {topFacets.length > 0 && !filtered && (
            <p className="directory-page-subtitle">
              The supports listed most often here are {topFacets.map((f) => `${f.category.toLowerCase()} (${formatCount(f.count)})`).join(', ')}.
            </p>
          )}
        </div>
      </div>

      <main className="reg-page">
        <Breadcrumbs
          items={[
            { label: 'Home', to: '/' },
            { label: `${kind.label} providers`, to: registerPath(kind) },
            { label: state.name, to: registerPath(kind, stateSlug) },
            ...(suburbSlug ? [{ label: suburbName }] : []),
          ]}
        />

        {total > 0 && !filtered && (
          <GetMatchedCta
            title={`Get matched with ${kind.plain} providers in ${areaName}`}
            body="Tell us what you need once. Providers who have confirmed they are taking new people can respond. Free, with no obligation."
          />
        )}

        {kind.type === 'ndis' && !filtered && facets.some((f) => f.category === 'Housing (SDA & SIL)') && (
          <p className="reg-note">SDA is Specialist Disability Accommodation: purpose-built homes for people with very high support needs. SIL is Supported Independent Living: help with daily tasks in a shared or own home. Both are funded through an NDIS plan, and a listing here does not mean a provider has a vacancy.</p>
        )}

        {facets.length > 0 && (
          <div className="reg-filters" role="group" aria-label="Filter by support">
            <button type="button" className="reg-chip" aria-pressed={!category} onClick={() => setParam({ category: null, page: null })}>All supports</button>
            {/* Top supports for the area, plus the active one even if it's rarer — otherwise a filter set from a link would be invisible. */}
            {[...facets.slice(0, 12), ...facets.slice(12).filter((f) => f.category === category)].map((f) => (
              <button
                key={f.category}
                type="button"
                className="reg-chip"
                aria-pressed={category === f.category}
                onClick={() => setParam({ category: category === f.category ? null : f.category, page: null })}
              >
                {f.category}<small>{formatCount(f.count)}</small>
              </button>
            ))}
          </div>
        )}

        <div className="reg-search reg-search-live" role="search">
          <Combobox
            label="Search providers by name"
            value={text}
            placeholder={`Start typing a provider in ${areaName}`}
            items={suggestionItems}
            loading={suggestionsLoading}
            emptyText={`No providers found in ${areaName}`}
            openOnFocus={text.trim().length >= 2}
            onInputChange={setText}
            onSelect={(selected) => navigate(registerPath(kind, selected.key))}
            onEnterText={(value) => { setText(value); setParam({ q: value, page: null }); }}
            onClear={() => { setText(''); setSuggestions([]); setParam({ q: null, page: null }); }}
          />
        </div>

        <p className="dir-results-head" aria-live="polite">
          {loading ? 'Searching…' : failed ? '' : total === 0 ? '' : total <= PAGE_SIZE
            ? `${formatCount(total)} ${total === 1 ? 'provider' : 'providers'}${filtered ? ' match your search' : ''}`
            : `Showing ${formatCount((page - 1) * PAGE_SIZE + 1)}–${formatCount(Math.min(page * PAGE_SIZE, total))} of ${formatCount(total)} providers${filtered ? ' matching your search' : ''}`}
        </p>

        {failed && <div className="dir-empty" role="alert"><p>We couldn’t load these listings just now. Please try again shortly.</p></div>}

        {!failed && !loading && total === 0 && (
          <div className="dir-empty">
            <h2>{filtered ? 'No providers match that search' : `No listings for ${areaName} yet`}</h2>
            <p>{filtered ? 'Try a different support or remove the name filter.' : 'You can still send a request and we’ll match you with providers who cover this area.'}</p>
            <div className="dir-empty-actions">
              {filtered && <button type="button" className="btn-tint" onClick={() => { setText(''); setParams(new URLSearchParams(), { replace: true }); }}>Clear filters</button>}
              {suburbSlug && <Link className="btn-tint" to={registerPath(kind, stateSlug)}>All of {state.name}</Link>}
            </div>
          </div>
        )}

        {data && data.items.length > 0 && (
          <>
            <ProviderMap
              providers={data.items.map((i) => ({
                id: `${i.type}-${i.slug}`,
                name: i.name,
                location: i.location,
                category: i.supportCategories[0] ?? null,
                suburb: i.areas[0] ? `${i.areas[0].suburb}, ${i.areas[0].state}` : null,
                href: registerPath(kind, i.slug),
              }))}
            />
            <h2 className="visually-hidden">Providers listed in {areaName}</h2>
            <ul className={`dir-grid${loading ? ' dir-grid-loading' : ''}`} aria-busy={loading}>
              {data.items.map((i) => <RegisterCard key={`${i.type}-${i.slug}`} item={i} />)}
            </ul>
          </>
        )}

        {!failed && total > PAGE_SIZE && (
          <Pagination
            page={page}
            totalPages={totalPages}
            disabled={loading}
            onChange={(p) => { setParam({ page: p > 1 ? String(p) : null }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
          />
        )}

        {!failed && !loading && total > 0 && !filtered && (
          <LocationWorkers stateCode={state.code} stateName={state.name} suburbName={suburbSlug ? suburbName : undefined} />
        )}

        {approved && !filtered && page === 1 && <ApprovedCopy copy={approved} h2Class="reg-h2" />}

        {serviceLinks.length > 0 && (
          <>
            <h2 className="reg-h2">Supports in {suburbName}</h2>
            <ul className="reg-linkgrid">
              {serviceLinks.map((f) => (
                <li key={f.category}>
                  <Link to={`/services/${slugify(f.category)}/${stateSlug}/${suburbSlug}`}><span>{f.category} in {suburbName}</span></Link>
                </li>
              ))}
            </ul>
          </>
        )}

        {nearby.length > 0 && (
          <>
            <h2 className="reg-h2">{suburbSlug ? `More suburbs in ${state.name}` : `Suburbs in ${state.name} with the most listings`}</h2>
            <ul className="reg-linkgrid">
              {nearby.map((s) => (
                <li key={`${s.state}-${s.slug}`}>
                  <Link to={registerPath(kind, stateSlug, s.slug)}><span>{s.suburb}</span><span className="reg-count">{formatCount(s.count)}</span></Link>
                </li>
              ))}
            </ul>
          </>
        )}

        {everySuburb.length > 0 && (
          <details className="reg-allsuburbs">
            <summary>All suburbs in {state.name}, A to Z ({formatCount(everySuburb.reduce((n, [, rows]) => n + rows.length, 0))})</summary>
            {everySuburb.map(([letter, rows]) => (
              <div key={letter}>
                <h3>{letter}</h3>
                <ul>
                  {rows.map((s) => (<li key={s.slug}><Link to={registerPath(kind, stateSlug, s.slug)}>{s.suburb}</Link></li>))}
                </ul>
              </div>
            ))}
          </details>
        )}

        {areaDetail.analysis && (
          <section id="who-is-listed" className="reg-analysis" aria-labelledby="who-is-listed-heading">
            <h2 className="reg-h2" id="who-is-listed-heading">{areaDetail.analysis.heading}</h2>
            {areaDetail.analysis.paragraphs.map((t) => <p key={t}>{t}</p>)}
          </section>
        )}

        {total > 0 && !filtered && (
          <section className="reg-faq" aria-labelledby="reg-faq-heading">
            <h2 className="reg-h2" id="reg-faq-heading">Frequently asked questions</h2>
            {pageFaqs.map((f) => (
              <details key={f.question} className="reg-faq-item">
                <summary>{f.question}</summary>
                <p>{f.answer}</p>
              </details>
            ))}
          </section>
        )}

        <VerifyNote kind={kind} />
        {hub?.asOf && (
          <p className="reg-asof">
            Register data last imported on{' '}
            <time dateTime={new Date(hub.asOf).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' })}>
              {new Date(hub.asOf).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Australia/Sydney' })}
            </time>.
          </p>
        )}
        <GetMatchedCta
          title={`Looking for support in ${areaName}?`}
          body="We match you with providers who have recently confirmed they can take on new people. It’s free and there’s no obligation."
        />
        <RelatedArticles themes={kind.type === 'aged_care' ? ['aged-care', 'local', 'choosing'] : ['local', 'choosing', 'registration']} heading={`Reading before you choose in ${areaName}`} />
      </main>

      <PublicFooter />
    </>
  );
}
