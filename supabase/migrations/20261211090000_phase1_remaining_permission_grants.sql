-- Phase 1: finish the legacy -> canonical permission bridge.
--
-- The remaining server actions now require canonical keys. This migration
-- grants the canonical equivalents derived from existing legacy grants so
-- current roles keep working without re-granting each role by hand. It is
-- additive: no legacy grant is removed.
--
-- Keep the VALUES list below aligned with LEGACY_PERMISSION_MAP in
-- `src/lib/permissions/catalog.ts`.

with permission_map (legacy_key, canonical_key) as (
  values
    -- Cross-module visit charging (clinicians add charges to a visit)
    ('visits:update', 'finance:invoice:create'),
    ('visits:update', 'finance:invoice:read'),

    -- Billing / finance
    ('billing:update', 'finance:invoice:issue'),
    ('billing:collect', 'finance:deposit:create'),
    ('billing:collect', 'finance:session:open'),
    ('billing:collect', 'finance:session:close'),
    ('finance:read', 'finance:payable:read'),
    ('finance:create', 'finance:invoice:void'),
    ('finance:create', 'finance:price:manage'),
    ('finance:create', 'finance:payable:pay'),

    -- Inventory / purchasing
    ('purchases:create', 'inventory:grn:create'),
    ('purchases:create', 'inventory:return:create'),
    ('purchases:approve', 'inventory:po:cancel'),
    ('purchasing:create', 'inventory:grn:create'),
    ('purchasing:create', 'inventory:return:create'),
    ('purchasing:update', 'inventory:po:cancel')
)
insert into public.role_permissions (role_id, permission_id, hospital_id)
select distinct rp.role_id, canonical.id, rp.hospital_id
from public.role_permissions rp
join public.permissions legacy on legacy.id = rp.permission_id
join permission_map map on map.legacy_key = legacy.key
join public.permissions canonical on canonical.key = map.canonical_key
on conflict (role_id, permission_id) do nothing;

-- Stock requests are created from departments (nursing, pharmacy, stores),
-- not by every inventory reader. Legacy `inventory:read` was the gate, so
-- grant the specific canonical action to the roles that actually raise them.
insert into public.role_permissions (role_id, permission_id, hospital_id)
select distinct rp.role_id, target.id, rp.hospital_id
from public.role_permissions rp
join public.roles r on r.id = rp.role_id
join public.permissions source on source.id = rp.permission_id
join public.permissions target on target.key = 'inventory:requisition:create'
where source.key = 'inventory:read'
  and r.key in ('nurse', 'pharmacist', 'inventory_manager', 'hospital_admin')
on conflict (role_id, permission_id) do nothing;
