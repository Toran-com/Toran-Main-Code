-- A mandir's daily times from its own website (decision 0040): Toran reads
-- the opening times and daily aartis and poojas a mandir's website gives,
-- and puts them on its page by itself when the page has none, or when
-- Toran put them there before. Once a person saves the times (the
-- committee, or Toran's admin), they're theirs, and Toran leaves them.

alter table public.mandirs
  add column times_from text check (times_from in ('website')),
  add column times_url text check (length(times_url) <= 1000),
  add column times_hash text check (times_hash ~ '^[0-9a-f]{64}$'),
  add column times_checked_at timestamptz;

comment on column public.mandirs.times_from is
  '''website'' when Toran took the opening and aarti times from the mandir''s own website (decision 0040), so it may update them when the website changes. Null when a person gave them, or there are none.';
comment on column public.mandirs.times_url is
  'The page of the mandir''s website the times were taken from.';
comment on column public.mandirs.times_hash is
  'A hash of the words the times were last read from (not the words), so they''re only read again when the words change.';
comment on column public.mandirs.times_checked_at is
  'When Toran last looked at the mandir''s website for its times.';

-- A person changing the times makes them theirs: Toran's own access is the
-- only one that keeps them marked as from the website.
create or replace function public.times_now_a_persons()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.opening_hours is distinct from old.opening_hours
      or new.aarti_times is distinct from old.aarti_times)
     and current_user not in ('service_role', 'postgres', 'supabase_admin') then
    new.times_from := null;
  end if;
  return new;
end;
$$;

create trigger mandirs_times_now_a_persons
  before update of opening_hours, aarti_times on public.mandirs
  for each row execute function public.times_now_a_persons();

-- The mandirs whose websites to look at for times, longest ago first.
create index mandirs_times_checked_idx
  on public.mandirs (times_checked_at nulls first)
  where website is not null;

-- What this costs is counted with the other AI reading, under the same cap.
alter table public.ai_spend drop constraint ai_spend_job_check;
alter table public.ai_spend
  add constraint ai_spend_job_check check (job in ('page_text', 'daily_times'));

alter table public.job_runs drop constraint job_runs_job_check;
alter table public.job_runs
  add constraint job_runs_job_check
  check (job in ('nightly', 'weekly', 'committee-email', 'push', 'seva-roundup',
    'committee-digest', 'websites', 'times'));
