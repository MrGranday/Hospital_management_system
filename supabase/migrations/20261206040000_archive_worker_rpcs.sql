insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cold-archives',
  'cold-archives',
  false,
  null,
  array['application/x-ndjson', 'application/json']
)
on conflict (id) do update
set public = false,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function audit.archive_partition_rows(
  p_partition_name text,
  p_limit integer default 1000,
  p_offset integer default 0
)
returns table (record jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 1000), 1), 5000);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
begin
  if p_partition_name is null
     or p_partition_name !~ '^events_[0-9]{4}_[0-9]{2}$' then
    raise exception 'Invalid partition name';
  end if;

  if not exists (
    select 1
    from audit.list_archivable_partitions() lap
    where lap.partition_name = p_partition_name
  ) then
    raise exception 'Partition is not eligible for archival';
  end if;

  return query execute format(
    'select to_jsonb(t) from audit.%I t order by occurred_at, id limit $1 offset $2',
    p_partition_name
  ) using v_limit, v_offset;
end;
$$;

create or replace function audit.finalize_archive_partition(
  p_partition_name text,
  p_row_count bigint,
  p_storage_path text,
  p_sha256_checksum text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_range_start timestamptz;
  v_range_end timestamptz;
  v_actual_rows bigint;
begin
  if p_partition_name is null
     or p_partition_name !~ '^events_[0-9]{4}_[0-9]{2}$' then
    raise exception 'Invalid partition name';
  end if;
  if coalesce(p_row_count, -1) < 0 then
    raise exception 'Invalid row count';
  end if;
  if btrim(coalesce(p_storage_path, '')) = '' then
    raise exception 'Storage path is required';
  end if;
  if p_sha256_checksum is null
     or p_sha256_checksum !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid checksum';
  end if;

  if not exists (
    select 1
    from audit.list_archivable_partitions() lap
    where lap.partition_name = p_partition_name
  ) then
    raise exception 'Partition is not eligible for archival';
  end if;

  execute format('lock table audit.%I in share mode', p_partition_name);
  execute format('select count(*) from audit.%I', p_partition_name)
    into v_actual_rows;

  if v_actual_rows <> p_row_count then
    raise exception 'Partition changed during export';
  end if;

  v_range_start := to_date(
    substring(p_partition_name from 'events_([0-9]{4}_[0-9]{2})'),
    'YYYY_MM'
  )::timestamp at time zone 'UTC';
  v_range_end := v_range_start + interval '1 month';

  insert into audit.archive_manifest (
    table_schema,
    table_name,
    partition_name,
    range_start,
    range_end,
    row_count,
    storage_path,
    sha256_checksum,
    archived_by
  ) values (
    'audit',
    'events',
    p_partition_name,
    v_range_start,
    v_range_end,
    p_row_count,
    p_storage_path,
    p_sha256_checksum,
    auth.uid()
  );

  execute format('drop table audit.%I', p_partition_name);
end;
$$;

revoke all on function audit.archive_partition_rows(text, integer, integer)
  from public, anon, authenticated;
revoke all on function audit.finalize_archive_partition(text, bigint, text, text)
  from public, anon, authenticated;
revoke all on function audit.list_archivable_partitions()
  from public, anon, authenticated;

grant usage on schema audit to service_role;
grant execute on function audit.archive_partition_rows(text, integer, integer)
  to service_role;
grant execute on function audit.finalize_archive_partition(text, bigint, text, text)
  to service_role;
grant execute on function audit.list_archivable_partitions()
  to service_role;
