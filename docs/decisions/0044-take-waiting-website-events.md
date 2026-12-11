# 0044. Website events already waiting go on by themselves

Date: 2026-12-09
Status: Accepted

## Context

Before Toran linked every mandir's website (decision 0042), the nightly
website check (`lib/website-claims.ts`) looked at a dozen unlinked mandirs'
websites a night and put what it found in the review queue for a person.
Over the weeks, a few hundred events built up there.

Once Toran linked those websites, the website job read them every night.
When it found an event already waiting in the queue, it counted it as known
and skipped it (`planSync`: "waiting to be checked"). So an event in the
queue never went on unless a person published it. The first full night read
76 websites and added nothing, with about 260 events waiting.

## Decision

When a website's events go on straight away (`auto_publish`, the default),
the website job publishes an event that's already waiting in the queue,
instead of skipping it, if the queue item meets all of these:

- an earlier website check put it there (`from: "website"`);
- it's still pending;
- nothing holds it for a person (no `wait_reasons`).

It's published as Toran's own (`reviewPoster(…, "auto")`), not as confirmed
by the mandir. It goes through the same checks as a person's "Publish", so
it's never listed twice. From then on the job follows it like any event it
added, and it appears in "What Toran did for you".

Posters, messages and AI reads that wait for a reason stay in the queue for
a person, as before.

## Consequences

- The backlog empties as each linked website is read. Events still listed on
  a website go on; ones the website no longer lists, mostly past events,
  stay in the queue to be discarded.
- A committee that checks each event first (`auto_publish` off) still gets
  them in the queue.
