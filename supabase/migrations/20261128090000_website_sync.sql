-- Keeping a connected website and the mandir's page in step (decision
-- 0033): which Toran event each event on the website became, so a change
-- or cancellation there follows here; and trust earned before Toran
-- publishes a website's new events without a check.

-- Each event a connected website lists, by the website's own id for it
-- (a calendar's UID, a page's address…), and the Toran event it is.
create table public.website_events (
  mandir_id uuid not null references public.mandirs (id) on delete cascade,
  source_key text not null check (length(source_key) between 1 and 300),
  event_id uuid not null unique references public.events (id) on delete cascade,
  -- What the website said last time (a hash), to tell when it changes.
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  -- When Toran last wrote the event: a change after that is the
  -- committee's, and theirs wins.
  applied_at timestamptz not null,
  -- Reads in a row the website hasn't listed it; cancelled at two.
  missing integer not null default 0 check (missing >= 0),
  -- Cancelled because the website stopped listing it (so it comes back if
  -- the website lists it again).
  cancelled_by_sync boolean not null default false,
  primary key (mandir_id, source_key)
);

comment on table public.website_events is
  'Which Toran event each event on a connected website became (decision 0033), so changes and cancellations there follow. No personal data.';

alter table public.website_events enable row level security;
revoke all on public.website_events from anon, authenticated;
grant select on public.website_events to authenticated;
grant select, insert, update, delete on public.website_events to service_role;

create policy "Committees see which events follow their website"
  on public.website_events for select to authenticated
  using (public.is_mandir_admin(mandir_id) or public.is_toran_admin());

-- New connections check first; Toran publishes straight away once its
-- reads have been right ten times in a row, unless the committee chose.
alter table public.website_connections alter column auto_publish set default false;
alter table public.website_connections
  add column auto_publish_chosen boolean not null default false,
  add column trust_streak integer not null default 0 check (trust_streak >= 0),
  add column auto_publish_earned_at timestamptz,
  add column last_updated integer check (last_updated >= 0),
  add column last_cancelled integer check (last_cancelled >= 0),
  -- When a read looked wrong (far fewer events than before), so nothing
  -- was cancelled.
  add column last_suspicious_at timestamptz;

comment on column public.website_connections.auto_publish_chosen is
  'Whether the committee chose for itself to publish straight away or check first; if not, Toran publishes straight away once it has earned it.';
