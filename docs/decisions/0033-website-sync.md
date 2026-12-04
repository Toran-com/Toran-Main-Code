# 0033. A connected website and the mandir's page stay in step, and trust is earned

Date: 2026-11-28
Status: Proposed

## Context

"Connect your website" (decision 0032) added a website's new events, but
it didn't follow the website after that. A time changed or an event
cancelled there stayed wrong on Toran, and a renamed event was added a
second time. Repeating calendar events (a weekly aarti) were read only at
their first date, so most were missed. End times, places and prices were
dropped. And events went live without a check by default before Toran had
shown it reads a mandir's website correctly.

Milan's aim is a solution mandirs barely have to touch, and that's
accurate enough to trust.

## Decision

Toran remembers which of its events each website event became, by the
website's own id for it (a calendar's UID, an events plugin's id, an event
page's address; failing those, its name and date). On every read
(`lib/website-sync.ts`):

- **New events** are added, or wait for the committee to check.
- **Changed events** (time, date, name, details, how they repeat) are
  changed on Toran too: the same event, keeping its page and links.
- **Events gone from the website** are cancelled after two reads in a row
  (one bad night doesn't empty a page), and come back if the website
  lists them again.
- **The committee wins**: an event they've changed on Toran since Toran
  last wrote it isn't changed or cancelled by the website.
- **No copies**: an event the committee already added is taken over; one a
  website lists twice (its events plugin and its calendar feed) is one;
  an event whose id the website changes is followed under its new id,
  not cancelled.
- **Repeating events** in calendars become Toran repeating events (daily,
  weekly, fortnightly, the nth or last weekday of the month, some days of
  the week), from their next date, with the dates they skip; patterns
  Toran can't show aren't guessed at. Ones without an end are renewed
  before their year runs out.
- **Events listed date by date** (every Sunday's love feast as its own
  listing, as many websites do) become one repeating event, when three or
  more listings with the same name at the same time follow one of those
  patterns (at most one in four of its dates missed out, and those dates
  skipped), until the last date the website lists. Dates Toran followed
  one by one before are folded into it. Dates that follow no pattern (an
  ekadashi follows the moon) stay separate events. `lib/website-series.ts`.
- **Details**: end times, places (not the mandir's own address) and prices
  and booking links, where the website gives them.
- **Safety**: a read with far fewer events than last time, or a website
  that's down, cancels nothing, and the committee's card says so. At most
  250 changes in one read.

**Straight away by default.** "Put the events your website lists on
Toran straight away" starts ticked when a committee connects its
website (December 2026): most committees want their events up with no
more work, and each one they can fix or take down afterwards. A
committee that unticks it gets the earned trust below.

**Trust is earned.** A connection that checks first: the website's new
events wait under "Posters waiting for you", with everything the website
said (how they repeat, when they end, where, the price). Each one the committee
publishes just as Toran read it counts; one they turn down or change
starts the count again. After ten in a row, Toran publishes the website's
new events straight away, and the card says so. A committee can choose
either way for itself, and then Toran doesn't change it. Changes and
cancellations of events already published always follow the website.

## Consequences

- Tried on the four mandir websites that publish their events as data
  (ISKCON Birmingham's Google Calendar, ISKCON Leicester's, Bhaktivedanta
  Manor's events plugin and calendar, London Sree Ayyappan Temple's
  events feed): every event went on in one read, and reading again
  changed nothing. Bhaktivedanta Manor lists many events twice, and each
  went on once. Its six Sunday Love Feasts became one weekly event, as
  did ISKCON Birmingham's three Saturday Harinams and the Ayyappan
  Temple's three nights of Saraswathi Pooja; its moon-dated fasts and
  Bhaktivedanta Manor's on-and-off Thursday concerts stayed as dates.
- A website the committee edits is the source of truth for what Toran took
  from it, except where the committee has since changed the event on
  Toran.
- Toran keeps, per event it follows, the website's id for it, a hash of
  what the website said, when Toran last wrote it and how many reads it's
  been missing. No personal data.

## Later: taken off stays off (4 December 2026)

An event the committee took off their page was added again on the next
read if the website still listed it. Now one the committee took off since
Toran last wrote it stays off, like their other changes (decision 0041).
One Toran itself took off, such as a merged copy, is still added again.
