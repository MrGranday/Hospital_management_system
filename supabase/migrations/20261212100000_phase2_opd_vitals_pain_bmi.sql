-- Phase 2: OPD vitals completeness
-- Adds pain score and a generated BMI, exposes them to the OPD queue, and
-- records pain through the permission-checked RPC.

alter table public.vitals
  add column if not exists pain_score integer,
  add column if not exists bmi numeric(6, 1) generated always as (
    case
      when weight_kg is not null
        and height_cm is not null
        and height_cm > 0
      then round((weight_kg / ((height_cm / 100) * (height_cm / 100)))::numeric, 1)
      else null
    end
  ) stored;

alter table public.vitals
  drop constraint if exists vitals_pain_score_range;
alter table public.vitals
  add constraint vitals_pain_score_range
  check (pain_score is null or pain_score between 0 and 10);

grant insert (pain_score) on public.vitals to authenticated;

create or replace function private.prepare_vitals_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.updated_by := coalesce(auth.uid(), new.updated_by);
  else
    new.hospital_id := old.hospital_id;
    new.visit_id := old.visit_id;
    new.recorded_by := old.recorded_by;
    new.recorded_at := old.recorded_at;
    new.temperature_c := old.temperature_c;
    new.heart_rate := old.heart_rate;
    new.respiratory_rate := old.respiratory_rate;
    new.blood_pressure_systolic := old.blood_pressure_systolic;
    new.blood_pressure_diastolic := old.blood_pressure_diastolic;
    new.oxygen_saturation := old.oxygen_saturation;
    new.pain_score := old.pain_score;
    new.weight_kg := old.weight_kg;
    new.height_cm := old.height_cm;
    new.notes := old.notes;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop function if exists public.record_vitals(
  uuid, numeric, integer, integer, integer, integer, integer, numeric, numeric, text
);

create function public.record_vitals(
  p_visit_id uuid,
  p_temperature_c numeric default null,
  p_heart_rate integer default null,
  p_respiratory_rate integer default null,
  p_blood_pressure_systolic integer default null,
  p_blood_pressure_diastolic integer default null,
  p_oxygen_saturation integer default null,
  p_weight_kg numeric default null,
  p_height_cm numeric default null,
  p_notes text default null,
  p_pain_score integer default null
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
    oxygen_saturation, weight_kg, height_cm, pain_score, notes, created_by, updated_by
  )
  values (
    target_hospital, p_visit_id, auth.uid(), now(),
    p_temperature_c, p_heart_rate, p_respiratory_rate,
    p_blood_pressure_systolic, p_blood_pressure_diastolic,
    p_oxygen_saturation, p_weight_kg, p_height_cm, p_pain_score, p_notes,
    auth.uid(), auth.uid()
  )
  returning * into recorded_vitals;

  return recorded_vitals;
end;
$$;

revoke execute on function public.record_vitals(
  uuid, numeric, integer, integer, integer, integer, integer, numeric, numeric, text, integer
) from public, anon;
grant execute on function public.record_vitals(
  uuid, numeric, integer, integer, integer, integer, integer, numeric, numeric, text, integer
) to authenticated;

drop function if exists public.list_opd_queue(integer);

create function public.list_opd_queue(p_limit integer default 100)
returns table (
  id uuid,
  patient_id uuid,
  patient_name text,
  patient_mrn text,
  patient_age integer,
  patient_sex text,
  provider_id uuid,
  provider_name text,
  status text,
  queue_position integer,
  started_at timestamptz,
  completed_at timestamptz,
  chief_complaint text,
  created_at timestamptz,
  check_in_time text,
  version integer,
  temperature_c numeric,
  heart_rate integer,
  respiratory_rate integer,
  blood_pressure_systolic integer,
  blood_pressure_diastolic integer,
  oxygen_saturation integer,
  weight_kg numeric,
  height_cm numeric,
  recorded_at timestamptz,
  pain_score integer,
  bmi numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with tz as (
    select coalesce(
      (select hs.timezone from public.hospital_settings hs
       where hs.hospital_id = private.current_hospital_id()),
      'UTC'
    ) as zone
  )
  select
    v.id,
    v.patient_id,
    p.full_name,
    p.mrn,
    case
      when p.date_of_birth is null then null
      else extract(year from age(current_date, p.date_of_birth))::integer
    end,
    p.sex,
    v.provider_id,
    pr.full_name,
    v.status,
    v.queue_position,
    v.started_at,
    v.completed_at,
    v.chief_complaint,
    v.created_at,
    to_char(v.created_at at time zone (select zone from tz), 'HH24:MI'),
    v.version,
    vit.temperature_c,
    vit.heart_rate,
    vit.respiratory_rate,
    vit.blood_pressure_systolic,
    vit.blood_pressure_diastolic,
    vit.oxygen_saturation,
    vit.weight_kg,
    vit.height_cm,
    vit.recorded_at,
    vit.pain_score,
    vit.bmi
  from public.visits v
  join public.patients p on p.id = v.patient_id
  join public.profiles pr on pr.user_id = v.provider_id
  left join lateral (
    select vt.*
    from public.vitals vt
    where vt.visit_id = v.id
      and vt.hospital_id = v.hospital_id
    order by vt.recorded_at desc
    limit 1
  ) vit on true
  where v.hospital_id = private.current_hospital_id()
    and private.has_permission('visits:read')
    and v.deleted_at is null
    and v.status <> 'cancelled'
    and (v.created_at at time zone (select zone from tz))::date
      = (now() at time zone (select zone from tz))::date
  order by
    case v.status
      when 'waiting' then 0
      when 'vitals' then 1
      when 'consultation' then 2
      else 3
    end,
    v.queue_position asc nulls last,
    v.created_at asc
  limit least(greatest(coalesce(p_limit, 100), 1), 500);
$$;

revoke execute on function public.list_opd_queue(integer) from public, anon;
grant execute on function public.list_opd_queue(integer) to authenticated;
