-- Phase E.4: Department Stock Requests & Stock Counts
-- Additive migration with RLS, indexes, and audit triggers.

create table if not exists public.stock_requests (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  request_no text not null check (btrim(request_no) <> ''),
  department text not null check (btrim(department) <> ''),
  destination_location_id uuid references public.stock_locations (id),
  requested_by uuid not null references auth.users (id) default auth.uid(),
  status text not null check (status in ('pending', 'approved', 'issued', 'rejected')) default 'pending',
  reviewed_by uuid references auth.users (id),
  reviewed_at timestamptz,
  reject_reason text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint stock_requests_no_hospital_key unique (hospital_id, request_no)
);

create index if not exists stock_requests_hospital_status_idx
  on public.stock_requests (hospital_id, status, created_at desc);

create trigger stock_requests_audit
  after insert or update or delete on public.stock_requests
  for each row execute function private.write_audit_event();

alter table public.stock_requests enable row level security;

create policy stock_requests_select on public.stock_requests
  for select to authenticated
  using (hospital_id = (select private.current_hospital_id()));

create policy stock_requests_insert on public.stock_requests
  for insert to authenticated
  with check (hospital_id = (select private.current_hospital_id()));

create policy stock_requests_update on public.stock_requests
  for update to authenticated
  using (hospital_id = (select private.current_hospital_id()))
  with check (hospital_id = (select private.current_hospital_id()));

revoke all on public.stock_requests from anon, authenticated;
grant select, insert, update on public.stock_requests to authenticated;

create table if not exists public.stock_request_lines (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  request_id uuid not null references public.stock_requests (id) on delete cascade,
  item_id uuid not null references public.items (id),
  requested_qty integer not null check (requested_qty > 0),
  issued_qty integer not null check (issued_qty >= 0) default 0,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists stock_request_lines_hospital_req_idx
  on public.stock_request_lines (hospital_id, request_id);

alter table public.stock_request_lines enable row level security;

create policy stock_request_lines_select on public.stock_request_lines
  for select to authenticated
  using (hospital_id = (select private.current_hospital_id()));

create policy stock_request_lines_insert on public.stock_request_lines
  for insert to authenticated
  with check (hospital_id = (select private.current_hospital_id()));

create policy stock_request_lines_update on public.stock_request_lines
  for update to authenticated
  using (hospital_id = (select private.current_hospital_id()))
  with check (hospital_id = (select private.current_hospital_id()));

revoke all on public.stock_request_lines from anon, authenticated;
grant select, insert, update on public.stock_request_lines to authenticated;

-- Stock Counts & Variance
create table if not exists public.stock_counts (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  count_no text not null check (btrim(count_no) <> ''),
  location_id uuid references public.stock_locations (id),
  status text not null check (status in ('draft', 'completed')) default 'completed',
  counted_by uuid not null references auth.users (id) default auth.uid(),
  completed_at timestamptz default now(),
  notes text,
  created_at timestamptz not null default now(),
  constraint stock_counts_no_hospital_key unique (hospital_id, count_no)
);

create index if not exists stock_counts_hospital_created_idx
  on public.stock_counts (hospital_id, created_at desc);

create trigger stock_counts_audit
  after insert or update or delete on public.stock_counts
  for each row execute function private.write_audit_event();

alter table public.stock_counts enable row level security;

create policy stock_counts_select on public.stock_counts
  for select to authenticated
  using (hospital_id = (select private.current_hospital_id()));

create policy stock_counts_insert on public.stock_counts
  for insert to authenticated
  with check (hospital_id = (select private.current_hospital_id()));

revoke all on public.stock_counts from anon, authenticated;
grant select, insert on public.stock_counts to authenticated;

create table if not exists public.stock_count_lines (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  count_id uuid not null references public.stock_counts (id) on delete cascade,
  item_id uuid not null references public.items (id),
  system_qty integer not null check (system_qty >= 0),
  counted_qty integer not null check (counted_qty >= 0),
  variance_qty integer generated always as (counted_qty - system_qty) stored,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists stock_count_lines_hospital_count_idx
  on public.stock_count_lines (hospital_id, count_id);

alter table public.stock_count_lines enable row level security;

create policy stock_count_lines_select on public.stock_count_lines
  for select to authenticated
  using (hospital_id = (select private.current_hospital_id()));

create policy stock_count_lines_insert on public.stock_count_lines
  for insert to authenticated
  with check (hospital_id = (select private.current_hospital_id()));

revoke all on public.stock_count_lines from anon, authenticated;
grant select, insert on public.stock_count_lines to authenticated;
