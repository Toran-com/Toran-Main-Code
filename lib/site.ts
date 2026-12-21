import type { Metadata } from "next";

// Names and words used across the site, kept in one place so the brand can
// change without hunting through pages.
export const site = {
  name: "Toran",
  tagline: "What's on at mandirs near you",
  description:
    "Toran brings together events from mandirs across the UK in one place, with a simple seva rota for mandir committees.",
  locale: "en-GB",
  // Search engines may list the pages, and /sitemap.xml lists them
  // (switched on 16 December 2026, decision 0050). Admin pages, search
  // results and translations not yet checked are never listed.
  launched: true,
  // The privacy notice and terms (docs/legal) are checked and final
  // (16 November 2026). While false, their pages say they're drafts and
  // highlight every [bracket]; a test refuses true while a bracket is left.
  legalChecked: true,
} as const;

// Toran's own email addresses, both forwarded to Milan (decision 0021):
// one for questions, one for requests about people's data (the privacy
// notice gives the same one). null hides them on the contact page.
export const CONTACT_EMAIL: string | null = "hello@toran.org.uk";
export const PRIVACY_EMAIL: string | null = "privacy@toran.org.uk";

// The live site's address, for links that must be complete (the sitemap,
// search engine data). Vercel provides it; elsewhere it's this computer.
export function siteUrl(): string {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : "http://localhost:3000";
}

// Builds the browser tab title for a page, e.g. "Festivals · Toran".
export function pageTitle(page?: string): string {
  const name = page?.trim();
  return name ? `${name} · ${site.name}` : `${site.name} · ${site.tagline}`;
}

// Title and description for the browser tab, search results and link
// previews. WhatsApp and Facebook read the "og:" copies.
// `path` is the page's one true address (for example "/whats-on" whatever
// filters are chosen), so search engines don't treat copies as separate
// pages.
export function pageMetadata(
  page?: string,
  description: string = site.description,
  path?: string,
): Metadata {
  const title = pageTitle(page);
  return {
    title,
    description,
    ...(path && { alternates: { canonical: path } }),
    openGraph: {
      title,
      description,
      siteName: site.name,
      locale: "en_GB",
      type: "website",
      ...(path && { url: path }),
    },
  };
}
