-- The outreach kit (/ops/outreach, decision 0043): each mandir's numbers on
-- Toran, for a Toran admin to show its committee what Toran already does
-- for it. Counts only, as the Numbers page has them: no people.

create or replace function public.outreach_numbers(since date)
returns table (
  id uuid,
  slug text,
  name text,
  town text,
  region text,
  status text,
  website text,
  committee int,
  linked boolean,
  has_times boolean,
  upcoming int,
  from_website int,
  views int,
  followers int,
  asks int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_toran_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
  select m.id, m.slug, m.name, m.town, m.region, m.status, m.website,
    (select count(*)::int from public.mandir_admins a where a.mandir_id = m.id),
    exists (select 1 from public.website_connections w where w.mandir_id = m.id),
    (m.opening_hours is not null or m.aarti_times is not null),
    (select count(*)::int from public.events e
      where e.mandir_id = m.id and e.status = 'published'
        and (e.starts_at >= now() or exists (
          select 1 from public.event_occurrences o
          where o.event_id = e.id and not o.cancelled and o.starts_at >= now()))),
    (select count(*)::int from public.events e
      where e.mandir_id = m.id and e.status = 'published' and e.origin = 'website'
        and (e.starts_at >= now() or exists (
          select 1 from public.event_occurrences o
          where o.event_id = e.id and not o.cancelled and o.starts_at >= now()))),
    coalesce((select sum(c.count)::int from public.daily_counts c
      where c.metric = 'view' and c.day >= since
        and (c.path = '/mandirs/' || m.slug or starts_with(c.path, '/mandirs/' || m.slug || '/'))), 0),
    greatest(0, coalesce((select sum(case c.metric when 'follow' then c.count else -c.count end)::int
      from public.daily_counts c
      where c.metric in ('follow', 'unfollow') and c.path = '/mandirs/' || m.slug), 0)),
    coalesce((select sum(c.count)::int from public.daily_counts c
      where c.metric = 'ask' and c.path = '/mandirs/' || m.slug), 0)
  from public.mandirs m
  where m.status <> 'hidden';
end;
$$;

revoke all on function public.outreach_numbers(date) from public, anon;
grant execute on function public.outreach_numbers(date) to authenticated;
