-- Retention policy configuration and cold-storage partition archival helpers.
-- Additive migration only.

create table if not exists audit.retention_policies (
  table_schema text not null,
  table_name text not null,
  retention_years integer not null check (retention_years >= 1 and retention_years <= 50),
  cold_bucket text not null default 'cold-archives',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  primary key (table_schema, table_name)
);

alter table audit.retention_policies enable row level security;

create policy retention_policies_select on audit.retention_policies
  for select to authenticated
  using (private.has_permission('audit:read'));

revoke all on audit.retention_policies from anon, authenticated;
grant select on audit.retention_policies to authenticated;

insert into audit.retention_policies (table_schema, table_name, retention_years, cold_bucket)
values ('audit', 'events', 7, 'cold-archives')
on conflict (table_schema, table_name) do nothing;

create or replace function audit.list_archivable_partitions()
returns table (
  table_schema text,
  table_name text,
  partition_name text,
  cutoff_date timestamptz,
  cold_bucket text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_retention_years int;
  v_bucket text;
  v_cutoff timestamptz;
begin
  select rp.retention_years, rp.cold_bucket
    into v_retention_years, v_bucket
  from audit.retention_policies rp
  where rp.table_schema = 'audit' and rp.table_name = 'events';

  if v_retention_years is null then
    v_retention_years := 7;
    v_bucket := 'cold-archives';
  end if;

  v_cutoff := date_trunc('month', now() at time zone 'utc') - make_interval(years => v_retention_years);

  return query
  select
    'audit'::text,
    'events'::text,
    c.relname::text,
    v_cutoff,
    v_bucket
  from pg_inherits i
  join pg_class c on c.oid = i.inhrelid
  join pg_namespace n on n.oid = c.relnamespace
  where i.inhparent = 'audit.events'::regclass
    and n.nspname = 'audit'
    and c.relname ~ '^events_[0-9]{4}_[0-9]{2}$'
    and to_date(substring(c.relname from 'events_([0-9]{4}_[0-9]{2})'), 'YYYY_MM') < v_cutoff::date
    and not exists (
      select 1 from audit.archive_manifest am where am.partition_name = c.relname
    );
end;
$$;

revoke all on function audit.list_archivable_partitions() from public, anon, authenticated;
