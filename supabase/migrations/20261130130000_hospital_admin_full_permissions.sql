insert into public.role_permissions (role_id, permission_id, hospital_id)
select r.id, p.id, r.hospital_id
from public.roles r
join public.permissions p
  on p.module <> 'platform'
 and not p.clinical_authoring
where r.key = 'hospital_admin'
  and r.deleted_at is null
on conflict do nothing;
