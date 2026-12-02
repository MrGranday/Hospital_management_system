-- Inpatient, nursing and emergency workflows: wards, beds, admissions,
-- emergency triage and nursing tasks. All tables are tenant-scoped and
-- gated by inpatient permissions.

insert into public.permissions (key, module, action, label)
values
  ('inpatient:ward:manage', 'inpatient', 'ward:manage', 'Manage wards and beds'),
  ('inpatient:admission:read', 'inpatient', 'admission:read', 'Read admissions'),
  ('inpatient:admission:create', 'inpatient', 'admission:create', 'Admit patients'),
  ('inpatient:bed:assign', 'inpatient', 'bed:assign', 'Assign beds'),
  ('inpatient:discharge:create', 'inpatient', 'discharge:create', 'Discharge patients'),
  ('inpatient:task:read', 'inpatient', 'task:read', 'Read nursing tasks'),
  ('inpatient:task:create', 'inpatient', 'task:create', 'Create nursing tasks'),
  ('inpatient:task:complete', 'inpatient', 'task:complete', 'Complete nursing tasks'),
  ('inpatient:emergency:read', 'inpatient', 'emergency:read', 'Read emergency cases'),
  ('inpatient:emergency:triage', 'inpatient', 'emergency:triage', 'Triage emergency cases'),
  ('inpatient:emergency:dispose', 'inpatient', 'emergency:dispose', 'Dispose emergency cases'),
  ('inpatient:round:create', 'inpatient', 'round:create', 'Record ward rounds'),
  ('inpatient:vitals:create', 'inpatient', 'vitals:create', 'Record inpatient vitals'),
  ('inpatient:medication:administer', 'inpatient', 'medication:administer', 'Administer medications')
on conflict (key) do update
set module = excluded.module,
    action = excluded.action,
    label = excluded.label;

insert into public.role_permissions (role_id, permission_id, hospital_id)
select r.id, p.id, r.hospital_id
from (
  values
    ('hospital_admin', 'inpatient:ward:manage'),
    ('hospital_admin', 'inpatient:admission:read'),
    ('hospital_admin', 'inpatient:admission:create'),
    ('hospital_admin', 'inpatient:bed:assign'),
    ('hospital_admin', 'inpatient:discharge:create'),
    ('hospital_admin', 'inpatient:task:read'),
    ('hospital_admin', 'inpatient:task:create'),
    ('hospital_admin', 'inpatient:task:complete'),
    ('hospital_admin', 'inpatient:emergency:read'),
    ('hospital_admin', 'inpatient:emergency:triage'),
    ('hospital_admin', 'inpatient:emergency:dispose'),
    ('hospital_admin', 'inpatient:round:create'),
    ('hospital_admin', 'inpatient:vitals:create'),
    ('hospital_admin', 'inpatient:medication:administer'),
    ('doctor', 'inpatient:admission:read'),
    ('doctor', 'inpatient:admission:create'),
    ('doctor', 'inpatient:discharge:create'),
    ('doctor', 'inpatient:task:read'),
    ('doctor', 'inpatient:task:create'),
    ('doctor', 'inpatient:emergency:read'),
    ('doctor', 'inpatient:emergency:triage'),
    ('doctor', 'inpatient:emergency:dispose'),
    ('doctor', 'inpatient:round:create'),
    ('doctor', 'inpatient:vitals:create'),
    ('nurse', 'inpatient:admission:read'),
    ('nurse', 'inpatient:bed:assign'),
    ('nurse', 'inpatient:task:read'),
    ('nurse', 'inpatient:task:create'),
    ('nurse', 'inpatient:task:complete'),
    ('nurse', 'inpatient:emergency:read'),
    ('nurse', 'inpatient:emergency:triage'),
    ('nurse', 'inpatient:vitals:create'),
    ('nurse', 'inpatient:medication:administer'),
    ('auditor', 'inpatient:admission:read'),
    ('auditor', 'inpatient:task:read'),
    ('auditor', 'inpatient:emergency:read')
) as grants(role_key, permission_key)
join public.roles r on r.key = grants.role_key
join public.permissions p on p.key = grants.permission_key
on conflict do nothing;

create table public.wards (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  name text not null check (btrim(name) <> ''),
  ward_type text not null default 'general'
    check (ward_type in ('general', 'private', 'icu', 'maternity', 'pediatric')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1,
  unique (hospital_id, name)
);

create index wards_hospital_idx on public.wards (hospital_id, name);

create table public.beds (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  ward_id uuid not null references public.wards (id),
  bed_number text not null check (btrim(bed_number) <> ''),
  status text not null default 'available'
    check (status in ('available', 'occupied', 'reserved', 'cleaning', 'maintenance')),
  daily_price_minor integer not null default 0 check (daily_price_minor >= 0),
  currency text not null default 'AFN' check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1,
  unique (hospital_id, ward_id, bed_number)
);

create index beds_hospital_status_idx on public.beds (hospital_id, status);
create index beds_ward_idx on public.beds (ward_id);

create table public.admissions (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  patient_id uuid not null references public.patients (id),
  bed_id uuid not null references public.beds (id),
  admitting_provider_id uuid not null references public.profiles (user_id),
  status text not null default 'admitted'
    check (status in ('admitted', 'discharged', 'transferred')),
  condition text not null default 'stable'
    check (condition in ('stable', 'observation', 'serious', 'critical')),
  diagnosis text not null check (btrim(diagnosis) <> ''),
  expected_stay_days integer check (expected_stay_days is null or expected_stay_days >= 0),
  admitted_at timestamptz not null default now(),
  discharged_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1
);

create index admissions_hospital_status_idx
  on public.admissions (hospital_id, status, admitted_at desc);
create index admissions_patient_idx
  on public.admissions (hospital_id, patient_id, admitted_at desc);
create index admissions_bed_idx
  on public.admissions (hospital_id, bed_id)
  where status = 'admitted';

create table public.emergency_cases (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  patient_id uuid not null references public.patients (id),
  provider_id uuid references public.profiles (user_id),
  arrival_mode text not null default 'walk_in'
    check (arrival_mode in ('walk_in', 'ambulance', 'referral', 'police', 'other')),
  chief_complaint text not null check (btrim(chief_complaint) <> ''),
  triage_level integer not null check (triage_level between 1 and 5),
  status text not null default 'waiting'
    check (status in ('waiting', 'in_treatment', 'admitted', 'discharged', 'referred', 'died')),
  temperature_c numeric(4, 1) check (temperature_c is null or temperature_c between 20 and 45),
  heart_rate integer check (heart_rate is null or heart_rate between 20 and 220),
  respiratory_rate integer check (respiratory_rate is null or respiratory_rate between 5 and 60),
  blood_pressure_systolic integer
    check (blood_pressure_systolic is null or blood_pressure_systolic between 50 and 300),
  blood_pressure_diastolic integer
    check (blood_pressure_diastolic is null or blood_pressure_diastolic between 20 and 200),
  oxygen_saturation integer
    check (oxygen_saturation is null or oxygen_saturation between 50 and 100),
  arrived_at timestamptz not null default now(),
  assessed_at timestamptz,
  notes text,
  outcome_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1
);

create index emergency_cases_hospital_status_idx
  on public.emergency_cases (hospital_id, status, arrived_at desc);
create index emergency_cases_patient_idx
  on public.emergency_cases (hospital_id, patient_id, arrived_at desc);

create table public.nursing_tasks (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  admission_id uuid not null references public.admissions (id),
  title text not null check (btrim(title) <> ''),
  task_type text not null default 'care'
    check (task_type in ('vitals', 'medication', 'care', 'observation', 'other')),
  status text not null default 'pending'
    check (status in ('pending', 'completed', 'cancelled')),
  due_at timestamptz,
  completed_by uuid references public.profiles (user_id),
  completed_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1
);

create index nursing_tasks_hospital_status_idx
  on public.nursing_tasks (hospital_id, status, due_at);
create index nursing_tasks_admission_idx
  on public.nursing_tasks (admission_id);

create or replace function private.prepare_inpatient_row()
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
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger wards_prepare
before insert or update on public.wards
for each row execute function private.prepare_inpatient_row();

create trigger beds_prepare
before insert or update on public.beds
for each row execute function private.prepare_inpatient_row();

create trigger admissions_prepare
before insert or update on public.admissions
for each row execute function private.prepare_inpatient_row();

create trigger emergency_cases_prepare
before insert or update on public.emergency_cases
for each row execute function private.prepare_inpatient_row();

create trigger nursing_tasks_prepare
before insert or update on public.nursing_tasks
for each row execute function private.prepare_inpatient_row();

create trigger wards_audit
after insert or update or delete on public.wards
for each row execute function private.write_audit_event();

create trigger beds_audit
after insert or update or delete on public.beds
for each row execute function private.write_audit_event();

create trigger admissions_audit
after insert or update or delete on public.admissions
for each row execute function private.write_audit_event();

create trigger emergency_cases_audit
after insert or update or delete on public.emergency_cases
for each row execute function private.write_audit_event();

create trigger nursing_tasks_audit
after insert or update or delete on public.nursing_tasks
for each row execute function private.write_audit_event();

alter table public.wards enable row level security;
alter table public.beds enable row level security;
alter table public.admissions enable row level security;
alter table public.emergency_cases enable row level security;
alter table public.nursing_tasks enable row level security;

create policy wards_select on public.wards
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:ward:manage'))
    or (select private.has_permission('inpatient:admission:read'))
    or (select private.has_permission('inpatient:dashboard:read'))
  )
);

create policy wards_insert on public.wards
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('inpatient:ward:manage'))
);

create policy wards_update on public.wards
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('inpatient:ward:manage'))
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('inpatient:ward:manage'))
);

create policy beds_select on public.beds
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:ward:manage'))
    or (select private.has_permission('inpatient:admission:read'))
    or (select private.has_permission('inpatient:dashboard:read'))
  )
);

create policy beds_insert on public.beds
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('inpatient:ward:manage'))
);

create policy beds_update on public.beds
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:ward:manage'))
    or (select private.has_permission('inpatient:bed:assign'))
  )
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:ward:manage'))
    or (select private.has_permission('inpatient:bed:assign'))
  )
);

create policy admissions_select on public.admissions
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:admission:read'))
    or (select private.has_permission('inpatient:ward:manage'))
    or (select private.has_permission('inpatient:dashboard:read'))
  )
);

create policy admissions_insert on public.admissions
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('inpatient:admission:create'))
);

create policy admissions_update on public.admissions
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:discharge:create'))
    or (select private.has_permission('inpatient:bed:assign'))
    or (select private.has_permission('inpatient:admission:create'))
  )
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:discharge:create'))
    or (select private.has_permission('inpatient:bed:assign'))
    or (select private.has_permission('inpatient:admission:create'))
  )
);

create policy emergency_cases_select on public.emergency_cases
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:emergency:read'))
    or (select private.has_permission('inpatient:emergency:triage'))
    or (select private.has_permission('inpatient:emergency:dispose'))
    or (select private.has_permission('inpatient:dashboard:read'))
  )
);

create policy emergency_cases_insert on public.emergency_cases
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('inpatient:emergency:triage'))
);

create policy emergency_cases_update on public.emergency_cases
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:emergency:dispose'))
    or (select private.has_permission('inpatient:emergency:triage'))
  )
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:emergency:dispose'))
    or (select private.has_permission('inpatient:emergency:triage'))
  )
);

create policy nursing_tasks_select on public.nursing_tasks
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:task:read'))
    or (select private.has_permission('inpatient:task:complete'))
    or (select private.has_permission('inpatient:ward:manage'))
    or (select private.has_permission('inpatient:dashboard:read'))
  )
);

create policy nursing_tasks_insert on public.nursing_tasks
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:task:create'))
    or (select private.has_permission('inpatient:ward:manage'))
  )
);

create policy nursing_tasks_update on public.nursing_tasks
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:task:complete'))
    or (select private.has_permission('inpatient:ward:manage'))
  )
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:task:complete'))
    or (select private.has_permission('inpatient:ward:manage'))
  )
);

revoke all on public.wards from authenticated, anon;
revoke all on public.beds from authenticated, anon;
revoke all on public.admissions from authenticated, anon;
revoke all on public.emergency_cases from authenticated, anon;
revoke all on public.nursing_tasks from authenticated, anon;

grant select on public.wards to authenticated;
grant insert (hospital_id, name, ward_type, is_active, created_by) on public.wards to authenticated;
grant update (name, ward_type, is_active) on public.wards to authenticated;

grant select on public.beds to authenticated;
grant insert (
  hospital_id, ward_id, bed_number, status, daily_price_minor, currency, created_by
) on public.beds to authenticated;
grant update (bed_number, status, daily_price_minor, currency) on public.beds to authenticated;

grant select on public.admissions to authenticated;
grant insert (
  hospital_id, patient_id, bed_id, admitting_provider_id, status, condition,
  diagnosis, expected_stay_days, admitted_at, notes
) on public.admissions to authenticated;
grant update (
  status, condition, diagnosis, expected_stay_days, discharged_at, notes
) on public.admissions to authenticated;

grant select on public.emergency_cases to authenticated;
grant insert (
  hospital_id, patient_id, provider_id, arrival_mode, chief_complaint, triage_level,
  status, temperature_c, heart_rate, respiratory_rate, blood_pressure_systolic,
  blood_pressure_diastolic, oxygen_saturation, arrived_at, notes
) on public.emergency_cases to authenticated;
grant update (
  provider_id, triage_level, status, temperature_c, heart_rate, respiratory_rate,
  blood_pressure_systolic, blood_pressure_diastolic, oxygen_saturation, assessed_at,
  outcome_notes
) on public.emergency_cases to authenticated;

grant select on public.nursing_tasks to authenticated;
grant insert (
  hospital_id, admission_id, title, task_type, due_at, notes, created_by
) on public.nursing_tasks to authenticated;
grant update (status, completed_by, completed_at, notes) on public.nursing_tasks to authenticated;

create or replace function public.admit_patient(
  p_patient_id uuid,
  p_bed_id uuid,
  p_diagnosis text,
  p_condition text,
  p_expected_stay_days integer default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_bed public.beds%rowtype;
  v_admission uuid;
begin
  if not private.has_permission('inpatient:admission:create') then
    raise exception 'You do not have permission to admit patients.';
  end if;
  if v_hospital is null then
    raise exception 'No hospital is associated with this account.';
  end if;
  if not exists (
    select 1 from public.patients
    where id = p_patient_id
      and hospital_id = v_hospital
      and deleted_at is null
  ) then
    raise exception 'Patient not found.';
  end if;
  select * into v_bed
  from public.beds
  where id = p_bed_id and hospital_id = v_hospital
  for update;
  if not found then
    raise exception 'Bed not found.';
  end if;
  if v_bed.status <> 'available' then
    raise exception 'This bed is not available.';
  end if;

  update public.beds set status = 'occupied' where id = v_bed.id;

  insert into public.admissions (
    hospital_id, patient_id, bed_id, admitting_provider_id, status, condition,
    diagnosis, expected_stay_days, notes
  )
  values (
    v_hospital, p_patient_id, v_bed.id, auth.uid(), 'admitted', p_condition,
    p_diagnosis, p_expected_stay_days, p_notes
  )
  returning id into v_admission;

  return v_admission;
end;
$$;

create or replace function public.discharge_admission(
  p_admission_id uuid,
  p_outcome_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_admission public.admissions%rowtype;
begin
  if not private.has_permission('inpatient:discharge:create') then
    raise exception 'You do not have permission to discharge patients.';
  end if;
  if v_hospital is null then
    raise exception 'No hospital is associated with this account.';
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

  update public.admissions
  set status = 'discharged',
      discharged_at = now(),
      notes = nullif(concat_ws(E'\n', v_admission.notes, p_outcome_notes), '')
  where id = v_admission.id;

  update public.beds set status = 'available' where id = v_admission.bed_id;
end;
$$;

revoke execute on function public.admit_patient(uuid, uuid, text, text, integer, text)
  from public, anon;
grant execute on function public.admit_patient(uuid, uuid, text, text, integer, text)
  to authenticated;

revoke execute on function public.discharge_admission(uuid, text) from public, anon;
grant execute on function public.discharge_admission(uuid, text) to authenticated;
