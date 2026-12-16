-- Foundation catalog and security invariants (pgTAP).
-- Run with: supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(22);

select is(
  (
    select count(*)::int
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and not c.relispartition
      and not c.relrowsecurity
  ),
  0,
  'every table in public has row level security enabled'
);

select is(
  (
    select count(*)::int
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('audit', 'platform')
      and c.relkind in ('r', 'p')
      and not c.relispartition
      and not c.relrowsecurity
  ),
  0,
  'every audit/platform table has row level security enabled'
);

select is_empty(
  $$
    select c.table_name
    from information_schema.tables c
    where c.table_schema = 'public'
      and c.table_type = 'BASE TABLE'
      and c.table_name not in ('hospitals', 'profiles', 'hospital_counters')
      and not exists (
        select 1
        from information_schema.columns col
        where col.table_schema = 'public'
          and col.table_name = c.table_name
          and col.column_name = 'hospital_id'
          and col.is_nullable = 'NO'
      )
  $$,
  'every domain table has a NOT NULL hospital_id'
);

select is_empty(
  $$
    select c.table_name
    from information_schema.tables c
    where c.table_schema = 'public'
      and c.table_type = 'BASE TABLE'
      and c.table_name not in ('hospitals', 'profiles', 'hospital_counters')
      and not exists (
        select 1
        from pg_policies p
        where p.schemaname = 'public'
          and p.tablename = c.table_name
          and (
            coalesce(p.qual, '') like '%hospital_id%'
            or coalesce(p.with_check, '') like '%hospital_id%'
          )
      )
  $$,
  'every domain table has a policy scoped by hospital_id'
);

select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and c.relname not in ('hospitals', 'profiles', 'hospital_counters')
      and not exists (
        select 1
        from pg_index i
        join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
        where i.indrelid = c.oid
          and a.attname = 'hospital_id'
      )
  $$,
  'every domain table has an index starting with hospital_id'
);

select ok(
  not has_table_privilege('authenticated', 'public.hospitals', 'INSERT'),
  'authenticated cannot insert hospitals'
);

select ok(
  not has_table_privilege('authenticated', 'public.profiles', 'UPDATE'),
  'authenticated has no table-level UPDATE on profiles'
);

select ok(
  has_column_privilege('authenticated', 'public.profiles', 'full_name', 'UPDATE'),
  'authenticated can update profiles.full_name'
);

select ok(
  not has_column_privilege('authenticated', 'public.profiles', 'hospital_id', 'UPDATE'),
  'authenticated cannot update profiles.hospital_id'
);

select ok(
  not has_table_privilege('authenticated', 'public.profiles', 'DELETE'),
  'authenticated cannot delete profiles'
);

select ok(
  not has_table_privilege('authenticated', 'public.hospital_counters', 'SELECT'),
  'authenticated cannot read hospital_counters directly'
);

select is(
  (
    select count(*)::int
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'audit', 'platform')
      and c.relkind in ('r', 'p')
      and not c.relispartition
      and has_table_privilege('authenticated', c.oid, 'DELETE')
  ),
  0,
  'authenticated has no DELETE privilege on any application table'
);

select ok(
  not has_table_privilege('authenticated', 'public.payments', 'UPDATE'),
  'payments are append-only (no UPDATE grant)'
);

select ok(
  not has_table_privilege('authenticated', 'public.stock_movements', 'UPDATE'),
  'stock movements are append-only (no UPDATE grant)'
);

select ok(
  not has_table_privilege('authenticated', 'public.dispensations', 'UPDATE'),
  'dispensations are append-only (no UPDATE grant)'
);

select ok(
  not has_table_privilege('authenticated', 'audit.events', 'INSERT'),
  'authenticated cannot insert audit.events directly'
);

select ok(
  not has_table_privilege('authenticated', 'audit.events', 'UPDATE'),
  'audit.events is append-only (no UPDATE grant)'
);

select ok(
  not has_table_privilege('authenticated', 'platform.audit_events', 'INSERT'),
  'authenticated cannot insert platform.audit_events directly'
);

select ok(
  not has_function_privilege('authenticated', 'public.custom_access_token_hook(jsonb)', 'EXECUTE'),
  'authenticated cannot execute the auth token hook'
);

select ok(
  has_function_privilege('supabase_auth_admin', 'public.custom_access_token_hook(jsonb)', 'EXECUTE'),
  'supabase_auth_admin can execute the auth token hook'
);

select is(
  (select count(*)::int from storage.buckets where id = 'hospital-logos'),
  1,
  'hospital-logos storage bucket exists'
);

select is(
  (
    select count(*)::int
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and not t.tgisinternal
      and t.tgname like '%_audit'
  ) > 0,
  true,
  'hospital data tables have audit triggers'
);

select * from finish();
rollback;
