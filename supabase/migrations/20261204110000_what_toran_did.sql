-- "What Toran did for you" (decision 0041): each change Toran makes to a
-- mandir's page by itself is kept for its committee to see, with a way to
-- undo it. No personal data: what changed, on which event, and when.

create table public.autopilot_actions (
  id bigint generated always as identity primary key,
  mandir_id uuid not null references public.mandirs (id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null
    check (kind in ('added', 'changed', 'cancelled', 'restored', 'times')),
  event_id uuid references public.events (id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  -- When the committee (or Toran's admin) undid it.
  undone_at timestamptz
);

create index autopilot_actions_mandir_idx
  on public.autopilot_actions (mandir_id, at desc);

comment on table public.autopilot_actions is
  'Changes Toran made to a mandir''s page by itself (decision 0041): events added, changed or cancelled to follow its website, and times taken from it, for the committee to see and undo. No personal data.';

alter table public.autopilot_actions enable row level security;
revoke all on public.autopilot_actions from anon, authenticated;
grant select on public.autopilot_actions to authenticated;
-- A committee only marks one undone.
grant update (undone_at) on public.autopilot_actions to authenticated;
grant select, insert, update, delete on public.autopilot_actions to service_role;

create policy "Committees and Toran see what Toran did"
  on public.autopilot_actions for select to authenticated
  using (public.is_mandir_admin(mandir_id) or public.is_toran_admin());
create policy "Committees and Toran undo what Toran did"
  on public.autopilot_actions for update to authenticated
  using (public.is_mandir_admin(mandir_id) or public.is_toran_admin())
  with check (public.is_mandir_admin(mandir_id) or public.is_toran_admin());

-- A person who takes all the times off doesn't want them: Toran doesn't
-- fill them in from the website again.
alter table public.mandirs drop constraint mandirs_times_from_check;
alter table public.mandirs
  add constraint mandirs_times_from_check
  check (times_from in ('website', 'declined'));

comment on column public.mandirs.times_from is
  '''website'' when Toran took the opening and aarti times from the mandir''s own website (decision 0040), so it may update them when the website changes; ''declined'' when a person took all the times off, so Toran leaves them off (decision 0041). Null when a person gave them, or there are none.';

create or replace function public.times_now_a_persons()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.opening_hours is distinct from old.opening_hours
      or new.aarti_times is distinct from old.aarti_times)
     and current_user not in ('service_role', 'postgres', 'supabase_admin') then
    new.times_from := case
      when new.opening_hours is null and new.aarti_times is null then 'declined'
      else null
    end;
  end if;
  return new;
end;
$$;
