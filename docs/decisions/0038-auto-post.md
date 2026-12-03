# 0038. Post what Toran's AI reads straight away when its checks pass, and learn from corrections

Date: 2026-12-01
Status: Proposed

## Context

Until now, every event Toran's AI read off a poster, a message or a
website's page waited for a person to check it before going on a mandir's
page (decisions 0018, 0031, 0032, 0037). That check is now most of the
manual work left. Milan's aim is for mandirs to need practically no manual
input, and he decided (1 December 2026): if the AI read an event well,
post it straight away; and every correction a committee makes should teach
Toran how to read that mandir's posters next time.

The AI's own sense of how sure it is isn't reliable, so "read well" has to
be something Toran can check itself.

## Decision

**Checks (`lib/ai-checks.ts`).** An AI read goes on the page straight away
only if all of these pass; otherwise it waits for the committee, as before,
saying why:

- its date is from today to about a year ahead;
- if no year was written with its date (the AI is asked), it isn't most
  of a year away (300 days): a page that lists last month's events
  without a year can otherwise be read as next year's (found comparing
  models on 31 mandir websites, 2 December 2026);
- the weekday written next to its date (the AI is asked for it) matches
  the date;
- its time is between 5am and 11pm, and an evening event (garba, raas,
  sandhya, a night) wasn't read as morning, nor a morning one (mangla,
  prabhat) as afternoon or evening;
- if it's named after a festival with a known date near it, it falls on
  that festival's days, give or take a day;
- it isn't a possible copy of something already listed or waiting
  (decision 0017);
- the poster doesn't say it's cancelled, postponed or moved (the AI is
  asked, and the words are checked too);
- it isn't like events the committee has taken down twice before.

**Posting.** It's published as Toran's own (origin "poster" or "website",
not confirmed by the mandir), the read is marked `auto_published_at`, and
the committee sees it under **Posted by Toran** on their committee page
for two weeks, with **Fix** and **Take down**, and in their weekly email.
Whoever forwarded the poster by email is told which events went live and
which wait. Toran's admins see how many were posted, corrected and taken
down, and why others waited, on /ops/accuracy.

**Learning (`lib/ai-lessons.ts`).** Every AI read keeps what was read
(decision 0034). Comparing it with what the committee published, or with
the event after they fixed it:

- **Lessons**: a mandir's recent corrections (up to 8) are told to the AI
  before it reads that mandir's next poster ("'Sandhya aarti': the start
  time was read as 07:00; the committee changed it to 19:00").
- **Rules**: a correction made 3 times (the same detail, from the same
  value to the same value) is made by Toran itself on later reads, before
  the checks. What the AI read is still kept as read.
- **Held**: events like ones taken down (or discarded) twice always wait.

Only event details are used, never who corrected them.

**Events held every day.** Something held every day across a range of
dates ("Thirupaavai, 16 Dec to 13 Jan", nine nights of garba) is read as
one event, repeating daily to its last day (up to two months), not one
entry a day for the committee to check one by one. If the AI still lists
the same event at the same time on three or more days in a row, Toran
joins them (`joinRuns` in `lib/poster-reader.ts`).

**Safety net (`lib/ai-trust.ts`).** If 2 of the last 5 events Toran posted
for a mandir were corrected or taken down, that mandir's AI reads wait to
be checked again, until the committee has published 5 in a row just as
they were read. `AI_AUTO_POST=off` in Vercel turns posting off everywhere.

## Consequences

- Most well-read events reach families with no one pressing Publish.
- Mistakes can now be seen by families before a committee fixes them. The
  checks, the two-week "Posted by Toran" list, the weekly email and the
  safety net are there to keep that rare and short.
- This replaces "a person checks every AI read before it's published" in
  decisions 0018, 0031 and 0037. Cancellations and changes to events
  already listed still always wait.
- Nothing changes until `ANTHROPIC_API_KEY` is set: without it there are
  no AI reads.
- Lessons sent to Anthropic are event details only (names of events,
  times, places), as the posters themselves are.

## Later: replaying real reads (3 December 2026)

What the page reader (Opus 5.5) really read from 54 pages of mandir
websites on 2 December 2026 is kept as a test
(`tests/fixtures/page-reads/2026-12-02.json`, event data only: each event's
name, date and time). `tests/unit/page-read-replay.test.ts` puts it through
Toran's own handling of an AI read on every change, with no AI call and at
no cost: the answer checked and tidied, day-by-day runs joined, and the
checks deciding what goes on by itself and what waits. The decisions are
kept next to it, so a change that alters any of them shows up for a person
to look at. Milan chose this free replay over re-running the AI on every
change. Only when the instructions given to the AI or the model change is
a real read worth paying for again (about 70p for the same sites), and
then only when Milan agrees.

The first replay found a mistake: "New Year's Eve" on 31 December waited,
taken for the Gujarati New Year. "New Year" in English on its own no
longer counts as the Hindu New Year unless the name says so another way
(Nutan Varsh, Bestu Varas, Gujarati New Year).
