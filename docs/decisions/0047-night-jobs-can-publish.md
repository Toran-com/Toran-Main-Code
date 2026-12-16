# 0047. The night jobs can publish events, and say when they can't

Date: 2026-12-16
Status: Accepted

## Context

From the first night Toran read mandirs' websites by itself, its night
jobs added no events on the live site. The morning email said "0 events
added" every day, and it said that about three different fixes (decisions
0044 to 0046). The website job read about 80 websites a night, and Toran's
own reader finds events on 11 of them: 163 on one, 44 on another. None went
on. The review queue filled with 123 website events and about 300 AI
reads, while 75 of 106 mandirs showed no events at all.

The cause was one database permission. Adding or changing an event fires a
trigger (`stamp_event_confirmation`) that calls `is_mandir_admin`. Postgres
checks the caller may run that function even when the trigger doesn't need
it. On the live project the night jobs' key (the service_role) is given
only what migrations grant it, and no migration granted it any function.
So every event the night jobs tried to add or change was refused with
"permission denied for function is_mandir_admin". That covered the website
sync, publishing what waits in the queue, and the AI's auto-posting.
Events only went on when a person pressed Publish, because people sign in
as `authenticated`, which may run it.

Three things hid it:

- A local database gives the service_role every function by default, so
  every test passed. 20261207100000_robot_grants.sql fixed the same gap
  for tables, but not for functions.
- The code dropped the database's refusal. The sync skipped the event, and
  publishing from the queue counted it as "left".
- An AI read whose post was refused was marked "may already be on your
  page", a doubt for a person. That's what most of the held reads were.

A second problem made it worse. When the AI held a copy of an event and
the website listed the same event as data, the sync skipped the website's
listing because a copy was waiting. Neither ever went on.

## Decision

1. The service_role may run every function in `public`, now and later
   (20261216100000_robot_function_grants.sql). It's the server's own key,
   used only on the server, and passes row level security anyway.
2. `supabase/roles.sql` takes away a local database's automatic grants to
   the service_role before the migrations run. Local and CI databases then
   give the night jobs exactly what the live project does. A missing grant
   now fails the database tests and the end-to-end tests. Without (1),
   the website, daily times and robot tests fail.
3. Nothing a night job writes fails quietly. Saving or changing an event
   returns what the database said. The website job counts what was
   refused, in the sync and in publishing from the queue, and keeps the
   first reason. The morning email puts "The database refused N events
   Toran tried to add or change: …" under "Needs you".
4. A post refused for any reason other than a doubt about the event (a
   possible copy, or a cancelled event) isn't marked as a look-alike. It
   waits with nothing holding it and is tried again.
5. Each night the queue job (decision 0046) also tries again the AI's reads
   of mandirs' websites that wait only as look-alikes, or for nothing. It
   runs after the website's own events, through the same checks as
   Publish, so a possible copy of something listed still waits for a
   person.
6. When a mandir's website lists an event as data and the AI holds a copy
   of it, the website wins. The event goes on as the website gives it, and
   the AI's copy is closed as that event, marked confirmed by the website.

## Consequences

- On the first night after this is merged, the 123 waiting website events
  should go on. So should each linked website's events that were never
  added, and most of the AI's held reads.
- A night the database refuses anything says so the next morning, with
  the reason.
- The service_role can call any function, including ones written for
  signed-in people. It already bypasses row level security, so it can't do
  anything new.
