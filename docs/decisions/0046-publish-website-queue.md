# 0046. Upcoming website events in the queue are published each night

Date: 2026-12-12
Status: Accepted

## Context

Decision 0044 had the website job publish a waiting event only when it
found the same event on the website again. That didn't empty the queue. On
12 December the job read 71 websites, linked 9 more, and published nothing,
while the review queue still held a few hundred events from mandirs’
websites, many of them still to come. They were found by the nightly
website check, which queues for a person, before Toran linked those
websites (decisions 0042 and 0045). Milan asked for the upcoming ones to go
on.

## Decision

Each night, before reading websites, the website job publishes every
waiting item that meets all of these:

- an earlier website check put it there (`from: "website"`, not an AI read);
- it's pending, with nothing holding it (no `wait_reasons`);
- its date is today or later;
- it belongs to a mandir whose linked website publishes straight away
  (`auto_publish`).

It's published as Toran's own (`reviewPoster(…, "auto")`), not as confirmed
by the mandir. It goes through the same checks as a person pressing
Publish:

- a sure copy of a listed event is merged into it;
- a possible copy stays in the queue for a person.

Each event published is logged in `autopilot_actions`, so the committee
sees it in "What Toran did for you" and can take it off. The morning email
counts these events.

There's a limit on each run (`lib/website-queue.ts`: 300 items, 90
seconds). What's left is tried again on the next run, and the job runs
twice a night.

## Consequences

- The upcoming part of the backlog goes on within a night, rather than
  waiting for each website to list the same event again.
- Past events stay in the queue for a person to discard. So do posters,
  messages, AI reads and anything held for a reason.
- A committee that checks each event first (`auto_publish` off) keeps
  getting them in its queue.
