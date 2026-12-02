-- One event told by two sources (decision 0039): a copy Toran posted
-- because another source gave just the same keeps which source that was.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into public.mandirs (id, slug, name, town, region, status) values
  ('10000000-0000-0000-0000-000000000001', 'mandir-one', 'Mandir One', 'Harrow', 'London', 'listed');
insert into public.event_claims (id, mandir_id, proposed) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   '{"title":"Annakut darshan","date":"2027-10-30","time":"11:00","summary":"","repeat":"none","until":"","from":"website","link":""}');

select is((select confirmed_by from public.event_claims), null,
  'a waiting copy has not been confirmed');
select lives_ok(
  $$update public.event_claims set confirmed_by = 'email', auto_published_at = now()$$,
  'a poster by email can confirm a website''s copy');
select is((select confirmed_by from public.event_claims), 'email',
  'and says so');
select throws_ok(
  $$update public.event_claims set confirmed_by = 'a person'$$,
  '23514', null, 'only a known source confirms');

select * from finish();
rollback;
