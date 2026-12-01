update public.roles
set name = 'Finance Manager',
    description = 'Finance, accounting, billing and purchasing oversight for the hospital.'
where hospital_id is null
  and key = 'accountant';

with template as (
  select key, id
  from public.roles
  where hospital_id is null
    and key not in ('super_admin', 'hospital_admin')
)
insert into public.user_roles (user_id, role_id, assigned_at, assigned_by, hospital_id)
select ur.user_id, t.id, ur.assigned_at, ur.assigned_by, ur.hospital_id
from public.user_roles ur
join public.roles local on local.id = ur.role_id
join template t on t.key = local.key
where local.hospital_id is not null
on conflict (user_id, role_id) do nothing;

with template as (
  select key, id
  from public.roles
  where hospital_id is null
    and key not in ('super_admin', 'hospital_admin')
)
update public.profiles p
set role_id = t.id
from public.roles local
join template t on t.key = local.key
where p.role_id = local.id
  and local.hospital_id is not null;

with template as (
  select key, id
  from public.roles
  where hospital_id is null
    and key not in ('super_admin', 'hospital_admin')
)
delete from public.user_roles ur
using public.roles local, template t
where ur.role_id = local.id
  and local.hospital_id is not null
  and local.key = t.key;

with template as (
  select key, id
  from public.roles
  where hospital_id is null
    and key not in ('super_admin', 'hospital_admin')
)
delete from public.role_permissions rp
using public.roles local, template t
where rp.role_id = local.id
  and local.hospital_id is not null
  and local.key = t.key;

with template as (
  select key, id
  from public.roles
  where hospital_id is null
    and key not in ('super_admin', 'hospital_admin')
)
delete from public.roles local
using template t
where local.hospital_id is not null
  and local.key = t.key;
