begin;
alter table public.pawfinder_reports add column if not exists owner_id uuid references auth.users(id) on delete set null;

create table if not exists public.pawfinder_sightings (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.pawfinder_reports(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 3 and 300),
  zone text not null default '' check (char_length(zone) <= 100),
  created_at timestamptz not null default now()
);
create index if not exists pawfinder_sightings_report_idx
  on public.pawfinder_sightings(report_id, created_at desc);
alter table public.pawfinder_sightings enable row level security;
revoke all on public.pawfinder_sightings from anon, authenticated;
grant select (id, report_id, message, zone, created_at) on public.pawfinder_sightings to authenticated;
grant insert (report_id, message, zone) on public.pawfinder_sightings to authenticated;
drop policy if exists pawfinder_sightings_read on public.pawfinder_sightings;
create policy pawfinder_sightings_read on public.pawfinder_sightings for select to authenticated using (true);

create or replace function public.pawfinder_is_open(report uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.pawfinder_reports
    where id = report and payload->>'resolved' is distinct from 'true');
$$;
revoke all on function public.pawfinder_is_open(uuid) from public;
grant execute on function public.pawfinder_is_open(uuid) to authenticated;
drop policy if exists pawfinder_sightings_add on public.pawfinder_sightings;
create policy pawfinder_sightings_add on public.pawfinder_sightings for insert to authenticated
  with check (author_id = (select auth.uid()) and public.pawfinder_is_open(report_id));

create or replace function public.pawfinder_resolve(report uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  update public.pawfinder_reports set payload = jsonb_set(payload, '{resolved}', 'true'::jsonb)
    where id = report and owner_id = (select auth.uid());
  return found;
end;
$$;
revoke all on function public.pawfinder_resolve(uuid) from public;
grant execute on function public.pawfinder_resolve(uuid) to authenticated;
create or replace function public.pawfinder_owns_report(report uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.pawfinder_reports
    where id = report and owner_id = (select auth.uid()));
$$;
revoke all on function public.pawfinder_owns_report(uuid) from public;
grant execute on function public.pawfinder_owns_report(uuid) to authenticated;

create table if not exists public.pawfinder_geocoder_rate (
  id boolean primary key default true check (id),
  last_request timestamptz not null default '-infinity'
);
alter table public.pawfinder_geocoder_rate enable row level security;
revoke all on public.pawfinder_geocoder_rate from anon, authenticated;
insert into public.pawfinder_geocoder_rate(id) values (true) on conflict do nothing;

create or replace function public.pawfinder_claim_geocode()
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  update public.pawfinder_geocoder_rate set last_request = clock_timestamp()
    where id and last_request < clock_timestamp() - interval '1100 milliseconds';
  return found;
end;
$$;
revoke all on function public.pawfinder_claim_geocode() from public;
grant execute on function public.pawfinder_claim_geocode() to service_role;
commit;
