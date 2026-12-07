-- Enterprise indexes, pre-auth data minimization, and lifecycle pgTAP tests.
-- Run with: supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(18);

select ok(
  exists (select 1 from pg_extension where extname = 'pg_trgm'),
  'pg_trgm extension is installed for patient/provider search'
);

select has_index('public', 'patients', 'patients_full_name_trgm_idx', 'patients trigram index exists');
select has_index('public', 'patients', 'patients_hospital_mrn_pattern_idx', 'patients mrn prefix index exists');
select has_index('public', 'patients', 'patients_hospital_keyset_idx', 'patients keyset pagination index exists');
select has_index('public', 'appointments', 'appointments_hospital_status_start_idx', 'appointments hot-queue index exists');
select has_index('public', 'visits', 'visits_hospital_status_created_idx', 'visits hot-queue index exists');

select ok(
  (select relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'audit' and c.relname = 'archive_manifest'),
  'audit.archive_manifest has RLS enabled'
);

select ok(
  not has_function_privilege('anon', 'public.refresh_all_dashboard_summaries()', 'execute'),
  'anon cannot execute refresh_all_dashboard_summaries'
);

select has_function(
  'audit',
  'archive_partition_rows',
  array['text', 'integer', 'integer'],
  'audit.archive_partition_rows exists'
);

select has_function(
  'audit',
  'finalize_archive_partition',
  array['text', 'bigint', 'text', 'text'],
  'audit.finalize_archive_partition exists'
);

select ok(
  has_function_privilege(
    'service_role',
    'audit.archive_partition_rows(text,integer,integer)',
    'execute'
  ),
  'service_role can read archive partition rows'
);

select ok(
  not has_function_privilege(
    'authenticated',
    'audit.finalize_archive_partition(text,bigint,text,text)',
    'execute'
  ),
  'authenticated cannot finalize archive partitions'
);

select ok(
  exists (
    select 1 from storage.buckets
    where id = 'cold-archives' and public = false
  ),
  'cold-archives bucket exists and is private'
);

select has_function(
  'public',
  'list_archivable_partitions',
  array[]::text[],
  'public.list_archivable_partitions wrapper exists'
);

select has_function(
  'public',
  'archive_partition_rows',
  array['text', 'integer', 'integer'],
  'public.archive_partition_rows wrapper exists'
);

select has_function(
  'public',
  'finalize_archive_partition',
  array['text', 'bigint', 'text', 'text'],
  'public.finalize_archive_partition wrapper exists'
);

select ok(
  has_function_privilege(
    'service_role',
    'public.archive_partition_rows(text,integer,integer)',
    'execute'
  ),
  'service_role can execute public archive reader'
);

select ok(
  not has_function_privilege(
    'authenticated',
    'public.finalize_archive_partition(text,bigint,text,text)',
    'execute'
  ),
  'authenticated cannot execute public archive finalizer'
);

select * from finish();
rollback;
