-- Daily times from a mandir's website (decision 0040): Toran's own access
-- keeps them marked as from the website; once a person changes them,
-- they're theirs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@example.com');
insert into public.mandirs (id, slug, name, town, region, status) values
  ('10000000-0000-0000-0000-000000000001', 'mandir-one', 'Mandir One', 'Harrow', 'London', 'claimed');
insert into public.mandir_admins (mandir_id, user_id) values
  ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001');

-- Toran fills them in.
set local role service_role;
select lives_ok(
  $$update public.mandirs set
      aarti_times = '[{"name": "Mangla aarti", "time": "07:30"}]',
      times_from = 'website',
      times_url = 'https://mandir-one.example/timings'
    where slug = 'mandir-one'$$,
  'Toran fills in times from the website');
select is((select times_from from public.mandirs where slug = 'mandir-one'),
  'website', 'and they say where they came from');
select throws_ok(
  $$update public.mandirs set times_from = 'a guess' where slug = 'mandir-one'$$,
  '23514', null, 'only from the website');

-- Toran updating them again keeps the mark.
select lives_ok(
  $$update public.mandirs set aarti_times = '[{"name": "Mangla aarti", "time": "07:00"}]'
    where slug = 'mandir-one'$$,
  'Toran updates them when the website changes');
reset role;

-- The committee saves other details: the times are still the website's.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "aaaaaaaa-0000-0000-0000-000000000001", "role": "authenticated"}', true);
update public.mandirs set phone = '020 0000 0000' where slug = 'mandir-one';
select is((select times_from from public.mandirs where slug = 'mandir-one'),
  'website', 'other details saved leave the times the website''s');

-- The committee changes the times: now they're theirs.
update public.mandirs set aarti_times = '[{"name": "Mangla aarti", "time": "06:45"}]'
  where slug = 'mandir-one';
reset role;
select is((select times_from from public.mandirs where slug = 'mandir-one'),
  null, 'times a person changes are theirs');

select * from finish();
rollback;
