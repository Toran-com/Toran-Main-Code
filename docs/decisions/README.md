# Decision log

One short file per decision that would be hard to reverse. Write it before
building, so the reasoning is on record when someone asks "why did we do
it this way?" a year later.

## How to add one

Copy `template.md` to the next number (`0007-short-title.md`), fill it in,
and add it to the list below. Status is Proposed until both of us agree,
then Accepted. Never edit an accepted decision to change it; write a new one
that replaces it and mark the old one Superseded.

## Decisions

| No.  | Decision                                                                                                           | Status             |
| ---- | ------------------------------------------------------------------------------------------------------------------ | ------------------ |
| 0001 | [Record decisions in this folder](0001-record-decisions.md)                                                        | Accepted           |
| 0002 | [One web app, no native apps for v1](0002-one-web-app.md)                                                          | Proposed           |
| 0003 | [TypeScript, Next.js, Supabase and Vercel](0003-tech-stack.md)                                                     | Proposed           |
| 0004 | [Events are sourced claims, not plain facts](0004-events-as-claims.md)                                             | Proposed           |
| 0005 | [Mandirs send us events; no social media scraping](0005-no-social-scraping.md)                                     | Proposed           |
| 0006 | [Collect the least personal data possible](0006-data-minimisation.md)                                              | Proposed           |
| 0007 | [Set up as a limited company](0007-limited-company.md)                                                             | Superseded by 0021 |
| 0008 | [Personal WhatsApp number for the pilot, company number before automating](0008-whatsapp-number.md)                | Accepted           |
| 0009 | [Database changes only through migrations; one project until launch](0009-database-changes.md)                     | Proposed           |
| 0010 | [Login by emailed link; admins need an authenticator app](0010-login.md)                                           | Proposed           |
| 0011 | [A map of mandirs with Leaflet and OpenStreetMap](0011-mandir-map.md)                                              | Proposed           |
| 0012 | [Every event has its own page and address](0012-event-pages.md)                                                    | Proposed           |
| 0013 | [Volunteers take seva slots without giving a name](0013-seva-slots-without-names.md)                               | Proposed           |
| 0014 | [Committees invite colleagues themselves, by email address](0014-committee-invites.md)                             | Proposed           |
| 0015 | [Count visits with Toran's own counter, not an analytics service](0015-own-visit-counter.md)                       | Proposed           |
| 0016 | [A nightly job, run by Vercel Cron with the database's secret key](0016-nightly-job.md)                            | Proposed           |
| 0017 | [One copy of each event: same, maybe or different, with a database safety net](0017-one-copy-of-each-event.md)     | Proposed           |
| 0018 | [Claude reads poster photos and PDFs into events, which a person checks](0018-reading-posters.md)                  | Proposed           |
| 0019 | [A real street map from OpenFreeMap, and a mandir finder like a shop finder](0019-street-map.md)                   | Proposed           |
| 0020 | [A Log in for everyone, and family accounts built but switched off](0020-family-accounts.md)                       | Proposed           |
| 0021 | [Toran is run by Milan Patel as a sole trader](0021-sole-trader.md)                                                | Accepted           |
| 0022 | [Count follows and asks to post, as totals, to show committees what their page brings](0022-followers-and-asks.md) | Proposed           |
| 0023 | [Email each committee member monthly, with a link to stop it](0023-monthly-committee-email.md)                     | Superseded by 0030 |
| 0024 | [Phone notifications from followed mandirs, without an account](0024-phone-notifications.md)                       | Proposed           |
| 0025 | [Families ask a committee about pujas and bookings by email, not kept](0025-requests-to-mandirs.md)                | Proposed           |
| 0026 | [Live now is worked out on the phone, from the events mandirs list](0026-live-now.md)                              | Proposed           |
| 0027 | [Committees say what language an event is in, from a fixed list](0027-event-languages.md)                          | Proposed           |
| 0028 | [Email whoever adds an event that it's live, with a WhatsApp button](0028-event-live-email.md)                     | Proposed           |
| 0029 | [Tell committees about seva places by email: each evening, and when a seva fills](0029-seva-emails.md)             | Proposed           |
| 0030 | [Email committees weekly, with last week drawn as pictures](0030-weekly-committee-email.md)                        | Proposed           |
| 0031 | [Committees forward posters to their mandir's own Toran email address](0031-forward-to-toran.md)                   | Proposed           |
| 0032 | [Committees connect their own website with one button (and a key for developers)](0032-events-api.md)              | Proposed           |
| 0033 | [A connected website and the mandir's page stay in step, and trust is earned](0033-website-sync.md)                | Proposed           |
| 0034 | [Measure accuracy from what people correct, and how soon websites' changes arrive](0034-accuracy.md)               | Proposed           |
| 0035 | [A fixed test set of real mandir websites, scored on every change](0035-accuracy-test-set.md)                      | Proposed           |
| 0036 | [Read Wix sites' events from the data Wix sends with each page](0036-wix-events.md)                                | Proposed           |
| 0037 | [Read dates written on websites' pages with AI, when they change, within a monthly limit](0037-page-text.md)       | Proposed           |
| 0038 | [Post what Toran's AI reads straight away when its checks pass, and learn from corrections](0038-auto-post.md)     | Proposed           |
| 0039 | [When two sources give the same event, post it; when they differ, show both](0039-source-agreement.md)             | Proposed           |
| 0040 | [Take a mandir's daily times from its own website, and put them on by itself](0040-daily-times.md)                 | Proposed           |
| 0041 | [Toran watches its own automatic updates and tells its admins](0041-autopilot.md)                                  | Proposed           |
| 0042 | [Toran reads every listed mandir's website and puts its events on](0042-read-every-website.md)                     | Proposed           |
| 0043 | [An outreach kit: each mandir's numbers, and a message ready to send](0043-outreach-kit.md)                        | Proposed           |
| 0044 | [Website events already waiting go on by themselves](0044-take-waiting-website-events.md)                          | Accepted           |
| 0045 | [Toran links committees' websites too, unless they say stop](0045-link-claimed-websites.md)                        | Accepted           |
| 0046 | [Upcoming website events in the queue are published each night](0046-publish-website-queue.md)                     | Accepted           |
| 0047 | [The night jobs can publish events, and say when they can't](0047-night-jobs-can-publish.md)                       | Accepted           |
| 0048 | [The morning report leads with where Toran stands](0048-where-toran-stands.md)                                     | Accepted           |
| 0049 | [Calendar days come off What's on, and special events come first](0049-calendar-days-and-daily-aarti.md)           | Accepted           |
| 0050 | [Toran's pages are open to search engines](0050-open-to-search-engines.md)                                         | Accepted           |
| 0051 | [Say when AI reading stops, and why](0051-say-when-ai-reading-stops.md)                                            | Accepted           |
| 0052 | [A new look: "Aarti skies"](0052-aarti-skies.md)                                                                   | Accepted           |
| 0053 | [New type and icons, drawn things, and pictures that move](0053-type-icons-and-movement.md)                        | Proposed           |
