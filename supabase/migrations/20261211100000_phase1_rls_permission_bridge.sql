-- Phase 1.11: let RLS policies resolve canonical permission keys.
--
-- Application callsites now require canonical `<module>:<resource>:<action>`
-- keys, but most policies and SECURITY DEFINER functions still name legacy
-- keys. Roles were backfilled with canonical equivalents in phase 1, so this
-- bridge makes existing policies accept canonical-only grants without
-- rewriting ~200 policy predicates.
--
-- Resolution order in private.has_permission:
--   1. exact grant in the JWT (honours audited support-session scoping)
--   2. exact grant in the database (fresh permissions, no token refresh)
--   3. canonical requirement: any granted legacy key that maps to it
--   4. legacy requirement: the role holds every canonical target (safe;
--      a partial canonical bundle never grants the coarse legacy authority)

create table if not exists private.permission_equivalents (
  legacy_key text not null,
  canonical_key text not null,
  primary key (legacy_key, canonical_key)
);

insert into private.permission_equivalents (legacy_key, canonical_key)
values
  ('patients:read', 'reception:patient:read'),
  ('patients:create', 'reception:patient:create'),
  ('patients:update', 'reception:patient:update'),
  ('patients:archive', 'reception:patient:archive'),
  ('patients:merge', 'reception:patient:merge'),
  ('patients:export', 'reception:patient:export'),
  ('patients:print', 'reception:patient:print'),
  ('appointments:read', 'reception:appointment:read'),
  ('appointments:create', 'reception:appointment:create'),
  ('appointments:update', 'reception:appointment:update'),
  ('visits:create', 'reception:visit:create'),
  ('visits:create', 'opd:vitals:create'),
  ('visits:read', 'opd:visit:read'),
  ('visits:read', 'reception:visit:read'),
  ('visits:update', 'opd:visit:update'),
  ('visits:update', 'opd:visit:complete'),
  ('visits:update', 'reception:visit:update'),
  ('visits:update', 'opd:vitals:create'),
  ('visits:update', 'opd:vitals:update'),
  ('visits:update', 'finance:invoice:create'),
  ('visits:update', 'finance:invoice:read'),
  ('emr:read', 'opd:visit:read'),
  ('emr:create', 'opd:note:create'),
  ('emr:create', 'opd:diagnosis:create'),
  ('emr:create', 'opd:prescription:create'),
  ('emr:create', 'reception:allergy:create'),
  ('emr:update', 'opd:note:addendum'),
  ('emr:update', 'opd:prescription:issue'),
  ('emr:update', 'reception:allergy:update'),
  ('emr:print', 'opd:prescription:print'),
  ('emr:print', 'opd:certificate:print'),
  ('prescriptions:read', 'pharmacy:prescription:read'),
  ('prescriptions:create', 'opd:prescription:create'),
  ('prescriptions:update', 'opd:prescription:issue'),
  ('lab:read', 'lab:order:read'),
  ('lab:read', 'lab:catalog:read'),
  ('lab:create', 'lab:order:create'),
  ('lab:create', 'lab:catalog:manage'),
  ('lab:update', 'lab:result:create'),
  ('lab:update', 'lab:sample:collect'),
  ('lab:update', 'lab:sample:reject'),
  ('lab:verify', 'lab:result:verify'),
  ('lab:print', 'lab:report:print'),
  ('imaging:read', 'radiology:order:read'),
  ('imaging:create', 'radiology:order:create'),
  ('imaging:create', 'radiology:catalog:manage'),
  ('imaging:update', 'radiology:report:create'),
  ('imaging:update', 'radiology:exam:perform'),
  ('imaging:update', 'radiology:attachment:upload'),
  ('imaging:print', 'radiology:report:print'),
  ('imaging:print', 'radiology:report:sign'),
  ('pharmacy:read', 'pharmacy:prescription:read'),
  ('pharmacy:read', 'pharmacy:stock:read'),
  ('pharmacy:read', 'pharmacy:catalog:read'),
  ('pharmacy:create', 'pharmacy:dispense:create'),
  ('pharmacy:create', 'pharmacy:sale:create'),
  ('pharmacy:create', 'pharmacy:return:create'),
  ('pharmacy:create', 'pharmacy:catalog:manage'),
  ('pharmacy:create', 'pharmacy:stock:adjust'),
  ('billing:read', 'finance:invoice:read'),
  ('billing:create', 'finance:invoice:create'),
  ('billing:update', 'finance:invoice:void'),
  ('billing:update', 'finance:invoice:issue'),
  ('billing:update', 'finance:price:manage'),
  ('billing:void', 'finance:invoice:void'),
  ('billing:approve', 'finance:discount:approve'),
  ('billing:collect', 'finance:payment:create'),
  ('billing:collect', 'finance:deposit:create'),
  ('billing:collect', 'finance:session:open'),
  ('billing:collect', 'finance:session:close'),
  ('billing:discount', 'finance:discount:apply'),
  ('billing:print', 'finance:invoice:print'),
  ('billing:print', 'finance:payment:print'),
  ('billing:export', 'finance:report:export'),
  ('billing:release_unpaid', 'finance:waiver:apply'),
  ('finance:read', 'finance:report:read'),
  ('finance:read', 'finance:dashboard:read'),
  ('finance:read', 'finance:payable:read'),
  ('finance:create', 'finance:expense:create'),
  ('finance:create', 'finance:invoice:void'),
  ('finance:create', 'finance:price:manage'),
  ('finance:create', 'finance:payable:pay'),
  ('finance:update', 'finance:expense:approve'),
  ('finance:export', 'finance:report:export'),
  ('hr:read', 'hr:staff:read'),
  ('hr:read', 'hr:attendance:read'),
  ('hr:read', 'hr:leave:read'),
  ('hr:read', 'hr:document:read'),
  ('hr:read', 'hr:report:read'),
  ('hr:create', 'hr:staff:create'),
  ('hr:create', 'hr:department:manage'),
  ('hr:create', 'hr:shift:manage'),
  ('hr:create', 'hr:attendance:record'),
  ('hr:create', 'hr:leave:request'),
  ('hr:update', 'hr:staff:update'),
  ('hr:update', 'hr:department:manage'),
  ('hr:update', 'hr:shift:manage'),
  ('hr:update', 'hr:attendance:record'),
  ('hr:update', 'hr:leave:approve'),
  ('hr:approve', 'hr:leave:approve'),
  ('hr:manage', 'hr:department:manage'),
  ('inventory:read', 'inventory:item:read'),
  ('inventory:read', 'inventory:dashboard:read'),
  ('inventory:create', 'inventory:item:manage'),
  ('inventory:update', 'inventory:item:manage'),
  ('inventory:update', 'inventory:stock:in'),
  ('inventory:update', 'inventory:stock:out'),
  ('inventory:update', 'inventory:stock:transfer'),
  ('inventory:adjust', 'inventory:stock:adjust'),
  ('stock:adjust', 'inventory:stock:adjust'),
  ('suppliers:read', 'inventory:supplier:read'),
  ('suppliers:create', 'inventory:supplier:manage'),
  ('suppliers:update', 'inventory:supplier:manage'),
  ('purchases:read', 'inventory:item:read'),
  ('purchases:read', 'inventory:supplier:read'),
  ('purchases:read', 'inventory:dashboard:read'),
  ('purchases:create', 'inventory:po:create'),
  ('purchases:create', 'inventory:requisition:create'),
  ('purchases:create', 'inventory:grn:create'),
  ('purchases:create', 'inventory:return:create'),
  ('purchases:update', 'inventory:grn:create'),
  ('purchases:update', 'inventory:return:create'),
  ('purchases:update', 'inventory:requisition:issue'),
  ('purchases:approve', 'inventory:po:approve'),
  ('purchases:approve', 'inventory:return:approve'),
  ('purchases:approve', 'inventory:requisition:approve'),
  ('purchases:approve', 'inventory:po:cancel'),
  ('purchases:print', 'inventory:po:print'),
  ('purchasing:read', 'inventory:item:read'),
  ('purchasing:read', 'inventory:supplier:read'),
  ('purchasing:read', 'inventory:dashboard:read'),
  ('purchasing:create', 'inventory:po:create'),
  ('purchasing:create', 'inventory:requisition:create'),
  ('purchasing:create', 'inventory:grn:create'),
  ('purchasing:create', 'inventory:return:create'),
  ('purchasing:update', 'inventory:grn:create'),
  ('purchasing:update', 'inventory:return:create'),
  ('purchasing:update', 'inventory:requisition:issue'),
  ('purchasing:update', 'inventory:po:cancel'),
  ('purchasing:approve', 'inventory:po:approve'),
  ('purchasing:approve', 'inventory:return:approve'),
  ('purchasing:approve', 'inventory:requisition:approve')
on conflict (legacy_key, canonical_key) do nothing;

create or replace function private.has_permission(permission text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role text := coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '');
  v_support_session text := coalesce(
    auth.jwt() -> 'app_metadata' ->> 'support_session_id',
    ''
  );
  v_token_permissions jsonb := coalesce(
    auth.jwt() -> 'app_metadata' -> 'permissions',
    '[]'::jsonb
  );
  v_grants text[];
begin
  if permission is null or permission = '' then
    return false;
  end if;

  -- Scoped tokens (super admin, audited support sessions) are honoured as-is
  -- and never widened through the database or the compatibility map.
  if v_token_permissions ? permission then
    return true;
  end if;

  if v_role = 'super_admin' or v_support_session <> '' then
    return false;
  end if;

  select coalesce(array_agg(granted.value), '{}'::text[])
    into v_grants
  from jsonb_array_elements_text(
    coalesce(public.current_user_access() -> 'permissions', '[]'::jsonb)
  ) as granted(value);

  if permission = any(v_grants) then
    return true;
  end if;

  if (length(permission) - length(replace(permission, ':', ''))) = 2 then
    return exists (
      select 1
      from private.permission_equivalents e
      where e.canonical_key = permission
        and e.legacy_key = any(v_grants)
    );
  end if;

  return exists (
    select 1
    from private.permission_equivalents e
    where e.legacy_key = permission
  )
  and not exists (
    select 1
    from private.permission_equivalents e
    where e.legacy_key = permission
      and not (e.canonical_key = any(v_grants))
  );
end;
$$;

revoke all on table private.permission_equivalents from public, anon, authenticated;
grant execute on function private.has_permission(text) to authenticated, service_role;
