# 0037. Read dates written on websites' pages with AI, when they change, within a monthly limit

Date: 2026-11-30
Status: Proposed

## Context

Some mandir websites write their dates out for people ("Diwali on 8
November, 6.30pm") with no event data behind them, so Toran's readers
(decisions 0032, 0036) find nothing there. In the survey of 75 websites,
8 were like this. Reading words like these needs AI, which costs money
each time, and the AI can be wrong.

Milan agreed (30 November 2026): a hard monthly limit of £10 to start, a
page read again only when it changes, what's read always checked by the
committee, and the cheapest model that reads the real pages right.

## Decision

- **Which pages.** Only on a connected website (the committee's choice),
  only when the nightly check finds no events Toran can read any other
  way, and only pages that name at least two dates: up to three a site
  (`texts` from `checkWebsite`).
- **What's sent.** The page's own words, without its menus, header,
  footer or scripts, with email addresses and phone numbers taken out,
  and at most 8,000 characters (`pageWords`). Claude is told, as for
  posters, to leave out names (decision 0006).
- **Only when it changes.** Toran keeps a hash of each page's words in
  `website_reads.text_hash` (never the words) and reads a page again only
  when the hash changes. A failed read is tried again the next night.
- **A hard monthly limit.** Each read's cost (from the tokens it used and
  the model's price) goes in `ai_spend`. Before each read, Toran checks
  the most one read could cost still fits under the month's limit
  (`ai_budget`, £10 to start); if not, it stops reading pages until the
  1st. Toran admins see the month's spending and change the limit on
  /ops/websites.
- **Always checked.** What's read waits under "Posters waiting for you"
  (`queueRead`), like any poster read by AI: never published by itself.
  (Since decision 0038, an event read well is posted straight away.)
  As with the website's posters, the committee turning one down starts
  its earned-trust count again (decision 0033).
- **The committee can say no.** The same setting as for posters ("Read
  the posters, patrikas and dates written on it too") turns it off.
- **The model.** `PAGE_TEXT_MODEL` (Opus 5.5 until chosen). Once the key
  is set, `scripts/page-text-trial.mts` reads the real websites with
  Haiku 5.5, Sonnet 5.5 and Opus 5.5 and prints what each found and cost;
  the cheapest one that reads them all right is chosen.

## Later: weekly programmes, and pages in one form (3 December 2026)

Checking all 74 mandir websites by hand with Milan showed pages Toran
skipped that families would read as a programme:

- **Weekly programmes.** "Hanuman Chalisa: every Saturday 1:30 pm" names
  no dates, so the page wasn't read. A page that sets out a weekly
  programme (a day of the week with a time, twice, or once after
  "every") is now read too, and the AI gives such an event once,
  repeating weekly from its next date. Daily times (aartis, opening
  hours) aren't events and are left out.
- **Pages wrapped in one form.** Some sites (ASP.NET) put the whole page
  inside a form, and forms were left out as search boxes. Only small
  forms are left out now.
- **Google Calendars embedded the older way**
  (`www.google.com/calendar/embed`, as Google Sites do) are read like
  any other embedded calendar (decision 0033).

Together: of the 74 websites, those with events Toran reads directly went
from 5 to 8, those with posters, dates or a programme for AI to read from
42 to 46, and those with nothing found from 20 to 13.

## Consequences

- The 8 websites that only write their dates out can be followed, once
  their committees connect them, at an expected cost of a few pounds a
  month or less, and never more than the limit.
- Nothing happens until `ANTHROPIC_API_KEY` is set in Vercel.
- A page that changes every day (a "today's date" line, a clock) would be
  read every night; the limit still holds, and such a page shows on
  /ops/websites as spending.
- Only page-text reads count towards the limit; poster reading (decision 0018) is counted separately, by how many posters a night.
