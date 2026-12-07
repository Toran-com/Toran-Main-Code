# 0043. An outreach kit: each mandir's numbers, and a message ready to send

Date: 2026-12-06
Status: Proposed

## Context

Toran now fills a mandir's page by itself before its committee joins: its
events and times from its own website (decisions 0040, 0042). The pitch to
a mandir is strongest with its own numbers: "Toran lists 14 of your events
and 300 people looked at them" rather than "Toran could list your events".
Those numbers were only on the committee's own Numbers page, after joining.
Milan (who reaches mandirs himself, by WhatsApp, email and visits) asked on
6 December 2026 for a kit to do it from. Toran sends nothing to mandirs by
itself: that stays Milan's choice, message by message.

## Decision

**/ops/outreach** lists every mandir with no committee yet, those Toran
already does most for first (upcoming events, then views, then families
asking), with their numbers: upcoming events (and how many came from their
website), views of their page and events in the last 30 days, followers,
families who asked for them, and whether their times are shown
(`public.outreach_numbers`, for Toran admins with the second factor only;
counts only, as the Numbers page has them).

Each mandir's pitch (`/ops/outreach/<slug>`) has a WhatsApp message and an
email ready to copy or open, and a one-page A4 sheet to print and leave at
the mandir with a QR code for its committee to join with the mandir
already chosen. Every sentence is only said when it's true
(`lib/outreach.ts`): a mandir with no events is told its page is ready for
them, never "0 events".

**How Toran is doing** (`/ops/growth`, `lib/growth.ts`): the last seven
days against the seven before, for Toran's team and to quote to mandirs
and partners: families' views, calendar adds and shares; mandirs on
Toran, run by their committee, with their website read, with events coming
up and with their times shown; events coming up, and added that week by
Toran from websites and posters against by people; the autopilot's changes
and the month's AI spending; the five mandirs to approach next; and the
same as text to copy.

## Consequences

- Inviting a mandir takes a minute, with its own numbers.
- Nothing is sent by Toran: the admin chooses who gets what.
- The numbers are the same counts committees see on their Numbers page;
  no visitor is identified.
