-- Allow the platform super admin to create additional hospital administrator
-- accounts for an existing hospital. Hospital staff accounts remain the
-- hospital administrator's responsibility.

create or replace function platform.create_hospital_admin(
  p_hospital_id uuid,
  p_user_id uuid,
  p_username text,
  p_full_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_role_id uuid;
  v_created_role boolean := false;
  v_status text;
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_full_name text := btrim(coalesce(p_full_name, ''));
begin
  if not private.is_super_admin() then
    raise exception 'not_super_admin';
  end if;

  select h.status
    into v_status
  from public.hospitals h
  where h.id = p_hospital_id;

  if v_status is null then
    raise exception 'hospital_not_found';
  end if;

  if v_status = 'archived' then
    raise exception 'hospital_archived';
  end if;

  if v_username !~ '^[a-z0-9](?:[a-z0-9._-]{1,30}[a-z0-9])?$' then
    raise exception 'admin_username_invalid';
  end if;

  if char_length(v_full_name) < 2 or char_length(v_full_name) > 120 then
    raise exception 'admin_full_name_invalid';
  end if;

  select r.id
    into v_role_id
  from public.roles r
  where r.key = 'hospital_admin'
    and r.hospital_id = p_hospital_id
  limit 1;

  if v_role_id is null then
    insert into public.roles (
      hospital_id, key, name, description, is_system, created_by
    ) values (
      p_hospital_id,
      'hospital_admin',
      'Hospital Administrator',
      'System role for the hospital administrator account.',
      true,
      v_actor
    )
    on conflict do nothing
    returning id into v_role_id;

    if v_role_id is not null then
      v_created_role := true;
    else
      select r.id
        into v_role_id
      from public.roles r
      where r.hospital_id = p_hospital_id
        and r.key = 'hospital_admin'
      limit 1;
    end if;
  end if;

  if v_role_id is null then
    raise exception 'hospital_admin_role_missing';
  end if;

  if v_created_role then
    insert into public.role_permissions (role_id, permission_id, hospital_id)
    select v_role_id, p.id, p_hospital_id
    from public.permissions p
    join public.hospital_modules hm
      on hm.hospital_id = p_hospital_id
     and hm.module_key = p.module
     and hm.enabled
    where not p.clinical_authoring
      and p.module <> 'platform'
    on conflict do nothing;
  end if;

  insert into public.profiles (
    user_id, hospital_id, username, full_name, must_change_password, role_id, created_by
  ) values (
    p_user_id, p_hospital_id, v_username, v_full_name, true, v_role_id, v_actor
  );

  insert into public.user_roles (user_id, role_id, hospital_id, assigned_by)
  values (p_user_id, v_role_id, p_hospital_id, v_actor);

  insert into platform.audit_events (
    actor_id, actor_role, action, hospital_id, target_table, target_id, details
  ) values (
    v_actor,
    'super_admin',
    'hospital.admin_created',
    p_hospital_id,
    'public.profiles',
    p_user_id,
    jsonb_build_object('username', v_username, 'full_name', v_full_name)
  );

  return p_user_id;
end;
$$;

create or replace function public.create_hospital_admin(
  p_hospital_id uuid,
  p_user_id uuid,
  p_username text,
  p_full_name text
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select platform.create_hospital_admin(p_hospital_id, p_user_id, p_username, p_full_name);
$$;

revoke all on function platform.create_hospital_admin(uuid, uuid, text, text)
  from public, anon, authenticated;
revoke all on function public.create_hospital_admin(uuid, uuid, text, text)
  from public, anon;
grant execute on function public.create_hospital_admin(uuid, uuid, text, text)
  to authenticated;
