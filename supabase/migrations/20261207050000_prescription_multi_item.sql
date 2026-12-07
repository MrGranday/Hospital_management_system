-- Create a prescription with multiple items in one transaction, with a
-- server-side allergy conflict check and an explicit clinical override.

create or replace function public.create_prescription_with_items(
  p_patient_id uuid,
  p_provider_id uuid,
  p_visit_id uuid default null,
  p_notes text default null,
  p_items jsonb default '[]'::jsonb,
  p_allow_allergy_override boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_prescription_id uuid;
  v_allergens text[];
  v_allergen text;
  v_item record;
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

  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'At least one medication is required';
  end if;

  select array_agg(lower(btrim(allergen)))
  into v_allergens
  from public.allergies
  where hospital_id = v_hospital_id
    and patient_id = p_patient_id
    and is_active
    and deleted_at is null
    and btrim(coalesce(allergen, '')) <> '';

  insert into public.prescriptions (
    hospital_id, patient_id, visit_id, provider_id, status, notes
  ) values (
    v_hospital_id, p_patient_id, p_visit_id, p_provider_id, 'active',
    nullif(btrim(coalesce(p_notes, '')), '')
  )
  returning id into v_prescription_id;

  for v_item in
    select *
    from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as x(
      medication_name text,
      generic_name text,
      dosage text,
      frequency text,
      duration text,
      quantity integer,
      refills integer,
      instructions text
    )
  loop
    if btrim(coalesce(v_item.medication_name, '')) = '' then
      raise exception 'Medication is required';
    end if;
    if btrim(coalesce(v_item.dosage, '')) = '' then
      raise exception 'Dosage is required for %', v_item.medication_name;
    end if;
    if btrim(coalesce(v_item.frequency, '')) = '' then
      raise exception 'Frequency is required for %', v_item.medication_name;
    end if;
    if coalesce(v_item.quantity, 0) <= 0 then
      raise exception 'Quantity is required for %', v_item.medication_name;
    end if;

    if v_allergens is not null and not p_allow_allergy_override then
      foreach v_allergen in array v_allergens loop
        if lower(v_item.medication_name) like '%' || v_allergen || '%'
           or lower(coalesce(v_item.generic_name, '')) like '%' || v_allergen || '%' then
          raise exception 'allergy_conflict:%', v_item.medication_name;
        end if;
      end loop;
    end if;

    insert into public.prescription_items (
      hospital_id, prescription_id, medication_name, dosage, frequency,
      duration, quantity, refills, instructions
    ) values (
      v_hospital_id, v_prescription_id, btrim(v_item.medication_name),
      btrim(v_item.dosage), btrim(v_item.frequency),
      nullif(btrim(coalesce(v_item.duration, '')), ''),
      v_item.quantity, coalesce(v_item.refills, 0),
      nullif(btrim(coalesce(v_item.instructions, '')), '')
    );
  end loop;

  return v_prescription_id;
end;
$$;

revoke execute on function public.create_prescription_with_items(
  uuid, uuid, uuid, text, jsonb, boolean
) from public, anon;
grant execute on function public.create_prescription_with_items(
  uuid, uuid, uuid, text, jsonb, boolean
) to authenticated;
