-- Phase E: emergency-to-ward admission in one transaction, audited bed
-- transfers, daily bed charges and discharge with a payment gate.

alter table public.admissions
  add column emergency_case_id uuid references public.emergency_cases (id),
  add column discharge_summary text,
  add column discharge_type text
    check (discharge_type is null or discharge_type in ('routine', 'against_advice', 'transfer', 'deceased'));

create index admissions_emergency_case_idx
  on public.admissions (hospital_id, emergency_case_id)
  where emergency_case_id is not null;

grant update (discharge_summary, discharge_type, emergency_case_id)
  on public.admissions to authenticated;

create table public.admission_bed_stays (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  admission_id uuid not null references public.admissions (id),
  bed_id uuid not null references public.beds (id),
  daily_price_minor integer not null default 0 check (daily_price_minor >= 0),
  currency char(3) not null default 'AFN',
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id)
);

create index admission_bed_stays_admission_idx
  on public.admission_bed_stays (hospital_id, admission_id, started_at desc);

create unique index admission_bed_stays_open_unique
  on public.admission_bed_stays (admission_id)
  where ended_at is null;

alter table public.admission_bed_stays enable row level security;

create policy admission_bed_stays_select on public.admission_bed_stays
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:admission:read'))
    or (select private.has_permission('inpatient:ward:manage'))
    or (select private.has_permission('inpatient:dashboard:read'))
  )
);

revoke all on public.admission_bed_stays from authenticated, anon;
grant select on public.admission_bed_stays to authenticated;

create trigger admission_bed_stays_audit
after insert or update or delete on public.admission_bed_stays
for each row execute function private.write_audit_event();

create table public.bed_transfers (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  admission_id uuid not null references public.admissions (id),
  from_bed_id uuid not null references public.beds (id),
  to_bed_id uuid not null references public.beds (id),
  reason text not null check (btrim(reason) <> ''),
  transferred_by uuid not null references public.profiles (user_id),
  transferred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id)
);

create index bed_transfers_admission_idx
  on public.bed_transfers (hospital_id, admission_id, transferred_at desc);

alter table public.bed_transfers enable row level security;

create policy bed_transfers_select on public.bed_transfers
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('inpatient:admission:read'))
    or (select private.has_permission('inpatient:ward:manage'))
    or (select private.has_permission('inpatient:dashboard:read'))
  )
);

revoke all on public.bed_transfers from authenticated, anon;
grant select on public.bed_transfers to authenticated;

create trigger bed_transfers_audit
after insert or update or delete on public.bed_transfers
for each row execute function private.write_audit_event();

insert into public.admission_bed_stays (
  hospital_id, admission_id, bed_id, daily_price_minor, currency, started_at, created_by
)
select a.hospital_id, a.id, a.bed_id, b.daily_price_minor, b.currency, a.admitted_at, a.created_by
from public.admissions a
join public.beds b on b.id = a.bed_id
where not exists (
  select 1 from public.admission_bed_stays s where s.admission_id = a.id
);

create unique index charges_inpatient_bed_day_unique
  on public.charges (hospital_id, source_ref)
  where source_module = 'inpatient' and deleted_at is null;

create or replace function public.post_inpatient_bed_charges(p_admission_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_admission public.admissions%rowtype;
  v_day date;
  v_end date;
  v_count integer := 0;
  v_source text;
  v_price integer;
  v_currency char(3);
  v_ward text;
  v_bed_number text;
begin
  if not private.has_permission('inpatient:discharge:create') then
    raise exception 'You do not have permission to post inpatient charges.';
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

  v_end := least(current_date, coalesce(v_admission.discharged_at::date, current_date));

  for v_day in
    select generate_series(v_admission.admitted_at::date, v_end, interval '1 day')::date
  loop
    v_source := 'bed:' || v_admission.id::text || ':' || to_char(v_day, 'YYYY-MM-DD');
    if exists (
      select 1 from public.charges
      where hospital_id = v_hospital
        and source_module = 'inpatient'
        and source_ref = v_source
        and deleted_at is null
    ) then
      continue;
    end if;

    select s.daily_price_minor, s.currency, w.name, b.bed_number
      into v_price, v_currency, v_ward, v_bed_number
    from public.admission_bed_stays s
    join public.beds b on b.id = s.bed_id
    join public.wards w on w.id = b.ward_id
    where s.admission_id = v_admission.id
      and s.started_at::date <= v_day
      and (s.ended_at is null or s.ended_at::date >= v_day)
    order by s.started_at desc
    limit 1;

    if v_price is null then
      continue;
    end if;
    if v_price <= 0 then
      continue;
    end if;

    insert into public.charges (
      hospital_id, patient_id, source_module, source_ref, description,
      quantity, unit_price_minor, currency, status, created_by
    )
    values (
      v_hospital, v_admission.patient_id, 'inpatient', v_source,
      'Bed charge - ' || coalesce(v_ward, 'Ward') || ' ' || coalesce(v_bed_number, '') ||
        ' (' || to_char(v_day, 'YYYY-MM-DD') || ')',
      1, v_price, v_currency, 'pending', auth.uid()
    );
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke execute on function public.post_inpatient_bed_charges(uuid) from public, anon;
grant execute on function public.post_inpatient_bed_charges(uuid) to authenticated;

create or replace function public.admit_emergency_case(
  p_case_id uuid,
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
  v_case public.emergency_cases%rowtype;
  v_bed public.beds%rowtype;
  v_admission uuid;
begin
  if not private.has_permission('inpatient:admission:create') then
    raise exception 'You do not have permission to admit patients.';
  end if;
  if v_hospital is null then
    raise exception 'No hospital is associated with this account.';
  end if;
  if p_diagnosis is null or btrim(p_diagnosis) = '' then
    raise exception 'Enter an admitting diagnosis.';
  end if;
  if p_condition not in ('stable', 'observation', 'serious', 'critical') then
    raise exception 'Select a valid patient condition.';
  end if;

  select * into v_case
  from public.emergency_cases
  where id = p_case_id and hospital_id = v_hospital
  for update;
  if not found then
    raise exception 'Emergency case not found.';
  end if;
  if v_case.status not in ('waiting', 'in_treatment') then
    raise exception 'This emergency case is already closed.';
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

  insert into public.admissions (
    hospital_id, patient_id, bed_id, admitting_provider_id, status, condition,
    diagnosis, expected_stay_days, notes, emergency_case_id
  )
  values (
    v_hospital, v_case.patient_id, v_bed.id, auth.uid(), 'admitted', p_condition,
    btrim(p_diagnosis), p_expected_stay_days, p_notes, v_case.id
  )
  returning id into v_admission;

  update public.beds set status = 'occupied' where id = v_bed.id;

  insert into public.admission_bed_stays (
    hospital_id, admission_id, bed_id, daily_price_minor, currency, created_by
  )
  values (
    v_hospital, v_admission, v_bed.id, v_bed.daily_price_minor, v_bed.currency, auth.uid()
  );

  update public.emergency_cases
  set status = 'admitted',
      assessed_at = coalesce(assessed_at, now()),
      outcome_notes = nullif(
        concat_ws(E'\n', outcome_notes, 'Admitted to ward: ' || btrim(p_diagnosis)), ''
      )
  where id = v_case.id;

  return v_admission;
end;
$$;

revoke execute on function public.admit_emergency_case(uuid, uuid, text, text, integer, text)
  from public, anon;
grant execute on function public.admit_emergency_case(uuid, uuid, text, text, integer, text)
  to authenticated;

create or replace function public.transfer_admission(
  p_admission_id uuid,
  p_to_bed_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_admission public.admissions%rowtype;
  v_from public.beds%rowtype;
  v_to public.beds%rowtype;
begin
  if not private.has_permission('inpatient:bed:assign') then
    raise exception 'You do not have permission to transfer beds.';
  end if;
  if v_hospital is null then
    raise exception 'No hospital is associated with this account.';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'Enter a transfer reason.';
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
  if v_admission.bed_id = p_to_bed_id then
    raise exception 'The patient is already in this bed.';
  end if;

  select * into v_from
  from public.beds
  where id = v_admission.bed_id and hospital_id = v_hospital
  for update;

  select * into v_to
  from public.beds
  where id = p_to_bed_id and hospital_id = v_hospital
  for update;
  if not found then
    raise exception 'Destination bed not found.';
  end if;
  if v_to.status <> 'available' then
    raise exception 'The destination bed is not available.';
  end if;

  update public.admission_bed_stays
  set ended_at = now()
  where admission_id = v_admission.id and ended_at is null;

  update public.beds set status = 'cleaning' where id = v_from.id;
  update public.beds set status = 'occupied' where id = v_to.id;

  update public.admissions set bed_id = v_to.id where id = v_admission.id;

  insert into public.admission_bed_stays (
    hospital_id, admission_id, bed_id, daily_price_minor, currency, created_by
  )
  values (
    v_hospital, v_admission.id, v_to.id, v_to.daily_price_minor, v_to.currency, auth.uid()
  );

  insert into public.bed_transfers (
    hospital_id, admission_id, from_bed_id, to_bed_id, reason, transferred_by, created_by
  )
  values (
    v_hospital, v_admission.id, v_from.id, v_to.id, btrim(p_reason), auth.uid(), auth.uid()
  );
end;
$$;

revoke execute on function public.transfer_admission(uuid, uuid, text) from public, anon;
grant execute on function public.transfer_admission(uuid, uuid, text) to authenticated;

drop function if exists public.discharge_admission(uuid, text);

create or replace function public.discharge_admission(
  p_admission_id uuid,
  p_outcome_notes text default null,
  p_discharge_summary text default null,
  p_discharge_type text default 'routine',
  p_override_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_admission public.admissions%rowtype;
  v_unpaid integer;
begin
  if not private.has_permission('inpatient:discharge:create') then
    raise exception 'You do not have permission to discharge patients.';
  end if;
  if v_hospital is null then
    raise exception 'No hospital is associated with this account.';
  end if;
  if p_discharge_type not in ('routine', 'against_advice', 'transfer', 'deceased') then
    raise exception 'Select a valid discharge type.';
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

  update public.admission_bed_stays
  set ended_at = now()
  where admission_id = v_admission.id and ended_at is null;

  perform public.post_inpatient_bed_charges(v_admission.id);

  select count(*) into v_unpaid
  from public.charges
  where hospital_id = v_hospital
    and patient_id = v_admission.patient_id
    and source_module = 'inpatient'
    and source_ref like 'bed:' || v_admission.id::text || ':%'
    and status in ('pending', 'invoiced')
    and deleted_at is null;

  if v_unpaid > 0 then
    if p_override_reason is null or btrim(p_override_reason) = '' then
      raise exception 'Settle the inpatient charges before discharge.';
    end if;
    if not private.has_permission('billing:release_unpaid') then
      raise exception 'You do not have permission to discharge with unpaid charges.';
    end if;
  end if;

  update public.admissions
  set status = 'discharged',
      discharged_at = now(),
      discharge_type = p_discharge_type,
      discharge_summary = nullif(btrim(coalesce(p_discharge_summary, '')), ''),
      notes = nullif(concat_ws(E'\n', notes, p_outcome_notes), '')
  where id = v_admission.id;

  update public.beds set status = 'available' where id = v_admission.bed_id;
end;
$$;

revoke execute on function public.discharge_admission(uuid, text, text, text, text)
  from public, anon;
grant execute on function public.discharge_admission(uuid, text, text, text, text)
  to authenticated;
