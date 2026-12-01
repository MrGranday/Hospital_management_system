create or replace function public.record_vitals(
  p_visit_id uuid,
  p_temperature_c numeric(4, 1) default null,
  p_heart_rate integer default null,
  p_respiratory_rate integer default null,
  p_blood_pressure_systolic integer default null,
  p_blood_pressure_diastolic integer default null,
  p_oxygen_saturation integer default null,
  p_weight_kg numeric(5, 2) default null,
  p_height_cm numeric(5, 2) default null,
  p_notes text default null
)
returns public.vitals
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  recorded_vitals public.vitals;
begin
  if target_hospital is null
     or not (
       (select private.has_permission('visits:create'))
       or (select private.has_permission('visits:update'))
     ) then
    raise exception 'not_authorized';
  end if;

  if not exists (
    select 1 from public.visits v
    where v.id = p_visit_id
      and v.hospital_id = target_hospital
      and v.deleted_at is null
  ) then
    raise exception 'invalid_visit';
  end if;

  insert into public.vitals (
    hospital_id, visit_id, recorded_by, recorded_at, temperature_c, heart_rate,
    respiratory_rate, blood_pressure_systolic, blood_pressure_diastolic,
    oxygen_saturation, weight_kg, height_cm, notes, created_by, updated_by
  )
  values (
    target_hospital, p_visit_id, auth.uid(), now(),
    p_temperature_c, p_heart_rate, p_respiratory_rate,
    p_blood_pressure_systolic, p_blood_pressure_diastolic,
    p_oxygen_saturation, p_weight_kg, p_height_cm, p_notes,
    auth.uid(), auth.uid()
  )
  returning * into recorded_vitals;

  return recorded_vitals;
end;
$$;

revoke execute on function public.record_vitals(uuid, numeric, integer, integer, integer, integer, integer, numeric, numeric, text) from public, anon;
grant execute on function public.record_vitals(uuid, numeric, integer, integer, integer, integer, integer, numeric, numeric, text) to authenticated;
