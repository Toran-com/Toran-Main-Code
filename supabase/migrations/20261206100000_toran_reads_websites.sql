-- Toran reads every listed mandir's website (decision 0042): a mandir with
-- no committee yet has its website linked by Toran itself, so the nightly
-- website job keeps its page in step with it, as for a website a committee
-- linked. What Toran puts on from such a website isn't confirmed by the
-- mandir: it says "From the mandir's website".

alter table public.website_connections
  add column linked_by_toran boolean not null default false;

comment on column public.website_connections.linked_by_toran is
  'Toran linked this website itself, for a mandir with no committee yet (decision 0042): it follows the mandir''s website address, and what it puts on isn''t confirmed by the mandir. False once a committee links it.';

-- The websites to read tonight: every linked one at a mandir that's shown,
-- with or without a committee, longest ago first.
create or replace function public.website_connections_due(max_sites integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_to_json(c)::jsonb order by c.last_checked_at nulls first), '[]'::jsonb)
  from (
    select w.mandir_id, w.website, w.auto_publish, w.read_posters, w.last_checked_at,
      w.linked_by_toran, m.slug, m.name, m.town
    from public.website_connections w
    join public.mandirs m on m.id = w.mandir_id
    where m.status in ('listed', 'claimed')
    order by w.last_checked_at nulls first
    limit max_sites
  ) c;
$$;
