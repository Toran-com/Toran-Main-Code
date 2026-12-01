# 0036. Read Wix sites' events from the data Wix sends with each page

Date: 2026-11-30
Status: Proposed

## Context

Ten of the 75 mandir websites Toran knows are built with Wix. Wix draws
its event lists in the browser, so Toran's readers (decision 0032) found
nothing on them, and the notes said so. Running a real browser on
Toran's servers for these would be slow, costly and fragile.

Every Wix page is sent with the data its parts start from, in a
`wix-warmup-data` script. An events list's data holds its first events
(and says whether there are more), and an event's own page holds that
event: Wix's id for it, its start and end (in UTC), its place, and how to
book. Wix also lists every event's own page in one sitemap,
`/event-pages-sitemap.xml`.

## Decision

Toran reads Wix events from that data, with no browser and no AI
(`eventsFromWix` in `lib/website-events.ts`):

- on every page it reads: name, date and time (turned into London time),
  end time unless the site hides it, description, place (or "Online"),
  price for ticketed events ("Free", "£10", "From £5"), the event's own
  page, which is also where to book, and when Wix says it last changed.
  Each event is followed by Wix's own id (`wix:<id>`), so a renamed or
  moved event stays the same event (decision 0033);
- cancelled events and ones with no date yet are left out;
- when a list says it has more than it sent, or the site has no list
  Toran found, Toran reads up to 8 event pages from the sitemap: those
  whose address ends with a date from today on (Wix names each date of
  a repeating event that way) first, then the most recently changed.

## Consequences

- Wix sites' events now arrive like any other website's: checked first,
  then trusted once earned (decision 0033), and dates listed week by
  week become one repeating event (lib/website-series.ts).
- On 30 November 2026, of the 10 Wix sites, 5 use Wix's events. Two had
  events coming up (Shirdi Saibaba Temple, Milton Keynes: 2; Mandir Baba
  Balak Nath, Walsall: 1), and Toran read all of them. Reading every
  event page of the other three showed none coming up, as Toran said.
  The other 5 don't use Wix's events: any dates they give are in page
  text or posters.
- This depends on how Wix sends its pages, which Wix can change without
  notice. If it does, Toran finds nothing on those sites and the notes
  say so; nothing wrong is published.
- Event pages are large (about 1MB each), so a Wix site takes up to
  about 10 seconds to read. Wix asks for a check when pages are fetched
  quickly from one place; Toran reads one site at a time, a page at a
  time.
- The accuracy test set (decision 0035) keeps no Wix data, so it doesn't
  score this yet. Saving the set again with Wix's event fields kept is a
  next step.
