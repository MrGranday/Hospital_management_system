-- Allow clinical users with visits:update to price and bill a visit without
-- granting them broad billing:read access to the finance ledger.

create or replace function public.list_services(
  p_query text default null,
  p_include_inactive boolean default false
)
returns table (
  id uuid,
  code text,
  name text,
  description text,
  unit_price_minor integer,
  currency text,
  is_active boolean,
  department text,
  category text,
  is_taxable boolean,
  version integer,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id, s.code, s.name, s.description, s.unit_price_minor, s.currency::text,
    s.is_active, s.department, s.category, s.is_taxable, s.version, s.updated_at
  from public.services s
  where s.hospital_id = (select private.current_hospital_id())
    and (
      (select private.has_permission('billing:read'))
      or (select private.has_permission('visits:update'))
    )
    and s.deleted_at is null
    and (coalesce(p_include_inactive, false) or s.is_active)
    and (
      p_query is null
      or btrim(p_query) = ''
      or s.name ilike '%' || btrim(p_query) || '%'
      or s.code ilike btrim(p_query) || '%'
      or coalesce(s.department, '') ilike '%' || btrim(p_query) || '%'
    )
  order by s.category, s.name;
$$;

revoke execute on function public.list_services(text, boolean) from public, anon;
grant execute on function public.list_services(text, boolean) to authenticated;

create or replace function public.list_pending_charges_for_visit(
  p_patient_id uuid,
  p_visit_id uuid default null
)
returns table (
  id uuid,
  service_id uuid,
  description text,
  quantity integer,
  unit_price_minor integer,
  currency text,
  status text,
  visit_id uuid,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id, c.service_id, c.description, c.quantity, c.unit_price_minor,
    c.currency::text, c.status, c.visit_id, c.created_at
  from public.charges c
  where c.hospital_id = (select private.current_hospital_id())
    and (
      (select private.has_permission('billing:read'))
      or (select private.has_permission('visits:update'))
    )
    and c.patient_id = p_patient_id
    and (p_visit_id is null or c.visit_id = p_visit_id)
    and c.status = 'pending'
    and c.deleted_at is null
  order by c.created_at;
$$;

revoke execute on function public.list_pending_charges_for_visit(uuid, uuid) from public, anon;
grant execute on function public.list_pending_charges_for_visit(uuid, uuid) to authenticated;
