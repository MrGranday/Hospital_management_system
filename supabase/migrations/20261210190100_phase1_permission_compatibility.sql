-- Phase 1: bridge the legacy and canonical permission vocabularies.
--
-- Server actions still require legacy two-segment keys (for example
-- `billing:collect`) while module configs declare canonical
-- `<module>:<resource>:<action>` keys. Runtime checks use the compatibility
-- matcher in `src/lib/permissions/catalog.ts`; this migration keeps the
-- database role grants in sync so a role holds both its legacy grants and the
-- equivalent canonical grants. It is additive: no legacy grant is removed.
--
-- Keep the VALUES list below aligned with LEGACY_PERMISSION_MAP in
-- `src/lib/permissions/catalog.ts`.

insert into public.permissions (key, module, action, description, label, clinical_authoring, sod_group) values
  ('reception:visit:read', 'reception', 'read', 'Read visits', 'Read visits', false, null),
  ('reception:visit:update', 'reception', 'update', 'Update visits', 'Update visits', false, null)
on conflict (key) do update set
  label = excluded.label,
  clinical_authoring = excluded.clinical_authoring,
  sod_group = excluded.sod_group,
  deprecated = false,
  replaced_by = null;

with permission_map (legacy_key, canonical_key) as (
  values
    -- Reception / patients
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

    -- Visits / OPD / EMR
    ('visits:create', 'reception:visit:create'),
    ('visits:create', 'opd:vitals:create'),
    ('visits:read', 'opd:visit:read'),
    ('visits:read', 'reception:visit:read'),
    ('visits:update', 'opd:visit:update'),
    ('visits:update', 'opd:visit:complete'),
    ('visits:update', 'reception:visit:update'),
    ('visits:update', 'opd:vitals:create'),
    ('visits:update', 'opd:vitals:update'),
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

    -- Laboratory
    ('lab:read', 'lab:order:read'),
    ('lab:read', 'lab:catalog:read'),
    ('lab:create', 'lab:order:create'),
    ('lab:create', 'lab:catalog:manage'),
    ('lab:update', 'lab:result:create'),
    ('lab:update', 'lab:sample:collect'),
    ('lab:update', 'lab:sample:reject'),
    ('lab:verify', 'lab:result:verify'),
    ('lab:print', 'lab:report:print'),

    -- Radiology
    ('imaging:read', 'radiology:order:read'),
    ('imaging:create', 'radiology:order:create'),
    ('imaging:create', 'radiology:catalog:manage'),
    ('imaging:update', 'radiology:report:create'),
    ('imaging:update', 'radiology:exam:perform'),
    ('imaging:update', 'radiology:attachment:upload'),
    ('imaging:print', 'radiology:report:print'),
    ('imaging:print', 'radiology:report:sign'),

    -- Pharmacy
    ('pharmacy:read', 'pharmacy:prescription:read'),
    ('pharmacy:read', 'pharmacy:stock:read'),
    ('pharmacy:read', 'pharmacy:catalog:read'),
    ('pharmacy:create', 'pharmacy:dispense:create'),
    ('pharmacy:create', 'pharmacy:sale:create'),
    ('pharmacy:create', 'pharmacy:return:create'),
    ('pharmacy:create', 'pharmacy:catalog:manage'),
    ('pharmacy:create', 'pharmacy:stock:adjust'),

    -- Billing / finance
    ('billing:read', 'finance:invoice:read'),
    ('billing:create', 'finance:invoice:create'),
    ('billing:update', 'finance:invoice:void'),
    ('billing:update', 'finance:price:manage'),
    ('billing:void', 'finance:invoice:void'),
    ('billing:approve', 'finance:discount:approve'),
    ('billing:collect', 'finance:payment:create'),
    ('billing:discount', 'finance:discount:apply'),
    ('billing:print', 'finance:invoice:print'),
    ('billing:print', 'finance:payment:print'),
    ('billing:export', 'finance:report:export'),
    ('billing:release_unpaid', 'finance:waiver:apply'),
    ('finance:read', 'finance:report:read'),
    ('finance:read', 'finance:dashboard:read'),
    ('finance:create', 'finance:expense:create'),
    ('finance:update', 'finance:expense:approve'),
    ('finance:export', 'finance:report:export'),

    -- HR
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

    -- Inventory / purchasing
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
    ('purchases:update', 'inventory:grn:create'),
    ('purchases:update', 'inventory:return:create'),
    ('purchases:update', 'inventory:requisition:issue'),
    ('purchases:approve', 'inventory:po:approve'),
    ('purchases:approve', 'inventory:return:approve'),
    ('purchases:approve', 'inventory:requisition:approve'),
    ('purchases:print', 'inventory:po:print'),
    ('purchasing:read', 'inventory:item:read'),
    ('purchasing:read', 'inventory:supplier:read'),
    ('purchasing:read', 'inventory:dashboard:read'),
    ('purchasing:create', 'inventory:po:create'),
    ('purchasing:create', 'inventory:requisition:create'),
    ('purchasing:update', 'inventory:grn:create'),
    ('purchasing:update', 'inventory:return:create'),
    ('purchasing:update', 'inventory:requisition:issue'),
    ('purchasing:approve', 'inventory:po:approve'),
    ('purchasing:approve', 'inventory:return:approve'),
    ('purchasing:approve', 'inventory:requisition:approve')
)
insert into public.role_permissions (role_id, permission_id, hospital_id)
select distinct rp.role_id, canonical.id, rp.hospital_id
from public.role_permissions rp
join public.permissions legacy on legacy.id = rp.permission_id
join permission_map map on map.legacy_key = legacy.key
join public.permissions canonical on canonical.key = map.canonical_key
on conflict (role_id, permission_id) do nothing;
