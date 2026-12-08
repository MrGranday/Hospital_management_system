-- Phase E: nursing medication administration, inpatient vitals charting and
-- shift handovers, all tenant-scoped and audited.

alter table public.vitals
  alter column visit_id drop not null,
  add column admission_id uuid references public.admissions (id);

alter table public.vitals
  add constraint vitals_parent_check
  check ((visit_id is null) <> (admission_id is null));

create index vitals_hospital_admission_idx
  on public.vitals (hospital_id, admission_id, recorded_at desc)
  where admission_id is not null;

create policy vitals_inpatient_select on public.vitals
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and admission_id is not null
  and (
    (select private.has_permission('inpatient:admission:read'))
    or (select private.has_permission('inpatient:vitals:create'))
    or (select private.has_permission('inpatient:dashboard:read'))
  )
);

create table public.nursing_medication_administrations (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  admission_id uuid not null references public.admissions (id),
  medicine_name text not null check (btrim(medicine_name) <> ''),
  dose text not null check (btrim(dose) <> ''),
  route text not null default 'oral'
    check (route in ('oral', 'iv', 'im', 'sc', 'topical', 'inhalation', 'rectal', 'other')),
  scheduled_at timestamptz not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'administered', 'held', 'refused')),
  administered_by uuid references public.profiles (user_id),
  administered_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1
);

create index nursing_mar_hospital_idx
  on public.nursing_medication_administrations (hospital_id, status, scheduled_at);
create index nursing_mar_admission_idx
  on public.nursing_medication_administrations (hospital_id, admission_id, scheduled_at desc);

create table public.nursing_handovers (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  shift text not null check (shift in ('morning', 'evening', 'night')),
  summary text not null check (btrim(summary) <> ''),
  pending_items text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id)
);

create index nursing_handovers_hospital_idx
  on public.nursing_handovers (hospital_id, created_at desc);

create trigger nursing_mar_prepare
before insert or update on public.nursing_medication_administrations
for each row execute function private.prepare_inpatient_row();

create trigger nursing_mar_audit
after insert or update or delete on public.nursing_medication_administrations
for each row execute function private.write_audit_event();

create trigger nursing_handovers_audit
after insert or update or delete on public.nursing_handovers
for each row execute function private.write_audit_event();

alter table public.nursing_medication_administrations enable row level security;
alter table public.nursing_handovers enable row level security;

create policy nursing_mar_select on public.nursing_medication_administrations
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:task:read'))
    or (select private.has_permission('inpatient:medication:administer'))
    or (select private.has_permission('inpatient:admission:read'))
    or (select private.has_permission('inpatient:dashboard:read'))
  )
);

create policy nursing_handovers_select on public.nursing_handovers
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:task:read'))
    or (select private.has_permission('inpatient:admission:read'))
    or (select private.has_permission('inpatient:dashboard:read'))
  )
);

revoke all on public.nursing_medication_administrations from authenticated, anon;
revoke all on public.nursing_handovers from authenticated, anon;
grant select on public.nursing_medication_administrations to authenticated;
grant select on public.nursing_handovers to authenticated;

create or replace function public.record_inpatient_vitals(
  p_admission_id uuid,
  p_temperature_c numeric default null,
  p_heart_rate integer default null,
  p_respiratory_rate integer default null,
  p_blood_pressure_systolic integer default null,
  p_blood_pressure_diastolic integer default null,
  p_oxygen_saturation integer default null,
  p_weight_kg numeric default null,
  p_height_cm numeric default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_admission public.admissions%rowtype;
  v_id uuid;
begin
  if not private.has_permission('inpatient:vitals:create') then
    raise exception 'You do not have permission to record inpatient vitals.';
  end if;
  if v_hospital is null then
    raise exception 'No hospital is associated with this account.';
  end if;
  if p_temperature_c is null
    and p_heart_rate is null
    and p_respiratory_rate is null
    and p_blood_pressure_systolic is null
    and p_blood_pressure_diastolic is null
    and p_oxygen_saturation is null
    and p_weight_kg is null
    and p_height_cm is null then
    raise exception 'Record at least one vital sign.';
  end if;

  select * into v_admission
  from public.admissions
  where id = p_admission_id and hospital_id = v_hospital
  for update;
  if not found then
    raise exception 'Admission not found.';
  end if;
  if v_admission.status <> 'admitted' then
    raise exception 'This admission is already closed.';
  end if;

  insert into public.vitals (
    hospital_id, admission_id, visit_id, recorded_by,
    temperature_c, heart_rate, respiratory_rate, blood_pressure_systolic,
    blood_pressure_diastolic, oxygen_saturation, weight_kg, height_cm, notes
  )
  values (
    v_hospital, v_admission.id, null, auth.uid(),
    p_temperature_c, p_heart_rate, p_respiratory_rate, p_blood_pressure_systolic,
    p_blood_pressure_diastolic, p_oxygen_saturation, p_weight_kg, p_height_cm, p_notes
  )
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.schedule_medication_administration(
  p_admission_id uuid,
  p_medicine_name text,
  p_dose text,
  p_route text,
  p_scheduled_at timestamptz,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_admission public.admissions%rowtype;
  v_id uuid;
begin
  if not private.has_permission('inpatient:medication:administer') then
    raise exception 'You do not have permission to manage medication administration.';
  end if;
  if v_hospital is null then
    raise exception 'No hospital is associated with this account.';
  end if;
  if p_medicine_name is null or btrim(p_medicine_name) = '' then
    raise exception 'Enter the medicine name.';
  end if;
  if p_dose is null or btrim(p_dose) = '' then
    raise exception 'Enter the dose.';
  end if;
  if p_scheduled_at is null then
    raise exception 'Enter the scheduled time.';
  end if;

  select * into v_admission
  from public.admissions
  where id = p_admission_id and hospital_id = v_hospital
  for update;
  if not found then
    raise exception 'Admission not found.';
  end if;
  if v_admission.status <> 'admitted' then
    raise exception 'This admission is already closed.';
  end if;

  insert into public.nursing_medication_administrations (
    hospital_id, admission_id, medicine_name, dose, route, scheduled_at, notes
  )
  values (
    v_hospital, v_admission.id, btrim(p_medicine_name), btrim(p_dose), p_route,
    p_scheduled_at, p_notes
  )
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.administer_medication(
  p_administration_id uuid,
  p_status text,
  p_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_row public.nursing_medication_administrations%rowtype;
begin
  if not private.has_permission('inpatient:medication:administer') then
    raise exception 'You do not have permission to manage medication administration.';
  end if;
  if v_hospital is null then
    raise exception 'No hospital is associated with this account.';
  end if;
  if p_status not in ('administered', 'held', 'refused') then
    raise exception 'Select a valid administration outcome.';
  end if;

  select * into v_row
  from public.nursing_medication_administrations
  where id = p_administration_id and hospital_id = v_hospital
  for update;
  if not found then
    raise exception 'Medication administration not found.';
  end if;
  if v_row.status <> 'scheduled' then
    raise exception 'This medication dose was already recorded.';
  end if;

  update public.nursing_medication_administrations
  set status = p_status,
      administered_by = auth.uid(),
      administered_at = now(),
      notes = nullif(concat_ws(E'\n', notes, p_notes), '')
  where id = v_row.id;
end;
$$;

create or replace function public.create_nursing_handover(
  p_shift text,
  p_summary text,
  p_pending_items text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_id uuid;
begin
  if not private.has_permission('inpatient:task:create') then
    raise exception 'You do not have permission to write handovers.';
  end if;
  if v_hospital is null then
    raise exception 'No hospital is associated with this account.';
  end if;
  if p_shift not in ('morning', 'evening', 'night') then
    raise exception 'Select a valid shift.';
  end if;
  if p_summary is null or btrim(p_summary) = '' then
    raise exception 'Enter a handover summary.';
  end if;

  insert into public.nursing_handovers (hospital_id, shift, summary, pending_items, created_by)
  values (v_hospital, p_shift, btrim(p_summary), nullif(btrim(coalesce(p_pending_items, '')), ''), auth.uid())
  returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function public.record_inpatient_vitals(
  uuid, numeric, integer, integer, integer, integer, integer, numeric, numeric, text
) from public, anon;
grant execute on function public.record_inpatient_vitals(
  uuid, numeric, integer, integer, integer, integer, integer, numeric, numeric, text
) to authenticated;

revoke execute on function public.schedule_medication_administration(
  uuid, text, text, text, timestamptz, text
) from public, anon;
grant execute on function public.schedule_medication_administration(
  uuid, text, text, text, timestamptz, text
) to authenticated;

revoke execute on function public.administer_medication(uuid, text, text) from public, anon;
grant execute on function public.administer_medication(uuid, text, text) to authenticated;

revoke execute on function public.create_nursing_handover(text, text, text) from public, anon;
grant execute on function public.create_nursing_handover(text, text, text) to authenticated;
