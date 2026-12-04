-- "What Toran did for you" (decision 0041): the committee sees what Toran
-- changed on its page and can mark it undone, nothing more; and times a
-- person takes off stay off.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'b@example.com');
insert into public.mandirs (id, slug, name, town, region, status) values
  ('10000000-0000-0000-0000-000000000001', 'mandir-one', 'Mandir One', 'Harrow', 'London', 'claimed');
insert into public.mandir_admins (mandir_id, user_id) values
  ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.autopilot_actions (mandir_id, kind, title) values
  ('10000000-0000-0000-0000-000000000001', 'times', 'Opening and aarti times');
update public.mandirs set aarti_times = '[{"name": "Aarti", "time": "19:00"}]',
  times_from = 'website' where slug = 'mandir-one';

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "aaaaaaaa-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select is((select count(*)::int from public.autopilot_actions), 1,
  'the committee sees what Toran did');
select lives_ok($$update public.autopilot_actions set undone_at = now()$$,
  'and can mark it undone');
select throws_ok($$update public.autopilot_actions set title = 'Something else'$$,
  '42501', null, 'but not change what it says');
select throws_ok(
  $$insert into public.autopilot_actions (mandir_id, kind, title)
    values ('10000000-0000-0000-0000-000000000001', 'added', 'Made up')$$,
  '42501', null, 'nor add to it');

-- Taking every time off: Toran doesn't fill them in again.
update public.mandirs set aarti_times = null where slug = 'mandir-one';
reset role;
select is((select times_from from public.mandirs where slug = 'mandir-one'),
  'declined', 'times a person takes off stay off');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "aaaaaaaa-0000-0000-0000-000000000001", "role": "authenticated"}', true);
update public.mandirs set aarti_times = '[{"name": "Aarti", "time": "18:30"}]' where slug = 'mandir-one';
reset role;
select is((select times_from from public.mandirs where slug = 'mandir-one'),
  null, 'times a person gives are theirs');

-- Someone else's committee sees nothing.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "aaaaaaaa-0000-0000-0000-000000000002", "role": "authenticated"}', true);
select is((select count(*)::int from public.autopilot_actions), 0,
  'another committee doesn''t see it');
reset role;
select throws_ok(
  $$insert into public.autopilot_actions (mandir_id, kind, title)
    values ('10000000-0000-0000-0000-000000000001', 'removed', 'x')$$,
  '23514', null, 'only the kinds of change Toran makes');

select * from finish();
rollback;
