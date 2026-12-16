# 0050. Toran's pages are open to search engines

Date: 2026-12-16
Status: Accepted

## Context

Until now every page asked search engines not to list it, `/sitemap.xml`
was empty, and the footer said Toran "opens in 2027" (docs/app-setup.md,
"Ready for Google"). That was meant to keep half-finished listings out of
search results. But families look for "Diwali events near me" or a
mandir's name in Google, so even a mandir page with its events listed
reached only people who already knew Toran.

The legal pages were checked and final on 16 November 2026. The autopilot
can now publish events (decision 0047), calendar days no longer clutter
What's on (decision 0049), and the morning email reports what reaches
families (decision 0048). Milan decided on 16 December to let people find
Toran.

## Decision

- `site.launched` is true:
  - public pages no longer say "don't list me";
  - `/robots.txt` offers the sitemap;
  - `/sitemap.xml` lists every public page, each mandir, festival and
    season page, and each event, calendar days left out.
- These are still never listed:
  - admin and account pages (robots.txt);
  - search results;
  - a family's own lists (`/my`, `/plan`);
  - translations not yet checked by a native speaker (their own
    "don't list me", until each is marked ready).
- The footer no longer says Toran opens in 2027. It says Toran is new and
  that more mandirs' events are added each night, which is now true. The
  About page no longer says it either.

## Consequences

- Google can list mandir pages, and the events on them with their
  schema.org event details, once it has crawled them. Adding the site in
  Google Search Console and submitting the sitemap speeds that up
  (docs/app-setup.md).
- What Toran shows about a mandir can now be found by anyone, so the
  accuracy work (decisions 0034, 0038, 0047) matters more. "Correct or
  remove something" stays linked from every page.
