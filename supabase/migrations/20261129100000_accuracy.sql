-- How accurate Toran's reading is, measured from real use (decision
-- 0034): what Toran read for each event waiting to be checked, kept as it
-- read it; each time a person corrects an event Toran made; and how soon
-- a change on a connected website reached Toran. No personal data: not
-- who checked or corrected anything.

-- What Toran read, as it read it. "proposed" is overwritten when someone
-- fixes a detail before publishing; "read" never is.
alter table public.event_claims
  add column read jsonb check (read is null or jsonb_typeof(read) = 'object');

comment on column public.event_claims.read is
  'What Toran (or the sender) said, before anyone checked it: compared with what was published to measure accuracy (decision 0034).';

-- Ones still waiting: what they say now is what was read.
update public.event_claims set read = proposed where status = 'pending';

create function public.keep_what_was_read()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.read := coalesce(new.read, new.proposed);
  else
    new.read := old.read;
  end if;
  return new;
end;
$$;

create trigger event_claims_keep_read
  before insert or update on public.event_claims
  for each row execute function public.keep_what_was_read();

-- A person correcting an event that Toran made (from a website, a poster
-- or message, or a visitor's report): which details were wrong, which
-- were missing, and whether it was taken down.
create table public.event_corrections (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.events (id) on delete cascade,
  mandir_id uuid not null references public.mandirs (id) on delete cascade,
  origin text not null,
  -- Details that said something else before.
  changed text[] not null default '{}',
  -- Details that were empty and were filled in.
  added text[] not null default '{}',
  outcome text check (outcome in ('removed', 'cancelled')),
  at timestamptz not null default now()
);

create index event_corrections_at_idx on public.event_corrections (at);
create index event_corrections_event_idx on public.event_corrections (event_id);

comment on table public.event_corrections is
  'Each time a person corrected an event Toran made, and which details (decision 0034). Not who.';

alter table public.event_corrections enable row level security;
revoke all on public.event_corrections from anon, authenticated;
grant select on public.event_corrections to authenticated;
grant select, insert, delete on public.event_corrections to service_role;

create policy "Toran admins and committees see corrections"
  on public.event_corrections for select to authenticated
  using (public.is_toran_admin() or public.is_mandir_admin(mandir_id));

create function public.note_correction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed text[] := '{}';
  added text[] := '{}';
  outcome text;
begin
  -- Each detail: empty before and filled in now is "added"; anything else
  -- different is "changed". A second source filling a gap (a poster that
  -- gives the end time a website didn't) counts as added too.
  if (old.title, old.title_gu) is distinct from (new.title, new.title_gu) then
    changed := array_append(changed, 'title');
  end if;
  if (old.starts_at at time zone 'Europe/London')::date
     <> (new.starts_at at time zone 'Europe/London')::date then
    changed := array_append(changed, 'date');
  end if;
  if old.all_day <> new.all_day
     or (not new.all_day and (old.starts_at at time zone 'Europe/London')::time
       <> (new.starts_at at time zone 'Europe/London')::time) then
    changed := array_append(changed, 'time');
  end if;
  if old.ends_at is distinct from new.ends_at then
    if old.ends_at is null then added := array_append(added, 'end'); else changed := array_append(changed, 'end'); end if;
  end if;
  if old.recurrence is distinct from new.recurrence then
    if old.recurrence is null then added := array_append(added, 'repeat'); else changed := array_append(changed, 'repeat'); end if;
  end if;
  if (old.location_note, old.venue_name, old.venue_postcode)
     is distinct from (new.location_note, new.venue_name, new.venue_postcode) then
    if coalesce(old.location_note, old.venue_name, old.venue_postcode) is null then
      added := array_append(added, 'place');
    else
      changed := array_append(changed, 'place');
    end if;
  end if;
  if (old.cost_note, old.tickets_url, old.tickets_needed)
     is distinct from (new.cost_note, new.tickets_url, new.tickets_needed) then
    if old.cost_note is null and old.tickets_url is null and not old.tickets_needed then
      added := array_append(added, 'price');
    else
      changed := array_append(changed, 'price');
    end if;
  end if;
  if (old.summary, old.summary_gu) is distinct from (new.summary, new.summary_gu) then
    if old.summary is null and old.summary_gu is null then
      added := array_append(added, 'details');
    else
      changed := array_append(changed, 'details');
    end if;
  end if;
  if old.kind is distinct from new.kind then
    changed := array_append(changed, 'kind');
  end if;
  if new.status is distinct from old.status
     and new.status in ('removed', 'cancelled') then
    outcome := new.status;
  end if;
  if cardinality(changed) > 0 or cardinality(added) > 0 or outcome is not null then
    insert into public.event_corrections (event_id, mandir_id, origin, changed, added, outcome)
      values (new.id, new.mandir_id, new.origin, changed, added, outcome);
  end if;
  return null;
end;
$$;

revoke all on function public.note_correction() from public, anon, authenticated;

-- Only a person (signed in), not Toran's own jobs, and only on events
-- Toran made rather than ones the committee typed in.
create trigger events_note_correction
  after update on public.events
  for each row
  when (
    current_user = 'authenticated'
    and old.origin in ('website', 'poster', 'visitor')
    and old.status <> 'removed'
  )
  execute function public.note_correction();

-- Each change Toran made to follow a connected website, and when the
-- website itself said the event changed (when it says), to tell how soon
-- a change there reaches Toran.
create table public.website_changes (
  id bigint generated always as identity primary key,
  mandir_id uuid not null references public.mandirs (id) on delete cascade,
  kind text not null check (kind in ('added', 'changed', 'cancelled')),
  -- The website's own time for the change, only when it was after
  -- Toran's previous read (so it's a change Toran was waiting for).
  changed_at timestamptz,
  seen_at timestamptz not null default now()
);

create index website_changes_seen_idx on public.website_changes (seen_at);

comment on table public.website_changes is
  'Each change Toran made to follow a connected website, and when the website changed it (decision 0034). No personal data.';

alter table public.website_changes enable row level security;
revoke all on public.website_changes from anon, authenticated;
grant select on public.website_changes to authenticated;
grant select, insert, delete on public.website_changes to service_role;

create policy "Toran admins see website changes"
  on public.website_changes for select to authenticated
  using (public.is_toran_admin());
