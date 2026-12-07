create or replace function public.list_prescription_medications(p_limit integer default 500)
returns table (
  id uuid,
  name text,
  generic_name text,
  strength text,
  dosage_form text,
  unit text,
  requires_prescription boolean,
  is_controlled boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.id,
    i.name,
    i.generic_name,
    i.strength,
    i.dosage_form,
    i.unit,
    i.requires_prescription,
    i.is_controlled
  from public.items i
  where i.hospital_id = private.current_hospital_id()
    and i.deleted_at is null
    and i.is_active
    and (
      (select private.has_permission('emr:read'))
      or (select private.has_permission('prescriptions:create'))
    )
  order by i.name
  limit greatest(1, least(coalesce(p_limit, 500), 1000));
$$;

create or replace function public.create_prescription_with_item(
  p_patient_id uuid,
  p_provider_id uuid,
  p_visit_id uuid,
  p_medication_name text,
  p_dosage text,
  p_frequency text,
  p_duration text,
  p_quantity integer,
  p_refills integer,
  p_instructions text,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_prescription_id uuid;
begin
  if not (
    (select private.has_permission('prescriptions:create'))
    or (select private.has_permission('emr:create'))
  ) then
    raise exception 'Not authorized';
  end if;

  if not exists (
    select 1 from public.patients
    where id = p_patient_id
      and hospital_id = v_hospital_id
      and deleted_at is null
  ) then
    raise exception 'Patient not found';
  end if;

  if not exists (
    select 1 from public.profiles
    where user_id = p_provider_id
      and hospital_id = v_hospital_id
      and is_active
  ) then
    raise exception 'Provider not found';
  end if;

  if p_visit_id is not null and not exists (
    select 1 from public.visits
    where id = p_visit_id
      and patient_id = p_patient_id
      and hospital_id = v_hospital_id
      and deleted_at is null
  ) then
    raise exception 'Visit not found';
  end if;

  if btrim(coalesce(p_medication_name, '')) = '' then
    raise exception 'Medication is required';
  end if;
  if btrim(coalesce(p_dosage, '')) = '' then
    raise exception 'Dosage is required';
  end if;
  if btrim(coalesce(p_frequency, '')) = '' then
    raise exception 'Frequency is required';
  end if;
  if coalesce(p_quantity, 0) <= 0 then
    raise exception 'Quantity must be greater than zero';
  end if;
  if coalesce(p_refills, 0) < 0 then
    raise exception 'Refills cannot be negative';
  end if;

  insert into public.prescriptions (
    hospital_id, patient_id, visit_id, provider_id, status, notes
  ) values (
    v_hospital_id,
    p_patient_id,
    p_visit_id,
    p_provider_id,
    'active',
    nullif(btrim(coalesce(p_notes, '')), '')
  )
  returning id into v_prescription_id;

  insert into public.prescription_items (
    hospital_id, prescription_id, medication_name, dosage, frequency,
    duration, quantity, refills, instructions
  ) values (
    v_hospital_id,
    v_prescription_id,
    btrim(p_medication_name),
    btrim(p_dosage),
    btrim(p_frequency),
    nullif(btrim(coalesce(p_duration, '')), ''),
    p_quantity,
    coalesce(p_refills, 0),
    nullif(btrim(coalesce(p_instructions, '')), '')
  );

  return v_prescription_id;
end;
$$;

revoke execute on function public.list_prescription_medications(integer) from public, anon;
revoke execute on function public.create_prescription_with_item(
  uuid, uuid, uuid, text, text, text, text, integer, integer, text, text
) from public, anon;

grant execute on function public.list_prescription_medications(integer) to authenticated;
grant execute on function public.create_prescription_with_item(
  uuid, uuid, uuid, text, text, text, text, integer, integer, text, text
) to authenticated;
