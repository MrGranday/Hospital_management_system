-- Phase A: Permission catalog unification & default role grants.
-- Additive migration only.

insert into public.permissions (key, module, action, label)
values
  ('purchasing:approve', 'inventory', 'purchasing:approve', 'Approve purchase orders and returns'),
  ('inpatient:task:create', 'inpatient', 'task:create', 'Create nursing tasks'),
  ('billing:release_unpaid', 'finance', 'billing:release_unpaid', 'Release order or medication without payment (audited)'),
  ('billing:discount', 'finance', 'billing:discount', 'Apply cashier or finance discount to invoice'),
  ('billing:collect', 'finance', 'billing:collect', 'Collect invoice payments at desk')
on conflict (key) do update
set module = excluded.module,
    action = excluded.action,
    label = excluded.label;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (
  values
    ('inventory_manager', 'purchasing:approve'),
    ('nurse', 'inpatient:task:create'),
    ('doctor', 'inpatient:task:create'),
    ('pharmacist', 'billing:release_unpaid'),
    ('cashier', 'billing:discount'),
    ('cashier', 'billing:collect'),
    ('accountant', 'billing:discount'),
    ('accountant', 'billing:collect')
) as grants(role_key, permission_key)
join public.roles r on r.key = grants.role_key and r.hospital_id is null
join public.permissions p on p.key = grants.permission_key
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id, hospital_id)
select r.id, p.id, r.hospital_id
from public.roles r
join public.permissions p
  on p.key = any (array[
    'purchasing:approve',
    'inpatient:task:create',
    'billing:release_unpaid',
    'billing:discount',
    'billing:collect'
  ])
where r.key = 'hospital_admin'
  and r.hospital_id is not null
on conflict do nothing;
