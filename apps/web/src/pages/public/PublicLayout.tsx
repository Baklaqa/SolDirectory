import { OWNER } from '@soldirectory/topic-content';
import { openConsentSettings } from '../../lib/consent';
import { Link, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import MegaMenu from '../../components/MegaMenu';
import ReadAloudButton from '../../components/ReadAloudButton';
import { useMatchModal } from '../../context/MatchModalContext';
import { siteConfig, phoneHref } from '../../config/siteConfig';
import './PublicLayout.css';

function ScrollToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 420);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      className="public-back-to-top"
      aria-label="Back to top"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
    >
      ↑
    </button>
  );
}

/** Moves keyboard focus to the page's <main>, so a keyboard user can pass the header and menu in one step. */
function skipToMain(event: React.MouseEvent<HTMLAnchorElement>) {
  const main = document.querySelector('main');
  if (!main) return;
  event.preventDefault();
  main.setAttribute('tabindex', '-1');
  main.focus();
  main.scrollIntoView({ block: 'start' });
}

export function PublicHeader() {
  const { openMatchModal } = useMatchModal();
  // Phones and small tablets get a hamburger; the link group is always in the
  // DOM so desktop keeps its single-row layout (see PublicLayout.css).
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setMenuOpen(false); }, [pathname]);
  // The skip link points at #main-content, so give the page's <main> that id (once) wherever it is rendered.
  useEffect(() => {
    const main = document.querySelector('main');
    if (main && !main.id) main.id = 'main-content';
  }, [pathname]);
  const getMatched = () => { setMenuOpen(false); openMatchModal(); };

  return (
    <>
    <a className="skip-link" href="#main-content" onClick={skipToMain}>Skip to main content</a>
    <header className="public-header">
      <div className="utility-bar">
        <div className="utility-bar-inner">
          {siteConfig.contactPhone && (
            <a className="utility-item" href={phoneHref(siteConfig.contactPhone)}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" />
              </svg>
              {siteConfig.contactPhone}
            </a>
          )}
          {siteConfig.contactEmail && (
            <a className="utility-item" href={`mailto:${siteConfig.contactEmail}`}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="2.5" y="4.5" width="19" height="15" rx="2" />
                <path d="m3 6.5 9 6 9-6" />
              </svg>
              {siteConfig.contactEmail}
            </a>
          )}
          <span className="utility-right">
            <Link to="/login">Login</Link>
            <Link to="/providers">For providers</Link>
          </span>
        </div>
      </div>

      <nav className="public-nav" aria-label="Main">
        <div className="public-nav-inner">
          <Link to="/" className="public-brand-link">
            <img className="public-brand-logo" width={640} height={97} src="/images/sol-directory-logo-black-transparent-v2-640.png" alt="Sol Directory by Sol Business Consultant" />
          </Link>

          <button type="button" onClick={getMatched} className="public-cta-btn public-cta-btn--bar">
            Get matched free
          </button>
          <button
            type="button"
            className="public-menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="public-nav-links"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <span className="public-menu-bars" aria-hidden="true" />
          </button>

          <div id="public-nav-links" className={`public-nav-links${menuOpen ? ' is-open' : ''}`}>
            <Link to="/find-a-provider" className="public-nav-link">
              Find a provider
            </Link>
            <MegaMenu />
            <Link to="/locations" className="public-nav-link">
              Locations
            </Link>
            <Link to="/independent-workers" className="public-nav-link">
              Independent Workers
            </Link>
            <Link to="/blog" className="public-nav-link">
              Blog
            </Link>
            <div className="public-nav-actions">
              <button type="button" onClick={getMatched} className="public-cta-btn public-cta-btn--panel">
                Get matched free
              </button>
              <ReadAloudButton selector="main" label="Listen" compact />
            </div>
          </div>
        </div>
      </nav>
    </header>
    </>
  );
}

export function PublicFooter() {
  return (
    <footer className="public-footer">
      <div className="public-footer-inner">
        <div className="public-footer-brand">
          <img className="public-footer-logo" width={640} height={97} src="/images/sol-directory-logo-white-transparent-v2-640.png" alt="Sol Directory by Sol Business Consultant" />
          <p className="public-footer-tagline">
            An independent directory and enquiry service for people seeking NDIS
            and aged care provider information in Australia.
          </p>
          {(siteConfig.contactPhone || siteConfig.contactEmail || siteConfig.contactAddress) && (
            <p className="public-footer-contact">
              {siteConfig.contactPhone && <a href={phoneHref(siteConfig.contactPhone)}>{siteConfig.contactPhone}</a>}
              {siteConfig.contactPhone && (siteConfig.contactEmail || siteConfig.contactAddress) && <br />}
              {siteConfig.contactEmail && <a href={`mailto:${siteConfig.contactEmail}`}>{siteConfig.contactEmail}</a>}
              {siteConfig.contactEmail && siteConfig.contactAddress && <br />}
              {siteConfig.contactAddress}
            </p>
          )}
        </div>
        <div className="public-footer-col">
          <span className="public-footer-heading">Discover</span>
          <Link to="/find-a-provider">Provider finder</Link>
          <Link to="/services">Browse services</Link>
          <Link to="/locations">Browse locations</Link>
          <Link to="/ndis-providers">NDIS provider register</Link>
          <Link to="/aged-care-providers">Aged care provider register</Link>
          <Link to="/#about">How it works</Link>
          <Link to="/blog">Blog</Link>
        </div>
        <div className="public-footer-col">
          <Link className="public-footer-heading" to="/guides">Guides</Link>
          <Link to="/blog">NDIS updates & insights</Link>
          <Link to="/guides/ndis-price-guide">NDIS price guide</Link>
          <Link to="/guides/choosing-a-provider">Choosing a provider</Link>
          <Link to="/guides/plan-management-basics">Plan management basics</Link>
          <Link to="/guides/aged-care-support">Aged care support</Link>
          <Link to="/glossary">Glossary</Link>
          <Link to="/editorial-standards">Editorial standards</Link>
        </div>
        <div className="public-footer-col">
          <span className="public-footer-heading">Company</span>
          <Link to="/providers">List your business</Link>
          <Link to="/independent-workers">Independent Workers</Link>
          <Link to="/independent-workers/find">Find a worker</Link>
          <Link to="/about">About</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/photo-credits">Photo credits</Link>
          <Link to="/complaints">Make a complaint or report a concern</Link>
          <button type="button" className="public-footer-linkbtn" onClick={openConsentSettings}>Cookie settings</button>
        </div>
        <div className="public-footer-col">
          <span className="public-footer-heading">Legal and policies</span>
          <Link to="/privacy">Privacy policy</Link>
          <Link to="/collection-notice">Collection notice</Link>
          <Link to="/cookies">Cookie notice</Link>
          <Link to="/terms">Terms of use</Link>
          <Link to="/provider-agreement">Provider agreement</Link>
          <Link to="/worker-terms">Worker terms</Link>
          <Link to="/complaints">Complaints policy</Link>
          <Link to="/statement-of-rights">Statement of rights</Link>
          <Link to="/listing-and-ranking-policy">Listing and ranking policy</Link>
          <Link to="/editorial-policy">Editorial policy</Link>
          <Link to="/accessibility">Accessibility</Link>
          <Link to="/data-sources">Data sources and attribution</Link>
        </div>
      </div>
      <div className="public-footer-legal">
        <p>
          SolDirectory is a property of <a href={OWNER.url}>{OWNER.name}</a>, operated by {siteConfig.legalEntity}
          {siteConfig.contactAddress ? `, ${siteConfig.contactAddress}` : ''}.
          {siteConfig.contactPhone ? ` Phone ${siteConfig.contactPhone}.` : ''}
          {siteConfig.contactEmail ? ` Email ${siteConfig.contactEmail}.` : ''}
        </p>
        <p>
          SolDirectory is an independent directory and referral service. It is not part of the NDIS, the NDIA, the NDIS Quality and
          Safeguards Commission or My Aged Care, and it does not deliver care. A listing is not an endorsement.
          Provider details are supplied by providers.
        </p>
        <p>© {new Date().getFullYear()} Sol Business Consultant Pty Ltd.</p>
      </div>
      <ScrollToTopButton />
    </footer>
  );
}
