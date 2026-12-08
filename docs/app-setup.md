# App setup: from empty repo to a live "coming soon" page

The plan for step 3 of the build (an empty app that goes all the way to a
live site). It follows decisions 0002 and 0003; if 0003 changes, this
changes with it.

Status (12 Oct 2026): pull request 1 merged and live on Vercel. Pull
requests 2 to 11 are open, each built on the one before; merge them in
order.

## Your to-do list, in order

Everything Claude can't do for you. Each step says where it's explained
below.

1. **Merge the pull requests in order**, #2 first. Wait for each to show
   green ticks after the previous one is merged.
2. **Vercel → Settings → Environment Variables** (pull request 3): add
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   from Supabase → Project Settings → API, for Production and Preview.
   Redeploy.
3. **GitHub → Settings → Secrets → Actions** (pull request 3):
   `SUPABASE_ACCESS_TOKEN`, `SUPABASE_STAGING_PROJECT_REF`,
   `SUPABASE_STAGING_DB_PASSWORD`. Then merged migrations reach the
   database automatically.
4. **Supabase → Authentication** (pull request 4): set the site URL and
   redirect URLs, turn on TOTP, and add yourself as a Toran admin with the
   SQL given there. Set up the email provider (SMTP) before the pilot.
5. **Sentry** (pull request 5): sign up, then add `NEXT_PUBLIC_SENTRY_DSN`
   in Vercel.
6. **Watch** the GitHub repo so uptime and Dependabot emails reach you.
7. **Skim the mandir list** (pull request 7) and try the pages on your
   phone (pull requests 8 and 9).
8. **Read the legal drafts** (pull request 11) before showing Toran to
   anyone outside the pilot committees.
9. **When it's time to go live** on its own database: docs/go-live.md is
   the checklist, in order.

---

## Before we start (you, about 30 minutes)

1. **GitHub organisation.** On github.com: your profile picture → Your
   organizations → New organization → Free plan. Name it after Toran
   (for example `Toran-com`).
2. **New repo** in that organisation: name `Toran-Main-Code`, private, with a README.
   Do not add a .gitignore or licence; the setup creates them.
3. **Give Claude access.** Go to https://claude.ai/connect-github and install
   the Claude GitHub App on the new organisation (choose "only selected
   repositories" → `Toran-Main-Code`).
4. **Accounts, all signed up with Toran's own email (`hello@toran.org.uk`), not personal mail:**
   - Supabase (database and login): create `toran-staging` now, region
     London; create `toran-prod` nearer launch (free projects pause after a
     week without use)
   - Vercel (hosting): connect it to the GitHub organisation, but import
     the project only after pull request 1 is merged. The free Hobby plan is
     for non-commercial use; move to a Pro team (about $20 a month) before
     the pilot launch
   - Sentry (error alerts): free plan
5. Tell Claude: "the repo is Toran-com/Toran-Main-Code". Claude attaches it to this
   session and does the rest.

Never paste passwords or secret keys into the chat. Supabase and Vercel
keys go straight into Vercel's settings; Claude will say exactly which ones.

---

## What Claude builds (about a week of evenings, in pull requests)

### Pull request 1 — the skeleton

```
Toran-Main-Code/
├── app/                    Next.js app (App Router, TypeScript)
│   ├── (public)/           public site: what's on, festivals, digest signup
│   ├── (mandir)/           mandir admin area, behind login
│   ├── (ops)/              Toran admin area, behind login + second factor
│   ├── api/                webhooks (email, WhatsApp later)
│   └── page.tsx            "Toran — coming soon"
├── lib/                    shared code: database client, dates, festivals
├── supabase/
│   ├── migrations/         every database change, numbered, in order
│   └── seed.sql            mandir list and festival dates for a fresh database
├── jobs/                   scheduled work: crawler, digest, reminders
├── tests/                  unit tests (Vitest) and browser tests (Playwright)
├── docs/                   moved from the research repo, decisions included
├── .github/workflows/      automatic checks
├── .env.example            names of every setting, no values
└── README.md               how to run it locally in five commands
```

Tools fixed in this pull request:

| Job             | Tool                                                       |
| --------------- | ---------------------------------------------------------- |
| Language        | TypeScript, strict mode                                    |
| Framework       | Next.js                                                    |
| Styling         | Tailwind CSS, with the colours and type from the prototype |
| Code style      | ESLint and Prettier, run automatically                     |
| Unit tests      | Vitest                                                     |
| Browser tests   | Playwright                                                 |
| Database        | Supabase (Postgres), migrations via the Supabase CLI       |
| Package manager | pnpm                                                       |
| Node version    | pinned in `.nvmrc`                                         |

### Pull request 2 — automatic checks

A GitHub Actions workflow (`.github/workflows/checks.yml`, check name
**Checks**) runs on every pull request and every change to `main`: install,
formatting, lint, type check, unit tests, build, and the browser tests on a
phone-sized screen. It takes about three minutes. If the browser tests fail,
their report is kept for a week under the run's Artifacts.

**Making a failing check block the merge.** GitHub only enforces this on a
private repo with a paid plan (GitHub Team, per user per month; check
github.com/pricing). On the free plan the red cross still shows on the pull
request, so the rule until then is: never merge a pull request that isn't
green. To turn enforcement on once the organisation is on Team:

1. Repo → Settings → Rules → Rulesets → New ruleset → New branch ruleset.
2. Name `Protect main`, Enforcement status **Active**, Target branches
   **Include default branch**.
3. Tick **Restrict deletions**, **Require a pull request before merging**,
   **Require status checks to pass** (add **Checks** and **Vercel**), and
   **Block force pushes**. Save.

Free-plan limits that matter: 2,000 GitHub Actions minutes a month for
private repos, which is roughly 600 runs of this workflow.

### Pull request 3 — the database and three copies of the site

| Copy    | Where                          | Database                                    | When it updates              |
| ------- | ------------------------------ | ------------------------------------------- | ---------------------------- |
| Local   | Your laptop                    | Local Supabase in Docker                    | When you run it              |
| Preview | A Vercel link per pull request | `toran-staging`                             | Every push to a pull request |
| Live    | toran-main-code.vercel.app     | `toran-staging` now, `toran-prod` at launch | Every merge to main          |

What it adds: the `supabase/` folder with the first migration (a `health()`
function), the Supabase client, `/api/health` (200 when the database
answers, 503 when it doesn't or isn't connected), and the **Database**
workflow. Migrations are checked on a fresh database in every pull request
and applied to `toran-staging` on merge (decision 0009).

**Your part, once (about 15 minutes):**

1. **Vercel → project → Settings → Environment Variables.** Add, for both
   **Production** and **Preview**, from Supabase → `toran-staging` →
   Project Settings → API Keys / Data API:
   - `NEXT_PUBLIC_SUPABASE_URL`: the Project URL, `https://<ref>.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the publishable key
     (`sb_publishable_…`; older projects call it the anon key)

   Then Deployments → latest → Redeploy, so the site picks them up.

2. **GitHub → repo → Settings → Secrets and variables → Actions → New
   repository secret.** Add three:
   - `SUPABASE_ACCESS_TOKEN`: Supabase → your avatar → Account → Access
     Tokens → Generate new token (name it `github-toran`)
   - `SUPABASE_STAGING_PROJECT_REF`: the `<ref>` part of the Project URL
   - `SUPABASE_STAGING_DB_PASSWORD`: the database password you saved when
     creating the project
3. Check: after the next merge, the **Database** workflow's "Apply
   migrations" step goes green, and `/api/health` on the live site shows
   `"database":"ok"`.

At launch, create `toran-prod`, add `SUPABASE_PRODUCTION_PROJECT_REF` and
`SUPABASE_PRODUCTION_DB_PASSWORD`, run the Database workflow by hand with
target `production`, and point Vercel's **Production** variables at it.

### Pull request 4 — login and roles

What it adds: login by emailed link (`/login`), the link handler
(`/auth/confirm`), `/account`, log out, and the Toran admin area (`/ops`),
which also needs an authenticator app (decision 0010). Database:
`toran_admins` and `is_toran_admin()`, with pgTAP tests. GitHub runs the
whole login flow, including the authenticator step, against a real local
Supabase on every pull request (the **Login flow** job).

The rule that a mandir admin can only change their own mandir arrives with
the mandirs table in pull request 6.

**Your part, once (about 10 minutes), in Supabase → `toran-staging`:**

1. **Authentication → URL Configuration.**
   - Site URL: `https://toran-main-code.vercel.app`
   - Redirect URLs, add three: `https://toran-main-code.vercel.app/**`,
     `https://*-toran4.vercel.app/**` (preview links) and
     `http://localhost:3000/**`
   - On the live project (`toran-prod`), add only the live address. The
     preview pattern matches any Vercel address ending in `-toran4`, and
     anyone can make one of those, so a login link could be sent to their
     site (docs/security-review.md, finding 2).
2. **Authentication → Multi-Factor** (or Sign In / Providers → MFA): make
   sure **TOTP (authenticator app)** is enabled.
3. Log in once at `/login` with your email, then make yourself an admin in
   **SQL Editor**:

   ```sql
   insert into public.toran_admins (user_id, note)
   select id, 'Milan' from auth.users where email = 'you@example.com';
   ```

   Then open `/ops` and set up your authenticator app.

4. Before the pilot: the login email's settings, in `supabase/README.md`
   ("Login emails"): Toran's own sender through Resend (the built-in one
   lands in junk and only sends a few emails an hour), Toran's email
   template, 24 hours for the link and code, and a higher rate limit.
5. **Authentication → Sign In / Providers → Email**: make sure **Confirm
   email** is on (it is unless someone turned it off). With it off, anyone
   can make an account for someone else's address (docs/security-review.md,
   finding 1).
6. Before the pilot: **Authentication → Rate Limits**, once the email sender
   is connected, raise emails sent per hour to about 100. The limit is for
   the whole site, so at a few an hour anyone could use it up and stop
   committee members logging in. Also consider **Attack Protection →
   CAPTCHA** (Cloudflare Turnstile, free) on the login page, which needs a
   small change to the page itself.

### Pull request 5 — error alerts and uptime

What it adds: Sentry error reporting (inactive until its key is set; never
sends personal data: no cookies, headers, IP or user details, and email
addresses are scrubbed from messages), a friendly error page and a branded
"page not found", `/api/debug/error` (a deliberate error for testing Sentry
on preview links and your computer; 404 on the live site), and the hourly
**Uptime** workflow.

**Uptime:** checks `https://toran-main-code.vercel.app/api/health` every
hour. If it fails, it opens a GitHub issue labelled "site down" (GitHub
emails you) and closes it when the site recovers. "Database not configured"
isn't treated as an outage. It starts once this is merged to `main`. When
the real domain exists, set it in GitHub → Settings → Secrets and variables
→ Actions → **Variables** → `SITE_URL`. Make sure you **Watch** the repo
(top right on GitHub) so issue emails reach you.

The same hourly check also watches Toran's own jobs, once the database is
connected: if the nightly job hasn't run for 36 hours (or its clean-up
failed), if the weekly email is switched on but hasn't gone out for 8
days, or if error reports aren't reaching Sentry, it opens one issue,
labelled "checks need a look", saying what's wrong and where to look. It
comments only when what's wrong changes, and closes itself when all is
well. `/api/health` shows the same under `jobs` and `errorReports`.

**Sentry, your part (about 10 minutes, any time):**

1. Sign up at sentry.io (free plan), create a project, platform **Next.js**,
   name `toran`. Choose the EU data region if offered.
2. Copy the **DSN** (Settings → Projects → toran → Client Keys).
3. Vercel → Settings → Environment Variables: add
   `NEXT_PUBLIC_SENTRY_DSN` for Production and Preview, then redeploy.
4. Sentry → Settings → Security & Privacy: turn on **Prevent Storing of IP
   Addresses**; keep **Data Scrubber** on.
5. Test: open `/api/debug/error` on a preview link; the error should appear
   in Sentry within a minute.
6. Sentry → Alerts: keep the alert Sentry made with the project, which
   emails you about each new kind of error, and check it goes to an
   address you read.

### Pull request 6 — the data model

What it adds: the database tables for mandirs, their committees and
claims, festivals and their dates, events, sources, and seva rotas, with
security rules on every table. See `docs/data-model.md`. Nothing for you
to do.

### Pull request 7 — the mandir list and festival dates

What it adds: the 106 mandirs from your outreach and audit lists (no
duplicates, no emails or phone numbers), and the main festival dates for
2026-27, each marked _not yet checked_ with where it came from.

**Your part (when you have 20 minutes):** skim `supabase/data/mandirs.csv`
for anything wrong (a name, a town, a website). Tell Claude and it will fix
the list. Later, the festival dates get checked against a London panchang
(a Toran admin ticks them off).

### Pull request 8 — the first public pages

What it adds: `/mandirs` (every mandir by region and town, with a search
box), a page for each mandir (details, directions, upcoming events, or a
friendly "no events yet"), and `/festivals` (upcoming dates by month,
marked "Date not yet checked" until checked). The home page links to both.

Until launch, every page asks search engines not to list it
(`launched: false` in `lib/site.ts`). Pages are built ahead of time from
the database and refreshed hourly, so they stay fast and cheap.

**Your part:** once #3's database settings are in Vercel, open
`/mandirs` on the preview link and click around on your phone.

### Pull request 9 — mandir committees look after their page

What it adds:

1. **Claim:** "For mandir committees" → **Create an account** (`/join`) →
   email link → **Choose your mandir** (`/join/mandir`, search by name or
   town) → say your role at the mandir → send. "Look after this page" on
   any mandir's page still goes straight to the last step. `/join` also
   tells visitors they don't need an account (what they save stays on
   their phone, in My Toran); visitor accounts wait for ICO registration
   and the DPIA (decision 0006).
2. **Approve:** claims appear on `/ops` (Toran admins, after the
   authenticator code) with the person's email, their role, and the
   mandir's public phone and website. **Check with the mandir first**,
   usually by phoning them, then press Approve. Let the person know by
   email yourself for now.
3. **Manage:** approved committee members find their mandir under "Your
   mandirs" on `/account`. Adding an event takes three fields (what, date,
   start time). Each event has "Still on", "Cancel" and "Remove" buttons.
   Changes show on the public page straight away.

Events can repeat: every week, every other week, or once a month (for
example the second Saturday, or the last Friday). Each repeating event
shows once on the public page with its next date. Repeats run for six
months by default, or up to a year.

Committees can also correct their mandir's postcode, website and phone
number on the same page; the name and town stay with you. Removing an event
asks "Are you sure?" first.

Removed events are only hidden: they stay in the database, in case one is
removed by mistake (ask Claude to restore it).

### Pull request 10 — housekeeping

What it adds: Dependabot, which opens a pull request each week when
packages have updates (grouped, so usually one) and each month for GitHub
Actions. Merge them when their checks are green; anything bigger (a new
major version) gets a separate pull request and is worth asking Claude
about. Also a refreshed README listing every page built so far.

### Map positions (after the mandir details are merged)

Once, on `/ops` (after your authenticator code), press **Fill in map
positions**. It looks up each mandir's postcode on postcodes.io and saves
the map position, which "near you" and distances need. It only fills
mandirs without a position, so it's safe to press again after adding
mandirs.

Postcode positions come from the ONS Postcode Directory. Pages that show
distances must say: "Contains OS data © Crown copyright and database right;
contains Royal Mail data © Royal Mail copyright and database right; source:
Office for National Statistics, licensed under the Open Government Licence
v3.0." The "near you" pages will include this.

### Admin tools (`/ops`)

After your authenticator code, `/ops` has three tabs:

- **Overview**: committee requests to approve, and map positions.
- **Mandirs**: search every mandir, including hidden ones. Open one to:
  - correct its details (changing the postcode updates the map position),
    including **Visiting**: ticks for a step-free way in, a lift, chairs,
    an accessible toilet, a hearing loop, parking, shoe racks, baby
    changing and the food served, plus a short note (what to wear, photos).
    Committees set the same on their own page. They show on the mandir's
    page, and in one line on each event's page. **Opening times** (up to
    two sessions a day, each day its own, with buttons to copy Monday's
    times to every day or to Tue – Fri, and Saturday's to Sunday)
    and up to six **aarti times**, each on its own days (every day, Monday
    to Saturday, weekends, Saturdays, Sundays or ticked days; an aarti at
    another time on Sundays is given twice), are set in the same form;
    the mandir's page shows the week, the aartis with their days, and
    "Open now · until 12pm" or "Closed now · opens at 4pm", worked out on
    the visitor's phone in UK time. Each aarti also becomes an event on
    its days for a year (a daily rule, or `FREQ=WEEKLY;BYDAY=MO,…,SA`), so
    it's in What's on and near me (`lib/aarti-events.ts`, origin "aarti").
    Saving the times again keeps them in step (a changed time or days
    replaces its event),
    and the nightly job renews them before their year runs out. They're
    left out of the mandir's own event list (the aarti times are already
    on its page), this week's WhatsApp message, the weekly email and the
    "Still on?" reminders;
  - hide it from the public site the same day a mandir asks;
  - see who looks after its page and remove someone's access. When nobody
    is left, the page can be claimed again.

  **Add a mandir** creates a new public listing straight away.
  **Add many** takes rows pasted from a spreadsheet (name, town, region,
  postcode, website, phone, tradition): **Check** marks each row new, a
  possible duplicate (the same postcode, website or phone as a listed
  mandir, or a very similar name in the same town) or a problem, and
  **Add** adds only the new ones, with their map positions.

- **Festival dates**: once you've checked a date against a London panchang,
  mark it checked and say where you checked it. Its "Date not yet checked"
  label disappears from the public site.

### What's on and festival pages

- **`/whats-on`** lists every event at every mandir for the next eight
  weeks, grouped by day. Someone can type a postcode or just the first half
  (for example "HA9") and pick a distance; the list then shows only events at
  mandirs that close, still by day, each with its distance. The postcode is looked up
  on postcodes.io and is **not saved in Toran's database**. It is part of
  the page address (so a search can be shared), which means it appears in
  Vercel's request logs for as long as those are kept, and the looked-up
  position is cached on the server for a few days. Worth a line in the
  DPIA. Mandirs without a map position are left out of a "near you" search,
  so press **Fill in map positions** on `/ops` first.
- **`/festivals/<name>`**, for example `/festivals/diwali`, shows the
  festival's UK dates and the events during those dates whose title or
  description mentions it (for example "Garba" counts for Navratri). The
  festivals list links to each one.
- **Festival season pages**: `/diwali`, `/navratri`, `/maha-shivaratri`,
  `/holi`, `/ram-navami`, `/janmashtami` and `/ganesh-chaturthi` gather a
  season's festival days (Diwali week, or Holika Dahan and Holi) and every
  mandir's events across them, with Near me and a calendar to subscribe
  to. The home page points to whichever season is within six weeks. The
  seasons and their words are in `lib/seasons.ts`; a new one also needs its
  folder under `app/(public)/(directory)/` and adding to `count_visit`.

A repeating event shows once, at its next date, labelled "Every Saturday".
New and changed events show on these pages straight away.

### Sharing on WhatsApp

Every event, mandir page and festival page has **Share: WhatsApp · Copy
link** (on a phone, "Other apps" opens the phone's own share menu). WhatsApp
opens with the message ready, for example "Diwali celebrations at Reading
Hindu Temple, Reading: Sun 8 Nov, 6:30pm" and the link, which goes
straight to that event on the mandir's page.

Shared links show a preview card with the toran garland and the mandir or
festival name. To see one before launch, paste a preview link into a
WhatsApp chat with yourself. WhatsApp keeps a card for a while once it has
fetched it, so a change may take a day to show on a link already shared.

### Review queue (`/ops` → Review)

Everything waiting before it goes on the site is in one queue, oldest
first: posters you type up, events visitors send in with "Tell us about an
event", and events the website checker finds. Filter it by where each came
from; each says how long it has waited.

When someone forwards a poster or message about a mandir's event (WhatsApp,
email, a photo of a printed poster):

1. On **Review**, choose the mandir under "Type up a poster", copy the event
   details in and say where it came from. **Only the event**: never the name
   or phone number of whoever sent it. The poster image itself isn't kept.
2. **If the mandir has a committee**, it waits on their manage page under
   "Posters waiting for you". Publishing it there marks it "Confirmed by the
   mandir". You can still correct the details for them ("Fix something
   first" → "Save for the committee"), or discard it.
3. **If nobody looks after the mandir yet**, you publish it yourself. It
   appears without the "Confirmed by the mandir" label.

**Look-alikes.** When an item looks like an event already on the mandir's
page, or another item waiting, on the same day (nearly the same name, or
the same festival however it's spelled), it says "This may already be on
Toran" and names it. Discard the copy.

**Fixing before publishing.** "Fix details" opens that item's
details to correct; "Save and publish" publishes your corrected version
(committees have the same on their page). What was published is kept with
the item.

The database records who published or discarded each item and when, and a
decision can't be changed afterwards.

### Seva (committees)

On the **Seva** tab (`/manage/<mandir>/seva`) the committee presses **Add
seva**: what it is (Kitchen, Parking, Shoes; tick "Needs a DBS check" where
it applies), its day and times, and how many people. It can be for one of
the mandir's events, or on its own (Sunday cleaning, say). Choosing an
event puts in its day and start time (and end time, if it has one), which
the committee can still change. Each event's "⋯" has **Add seva**, which
opens the same form with the event chosen. More times can be added to a
seva, and **Change** renames it or links it to another event (its times
stay as they are). **Send to volunteers** turns it into a WhatsApp message
for the volunteers' own group, where people reply as they do now.

Each seva is open on Toran or not (ticked when adding it; **Stop taking
places on Toran** turns it off). Open seva has a public page with "Take
this slot", with no sign-up and no name (decision 0013): an event's seva is
on the event's seva page (`/mandirs/<mandir>/events/<id>/seva`), and seva
on its own on its own page (`/mandirs/<mandir>/seva/<id>`). Both show on
the Seva page. The committee can count people in (**+ / −**). Toran keeps **no volunteer
names or numbers**, only how many places are taken. Named sign-up waits for
ICO registration and the DPIA (decision 0006).

### What needs doing (committees)

The top of each mandir's committee page (`/manage/<mandir>`) says what to
do next, worked out from the page itself (`lib/committee-tasks.ts`):

- posters or messages waiting to be checked;
- events in the next 30 days nobody has confirmed for 30 days ("Still on");
- seva shifts in the next fortnight with places still free (not those
  needing a DBS check);
- a festival in the next 21 days with nothing added for it;
- nothing coming up at all.

New committees also see the setup steps in the same **To do** list, with
how far along they are: check the mandir's details, add a first event,
invite a colleague. Each step ticks itself off, and each row opens the
part of the page it's about. The account page shows each mandir with how
many things need doing and a link to the first.

Every form on the page waits in a sheet until it's wanted
(`components/sheet.tsx`): **Add events** asks how, then shows that way's
form; each event's "⋯" has Still on, Cancel, Duplicate, Add seva and
Remove; **Your mandir** has Committee, Photo, Details, Your calendar and
Recent changes.

Also on the page:

- **Share → This week's events**: the next seven days as one message,
  with a link to the mandir's page, to send on WhatsApp or copy. Shown
  when there's something on this week.
- **Recent changes** (under Your mandir): the last two weeks' events
  added (and by whom: the
  committee, Toran, the mandir's website, a visitor's tip or a poster),
  changed, cancelled or removed. Events you added yourself are left out.
  Only who added an event is recorded, so changes don't say who made them.
- **Add events → Photo of a poster**: the committee sends a photo or PDF
  of its own poster and Claude reads the events off it, as Toran can in the
  review queue. They wait under "Posters waiting for you" to be checked
  and published; nothing goes on the page by itself. Only shown once
  `ANTHROPIC_API_KEY` is set, and limited to 5 posters in 10 minutes per
  mandir.

### Reading mandirs' websites (`/ops` → Websites)

Tick the mandirs to scan (or **All**, **Never checked**, **None**), then
**Scan the ticked websites**: each is scanned in turn, with what was
found shown as it goes. With Claude switched on, each scan also reads up
to two patrikas or posters the site links to that haven't been read
before. New events wait on the mandir's own page for its committee to
check and publish, or in the review queue when it has no committee;
nothing is published by itself. Each check reads the home page, up to
five pages that look like an events list, and the event data they lead to:

- event data in the pages (schema.org JSON-LD or microdata, or the older
  hCalendar and h-event markup), including on single event pages when the
  list itself has none;
- calendar feeds (`.ics`, "Export events", `webcal:` links);
- Google Calendars shown on the site (their public feed);
- WordPress sites with The Events Calendar (its list of events).

Names and descriptions are cleaned into plain text (HTML, codes like `\n`,
page-builder shortcodes and "Read more" removed; names in capitals put in
title case). When a site gives midnight or no time, the first time written
in the description is used. Each event gets a likely type (festival,
aarti, bhajans…) from its name. New events go to the poster queue, for a
person to check before they're published.

Under each mandir, notes say what was read and, if nothing was found, why:
for example a site that only writes dates out in text or poster
pictures. Wix sites' events are read from the data Wix sends with each
page (decision 0036). For those, ask the committee
to add events themselves or forward their posters. It obeys robots.txt and
never reads Facebook or Instagram (decision 0005).

It also lists up to five patrikas and posters each site links to or shows:
PDFs and pictures whose words or file names look like a programme, poster
or festival (not logos or small pictures). Each has **Type it up**, which
opens the poster form on `/ops/posters` with the mandir, the patrika's
address and "Mandir's website" already filled in. Once poster reading is
switched on (ANTHROPIC_API_KEY, decision 0018), each also has **Read it
with Claude**: Toran fetches the file as carefully as the site's pages
(robots.txt, public addresses only, up to 4 MB) and reads it like a
poster sent in, so its events wait in the review queue marked "read by
machine". Only files a check found for that mandir can be read.

### Emptying the review queue

**Discard everything waiting** at the top of the queue's list (`/ops` →
Review queue) discards everything shown, after asking. Nothing is
published, including what's waiting for a committee. Each item is kept,
marked discarded with the note "Toran emptied the queue", so the same
poster isn't queued again. With a "Where it came from" filter on, only
those shown are discarded.

### Nightly job (decision 0016)

Every night at about 02:15 UTC, Vercel runs `/api/cron/nightly`. It
deletes what the retention policy says to delete (expired invites, old
committee requests, visit totals over three years old), discards anything
still waiting in the review queue whose date has passed (a repeating
event only once its repeats have ended; kept, marked discarded, so the
same poster isn't queued again), then reads every
mandir's own events calendar (the address a committee gives under **Your
events calendar** on its page; kept private, as Google's secret address
works like a password), then checks up to 12 mandir websites, oldest
check first. New events from both go to the review queue (and so to the
committee's page, for a mandir with a committee).
`/ops` → Needs attention shows when it last ran and what it did, and warns
if it hasn't run for a day and a half.

It needs two settings in **Vercel → Project → Settings → Environment
Variables**, for **Production** only. Type them there yourself; never
paste them into the chat:

1. `CRON_SECRET`: a long random password (at least 32 characters, for
   example from your password manager). Vercel sends it with each run, so
   nobody else can start the job.
2. `SUPABASE_SECRET_KEY`: in **Supabase → Project Settings → API Keys →
   Secret keys**, create a key called `vercel-nightly` and copy it in. It
   passes every database rule, so keep it only here. If it ever leaks,
   delete it in Supabase and create a new one.

Then redeploy. **Vercel → Project → Settings → Cron Jobs** lists the job,
with a **Run** button to try it straight away; afterwards Needs attention
shows "Nightly job last ran …".

### Reading posters (`/ops` → Review queue → Read a poster)

Toran's admins can send a poster's photo or PDF to Claude, which reads the
events off it into the review queue for checking (decision 0018). It's off
until it has a key:

1. In **console.anthropic.com → Settings → API Keys**, create a key called
   `toran-posters`. Setting a monthly spend limit there is a good idea.
2. Add it in **Vercel → Project → Settings → Environment Variables** as
   `ANTHROPIC_API_KEY`, for **Production** only. Type it there yourself;
   never paste it into the chat.
3. Redeploy. The "Read a poster" card in the review queue then shows the
   form instead of "Not switched on yet".

### An email when a mandir claim is waiting

When someone asks to look after a mandir's page, Toran emails its admins
that one is waiting, with a link to **Mandir claims to check** on `/ops`.
The email names the mandir, not the person (being on a committee can show
someone's religion, DPIA section 5); who asked is in the admin area. Family
sign-ups don't need approval, so they send nothing.

To switch it on, in Vercel → Settings → Environment Variables (Production
only), then redeploy:

1. `RESEND_API_KEY`: from resend.com → API Keys, typed in yourself (the
   weekly email uses the same one).
2. `DIGEST_FROM`: who it's from, such as `Toran <hello@toran.org.uk>`.
3. `ADMIN_ALERTS_TO`: who gets it: one email address, or several separated
   by commas (up to 5).

Without them nothing is sent, and claims still wait on `/ops` as before.

### Weekly digest preview (`/ops` → Digest)

Shows what the weekly email would say: every event in the next seven days,
by day, and festivals in the next fortnight, for the whole UK or one region.
There's a plain-text version to copy.

**Nobody receives it yet.** The weekly email below is built but switched
off.

### Weekly email (built, switched off)

People can ask for the digest above by email every Thursday morning, for
the whole UK or one region. It's built and tested, but **off**: the sign-up
page (`/weekly`) doesn't exist and no address can be saved until you switch
it on. Leave it off until both of these are done (decision 0006):

- Toran is registered with the ICO (ico.org.uk, about £52 a year).
- The DPIA (data protection impact assessment) covers the email list.

What it keeps: an email address and, if chosen, a region. Nothing else. A
sign-up is only used once it's confirmed from the email; unconfirmed ones
are deleted after 7 days by the nightly job. "Stop these emails" in any
email deletes the address at once, and email programs' own Unsubscribe
button works too. Nobody can read the list, not even from `/ops`. Once an
address is confirmed, signing it up again can't change its area (so
nobody can change someone else's); to change area, stop and sign up again.

To switch it on, in Vercel → Settings → Environment Variables (Production
only), then redeploy:

1. `RESEND_API_KEY`: from resend.com → API Keys (the same account as the
   login emails, if you set that up). Type it in yourself.
2. `DIGEST_FROM`: who it's from, such as `Toran <weekly@your-domain>`. The
   domain must be verified in Resend.
3. `DIGEST_SIGNUPS`: `on`.
4. `CRON_SECRET` is already there from the nightly job; the unsubscribe
   links are made from it, so **don't change it afterwards** or old links
   stop working.

Before switching on, add a paragraph like this to the privacy notice
(`/privacy`):

> **The weekly email.** If you ask for it, we keep your email address and
> the region you chose, to send you what's on at mandirs once a week. We
> use Resend to send it. We don't use your address for anything else or
> share it. Every email has a link to stop it, which deletes your address
> straight away; if you never confirm, it's deleted after 7 days.

To switch it off again, set `DIGEST_SIGNUPS` to `off` and redeploy: the
sign-up page goes and nothing more is sent, but unsubscribe links still
work.

### Phone notifications

Families who follow mandirs can turn on notifications (My Toran, or under
Follow on a mandir's page): a committee's notice comes at once, and new
events once a day in the early evening (`/api/cron/push`, in
`vercel.json`). No app or account (decision 0024). On iPhone it works once
Toran is on the Home Screen.

It's off until Toran has its own push keys ("VAPID" keys). To switch it on:

1. On your own computer, in a terminal, run `npx web-push generate-vapid-keys`.
   It prints a public key and a private key. Don't paste either into a chat
   or commit them.
2. In Vercel → Settings → Environment Variables (Production), add:
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`: the public key,
   - `VAPID_PRIVATE_KEY`: the private key,
   - `VAPID_SUBJECT`: `mailto:` and an email address Toran reads, such as
     `mailto:hello@your-domain` (push services contact it if something's
     wrong).
3. Redeploy. The "Turn on notifications" button appears.

**Keep the keys.** Changing them stops every phone's notifications until
each turns them on again. To switch notifications off, remove the three
variables and redeploy; existing push addresses are deleted after a year,
or delete the rows in `push_subscriptions`.

### The weekly email to committees

Every Monday morning, each member of a mandir's committee gets an email
about last week on the mandir's page (`lib/committee-digest.ts`, decision
0030, which replaced the monthly email): a picture of the week's visits
with a bar for each day and last week's behind them, how it compares, tiles
for new followers, calendar adds, WhatsApp shares and seva places taken
(each against last week), a cheer when they pass 100 followers and the
like, the most visited event with a button to share it again, what's coming
up, anything worth doing, and a square picture of their week to post in
their WhatsApp groups. The job is `/api/cron/digest` (06:50 UTC on Mondays
in `vercel.json`). A committee whose first member joined in the last week
waits for the next.

The pictures are drawn by the site itself (`/api/digest/card`), from data
signed with `CRON_SECRET` in the picture's address, so nothing is looked up
and nobody else can make Toran draw anything. Every picture has its words
written out too, for email programs that hide pictures.

Check it first: `/ops/committee-email` shows any mandir's email as
committees see it, and **Send this to me** emails it to your own address.

To switch it on: the email sender must be set up (`RESEND_API_KEY` and
`DIGEST_FROM`, as for the weekly email above), then in Vercel → Settings
→ Environment Variables (Production only) add `COMMITTEE_EMAIL` with the
value `on`, and redeploy. Each email's "To stop it" link is made from
`CRON_SECRET`, so **don't change that afterwards** or old links (and the
pictures in old emails) stop working. Anyone who stopped the monthly email
stays stopped. To switch it off, set `COMMITTEE_EMAIL` to `off` and
redeploy; stop links keep working.

### "It's live" emails

When a committee member puts events on their mandir's page (adds one,
ticks several, or publishes a poster or WhatsApp message), they get one
email listing each event with its link and a **Share on WhatsApp** button
(`lib/event-live-email.ts`, decision 0028). It goes only to the person who
pressed the button. It's on whenever the weekly email is: `COMMITTEE_EMAIL`
is `on` and the email sender is set up.

### Seva emails to committees

Two emails tell a committee how seva is going (`lib/seva-email.ts`,
decision 0029): an **evening roundup** of the places taken on Toran since
the last one (the daily job `/api/cron/seva`, after 17:40 UTC), and
**"Seva full"** straight away when every place still to come in a seva is
taken. Each committee member can stop them from the email, separately from
the weekly email. They're on whenever the weekly email is
(`COMMITTEE_EMAIL` is `on` and the email sender is set up). The job's
runs show in Supabase's `job_runs` table as `seva-roundup`.

### Forwarding posters by email (built, switched off)

Each mandir looked after on Toran gets its own address, such as
`shree-ram-mandir@events.your-domain`, shown on its committee page under
**Add events → Forward it by email** (`lib/inbound-email.ts`, decision
0031). A committee member forwards a poster, a PDF or an event message to
it from the address they log in with; the events wait under "Posters
waiting for you" and they get a reply saying what was found. It needs
poster reading (`ANTHROPIC_API_KEY`) and the email sender set up first.
To switch it on:

1. Pick a receiving domain. Use a subdomain, such as `events.your-domain`,
   so your own email isn't affected.
2. In **resend.com → Domains**, add it (or open your existing domain) and
   turn on **Receiving**. Resend shows an **MX** record: add it at your
   domain's DNS provider exactly as shown. It must be the lowest-priority
   MX for that subdomain. Wait until Resend shows it as verified.
3. In **resend.com → Webhooks**, add an endpoint
   `https://<your site>/api/inbound/email` for the event `email.received`.
   Resend shows a **signing secret** starting `whsec_`.
4. In **Vercel → Project → Settings → Environment Variables**, for
   **Production**, add `RESEND_WEBHOOK_SECRET` (the signing secret; type it
   there yourself, never paste it into the chat) and `INBOUND_DOMAIN` (the
   domain from step 1, such as `events.your-domain`).
5. Redeploy. The card appears on committee pages. To try it, forward an
   email with a poster to your test mandir's address from your login
   email: the reply comes within a minute.

Resend's webhook log shows each delivery. Toran's `inbound_emails` table
(Supabase) shows how each went (`read`, `nothing`, `failed`, `unknown`
sender, `unverified`, `choose`, `too-many`), without who sent it; rows go
after 30 days.

### Connect your website (committees)

In **Add events → Connect your website**, a committee presses one button
and Toran reads its website straight away, then every night
(`lib/website-connect.ts`, decision 0032): events the site lists as data
go live (or wait, if the committee prefers), and its posters and patrikas
are read with AI and wait to be checked. Nothing to switch on: it uses
`SUPABASE_SECRET_KEY` (set for the nightly job) and, for posters,
`ANTHROPIC_API_KEY`. The nightly read is the job `/api/cron/websites`
(vercel.json, 02:45 UTC); its runs show in Supabase's `job_runs` as
`websites`. "Ask Toran to help" emails `ADMIN_ALERTS_TO`, like claims do.
Connections are in the `website_connections` table, posters already read
in `website_reads`.

After that, Toran keeps the page in step with the website every night
(`lib/website-sync.ts`, decision 0033): changes and cancellations there
follow on Toran (cancellations after two nights), repeating calendar
events are read properly, and events the committee changed on Toran are
left alone. New connections check first; Toran publishes straight away
once it's been right ten times in a row, unless the committee chose. Which
Toran event each website event became is in the `website_events` table.

Some websites only write their dates out on their pages. When a connected
website has nothing else Toran can read, and the committee allows AI
reading ("Read the posters, patrikas and dates written on it too"), Toran
sends the words of up to three such pages to Claude each night, only when
they've changed, and what it reads is posted or waits like any AI read
(`lib/page-text.ts`, decision 0037; decision 0038). It needs `ANTHROPIC_API_KEY`. What
each read cost is in `ai_spend`; reading stops for the month at the limit
on **/ops/websites** (£10 to start, in `ai_budget`). To choose the model,
run `ANTHROPIC_API_KEY=… npx tsx scripts/page-text-trial.mts <website>…`
on a few of those websites: it reads them with each model and prints what
each found and what it cost (under £2 for eight sites). Then set
`PAGE_TEXT_MODEL` in Vercel to the cheapest model that got them all right.

### Every listed mandir's website

Toran links the website of every listed mandir with no committee yet, and
reads it with the connected ones each night (decision 0042): what passes
its checks goes on, marked "From the mandir's website". These links have
`linked_by_toran` set in `website_connections`. The website job runs twice
a night (`/api/cron/websites` at 02:45 and `/api/cron/websites-again` at
05:10 UTC).

### Outreach kit

**/ops/outreach** lists the mandirs with no committee yet, those Toran
already does most for first, each with a WhatsApp message and an email
ready to copy, and a one-page sheet to print with a QR code to join
(decision 0043). Toran sends nothing itself. **/ops/growth** ("How Toran
is doing") shows the week's figures against the week before, the mandirs
to approach next, and the same as text to copy.

### Autopilot: Toran watching its own updates

**/ops/autopilot** shows how each automatic job last went, what needs
you, and every mandir whose website or calendar can't be read, with
"Run now" buttons for the jobs that update pages (decision 0041). After
the night's jobs, `/api/cron/autopilot` (vercel.json, 05:40 UTC) emails
`ADMIN_ALERTS_TO` a morning report every day: what Toran added, changed
and cancelled by itself in the last day, how each job went, and anything
that needs you. It uses the same Resend settings as the claim
alerts. Its looks show in `job_runs` as `autopilot`.

### Daily times from mandirs' websites

Each night Toran looks at a dozen listed mandirs' websites, connected or
not, for their opening and aarti times, and puts what passes its checks on
the mandir's page by itself, with the aartis in What's on
(`lib/daily-times.ts`, decision 0040). It only fills a page with no times,
or times it took from the website before: once a person changes them,
they're theirs. The job is `/api/cron/times` (vercel.json, 03:25 UTC); its
runs show in `job_runs` as `times`, and what each read cost in `ai_spend`
as `daily_times`, under the same monthly limit as page reading. It needs
`ANTHROPIC_API_KEY`. Where each mandir's times came from is in
`mandirs.times_from` and `times_url`.

Under "For web developers" on the same card, a committee can make a key
for its own system instead, with the instructions at
`/for-mandirs/events-api`. Keys (hashes only) are in `mandir_api_keys`,
the events each system added in `api_events`.

### Log in, and family accounts (built, switched off)

Every page's header has a gold **Log in** button (a person in a circle
once logged in). It opens `/login`: one door for families, one for mandir
committees, which leads with "Create your mandir's account, free"
(decision 0020).

**Family accounts are off.** While off, the family door says no account
is needed and opens My Toran. To switch them on, after the ICO
registration and once the DPIA covers them (decision 0006):

1. Check the privacy notice: move "Family accounts" out of "Coming
   later" into its own section.
2. In **Vercel → Project → Settings → Environment Variables**, add
   `NEXT_PUBLIC_FAMILY_ACCOUNTS` = `on`, for **Production**.
3. Redeploy (the setting is built into the pages).

Then families can log in from the family door; My Toran keeps their
followed mandirs and plan on their account, on every device, and
`/account` lets them delete what's saved or close the account.

### Translations (`/ops` → Translations)

Public text comes from `lib/i18n/en.ts` (English) through a small
translation layer (`lib/i18n/index.ts`), so other languages can follow.
**Gujarati** (`lib/i18n/gu.ts`) is a first draft, not yet checked.

Every page families use has a Gujarati version at the same address with
`/gu` in front: `/gu` (home), `/gu/whats-on`, `/gu/mandirs` and each
mandir, event, seva rota and "Tell us" page, `/gu/festivals`, and each
festival season page (`/gu/holi`, `/gu/diwali` and so on). Dates
are in Gujarati ("શનિ 24 ઑક્ટો, સાંજે 6"), as are "Every Saturday", kinds
of event, the map and the share buttons. Festival names and descriptions
are translated too (`festival.name.*` in the translations), and so are
the season pages' words (`season.*`; the English there must match
`lib/seasons.ts`, which a test checks). Mandir names,
and events' own titles and descriptions, stay as the committee wrote them;
a Gujarati title shows under the English when the committee gives one.
Committee and admin pages, "For mandirs" and the guide stay in English.
Visits to a Gujarati page count towards its English page in Stats.

**While it's a draft** (`ready: false` in `lib/i18n/index.ts`), the
Gujarati pages say so at the top, aren't linked from the English pages,
and ask search engines to leave them out. Send a reviewer straight to a
page, for example `/gu/mandirs/<a mandir>`, to read it in place.

**To switch Gujarati on:**

1. A native Gujarati speaker checks every line. Translations is the
   review pack: **Copy the list** gives numbered English and Gujarati pairs
   to paste into an email or WhatsApp, and **Print** gives the same side by
   side on A4 with room to write a better version. The reviewer replies
   with numbers and corrections, which go into `lib/i18n/gu.ts` (and
   `lib/i18n/client-messages-gu.ts` for the lines the browser shows).
   Once the corrections are on the site, **Mark the new lines as checked**.
   From then on the pack has only what's new: lines added since, and lines
   whose English or Gujarati has changed (shown with what they said before).
   The numbers never change, so "312" means the same line in every pack.
   What was checked is kept in the `translation_checks` table.
2. Set `ready: true` for `gu` in `lib/i18n/index.ts`. The draft notice goes,
   a "ગુજરાતી" / "English" switch appears in the header, and the Gujarati
   pages join the sitemap.
3. Optional: add a Gujarati font (Noto Sans Gujarati) and check the speed
   budget. Phones' own Gujarati fonts are used until then.

**Hindi** works the same way: a first draft in `lib/i18n/hi.ts` (and
`lib/i18n/client-messages-hi.ts`), with every Gujarati page also at `/hi`
(`/hi/whats-on`, `/hi/mandirs/<a mandir>` and so on), marked as a draft
and left out of search engines. Translations has a **Gujarati / Hindi**
switch at the top: each language has its own review pack, numbers and
"checked" marks. Events' Gujarati titles show only on Gujarati pages; on
Hindi pages events keep the committee's English title. To switch Hindi
on, follow the same steps with a native Hindi speaker, then set
`ready: true` for `hi`. With more than one language switched on, the
header offers each of them.

**Tamil** is the same again: a first draft in `lib/i18n/ta.ts` (and
`lib/i18n/client-messages-ta.ts`), every page also at `/ta`, marked as a
draft and left out of search engines, with its own review pack under
Translations. A mandir is called a கோயில் (koyil), as Tamil speakers say.
The bottom tabs use one-word names (நிகழ்வு, கோயில், விழா) so they fit a
small phone; the pages keep their full names. To switch it on, have a
native Tamil speaker check the pack, then set `ready: true` for `ta`.

### Pages about Toran (footer)

Every public page's footer links to **About**, **Contact**, **Correct or
remove something**, **Privacy**, **Terms** and **Accessibility**. Login,
committee and admin pages link to Privacy, Terms and Contact.

- `/privacy` and `/terms` show `docs/legal/privacy-notice.md` and
  `docs/legal/terms.md` as they are, so edit those files to change the
  pages. While `legalChecked` in `lib/site.ts` is `false`, both say they
  are drafts and highlight every [bracket] still to fill in.
- `/corrections` lets anyone ask for a mistake to be fixed, a mandir's page
  to be hidden or personal details to be taken down, without giving their
  name. Mandir and event pages link to it with the page filled in.
  Requests appear under **Corrections and removals** on `/ops/attention`;
  press **Done** once each is dealt with. The terms promise mandirs that
  ask to be hidden it happens the same day.
- **Spam on the public forms** ("Tell us about an event" and
  `/corrections`) is held back without keeping anything about senders
  (`lib/spam.ts`):
  - a hidden field only robots fill in: they're thanked and nothing is
    saved;
  - link markup (`<a href`, `[url=`) and plain spam words are dropped the
    same way; more than two web addresses asks the person to remove some;
  - five sends of a form in ten minutes from one internet address, then a
    short wait. This is counted in the server's memory only, under a
    scrambled code, and never saved; with several servers running it is a
    speed bump rather than a wall;
  - in the database: at most 30 sends an hour of each form across the
    whole site, at most 10 reports waiting per mandir, 300 reports and 200
    corrections waiting in all, and the same event or correction twice is
    kept once.

  If robots still get through, add a rate-limit rule in Vercel's
  Firewall for POST requests to `/corrections` and `/mandirs/*/tell-us`, `/mandirs/*/request`.

- `/contact` points people to the right form. Once Toran has its own email
  address, put it in `CONTACT_EMAIL` in `lib/site.ts` and the page shows
  it for privacy requests.

### Ready for Google (switched off until launch)

Until launch every page says "don't list me", `/sitemap.xml` is empty and
`/robots.txt` offers no sitemap. Admin pages (`/ops`, `/manage`, `/account`)
are always off-limits to search engines. Each event on a mandir's page
already carries the schema.org description Google uses for event listings.

**At launch** (a decision for you and your partner, not before):

1. In `lib/site.ts`, change `launched: false` to `launched: true` and merge.
2. In [Google Search Console](https://search.google.com/search-console),
   add the site, then submit `https://<your domain>/sitemap.xml`.
3. Paste a mandir page with events into Google's
   [Rich Results Test](https://search.google.com/test/rich-results) to check
   its events are read.

### Done when

- The "coming soon" page is live on a real URL
- A change made in a pull request shows on its own preview link
- A failing test blocks the merge
- You can log in by email link on the live site
- A deliberate test error shows up in Sentry
- The README gets a new person running it locally in under 15 minutes

---

## After this

Next in the build (docs/architecture.md): what's on near you (events
across mandirs by date and distance), the weekly digest, forwarding
posters by WhatsApp or email into the review queue, and the seva rota.
The digest and rota sign-ups hold the public's personal data, so they
wait for ICO registration and the DPIA (decision 0006; drafts in
`docs/legal/`).
