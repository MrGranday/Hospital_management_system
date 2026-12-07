create or replace function public.list_archivable_partitions()
returns table (
  table_schema text,
  table_name text,
  partition_name text,
  cutoff_date timestamptz,
  cold_bucket text
)
language sql
stable
security definer
set search_path = ''
as $$
  select * from audit.list_archivable_partitions();
$$;

create or replace function public.archive_partition_rows(
  p_partition_name text,
  p_limit integer default 1000,
  p_offset integer default 0
)
returns table (record jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select * from audit.archive_partition_rows(p_partition_name, p_limit, p_offset);
$$;

create or replace function public.finalize_archive_partition(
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
begin
  perform audit.finalize_archive_partition(
    p_partition_name,
    p_row_count,
    p_storage_path,
    p_sha256_checksum
  );
end;
$$;

revoke all on function public.list_archivable_partitions()
  from public, anon, authenticated;
revoke all on function public.archive_partition_rows(text, integer, integer)
  from public, anon, authenticated;
revoke all on function public.finalize_archive_partition(text, bigint, text, text)
  from public, anon, authenticated;

grant execute on function public.list_archivable_partitions()
  to service_role;
grant execute on function public.archive_partition_rows(text, integer, integer)
  to service_role;
grant execute on function public.finalize_archive_partition(text, bigint, text, text)
  to service_role;

notify pgrst, 'reload schema';
