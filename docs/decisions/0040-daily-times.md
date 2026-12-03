# 0040. Take a mandir's daily times from its own website, and put them on by itself

Date: 2026-12-03
Status: Proposed

## Context

What families look for most on a mandir's page is when it's open and when
the aartis are. Each mandir page has opening and aarti times, and each
aarti becomes a daily event in What's on (`lib/aarti-events.ts`), but a
committee has to type them in, and few mandirs have a committee on Toran
yet.

Most mandir websites give these times, often in the footer or on a
"Timings" or "Darshan" page. Of the 74 mandir websites in Toran's list on
3 December 2026, 68 could be reached and 51 wrote out times like "Open:
08.00am – 02.00pm & 05.00pm – 09.00pm" or "Mangla aarti 7:30am". Toran
didn't read them: until now it only read event data, and only read a
site's words with AI once a committee had connected it (decision 0037).

Milan asked on 3 December 2026 for Toran to read these times and put them
on mandirs' pages by itself, without waiting for a committee: "it is one
less thing for them to add", and a fuller What's on is welcome.

## Decision

**Every listed mandir's website is looked at for its times**, connected or
not, a dozen a night, longest ago first (`/api/cron/times`,
`lib/daily-times-run.ts`):

- its home page and up to two linked pages that look like they give times
  ("Timings", "Darshan", "Visit"), politely, as a website check is;
- only the parts of their words around talk of aartis, darshan and opening
  times are kept (footers included), without email addresses or phone
  numbers (decision 0006);
- they're read with AI (the page model, `PAGE_TEXT_MODEL`) only when they
  write at least two times of day, only when the words have changed since
  last time (a hash is kept, not the words), and only within the month's AI
  budget, which this shares with page reading (decision 0037).

**What passes Toran's checks goes on the mandir's page straight away**
(`lib/daily-times.ts` `cleanTimes`): every time must be written on the
page; opening before closing; at most two sessions a day that don't
overlap; at most six aartis with short names; nothing when the words cover
several mandirs and the AI can't tell which are this one's; regular weekly
times only, never a festival's. The aartis become daily events in What's on
as a committee's do. A later read that finds less never takes anything off.

**A person's times always win.** Toran only fills in a mandir whose page has
no times, or whose times it took from the website before (`times_from`).
The mandir's public page says "Taken from the mandir's own website", and its
committee is told on its details. Once a person changes the times (the
committee, or Toran's admin), they're theirs, and Toran doesn't look again
(a database trigger, so it holds however they're saved).

## Consequences

- Most mandir pages get opening and aarti times with no work from anyone,
  and What's on gets each mandir's daily aartis.
- This reads mandirs' public pages with AI before they've joined, which
  decision 0037 didn't. It's limited to their regular times, which they
  publish for exactly this reason, and a mandir can change or remove them
  by claiming its page.
- It costs a few pence a site, once, then only when a site's times page
  changes: about £1–2 to read every site the first time, under the same
  monthly cap as page reading.
- A website that's out of date gives out-of-date times. The page says where
  they came from, and that times differ on festival days.
