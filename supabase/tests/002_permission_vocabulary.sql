-- Permission vocabulary and RLS bridge invariants (pgTAP).
-- Run with: supabase test db
--
-- Policies and SECURITY DEFINER functions may keep legacy two-part names, but
-- every such name must resolve through private.permission_equivalents. Any
-- three-part name must be a declared permission.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(6);

select is_empty(
  $$
    select legacy_key || ' -> ' || canonical_key
    from private.permission_equivalents
    where legacy_key !~ '^[a-z_]+:[a-z_]+$'
       or canonical_key !~ '^[a-z_]+:[a-z_]+:[a-z_]+$'
  $$,
  'every equivalence maps a two-part legacy key to a three-part canonical key'
);

select is_empty(
  $$
    select e.legacy_key || ' -> ' || e.canonical_key
    from private.permission_equivalents e
    left join public.permissions p on p.key = e.canonical_key
    where p.id is null
  $$,
  'every equivalence target is a declared permission'
);

select is_empty(
  $$
    with refs as (
      select distinct (regexp_matches(
        coalesce(p.qual, '') || ' ' || coalesce(p.with_check, ''),
        'has_permission\('([a-z_:]+)'\)',
        'g'
      ))[1] as key
      from pg_policies p
      where p.schemaname = 'public'
    )
    select key
    from refs
    where key is not null
      and (
        (
          array_length(string_to_array(key, ':'), 1) = 2
          and split_part(key, ':', 1) not in
            ('audit', 'hospitals', 'reports', 'roles', 'services', 'settings', 'users')
          and not exists (
            select 1 from private.permission_equivalents e where e.legacy_key = key
          )
        )
        or (
          array_length(string_to_array(key, ':'), 1) = 3
          and not exists (select 1 from public.permissions p where p.key = key)
        )
      )
  $$,
  'every permission named in an RLS policy is declared or bridged'
);

select is_empty(
  $$
    with refs as (
      select distinct (regexp_matches(
        coalesce(pr.prosrc, ''),
        'has_permission\('([a-z_:]+)'\)',
        'g'
      ))[1] as key
      from pg_proc pr
      join pg_namespace n on n.oid = pr.pronamespace
      where n.nspname in ('public', 'private')
        and pr.prokind = 'f'
    )
    select key
    from refs
    where key is not null
      and (
        (
          array_length(string_to_array(key, ':'), 1) = 2
          and split_part(key, ':', 1) not in
            ('audit', 'hospitals', 'reports', 'roles', 'services', 'settings', 'users')
          and not exists (
            select 1 from private.permission_equivalents e where e.legacy_key = key
          )
        )
        or (
          array_length(string_to_array(key, ':'), 1) = 3
          and not exists (select 1 from public.permissions p where p.key = key)
        )
      )
  $$,
  'every permission named in a function body is declared or bridged'
);

select is(
  (
    select pr.prosecdef
    from pg_proc pr
    join pg_namespace n on n.oid = pr.pronamespace
    where n.nspname = 'private'
      and pr.proname = 'has_permission'
      and pr.pronargs = 1
      and pr.proargtypes[0] = 'text'::regtype
  ),
  true,
  'private.has_permission is SECURITY DEFINER'
);

select ok(
  not has_table_privilege('authenticated', 'private.permission_equivalents', 'select'),
  'authenticated cannot read the equivalence table directly'
);

select * from finish();

rollback;
