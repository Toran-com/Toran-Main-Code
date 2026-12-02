# 0039. When two sources give the same event, post it; when they differ, show both

Date: 2026-12-02
Status: Proposed

## Context

The same event often reaches Toran more than once: from the mandir's
website, a poster forwarded by email or WhatsApp, a printed poster Toran
types up, a visitor, and the committee. Until now Toran used that only to
avoid listing an event twice (decision 0017). An event that two sources
gave exactly alike still waited for a person, and one they gave on
different days could go on the page twice, once on each day.

Dates and times are what Toran's AI gets wrong most often (decision
0038). A second source giving the same date and time is the strongest
check Toran can make on them. Milan agreed on 2 December 2026 to use it.

## Decision

**Agreement (`lib/agreement.ts`).** When a source gives exactly what a
_different_ source is waiting with in the review queue (the same name,
however it's spelled or written, the same day, and the same start time, or
both all day), Toran posts the waiting copy straight away, as its own
(not confirmed by the mandir), and records which source confirmed it
(`event_claims.confirmed_by`). This works both ways: a poster read after
the website's copy is queued, and a website or calendar check after a
poster's copy is queued.

- A website's events and the words on its own pages are one source, not
  two.
- Agreeing settles only the checks about the date and time (the weekday,
  an unusual time, morning or evening, the festival's date). A copy that
  waits because its date has passed, it says it's cancelled or moved, it
  may already be listed, another version disagrees, or it's like events the
  committee takes down, still waits.
- It follows the same switches as Toran's own posting (decision 0038):
  `AI_AUTO_POST=off` stops it, and so does a mandir's pause after
  mistakes. What it posts counts towards that pause, appears under
  **Posted by Toran** saying which two sources agreed, and is counted on
  /ops/accuracy.

**Disagreement.** An AI read that gives an event Toran already knows
(listed, or waiting) under the same name within 3 days on another date, or
with exactly the same name at a time more than half an hour away on the
same day, waits with the reason "another version of it gives a different
date or time", unless something named alike on its own day agrees with it.
Repeating events aren't compared by date (a weekly satsang is on many
days). Any item in the review queue, however it arrived, shows the other
versions beside it, so the reviewer can see which is right, and isn't
offered for publishing several at a tick.

## Consequences

- Events confirmed by two sources reach families without anyone pressing
  Publish, even for a mandir whose website hasn't yet earned trust, and
  even before the AI key is added (a printed poster Toran types up, or a
  visitor's report, can be confirmed by the website).
- Fewer events appear twice on nearby days because a poster and a website
  disagreed.
- A one-off event with the same name as another a few days away (a
  bhajan evening two Saturdays running, listed one by one) waits to be
  checked. That's the safe side: it was checked before decision 0038 too.
- No personal data is involved: only event details are compared.
