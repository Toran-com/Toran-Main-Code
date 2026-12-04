-- The autopilot control room (decision 0041): Toran watches its own
-- automatic updates and tells its admins when something needs them.

-- Since when a mandir's website, connected website or calendar has failed
-- to be read, night after night: set on the first failure, cleared on the
-- next read that works. Set by the database whenever the outcome is
-- recorded, however it's recorded.
alter table public.sources add column failing_since timestamptz;
alter table public.website_connections add column failing_since timestamptz;
alter table public.mandir_calendars add column failing_since timestamptz;

comment on column public.sources.failing_since is
  'Since when this source has failed to be read (couldn''t be reached, or blocked), night after night. Null when its last read worked (decision 0041).';
comment on column public.website_connections.failing_since is
  'Since when this connected website has failed to be read, night after night. Null when its last read worked (decision 0041).';
comment on column public.mandir_calendars.failing_since is
  'Since when this calendar has failed to be read, night after night. Null when its last read worked (decision 0041).';

create or replace function public.track_failing_since()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.last_outcome in ('unreachable', 'blocked') then
    new.failing_since := coalesce(
      case when tg_op = 'UPDATE' then old.failing_since end, now());
  elsif new.last_outcome is not null then
    new.failing_since := null;
  end if;
  return new;
end;
$$;

create trigger sources_failing_since
  before insert or update of last_outcome on public.sources
  for each row execute function public.track_failing_since();
create trigger website_connections_failing_since
  before insert or update of last_outcome on public.website_connections
  for each row execute function public.track_failing_since();
create trigger mandir_calendars_failing_since
  before insert or update of last_outcome on public.mandir_calendars
  for each row execute function public.track_failing_since();

-- The control room's own nightly look, and the email it sent, are kept
-- with the other jobs' runs.
alter table public.job_runs drop constraint job_runs_job_check;
alter table public.job_runs
  add constraint job_runs_job_check
  check (job in ('nightly', 'weekly', 'committee-email', 'push', 'seva-roundup',
    'committee-digest', 'websites', 'times', 'autopilot'));
