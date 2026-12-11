-- Toran links the websites of mandirs with a committee too (decision 0045),
-- unless the committee stopped Toran reading it. Stopping deletes the link,
-- so that choice is kept here, or Toran would link it again that night.

create table public.website_declines (
  mandir_id uuid primary key references public.mandirs (id) on delete cascade,
  declined_at timestamptz not null default now()
);

comment on table public.website_declines is
  'Mandirs whose committee stopped Toran reading their website (decision 0045): Toran doesn''t link it again until they link it themselves. No personal data.';

alter table public.website_declines enable row level security;
revoke all on public.website_declines from anon, authenticated;
grant select, insert, update, delete on public.website_declines to authenticated;
grant select, insert, update, delete on public.website_declines to service_role;

create policy "Committees see their website choice"
  on public.website_declines for select to authenticated
  using (public.is_mandir_admin(mandir_id) or public.is_toran_admin());

create policy "Committees stop Toran reading their website"
  on public.website_declines for insert to authenticated
  with check (public.is_mandir_admin(mandir_id));

create policy "Committees change their website choice"
  on public.website_declines for update to authenticated
  using (public.is_mandir_admin(mandir_id))
  with check (public.is_mandir_admin(mandir_id));

create policy "Committees let Toran read their website again"
  on public.website_declines for delete to authenticated
  using (public.is_mandir_admin(mandir_id));

comment on column public.website_connections.linked_by_toran is
  'Toran linked this website itself (decisions 0042 and 0045): it follows the mandir''s website address, and what it puts on isn''t confirmed by the mandir. False once a committee links it.';
