# 0041. Toran watches its own automatic updates and tells its admins

Date: 2026-12-04
Status: Proposed

## Context

Toran keeps mandirs' pages up to date by itself every night: it reads
their calendars and websites (decisions 0032, 0033), reads posters and
pages with AI (0037, 0038) and takes their daily times from their websites
(0040). Each job keeps a summary of its run in `job_runs`, but nobody looked
at them unless something seemed wrong.

On 4 December 2026 the daily times job's first night showed why that isn't
enough: it ran, looked at no mandirs, and reported success. It was only
found because Milan asked how it went. A system that runs on its own has to
notice when it goes wrong and say so.

## Decision

**The autopilot page** (`/ops/autopilot`, `lib/autopilot.ts`) shows, for
each automatic job, when it last ran, what it did in a sentence, and any
warning: a job that has stopped, a job that ran and did nothing it should
have (no mandirs looked at, no connected websites read), reads that
failed, the month's AI budget running out, emails that couldn't be sent.
It also lists every mandir whose website, connected website or calendar
can't be read, and since when (`failing_since`, kept by the database
whenever a read's outcome is saved). The three jobs that update pages can
be run again from the page ("Run now"), but not within ten minutes of
their last run.

**The morning look** (`/api/cron/autopilot`, 05:40 UTC, after the night's
jobs, the second website run included) emails `ADMIN_ALERTS_TO` a report
every day: what Toran did by itself in the last day (websites read and
linked, events added, changed and cancelled, times taken, events still
waiting to be checked), how each job that updates pages went, this month's
AI spending, and what needs a person: a job that updates pages and has
stopped or never run, every warning, AI spending at 80% of the month's
limit, and a source failing for seven days or more. It used to be sent
only when something new needed a person; since Toran fills mandirs' pages
by itself (decision 0042), a quiet night is worth seeing as quiet, so it
goes every morning. Each look is kept in
`job_runs` as `autopilot`.

**What Toran did for you.** On each committee's page, one list shows
every change Toran made to it by itself in the last two weeks: what its AI
posted (decision 0038), events it added, changed or cancelled to follow
the website, and times it took from the website (`autopilot_actions`,
`lib/what-toran-did.ts`). Each can be fixed, and undone: an added event
taken off, a cancelled one put back, the times taken off. What the
committee undoes stays undone: the website sync leaves an event the
committee took off as they made it, as it already did for their other
changes, and times a person takes off are marked declined so Toran
doesn't fill them in again.

## Consequences

- A job that fails, or quietly does nothing, is known the next morning
  without anyone checking Supabase.
- Websites that have moved or closed come up by themselves, a week after
  they stop working.
- Committees can see, and reverse, everything Toran does to their page,
  which is what makes it safe for Toran to do it by itself.
- The emails name mandirs and jobs, never people (as decision 0006 and the
  claim alerts).
- Jobs that only send messages (the weekly emails, the seva round-up,
  phone notifications) aren't expected to have run until they're set up,
  so "not run yet" for them is shown but not emailed.
