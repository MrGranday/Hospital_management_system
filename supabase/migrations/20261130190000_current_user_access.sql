-- Resolve the signed-in user's role, permissions and enabled modules from the
-- database instead of a possibly stale JWT snapshot. Permission and module
-- changes take effect on the next request without waiting for token refresh.

create or replace function public.current_user_access()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_profile record;
  v_role text;
  v_perms text[];
  v_modules text[];
begin
  if v_user is null then
    return null;
  end if;

  select p.hospital_id, p.is_active
    into v_profile
  from public.profiles p
  where p.user_id = v_user;

  if not found or not v_profile.is_active then
    return null;
  end if;

  select r.key
    into v_role
  from public.user_roles ur
  join public.roles r on r.id = ur.role_id
  where ur.user_id = v_user
    and (r.hospital_id is null or r.hospital_id = v_profile.hospital_id)
  order by (r.key = 'hospital_admin') desc, r.key
  limit 1;

  select coalesce(array_agg(distinct hm.module_key), '{}')
    into v_modules
  from public.hospital_modules hm
  where hm.enabled
    and hm.hospital_id = v_profile.hospital_id;

  if v_role = 'super_admin' then
    select coalesce(array_agg(distinct p.key), '{}')
      into v_perms
    from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.permissions p on p.id = rp.permission_id
    where ur.user_id = v_user;
  elsif v_role = 'hospital_admin' then
    select coalesce(array_agg(distinct p.key), '{}')
      into v_perms
    from public.permissions p
    left join public.hospital_modules hm
      on hm.hospital_id = v_profile.hospital_id
     and hm.module_key = p.module
     and hm.enabled
    where not p.clinical_authoring
      and p.module <> 'platform'
      and (
        hm.module_key is not null
        or p.module in ('users', 'roles', 'settings', 'audit', 'reports')
      );
  else
    select coalesce(array_agg(distinct p.key), '{}')
      into v_perms
    from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.permissions p on p.id = rp.permission_id
    join public.hospital_modules hm
      on hm.hospital_id = v_profile.hospital_id
     and hm.module_key = p.module
     and hm.enabled
    where ur.user_id = v_user;
  end if;

  return jsonb_build_object(
    'role', coalesce(v_role, ''),
    'permissions', to_jsonb(coalesce(v_perms, '{}'::text[])),
    'modules', to_jsonb(coalesce(v_modules, '{}'::text[]))
  );
end;
$$;

revoke execute on function public.current_user_access() from public, anon;
grant execute on function public.current_user_access() to authenticated;
