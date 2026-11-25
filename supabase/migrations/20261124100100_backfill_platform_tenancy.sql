-- Backfill platform tenancy data for hospitals and users created before the
-- module catalog and per-hospital role model existed.

insert into public.hospital_modules (hospital_id, module_key, enabled, enabled_at)
select h.id, m.key, true, now()
from public.hospitals h
cross join public.modules m
where not exists (
  select 1
  from public.hospital_modules hm
  where hm.hospital_id = h.id
    and hm.module_key = m.key
);

update public.profiles p
set role_id = ur.role_id
from public.user_roles ur
where ur.user_id = p.user_id
  and p.role_id is null;
