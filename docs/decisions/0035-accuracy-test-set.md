# 0035. A fixed test set of real mandir websites, scored on every change

Date: 2026-11-29
Status: Proposed

## Context

Toran reads mandirs' websites every night and puts what it finds on their
pages (decisions 0032, 0033). The only way to know it reads them _right_,
and that a change to the readers doesn't quietly make them worse, is to
test against real websites with the right answers written down. The
unit tests use made-up examples, which can't catch a real site's quirks.

Decision 0034 measures accuracy from what people correct, which only
shows what they notice. This measures it against known answers.

The repository is public, so copies of mandirs' websites can only go in
it if they hold nothing personal. Milan chose: event data only.

## Decision

**The set** (`tests/fixtures/accuracy/sites/`): all 75 mandir websites
Toran knows, saved on 29 November 2026 by `scripts/accuracy-capture.mts`.
The script reads each one exactly as the nightly check does, keeping
every answer, cut down (`tests/accuracy/scrub.ts`) to:

- pages: only the tags and attributes Toran reads (links, frames,
  scripts' and style sheets' addresses, the generator tag, structured
  event data). No page text, link words, pictures or alt text;
- calendars, events plugins and feeds: only the fields Toran reads.
  Descriptions keep only the times written in them (Toran reads a start
  time from one when a listing gives none); organisers, attendees,
  performers and contact details go;
- email addresses (a Google Calendar's id is one) become made-up ones,
  the same each time; phone numbers go, even inside web addresses;
- events that ended before the day go.

A check (run when the set is saved) reads each cut-down copy and the
copy as it came, and they give exactly the same events.

**The answers** (`tests/fixtures/accuracy/answers/`): every date each
event happens on in the six months after the day, with its time, end,
place and price, worked out by `scripts/accuracy-answers.py`. It's
written separately from Toran's readers, with a different calendar
library (Python's `icalendar` and `recurring-ical-events`), so a mistake
in Toran's reading can't hide in its own answers. It writes down what a
careful person would: an event listed in two places is one; one over
several days is on each of them; notes on when to end a fast aren't
events; midnight means no time given. Some were checked by hand against
the websites' own pages.

**The test** (`tests/unit/accuracy-set.test.ts`) reads every saved
website offline, as if it were the day it was saved, through Toran's real
readers and its real publishing steps (one repeating event for listings
week by week, copies made one, dates as the event form works them out),
and scores, overall and for each site:

- **found**: of the dates on the website, how many Toran shows;
- **right**: of the dates Toran shows, how many are on the website, once;
- **end, place, price**: of the dates found, how many say them right.

It fails if any score is lower than when they were last written down
(`tests/fixtures/accuracy/scores.json`). A change that does better
writes the new scores down (`UPDATE_ACCURACY=1`).

## Consequences

- The first run found four mistakes in Toran's reading, now fixed:
  - an event over several days (Bhaktivedanta Manor's month-long book
    marathon) showed only its first day, or not at all once begun; it's
    now on every day ("every day until");
  - a calendar event that repeats in a way Toran can't show (once a
    year: ISKCON Leicester's "Radha Madhava Installation Day") was left
    out; it now goes on at its next date;
  - notes in brackets on when to end a fast ("(Fast till noon) for …")
    went on as events;
  - when a site listed one event twice, details only one copy gave (a
    start time) were lost.

  Before: 189 of 218 dates found (86.7%), 189 of 198 shown right
  (95.5%). After: 218 of 218, and 218 of 218. On the 65 websites with no
  events Toran can read, it shows none.

- Only four of the 75 websites publish events Toran can read today; the
  set grows as Toran learns to read more (page text, Wix sites) and
  should be saved again then, with new answers.
- The saved websites date: Toran is scored as if it were 29 November
  2026, so the test doesn't change as time passes.
- Posters aren't in the set: forwarded posters are committees' own, so
  their accuracy is measured from real use (decision 0034).
