import { GUIDE_POSTS } from './blogGuides.js';
import { WORKER_POSTS } from './blogWorkers.js';
import { PROVIDER_POSTS } from './blogProviders.js';
import { BLOG_COVERS } from './blogCovers.js';
import { BLOG_KEY_POINTS } from './blogKeyPoints.js';
import { BLOG_SEO_TITLES } from './blogSeoTitles.js';
import { ARTICLE_FAQS } from './blogFaqs.js';
import { BLOG_SEO_DESCRIPTIONS } from './blogSeoDescriptions.js';
import { ARTICLE_UPDATED } from './blogUpdates.js';

/** Time-sensitive explainers written from specific official announcements. Evergreen guides live in blogGuides.js. */
const NEWS_POSTS = [
  {
    slug: 'ndis-budget-changes-october-2026-what-to-check',
    title: 'NDIS budget changes from October 2026: what to check first',
    summary: 'Some budgets in two NDIS support categories are changing as plans are created, reassessed or renewed. Here is a practical way to check what the announcement means for an individual plan.',
    category: 'Plan changes',
    publishedAt: '2026-10-09T09:00:00+10:00',
    checkedAt: '2026-12-28T09:00:00+11:00',
    coverImage: '/images/banners/plan-management-3.jpg',
    coverAlt: 'Planning information for reviewing an NDIS budget',
    source: {
      label: 'NDIS: Changes to support budgets from 1 October',
      url: 'https://www.ndis.gov.au/news/changes-support-budgets-1-october',
      date: '1 October 2026',
    },
    additionalSources: [
      { label: 'NDIS plan variation pathway', url: 'https://www.ndis.gov.au/participants/using-your-funding/changes-your-plan/what-plan-variation' },
      { label: 'NDIS list of supports not affected by the budget reductions (XLSX)', url: 'https://www.ndis.gov.au/sites/default/files/documents/2026-12/List-of-supports-not-included-in%20budget-reductions-Sep%202026.xlsx' },
    ],
    sections: [
      {
        heading: 'What the October change covers',
        paragraphs: [
          'The NDIA says budgets are changing for some supports in Social, Economic and Community Participation and Improved Daily Living Skills. The changes apply as plans are created or reassessed from 1 October 2026, or renewed from 1 February 2027.',
          'The impact is not identical for every participant. The NDIA says plans are based on individual goals, circumstances and support needs, and identifies groups of supports that are not included in the reductions. A general headline cannot tell you how a particular plan will change.',
        ],
      },
      {
        heading: 'Check the plan, not just the headline',
        paragraphs: [
          'Start with the current plan and the date it was created, reassessed or renewed. Check the exact budget category and support item for the service you use, then compare it with the NDIA list of supports that are not affected. If a support is unclear, ask the NDIA, your plan manager or support coordinator to explain the current written guidance for your circumstances.',
          'Do not assume every support in either category has been reduced, or that the same reduction applies to every participant. Essential daily supports and several other support groups are described separately in the official information.',
        ],
      },
      {
        heading: 'A separate pathway for some people with high support needs',
        paragraphs: [
          'The NDIA has also described a plan-variation pathway for participants with high support needs. Its published criteria include a combined plan budget of at least $215,030 across Assistance with Daily Life, Home and Living, and Assistance with Social, Economic and Community Participation, plus 24-hour funded NDIS supports for needs arising directly from the impairments for which the person accesses the NDIS.',
          'That threshold is not a substitute for checking the full criteria. Read the NDIA pathway and ask the agency what evidence and process apply before relying on eligibility assumptions.',
        ],
      },
      {
        heading: 'If the person’s circumstances have changed',
        paragraphs: [
          'The NDIA says a participant can still request a plan change when there has been a significant and ongoing change, including changes in daily activities, living arrangements, education or employment, or available informal supports. Keep relevant information together and use the official plan-change process.',
          'This explainer is general information, not financial, legal or plan advice. The source information can change; check the linked NDIA pages and the person’s current plan before making support decisions.',
        ],
      },
    ],
  },
  {
    slug: 'ndis-claims-after-90-days-from-15-october-2026',
    title: 'NDIS 90-day claim limit: what changed on 1 December 2026',
    summary: 'Since 1 December 2026, NDIS claims must be submitted within 90 days of the support being delivered. Later claims are not paid unless exceptional circumstances apply.',
    category: 'Provider updates',
    publishedAt: '2026-10-09T08:30:00+10:00',
    checkedAt: '2026-12-28T09:00:00+11:00',
    coverImage: '/images/banners/support-coordination-2.jpg',
    coverAlt: 'A support worker talking with an older person in a care setting',
    source: {
      label: 'NDIS: New 90-day claiming timeframe starts 1 December 2026',
      url: 'https://www.ndis.gov.au/news/new-90-day-claiming-timeframe-starts-1-december-2026',
      date: '18 November 2026',
    },
    additionalSources: [
      { label: 'NDIS guide to getting paid', url: 'https://www.ndis.gov.au/providers/pricing-and-payments/payments/guide-getting-paid' },
      { label: 'NDIS: How to self-manage your funding', url: 'https://www.ndis.gov.au/participants/using-your-funding/your-management-options/how-self-manage-your-funding' },
      { label: 'NDIS: Increasing integrity checks on older claims (October announcement)', url: 'https://www.ndis.gov.au/news/increasing-integrity-checks-older-claims' },
    ],
    sections: [
      {
        heading: 'The rule since 1 December 2026',
        paragraphs: [
          'Claims for supports must be submitted within 90 days of the date the support was delivered. The NDIA says claims submitted more than 90 days after delivery will not be paid unless exceptional circumstances apply.',
          'This is stricter than the position announced in October, when the NDIA said older claims would get extra checks and could be held for up to 28 days. If you read an earlier version of this article, do not rely on it.',
        ],
      },
      {
        heading: 'If you use or manage NDIS funding',
        paragraphs: [
          'Keep invoices, receipts and the dates supports were delivered. If you self-manage, submit claims within 90 days and check regularly that nothing is waiting. If a plan manager pays for you, send them invoices promptly and ask how they track claims that are getting close to 90 days.',
        ],
      },
      {
        heading: 'If you are a provider or plan manager',
        paragraphs: [
          'Invoice and claim soon after each support, and reconcile your records so that unpaid work is noticed early. Providers who invoice a plan manager need to allow time for the plan manager to check and submit the claim.',
          'Service dates must be accurate. The NDIA says they must not be changed to bring a claim within the timeframe.',
        ],
      },
      {
        heading: 'If a claim could not be made in time',
        paragraphs: [
          'The NDIA asks for a Claim and Payment Enquiry as soon as possible, explaining what prevented the claim and including supporting evidence. Each enquiry is considered individually, and sending one does not guarantee payment.',
          'This article is general information, not financial or legal advice. Check the linked NDIA pages for the current rule before relying on it for a particular claim.',
        ],
      },
    ],
  },
];

/**
 * Every article has its own cover photograph (apps/web/scripts/build-blog-covers.mjs reads blogCovers.js and refuses two
 * articles sharing a photo), so no picture repeats from one article to the next. An article without an entry in
 * blogCovers.js keeps the photo written in its own record.
 */
const withCover = (post) => {
  const cover = BLOG_COVERS[post.slug];
  const withImage = cover ? { ...post, coverImage: `/images/blog/${post.slug}.jpg`, coverAlt: cover.alt } : post;
  // The “In short” points: written with the article where present, otherwise from blogKeyPoints.js.
  const keyPoints = withImage.keyPoints ?? BLOG_KEY_POINTS[post.slug];
  const seoTitle = withImage.seoTitle ?? BLOG_SEO_TITLES[post.slug];
  // Questions and answers, restated from the article itself (blogFaqs.js).
  const faq = withImage.faq ?? ARTICLE_FAQS[post.slug];
  // A meta description that is a whole sentence, for the articles whose summary is longer than a search snippet.
  const seoDescription = withImage.seoDescription ?? BLOG_SEO_DESCRIPTIONS[post.slug];
  const updated = ARTICLE_UPDATED[post.slug];
  return { ...withImage, ...(updated ? { updatedAt: `${updated}T09:00:00+11:00` } : {}), ...(keyPoints ? { keyPoints } : {}), ...(seoTitle ? { seoTitle } : {}), ...(seoDescription ? { seoDescription } : {}), ...(faq ? { faq } : {}) };
};

export const EDITORIAL_BLOG_POSTS = [...NEWS_POSTS, ...GUIDE_POSTS, ...WORKER_POSTS, ...PROVIDER_POSTS].map(withCover);
