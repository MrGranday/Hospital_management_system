-- Radiology worklist fields and read model. Orders stay in the core orders
-- ledger so radiology shares the same audit and tenant scoping as other work.

alter table public.orders
  add column if not exists exam_name text,
  add column if not exists modality text,
  add column if not exists body_part text,
  add column if not exists report text,
  add column if not exists reported_by uuid references public.profiles (user_id),
  add column if not exists reported_at timestamptz;

grant insert (exam_name, modality, body_part) on public.orders to authenticated;
grant update (exam_name, modality, body_part, report, reported_by, reported_at)
  on public.orders to authenticated;

create or replace function public.list_radiology_orders(p_limit integer default 200)
returns table (
  id uuid,
  patient_id uuid,
  patient_name text,
  patient_mrn text,
  ordered_by uuid,
  provider_name text,
  status text,
  priority text,
  exam_name text,
  modality text,
  body_part text,
  clinical_note text,
  report text,
  created_at timestamptz,
  updated_at timestamptz,
  version integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    o.id,
    o.patient_id,
    p.full_name,
    p.mrn,
    o.ordered_by,
    coalesce(pr.full_name, 'Unknown provider'),
    o.status,
    o.priority,
    o.exam_name,
    o.modality,
    o.body_part,
    o.clinical_note,
    o.report,
    o.created_at,
    o.updated_at,
    o.version
  from public.orders o
  join public.patients p
    on p.id = o.patient_id
   and p.hospital_id = o.hospital_id
  left join public.profiles pr
    on pr.user_id = o.ordered_by
   and pr.hospital_id = o.hospital_id
  where o.hospital_id = private.current_hospital_id()
    and o.kind = 'radiology'
    and o.deleted_at is null
    and (select private.has_permission('imaging:read'))
  order by o.created_at desc
  limit greatest(1, least(coalesce(p_limit, 200), 500));
$$;

revoke execute on function public.list_radiology_orders(integer) from public, anon;
grant execute on function public.list_radiology_orders(integer) to authenticated;
