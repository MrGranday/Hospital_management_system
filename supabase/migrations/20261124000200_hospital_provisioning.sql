-- Platform audit log and atomic hospital provisioning.
-- See PLATFORM_MODULES.md §6, §7, §13 and MULTI_TENANCY.md §5.

create table platform.audit_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  actor_role text,
  action text not null,
  hospital_id uuid references public.hospitals (id) on delete set null,
  target_table text,
  target_id uuid,
  details jsonb not null default '{}'::jsonb,
  reason text
);

create index platform_audit_events_hospital_idx
  on platform.audit_events (hospital_id, occurred_at desc);
create index platform_audit_events_occurred_idx
  on platform.audit_events (occurred_at desc);

alter table platform.audit_events enable row level security;

create policy platform_audit_events_select on platform.audit_events
for select to authenticated
using (
  (select private.is_super_admin())
  and (select private.has_permission('audit:read'))
);

revoke all on platform.audit_events from public, anon, authenticated;
grant usage on schema platform to authenticated;
grant select on platform.audit_events to authenticated;

-- ---------------------------------------------------------------------------
-- Hospital provisioning
-- ---------------------------------------------------------------------------

create or replace function platform.create_hospital(
  p_input jsonb,
  p_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_code text := lower(btrim(coalesce(p_input ->> 'code', '')));
  v_name text := btrim(coalesce(p_input ->> 'name', ''));
  v_country text := upper(btrim(coalesce(p_input ->> 'country', '')));
  v_timezone text := btrim(coalesce(p_input ->> 'timezone', 'UTC'));
  v_currency text := upper(btrim(coalesce(p_input ->> 'currency', 'USD')));
  v_tax_rate numeric := coalesce((p_input ->> 'taxRate')::numeric, 0);
  v_address text := nullif(btrim(coalesce(p_input ->> 'address', '')), '');
  v_phone text := nullif(btrim(coalesce(p_input ->> 'phone', '')), '');
  v_logo_path text := nullif(btrim(coalesce(p_input ->> 'logoPath', '')), '');
  v_username text := lower(btrim(coalesce(p_input ->> 'adminUsername', '')));
  v_admin_name text := btrim(coalesce(p_input ->> 'adminFullName', ''));
  v_requested_modules text[] := coalesce(
    array(select jsonb_array_elements_text(p_input -> 'modules')),
    '{}'::text[]
  );
  v_enabled_modules text[];
  v_hospital_id uuid;
  v_role_id uuid;
begin
  if v_actor is null or (auth.jwt() -> 'app_metadata' ->> 'role') <> 'super_admin' then
    raise exception 'not_super_admin';
  end if;

  if p_user_id is null then
    raise exception 'admin_user_required';
  end if;

  if char_length(v_code) < 3 or char_length(v_code) > 30 or v_code !~ '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$' then
    raise exception 'hospital_code_invalid';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'hospital_name_invalid';
  end if;

  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'country_invalid';
  end if;

  if v_currency !~ '^[A-Z]{3}$' then
    raise exception 'currency_invalid';
  end if;

  if v_tax_rate < 0 or v_tax_rate > 100 then
    raise exception 'tax_rate_invalid';
  end if;

  if char_length(v_username) < 2 or char_length(v_username) > 30 then
    raise exception 'admin_username_invalid';
  end if;

  if char_length(v_admin_name) < 2 or char_length(v_admin_name) > 120 then
    raise exception 'admin_full_name_invalid';
  end if;

  if exists (select 1 from public.hospitals h where h.code = v_code) then
    raise exception 'hospital_code_exists';
  end if;

  if exists (
    select 1 from unnest(v_requested_modules) requested
    where not exists (select 1 from public.modules m where m.key = requested)
  ) then
    raise exception 'unknown_module';
  end if;

  select coalesce(array_agg(m.key order by m.sort), '{}')
    into v_enabled_modules
  from public.modules m
  where m.is_core or m.key = any(v_requested_modules);

  if exists (
    select 1
    from public.modules m
    where m.key = any(v_enabled_modules)
      and exists (
        select 1 from unnest(m.requires) required
        where not (required = any(v_enabled_modules))
      )
  ) then
    raise exception 'module_dependency_missing';
  end if;

  insert into public.hospitals (
    code, name, status, country, timezone, currency, address, phone, created_by, updated_by
  ) values (
    v_code, v_name, 'active', v_country, v_timezone, v_currency, v_address, v_phone, v_actor, v_actor
  )
  returning id into v_hospital_id;

  insert into public.hospital_settings (
    hospital_id, currency, timezone, tax_rate, logo_path, created_by
  ) values (
    v_hospital_id, v_currency, v_timezone, v_tax_rate, v_logo_path, v_actor
  );

  insert into public.hospital_counters (hospital_id, name)
  select v_hospital_id, name
  from (values ('mrn'), ('invoice'), ('lab_order'), ('purchase_order'), ('goods_receipt'), ('expense'))
  as counters(name);

  insert into public.hospital_modules (
    hospital_id, module_key, enabled, enabled_at, enabled_by, disabled_at, disabled_by
  )
  select
    v_hospital_id,
    m.key,
    m.is_core or m.key = any(v_requested_modules),
    now(),
    case when m.is_core or m.key = any(v_requested_modules) then v_actor else null end,
    case when m.is_core or m.key = any(v_requested_modules) then null else now() end,
    case when m.is_core or m.key = any(v_requested_modules) then null else v_actor end
  from public.modules m;

  insert into public.roles (
    key, name, description, is_system, hospital_id, created_by, updated_by
  ) values (
    'hospital_admin',
    'Hospital Administrator',
    'Full access to all enabled modules within this hospital.',
    true,
    v_hospital_id,
    v_actor,
    v_actor
  )
  returning id into v_role_id;

  insert into public.role_permissions (role_id, permission_id, hospital_id)
  select v_role_id, p.id, v_hospital_id
  from public.permissions p
  join public.hospital_modules hm
    on hm.hospital_id = v_hospital_id
   and hm.module_key = p.module
   and hm.enabled
  where not p.clinical_authoring;

  insert into public.profiles (
    user_id, hospital_id, username, full_name, must_change_password, role_id, created_by
  ) values (
    p_user_id, v_hospital_id, v_username, v_admin_name, true, v_role_id, v_actor
  );

  insert into public.user_roles (user_id, role_id, hospital_id, assigned_by)
  values (p_user_id, v_role_id, v_hospital_id, v_actor);

  insert into platform.audit_events (
    actor_id, actor_role, action, hospital_id, target_table, target_id, details
  ) values (
    v_actor,
    'super_admin',
    'hospital.created',
    v_hospital_id,
    'public.hospitals',
    v_hospital_id,
    jsonb_build_object(
      'code', v_code,
      'name', v_name,
      'modules', to_jsonb(v_enabled_modules),
      'admin_username', v_username
    )
  );

  return v_hospital_id;
end;
$$;

create or replace function public.create_hospital(
  p_input jsonb,
  p_user_id uuid
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select platform.create_hospital(p_input, p_user_id);
$$;

revoke all on function platform.create_hospital(jsonb, uuid) from public, anon, authenticated;
revoke all on function public.create_hospital(jsonb, uuid) from public, anon;
grant execute on function public.create_hospital(jsonb, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Hospital module changes
-- ---------------------------------------------------------------------------

create or replace function platform.set_hospital_modules(
  p_hospital_id uuid,
  p_modules text[],
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_enabled_modules text[];
  v_before text[];
  v_after text[];
  v_role_id uuid;
begin
  if v_actor is null or (auth.jwt() -> 'app_metadata' ->> 'role') <> 'super_admin' then
    raise exception 'not_super_admin';
  end if;

  if not exists (select 1 from public.hospitals h where h.id = p_hospital_id) then
    raise exception 'hospital_not_found';
  end if;

  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'reason_required';
  end if;

  if exists (
    select 1 from unnest(coalesce(p_modules, '{}'::text[])) requested
    where not exists (select 1 from public.modules m where m.key = requested)
  ) then
    raise exception 'unknown_module';
  end if;

  select coalesce(array_agg(m.key order by m.sort), '{}')
    into v_enabled_modules
  from public.modules m
  where m.is_core or m.key = any(coalesce(p_modules, '{}'::text[]));

  if exists (
    select 1
    from public.modules m
    where m.key = any(v_enabled_modules)
      and exists (
        select 1 from unnest(m.requires) required
        where not (required = any(v_enabled_modules))
      )
  ) then
    raise exception 'module_dependency_missing';
  end if;

  select coalesce(array_agg(hm.module_key order by hm.module_key), '{}')
    into v_before
  from public.hospital_modules hm
  where hm.hospital_id = p_hospital_id
    and hm.enabled;

  insert into public.hospital_modules (
    hospital_id, module_key, enabled, enabled_at, enabled_by, disabled_at, disabled_by
  )
  select
    p_hospital_id,
    m.key,
    m.key = any(v_enabled_modules),
    now(),
    case when m.key = any(v_enabled_modules) then v_actor else null end,
    case when m.key = any(v_enabled_modules) then null else now() end,
    case when m.key = any(v_enabled_modules) then null else v_actor end
  from public.modules m
  on conflict (hospital_id, module_key) do update
  set enabled = excluded.enabled,
      enabled_at = case when excluded.enabled then now() else public.hospital_modules.enabled_at end,
      enabled_by = case when excluded.enabled then v_actor else public.hospital_modules.enabled_by end,
      disabled_at = case when excluded.enabled then null else now() end,
      disabled_by = case when excluded.enabled then null else v_actor end;

  select coalesce(array_agg(hm.module_key order by hm.module_key), '{}')
    into v_after
  from public.hospital_modules hm
  where hm.hospital_id = p_hospital_id
    and hm.enabled;

  select r.id
    into v_role_id
  from public.roles r
  where r.hospital_id = p_hospital_id
    and r.key = 'hospital_admin'
    and r.deleted_at is null
  limit 1;

  if v_role_id is not null then
    delete from public.role_permissions rp where rp.role_id = v_role_id;

    insert into public.role_permissions (role_id, permission_id, hospital_id)
    select v_role_id, p.id, p_hospital_id
    from public.permissions p
    join public.hospital_modules hm
      on hm.hospital_id = p_hospital_id
     and hm.module_key = p.module
     and hm.enabled
    where not p.clinical_authoring;
  end if;

  update public.hospitals
  set auth_version = auth_version + 1,
      updated_by = v_actor,
      updated_at = now()
  where id = p_hospital_id;

  insert into platform.audit_events (
    actor_id, actor_role, action, hospital_id, target_table, target_id, details, reason
  ) values (
    v_actor,
    'super_admin',
    'hospital.modules_changed',
    p_hospital_id,
    'public.hospital_modules',
    p_hospital_id,
    jsonb_build_object('before', to_jsonb(v_before), 'after', to_jsonb(v_after)),
    btrim(p_reason)
  );
end;
$$;

create or replace function public.set_hospital_modules(
  p_hospital_id uuid,
  p_modules text[],
  p_reason text
)
returns void
language sql
security definer
set search_path = ''
as $$
  select platform.set_hospital_modules(p_hospital_id, p_modules, p_reason);
$$;

revoke all on function platform.set_hospital_modules(uuid, text[], text) from public, anon, authenticated;
revoke all on function public.set_hospital_modules(uuid, text[], text) from public, anon;
grant execute on function public.set_hospital_modules(uuid, text[], text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Hospital lifecycle
-- ---------------------------------------------------------------------------

create or replace function platform.set_hospital_status(
  p_hospital_id uuid,
  p_status text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_before text;
begin
  if v_actor is null or (auth.jwt() -> 'app_metadata' ->> 'role') <> 'super_admin' then
    raise exception 'not_super_admin';
  end if;

  if p_status not in ('active', 'suspended', 'archived') then
    raise exception 'invalid_status';
  end if;

  select h.status into v_before
  from public.hospitals h
  where h.id = p_hospital_id
  for update;

  if not found then
    raise exception 'hospital_not_found';
  end if;

  update public.hospitals
  set status = p_status,
      auth_version = auth_version + 1,
      updated_by = v_actor,
      updated_at = now()
  where id = p_hospital_id;

  insert into platform.audit_events (
    actor_id, actor_role, action, hospital_id, target_table, target_id, details, reason
  ) values (
    v_actor,
    'super_admin',
    'hospital.status_changed',
    p_hospital_id,
    'public.hospitals',
    p_hospital_id,
    jsonb_build_object('before', v_before, 'after', p_status),
    nullif(btrim(coalesce(p_reason, '')), '')
  );
end;
$$;

create or replace function public.set_hospital_status(
  p_hospital_id uuid,
  p_status text,
  p_reason text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  select platform.set_hospital_status(p_hospital_id, p_status, p_reason);
$$;

revoke all on function platform.set_hospital_status(uuid, text, text) from public, anon, authenticated;
revoke all on function public.set_hospital_status(uuid, text, text) from public, anon;
grant execute on function public.set_hospital_status(uuid, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Super-admin reads
-- ---------------------------------------------------------------------------

create or replace function public.list_hospitals()
returns table (
  id uuid, code text, name text, status text, country text, timezone text, currency text, created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select h.id, h.code, h.name, h.status, h.country, h.timezone, h.currency, h.created_at
  from public.hospitals h
  where (select private.is_super_admin())
  order by h.name;
$$;

revoke all on function public.list_hospitals() from public, anon, authenticated;
grant execute on function public.list_hospitals() to authenticated, service_role;

create or replace function public.list_platform_audit_events(p_limit integer default 100)
returns table (
  id bigint,
  occurred_at timestamptz,
  hospital_id uuid,
  actor_role text,
  action text,
  table_name text,
  record_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.id,
    e.occurred_at,
    e.hospital_id,
    e.actor_role,
    e.action,
    coalesce(e.target_table, 'platform'),
    e.target_id
  from platform.audit_events e
  where (select private.is_super_admin())
    and (select private.has_permission('audit:read'))
  order by e.occurred_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 500);
$$;

revoke all on function public.list_platform_audit_events(integer) from public, anon;
grant execute on function public.list_platform_audit_events(integer) to authenticated, service_role;
