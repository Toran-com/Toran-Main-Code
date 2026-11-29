# 0034. Measure accuracy from what people correct, and how soon websites' changes arrive

Date: 2026-11-29
Status: Proposed

## Context

Toran's pitch to mandirs is that their events go on with practically no
work from them (decisions 0031 to 0033). That's only worth saying if it's
true, and it has to be shown with numbers: for Toran to know where its
reading goes wrong, and for committees to trust it.

Until now Toran couldn't tell. When someone fixed a detail before
publishing a poster, the fix replaced what Toran had read. A committee
correcting an event Toran put live from their website left no trace. And
nothing recorded how soon a change on a website reached Toran.

## Decision

Accuracy is measured from real use, by what people do:

- **What Toran read is kept as read.** Each event waiting to be checked
  keeps what Toran (or the sender) said in `event_claims.read`, which a
  database trigger fills in and never changes. What went live is compared
  with it.
- **Corrections are noted.** When a person (not Toran's own jobs) changes
  an event that Toran made from a website, a poster or message, or a
  visitor's report, a trigger notes which details were wrong, which were
  missing, and whether it was taken down or cancelled
  (`event_corrections`). The committee's own events aren't counted.
- **Each event read counts once:** it went live just as read, a person
  corrected a detail (before it went live or after), or it was turned
  down or taken down. _Right first time_ is the share that went live as
  read, of those decided. A missing detail filled in later is shown, but
  doesn't count against it: the event was right, just not complete.
- **Speed.** Each change Toran makes to follow a connected website is
  noted (`website_changes`) with the website's own time for the change,
  where it gives one (a calendar's LAST-MODIFIED, the Events Calendar
  plugin's modified time, JSON-LD's dateModified), and only when that's
  after Toran's previous read. The middle wait and the wait nine in ten
  are within are shown.

Toran admins see all this on a new **Accuracy** page (`/ops/accuracy`):
by where events came from (websites published straight away, websites
checked first, posters and messages, visitors), by detail, and by mandir,
over the last 30, 90 or 365 days. `lib/accuracy.ts` does the sums and is
tested on its own.

## Consequences

- Nothing here says who checked or corrected anything (decision 0006):
  only which details, on which event.
- Claims checked before this change have no record of what was read;
  they're shown as "can't be told", not counted either way.
- "As read" for an event put live straight from a website means nobody
  has corrected it _so far_. Committees don't look at every event, so
  this is an upper bound; the fixed test set (next) measures accuracy
  against known right answers.
- Speed can only be measured for websites that say when they changed an
  event. For the rest, Toran's nightly read is the measure: within a day.
