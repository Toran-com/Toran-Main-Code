# 0042. Toran reads every listed mandir's website and puts its events on

Date: 2026-12-06
Status: Accepted (committees: see 0045)

## Context

Until now Toran kept a mandir's page in step with its website only once
its committee linked it (decision 0032). Every other mandir's website was
checked about once in six days, for event data only, and what was found
waited for a Toran admin to publish by hand. So the mandirs Toran most
needs to win over, those with no committee yet, had the emptiest pages,
and What's on had little in it.

Toran now watches its own updates (decision 0041): every change it makes
is logged, the Autopilot page and nightly email say when something goes
wrong, and a committee can see and undo anything Toran did to its page.
Toran already takes mandirs' daily times from their websites without
asking (decision 0040). Milan asked on 6 December 2026 to do the same for
events, so the pitch to a mandir becomes "your events are already on
Toran, and families are seeing them: claim your page to see who's coming".

## Decision

**Toran links every listed mandir's website itself** (`lib/website-adopt.ts`,
`website_connections.linked_by_toran`): each night, before the website
job, a mandir with no committee and a website has it linked by Toran, with
what passes Toran's checks going straight on and posters and the dates on
its pages read (within the month's AI budget). The link follows the
mandir's website address as Toran's admins change it, and goes when the
address does or the mandir is hidden.

**What it puts on isn't the mandir's word**: events from a website Toran
linked aren't marked confirmed by the mandir, so they say "From the
mandir's website" until a committee checks them.

**A committee decides for its own page.** Toran never links the website of
a mandir with a committee. When a committee takes over a page whose
website Toran linked, its card says so; it can keep the link (re-linking
makes it theirs) or stop it, and Toran doesn't link it again.

The website job runs twice a night (`/api/cron/websites` and
`/api/cron/websites-again`), so every website is read every few nights,
and mandirs' pages and What's on are refreshed after each run.

## Consequences

- Most mandirs' pages and What's on fill with their own events without
  anyone typing them, before the mandir has joined.
- It publishes a mandir's own public information before it has agreed,
  as decision 0040 does for times. It's limited to what the mandir itself
  publishes on its own website, says where it came from, and the mandir
  can take over or stop it by claiming its page.
- Each website change Toran follows is in the Autopilot page and the
  mandir's "What Toran did" list; websites that stop working are flagged
  after a week.
- More AI reading of pages and posters, still under the monthly limit on
  /ops/websites.
