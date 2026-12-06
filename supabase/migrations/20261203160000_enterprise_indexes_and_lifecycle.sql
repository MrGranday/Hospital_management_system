-- Enterprise indexing, pre-auth data minimization, and partition/archive lifecycle.
-- Never edit merged migrations; all changes are additive.

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

-- 1. Fast patient & provider search indexes (trigram + prefix + keyset)
create index if not exists patients_full_name_trgm_idx
  on public.patients using gin (full_name extensions.gin_trgm_ops)
  where deleted_at is null and merged_into_id is null;

create index if not exists patients_hospital_mrn_pattern_idx
  on public.patients (hospital_id, mrn text_pattern_ops)
  where deleted_at is null and merged_into_id is null;

create index if not exists patients_hospital_phone_pattern_idx
  on public.patients (hospital_id, phone text_pattern_ops)
  where deleted_at is null and phone is not null;

create index if not exists patients_hospital_keyset_idx
  on public.patients (hospital_id, created_at desc, id desc)
  where deleted_at is null and merged_into_id is null;

create index if not exists profiles_full_name_trgm_idx
  on public.profiles using gin (full_name extensions.gin_trgm_ops)
  where is_active = true;

-- 2. Hot operational queue composite indexes
create index if not exists appointments_hospital_status_start_idx
  on public.appointments (hospital_id, status, starts_at)
  where deleted_at is null;

create index if not exists visits_hospital_status_created_idx
  on public.visits (hospital_id, status, created_at desc)
  where deleted_at is null;

-- 3. Minimize pre-authentication hospital preload payload (no UUID or module list to anon)
create or replace function public.preload_hospital(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', h.name,
    'status', h.status
  )
  from public.hospitals h
  where h.code = lower(btrim(coalesce(p_code, '')))
  limit 1;
$$;

revoke all on function public.preload_hospital(text) from public;
grant execute on function public.preload_hospital(text) to anon, authenticated;

-- 4. Automated monthly partition maintenance for audit.events
create or replace function audit.ensure_monthly_partitions(p_months_ahead int default 3)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_created int := 0;
  v_month_start date;
  v_month_end date;
  v_part_name text;
  i int;
begin
  for i in 0..greatest(0, p_months_ahead) loop
    v_month_start := date_trunc('month', (now() at time zone 'utc')::date + (i || ' months')::interval)::date;
    v_month_end := (v_month_start + interval '1 month')::date;
    v_part_name := format('events_%s', to_char(v_month_start, 'YYYY_MM'));

    if to_regclass(format('audit.%I', v_part_name)) is null then
      execute format(
        'create table if not exists audit.%I partition of audit.events for values from (%L) to (%L)',
        v_part_name,
        v_month_start::timestamptz,
        v_month_end::timestamptz
      );
      v_created := v_created + 1;
    end if;
  end loop;
  return v_created;
end;
$$;

-- 5. Cold-storage archival manifest (tracks partitions exported to cold storage)
create table if not exists audit.archive_manifest (
  id uuid primary key default gen_random_uuid(),
  table_schema text not null,
  table_name text not null,
  partition_name text not null unique,
  range_start timestamptz not null,
  range_end timestamptz not null,
  row_count bigint not null check (row_count >= 0),
  storage_path text not null,
  sha256_checksum text not null,
  archived_at timestamptz not null default now(),
  archived_by uuid references auth.users(id)
);

alter table audit.archive_manifest enable row level security;

create policy archive_manifest_select on audit.archive_manifest
  for select to authenticated
  using (private.has_permission('audit:read'));

revoke all on audit.archive_manifest from anon, authenticated;
grant select on audit.archive_manifest to authenticated;
