create table if not exists public.pawfinder_reports (
  id uuid primary key,
  created_at timestamptz not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object')
);

alter table public.pawfinder_reports enable row level security;

revoke all on public.pawfinder_reports from anon, authenticated;
grant select, insert on public.pawfinder_reports to service_role;

create index if not exists pawfinder_reports_recent
  on public.pawfinder_reports (created_at desc);
