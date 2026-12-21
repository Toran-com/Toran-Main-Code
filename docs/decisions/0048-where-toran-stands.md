# 0048. The morning report leads with where Toran stands

Date: 2026-12-16
Status: Accepted

## Context

The morning email (decision 0041) reported what the night's jobs said they
did, as each job counted it. For weeks it said "0 events added" while the
jobs couldn't save anything (decision 0047). It also didn't say whether
families were finding more. "Added" counted only what the website job
logged, not posters and pages the AI posted. Nothing said how many mandirs
had events at all (31 of 106) or how much was stuck in the review queue
(about 460 items).

Each mandir's failing website was also listed twice, once as its website
and once as its connected website, since both are read from one address.

## Decision

The morning email and /ops/autopilot start with **Where Toran stands**,
read from the events and the queue themselves rather than from the jobs'
own counts:

- how many of the mandirs families can see have an upcoming event with a
  time, and how many such events there are (a repeating event once).
  Festival names and calendar days with only a date are counted apart
  (changed 21 December 2026: counting them, coverage read 38 to 40 of 106
  mandirs when 25 had something with a time to go to);
- how many events went live in the last day: found by Toran (from a
  website, or a poster or page), and added by mandirs and visitors
  themselves;
- what waits for a person in the review queue: from websites' data, read
  by the AI, and sent in by people.

The subject says the same: "Toran: 41 events went live, 38 of 106 mandirs
have events, nothing needs you". Each morning's figures are kept with the
autopilot's run (job_runs), so they can be followed over time.

A mandir's website that can't be read is listed once.

## Consequences

- If the jobs say they added events and none reach families, or the
  reverse, the email shows it the same morning.
- The coverage figure, mandirs with events, is the one to watch. It's what
  families notice.
