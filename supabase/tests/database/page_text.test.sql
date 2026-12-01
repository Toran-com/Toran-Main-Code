-- Reading the dates written on websites' pages with AI (decision 0037):
-- only Toran admins see what it cost and change the monthly limit; only
-- Toran's own jobs record spending; a page keeps a hash of its words, not
-- the words.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('dddddddd-0000-0000-0000-000000000004', 'admin@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'stranger@example.com');
insert into public.toran_admins (user_id) values ('dddddddd-0000-0000-0000-000000000004');

select is((select monthly_cap_pence from public.ai_budget), 1000,
  'the monthly limit starts at £10');

set local role service_role;
insert into public.ai_spend (job, model, input_tokens, output_tokens, pence)
  values ('page_text', 'claude-haiku-5-5', 3000, 1000, 0.07);
reset role;
select is((select count(*)::int from public.ai_spend), 1,
  'Toran''s jobs record what a read cost');

select throws_ok(
  $$insert into public.website_reads (mandir_id, url, text_hash)
    values ((select id from public.mandirs limit 1), 'https://x.example/', 'Diwali on 8 November')$$,
  '23514', null, 'a page keeps a hash of its words, never the words');

-- A stranger sees neither, and can't change the limit.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.ai_spend), 0,
  'others don''t see AI spending');
select is((select count(*)::int from public.ai_budget), 0,
  'others don''t see the limit');
update public.ai_budget set monthly_cap_pence = 0;
select throws_ok(
  $$insert into public.ai_spend (job, model, input_tokens, output_tokens, pence)
    values ('page_text', 'x', 1, 1, 0)$$,
  '42501', null, 'nobody signed in can record spending');

-- A Toran admin (with their second factor) sees both, and changes the
-- limit.
select set_config('request.jwt.claims',
  '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
select is((select count(*)::int from public.ai_spend), 1,
  'Toran admins see AI spending');
select is((select monthly_cap_pence from public.ai_budget), 1000,
  'and the limit, which the stranger didn''t change');
update public.ai_budget set monthly_cap_pence = 2500;
reset role;
select is((select monthly_cap_pence from public.ai_budget), 2500,
  'Toran admins change the limit');

select * from finish();
rollback;
