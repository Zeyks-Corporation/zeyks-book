/**
 * Route-specific static documents for the public pages.
 *
 * The SPA ships one `index.html`, so every public address used to arrive at a
 * crawler as the landing page: same `<title>`, same description, same canonical
 * URL. `dist/pricing.html` and its siblings fix that — each carries the title,
 * description and canonical URL of the page it is, and `vercel.json` (and the
 * Express fallback in `server/index.js`) serve them for their paths.
 *
 * The documents are the app shell with a different `<head>`; the client still
 * boots and takes over exactly as before.
 *
 * This module is build tooling, so it is plain Node ESM: `vite.config.ts`
 * imports it as a plugin, and `tests/run.mjs` imports `PRERENDER_PAGES` and
 * `renderPageHtml` to check that the build-time copy of the metadata agrees with
 * the app's own copy in `src/lib/pageMetadata.ts` and with the tags in
 * `index.html`. A document that disagrees with the page it serves is the bug
 * this whole mechanism exists to prevent, so a drift is a failing test rather
 * than a stale `<title>`.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transformWithEsbuild } from 'vite';

/** The guides, read from the app's own table so the two can never differ. */
async function loadGuides() {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/lib/intentPages.ts');
  const { code } = await transformWithEsbuild(readFileSync(file, 'utf8'), file, { sourcemap: false });
  return (await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(code)}`)).INTENT_PAGES;
}
const GUIDES = await loadGuides();

/** Must equal `SITE_ORIGIN` in `src/lib/pageMetadata.ts` — see the note there. */
export const CANONICAL_ORIGIN = 'https://www.zeyksbook.app';

/**
 * The public pages that need a document of their own.
 *
 * The landing page is `index.html` itself, so it is not listed here. Title and
 * description are duplicated from `PUBLIC_PAGES` in `src/lib/pageMetadata.ts`
 * because Node cannot import the TypeScript app module; the drift test in
 * `tests/run.mjs` compares the two lists verbatim.
 */
export const PRERENDER_PAGES = [
  {
    slug: 'pricing',
    path: '/pricing',
    title: 'Pricing — Plus NPR 299, Premium NPR 499 | Zeyks Book',
    description:
      'Zeyks Book has two monthly plans for businesses in Nepal: Plus at NPR 299 for daily sales, purchases and expenses, and Premium at NPR 499 adding inventory, aged receivables and payables, printable reports and data health. No per-seat charges.',
  },
  {
    slug: 'about',
    path: '/about',
    title: 'About — Zeyks Book',
    description: 'Zeyks Book is web-based double-entry accounting for businesses in Nepal, built around Bikram Sambat and AD dates, NPR amounts, and printable A4 reports.',
  },
  {
    slug: 'contact',
    path: '/contact',
    title: 'Contact — Zeyks Book',
    description: 'Contact the Zeyks Book team in Janakpur and Biratnagar, Nepal about the interactive demo, the Plus and Premium monthly plans, where business records are stored, or moving your books.',
  },
  {
    slug: 'privacy',
    path: '/privacy',
    title: 'Privacy — Zeyks Book',
    description: 'How Zeyks Book stores accounting records in Google Cloud Firestore, signs you in with Google through Firebase Authentication, and handles demo data, downloadable JSON backups, and service providers.',
  },
  {
    slug: 'terms',
    path: '/terms',
    title: 'Terms — Zeyks Book',
    description:
      'The terms that govern your use of Zeyks Book, including the accounting guarantees and the limits of the service.',
  },
  {
    slug: 'signin',
    path: '/signin',
    title: 'Sign in — Zeyks Book',
    description: 'Sign in to Zeyks Book with Google.',
  },
  {
    slug: 'demo',
    path: '/demo',
    title: 'Interactive Accounting Software Demo for Nepal — Zeyks Book',
    description:
      'Try Zeyks Book with sample books in your browser: sales, purchases, settlements, printable A4 reports and Bikram Sambat dates. No sign-in, and demo changes never leave the device.',
  },
  ...GUIDES.map(({ slug, path: route, title, description }) => ({ slug, path: route, title, description })),
];

const escapeText = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Everything a guide says, for readers that do not run JavaScript, as most AI crawlers do not. */
function guideHtml(page) {
  const list = (items) => (items ? `<ul>${items.map((item) => `<li>${escapeText(item)}</li>`).join('')}</ul>` : '');
  const sections = page.sections.map((section) =>
    `<h2>${escapeText(section.heading)}</h2>${section.paragraphs.map((text) => `<p>${escapeText(text)}</p>`).join('')}${list(section.bullets)}`);
  return `<main class="seo-fallback"><p>${escapeText(page.eyebrow)}</p><h1>${escapeText(page.h1)}</h1><p>${escapeText(page.lead)}</p>`
    + `${sections.join('')}<h2>${escapeText(page.notForHeading)}</h2>${list(page.notFor)}${faqHtml(page.faqs)}</main>`;
}

const faqHtml = (faqs) => faqs.map(({ q, a }) => `<h3>${escapeText(q)}</h3><p>${escapeText(a)}</p>`).join('');

/**
 * Small, route-specific copy visible before JavaScript runs.
 *
 * `email_off` stops Cloudflare replacing the address with a link that only works
 * with its own script; crawlers followed that link to a 404.
 */
const SEO_CONTENT = {
  '/pricing': '<main class="seo-fallback"><p>Pricing for Nepal</p><h1>Simple pricing for Nepali business accounting</h1><p>Zeyks Book has two monthly plans: Plus at NPR 299 and Premium at NPR 499. Plus covers daily books, sales, purchases and expenses. Premium adds inventory, aged receivables and payables, print-ready reports, data health and settlements. There are no per-seat charges.</p><h2>Know what is included</h2><p>Business records are held in Google Cloud Firestore, a managed cloud database, and Google sign-in uses Firebase Authentication. Download a JSON snapshot from Settings; restore is not available yet. Trial terms, refund policy, and IRD approval status are not currently published.</p><p><a href="/demo">Explore sample books in the interactive demo</a> or <a href="/contact">contact Zeyks Book</a> before subscribing.</p></main>',
  '/about': '<main class="seo-fallback"><p>About Zeyks Book</p><h1>Double-entry bookkeeping for businesses in Nepal</h1><p>Zeyks Book is a web-based accounting app for Nepali businesses. It supports Bikram Sambat and Gregorian dates, NPR amounts, sales, purchases, expenses, settlements, and printable A4 reports.</p><h2>Designed around local bookkeeping needs</h2><p>Explore sample books in the interactive demo. The team builds and supports Zeyks Book from Janakpur, with a branch in Biratnagar; registered company details and uptime commitments are not published.</p><p><a href="/demo">Try the demo</a> · <a href="/pricing">See pricing</a> · <a href="/contact">Contact</a></p></main>',
  '/contact': '<main class="seo-fallback"><p>Contact Zeyks Book</p><h1>Accounting software support from Janakpur and Biratnagar</h1><p>Contact the Zeyks Book team about the interactive demo, the Plus and Premium monthly plans, data storage, or moving your books.</p><p>Head office: Janakpur, Nepal. Branch: Biratnagar, Nepal. Email: <!--email_off-->contact@zeyksbook.app<!--/email_off-->. Phone and WhatsApp: +977 9701066114.</p><p><a href="/demo">Try the interactive demo</a> · <a href="/pricing">Read pricing and terms</a></p></main>',
  '/privacy': '<main class="seo-fallback"><p>Privacy and data storage</p><h1>Where Zeyks Book stores accounting data</h1><p>Zeyks Book uses Google Cloud Firestore for business records and Google sign-in through Firebase Authentication. This is managed cloud storage, not a database in the customer’s own cloud account. The interactive demo uses sample books stored in the browser.</p><h2>Backups and recovery</h2><p>Users can download a JSON backup from Settings. Restoring a backup is not available yet, and automatic backup and recovery commitments are not published.</p><p><a href="/pricing">See pricing</a> · <a href="/contact">Ask a question</a></p></main>',
  '/terms': '<main class="seo-fallback"><p>Terms of use</p><h1>Using Zeyks Book for business accounts</h1><p>Zeyks Book provides web-based bookkeeping, Bikram Sambat and AD dates, NPR records, and printable reports. Review your accounting outputs with a qualified professional before statutory filing. The public site does not claim IRD certification or approval.</p><p><a href="/pricing">Pricing and subscription questions</a> · <a href="/privacy">Data and backup details</a> · <a href="/contact">Contact</a></p></main>',
  '/signin': '<main class="seo-fallback"><p>Zeyks Book sign in</p><h1>Sign in to your business books</h1><p>Sign in to Zeyks Book with Google. New accounts need Plus or Premium access before creating books.</p><p>Want to explore first? <a href="/demo">Open the interactive demo with sample books</a>.</p></main>',
  '/demo': '<main class="seo-fallback"><p>Interactive product demo</p><h1>Explore Nepali accounting software with sample books</h1><p>Walk through Zeyks Book’s double-entry ledger, invoices, purchases, settlements, reports, and Bikram Sambat dates using sample books. Demo changes stay in this browser.</p><h2>What you can explore</h2><p>Open a sample business to review its dashboard, sales, purchases, expenses, payments, reports and settings. Premium examples include inventory and additional accounting tools. The demo uses sample records so you can inspect the screens before creating a live account.</p><p>Demo changes remain only while the page is open; reloading restores the sample books. Demo data is separate from signed-in business records and is not sent to the accounting database. The demo is for product exploration and does not create or submit official accounting or tax filings.</p><p><a href="/pricing">See the Plus and Premium plans</a> · <a href="/privacy">Read about data storage</a></p></main>',
  ...Object.fromEntries(GUIDES.map((page) => [page.path, guideHtml(page)])),
};

// Keep every public document connected with ordinary HTML links. Search
// crawlers can follow these before the React app hydrates, and visitors can
// reach the guides from any pre-rendered route.
const STATIC_PUBLIC_LINKS = `<nav class="seo-site-links" aria-label="Explore Zeyks Book">${[
  ['/', 'Overview'], ['/demo', 'Interactive demo'], ['/pricing', 'Plans and pricing'], ['/about', 'About Zeyks Book'], ['/contact', 'Contact'],
  ...GUIDES.map((page) => [page.path, page.navLabel]),
  ['/privacy', 'Privacy and data storage'], ['/terms', 'Terms of use'],
].map(([href, label]) => `<a href="${href}">${label}</a>`).join('')}</nav>`;

function addStaticPublicLinks(content) {
  const closingMain = content.lastIndexOf('</main>');
  if (closingMain < 0) throw new Error('[prerender] SEO content is missing its main element.');
  return `${content.slice(0, closingMain)}${STATIC_PUBLIC_LINKS}${content.slice(closingMain)}`;
}

/**
 * The questions the pricing page answers, verbatim as `FAQS` in
 * `src/components/PricingPage.tsx`.
 *
 * FAQ markup that does not match the visible page is a spam signal, so this list
 * is the same copy, and `tests/run.mjs` compares it against the component's own
 * array to keep the two from drifting apart.
 */
export const PRICING_FAQS = [
  {
    q: 'How does pricing work?',
    a: 'Two plans, billed monthly. Plus (NPR 299) is sized for kirana counters — daily books, sales, purchases and expenses. Premium (NPR 499) unlocks inventory, aged receivables & payables, print-ready reports, data health and settlements. There are no per-seat charges.',
  },
  {
    q: 'Can I upgrade from Plus to Premium later?',
    a: 'Yes. Switching plans takes effect on the next page load — the role is read from your profile each time.',
  },
  {
    q: 'Where are my financial records stored?',
    a: 'Records live in Google Cloud Firestore, a managed cloud database; sign-in is with Google through Firebase Authentication, and each account only ever sees the books it owns. You can download a JSON snapshot from Settings.',
  },
  {
    q: 'Is there a free trial or refund policy?',
    a: 'Trial terms and a refund policy are not currently published. Please contact us to confirm the current subscription terms before paying.',
  },
  {
    q: 'Is Zeyks Book approved by Nepal’s IRD?',
    a: 'The site does not publish an IRD approval or verification status. VAT reports and A4 statements are product features, not proof of government approval. Confirm your compliance requirements with the IRD or your accountant.',
  },
];

/**
 * The questions each intent page answers, verbatim from `INTENT_PAGES` in
 * `src/lib/intentPages.ts`.
 *
 * Same rule as `PRICING_FAQS`: FAQ markup that does not match the visible page
 * is a spam signal, so the static document carries the same answers the page
 * renders, and the drift test compares them string for string.
 */
export const GUIDE_FAQS = Object.fromEntries(GUIDES.map((page) => [page.path, page.faqs]));

/** Short labels for the breadcrumb trail; the page titles are too long for it. */
const CRUMB = {
  '/pricing': 'Pricing',
  '/about': 'About',
  '/contact': 'Contact',
  '/privacy': 'Privacy',
  '/terms': 'Terms',
  '/signin': 'Sign in',
  '/demo': 'Demo',
  ...Object.fromEntries(GUIDES.map((page) => [page.path, page.crumb])),
};

const ORG = `${CANONICAL_ORIGIN}/#organization`;
const SITE = `${CANONICAL_ORIGIN}/#website`;
const SOFTWARE = `${CANONICAL_ORIGIN}/#software`;

const ORGANIZATION = {
  '@type': 'Organization',
  '@id': ORG,
  name: 'Zeyks Book',
  alternateName: ['Zeyks', 'ZeyksBook'],
  url: `${CANONICAL_ORIGIN}/`,
  logo: { '@type': 'ImageObject', url: `${CANONICAL_ORIGIN}/logo.jpg`, width: 1024, height: 1024 },
  email: 'contact@zeyksbook.app',
  telephone: '+977 9701066114',
  // Confirmed by the owner 2026-09-30: run from Janakpur, branch in Biratnagar.
  address: { '@type': 'PostalAddress', addressLocality: 'Janakpur', addressCountry: 'NP' },
  location: [
    {
      '@type': 'Place',
      name: 'Janakpur (head office)',
      address: { '@type': 'PostalAddress', addressLocality: 'Janakpur', addressCountry: 'NP' },
    },
    {
      '@type': 'Place',
      name: 'Biratnagar (branch)',
      telephone: '+977 9701066114',
      address: { '@type': 'PostalAddress', addressLocality: 'Biratnagar', addressCountry: 'NP' },
    },
  ],
  areaServed: { '@type': 'Country', name: 'Nepal' },
  contactPoint: [{
    '@type': 'ContactPoint',
    contactType: 'customer support',
    email: 'contact@zeyksbook.app',
    telephone: '+977 9701066114',
    areaServed: 'NP',
    availableLanguage: 'en',
  }],
};

const FEATURES = [
  'Double-entry bookkeeping',
  'Bikram Sambat (BS) and AD calendar support',
  'Sales invoicing with credit terms',
  'Purchase bills with credit terms',
  'Expense tracking with category mapping',
  'Inventory items, stock adjustments and valuation',
  'Aged receivables and payables',
  'A4 print-ready financial statements and VAT reports',
  'Ledger and document data health checks',
  'JSON data export',
];

const SOFTWARE_APPLICATION = {
  '@type': 'SoftwareApplication',
  '@id': SOFTWARE,
  name: 'Zeyks Book',
  url: `${CANONICAL_ORIGIN}/`,
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web browser',
  publisher: { '@id': ORG },
  description:
    'Double-entry accounting software for businesses in Nepal: Bikram Sambat and AD dates, '
    + 'NPR amounts, sales, purchases, expenses, settlements, inventory and printable A4 reports.',
  featureList: FEATURES,
  offers: {
    '@type': 'AggregateOffer',
    priceCurrency: 'NPR',
    lowPrice: '299',
    highPrice: '499',
    offerCount: '2',
    url: `${CANONICAL_ORIGIN}/pricing`,
    description: 'Plus NPR 299 per month, Premium NPR 499 per month. Billed monthly, no per-seat charges.',
  },
};

/** One page's graph: who publishes it, where it sits, and what it is about. */
function jsonLdFor(page) {
  const url = `${CANONICAL_ORIGIN}${page.path}`;
  const graph = [
    ORGANIZATION,
    {
      '@type': 'WebSite',
      '@id': SITE,
      url: `${CANONICAL_ORIGIN}/`,
      name: 'Zeyks Book',
      alternateName: ['Zeyks', 'ZeyksBook'],
      inLanguage: 'en',
      publisher: { '@id': ORG },
    },
    {
      '@type': page.path === '/about' ? 'AboutPage' : page.path === '/contact' ? 'ContactPage' : 'WebPage',
      '@id': `${url}#webpage`,
      url,
      name: page.title,
      description: page.description,
      isPartOf: { '@id': SITE },
      about: { '@id': page.path === '/signin' ? SITE : SOFTWARE },
      inLanguage: GUIDES.find((guide) => guide.path === page.path)?.lang ?? 'en',
      primaryImageOfPage: { '@type': 'ImageObject', url: `${CANONICAL_ORIGIN}/og.jpg`, width: 1200, height: 630 },
      breadcrumb: {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: CRUMB[page.path], item: url },
        ],
      },
    },
  ];

  // The product node travels with the pages that describe the product: the
  // marketing set and the intent pages, which each answer one question about it.
  if (page.path === '/pricing' || page.path === '/demo' || page.path === '/about' || GUIDE_FAQS[page.path]) {
    graph.push(page.path === '/demo'
      ? { ...SOFTWARE_APPLICATION, isAccessibleForFree: true, offers: undefined }
      : SOFTWARE_APPLICATION);
  }

  const tool = GUIDES.find((guide) => guide.path === page.path && guide.tool);
  if (tool) {
    graph.push({
      '@type': 'WebApplication',
      '@id': `${url}#tool`,
      name: tool.h1,
      url,
      description: tool.description,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Web browser',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'NPR' },
      publisher: { '@id': ORG },
    });
  }

  const faqs = page.path === '/pricing' ? PRICING_FAQS : GUIDE_FAQS[page.path];
  if (faqs) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      mainEntity: faqs.map((entry) => ({
        '@type': 'Question',
        name: entry.q,
        acceptedAnswer: { '@type': 'Answer', text: entry.a },
      })),
    });
  }

  // `<` inside a JSON string would be read as markup by an HTML parser.
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })
    .replace(/</g, '\\u003c');
}

/** Escape a value for an HTML attribute, since every string here is copy. */
function escapeHtml(value) {
  const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value).replace(/[&<>"']/g, (character) => escapes[character]);
}

/** Replace exactly once, and fail loudly when the shell no longer matches. */
function replaceOnce(html, pattern, replacement, label) {
  if (!pattern.test(html)) {
    throw new Error(
      `[prerender] the app shell no longer contains a ${label} tag to replace. `
      + 'Update scripts/prerender.mjs alongside index.html.',
    );
  }
  return html.replace(pattern, replacement);
}

/**
 * The app shell with one page's metadata in its head.
 *
 * A pure string in, string out function so the test suite can run it against a
 * fixture and assert the result, without a build.
 */
export function renderPageHtml(shellHtml, page) {
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const canonical = `${CANONICAL_ORIGIN}${page.path}`;

  let html = shellHtml;
  html = replaceOnce(html, /<title>[\s\S]*?<\/title>/, `<title>${title}</title>`, 'title');
  html = replaceOnce(
    html,
    /<meta\s+name="description"[\s\S]*?\/>/,
    `<meta name="description" content="${description}" />`,
    'description',
  );
  html = replaceOnce(
    html,
    /<meta\s+property="og:title"[\s\S]*?\/>/,
    `<meta property="og:title" content="${title}" />`,
    'og:title',
  );
  html = replaceOnce(
    html,
    /<meta\s+property="og:description"[\s\S]*?\/>/,
    `<meta property="og:description" content="${description}" />`,
    'og:description',
  );
  html = replaceOnce(
    html,
    /<meta\s+property="og:url"[\s\S]*?\/>/,
    `<meta property="og:url" content="${canonical}" />`,
    'og:url',
  );
  html = replaceOnce(
    html,
    /<meta\s+name="twitter:title"[\s\S]*?\/>/,
    `<meta name="twitter:title" content="${title}" />`,
    'twitter:title',
  );
  html = replaceOnce(
    html,
    /<meta\s+name="twitter:description"[\s\S]*?\/>/,
    `<meta name="twitter:description" content="${description}" />`,
    'twitter:description',
  );
  html = replaceOnce(
    html,
    /<link rel="canonical"[^>]*>/,
    `<link rel="canonical" href="${canonical}" />`,
    'canonical link',
  );
  if (page.path === '/signin') {
    html = replaceOnce(html, /<meta\s+name="robots"[^>]*\/>/, '<meta name="robots" content="noindex, nofollow" />', 'robots directive');
  }

  // The shell's graph describes the landing page; each document carries its own.
  html = replaceOnce(
    html,
    /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
    `<script type="application/ld+json">${jsonLdFor(page)}</script>`,
    'JSON-LD block',
  );

  const lang = GUIDES.find((guide) => guide.path === page.path)?.lang;
  if (lang) html = replaceOnce(html, /<html lang="en">/, `<html lang="${lang}">`, 'html language');

  const content = page.path === '/pricing'
    ? SEO_CONTENT[page.path].replace('</main>', `${faqHtml(PRICING_FAQS)}</main>`)
    : SEO_CONTENT[page.path];
  if (content) {
    html = replaceOnce(html, /<div id="root">[\s\S]*?<\/div>/, `<div id="root">${addStaticPublicLinks(content)}</div>`, 'root content');
  }

  return html;
}

/** Write one document per public page into a built `dist`. Returns the paths. */
export function writeDocuments(distDir) {
  const shell = readFileSync(path.join(distDir, 'index.html'), 'utf8');
  const written = [];
  for (const page of PRERENDER_PAGES) {
    const target = path.join(distDir, `${page.slug}.html`);
    writeFileSync(target, renderPageHtml(shell, page), 'utf8');
    written.push(target);
  }
  return written;
}

/**
 * The Vite plugin: after the bundle is on disk, read the shell it just wrote and
 * produce the per-page documents beside it.
 */
export function prerenderPublicPages() {
  let root = process.cwd();
  let outDir = 'dist';

  return {
    name: 'zeyks-prerender-public-pages',
    apply: 'build',
    configResolved(config) {
      root = config.root || process.cwd();
      outDir = config.build?.outDir || 'dist';
    },
    closeBundle() {
      const dist = path.isAbsolute(outDir) ? outDir : path.resolve(root, outDir);
      const written = writeDocuments(dist);
      console.log(
        `[prerender] wrote ${written.length} public documents: ${written.map((file) => path.basename(file)).join(', ')}`,
      );
    },
  };
}

/* Allow `node scripts/prerender.mjs` as a repair step for an existing build. */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  console.log(`[prerender] ${writeDocuments(path.resolve(here, '../dist')).join('\n')}`);
}
