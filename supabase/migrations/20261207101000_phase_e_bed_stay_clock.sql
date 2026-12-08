-- Phase E follow-up: keep bed stays for every admission path and ensure a
-- same-day transfer is billed at the destination bed by ordering on the
-- actual insert clock, not the transaction timestamp.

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

  insert into public.admission_bed_stays (
    hospital_id, admission_id, bed_id, daily_price_minor, currency,
    started_at, created_by
  )
  values (
    v_hospital, v_admission, v_bed.id, v_bed.daily_price_minor, v_bed.currency,
    clock_timestamp(), auth.uid()
  );

  return v_admission;
end;
$$;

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
    hospital_id, admission_id, bed_id, daily_price_minor, currency,
    started_at, created_by
  )
  values (
    v_hospital, v_admission, v_bed.id, v_bed.daily_price_minor, v_bed.currency,
    clock_timestamp(), auth.uid()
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
    hospital_id, admission_id, bed_id, daily_price_minor, currency,
    started_at, created_by
  )
  values (
    v_hospital, v_admission.id, v_to.id, v_to.daily_price_minor, v_to.currency,
    clock_timestamp(), auth.uid()
  );

  insert into public.bed_transfers (
    hospital_id, admission_id, from_bed_id, to_bed_id, reason, transferred_by, created_by
  )
  values (
    v_hospital, v_admission.id, v_from.id, v_to.id, btrim(p_reason), auth.uid(), auth.uid()
  );
end;
$$;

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

revoke execute on function public.admit_patient(uuid, uuid, text, text, integer, text)
  from public, anon;
grant execute on function public.admit_patient(uuid, uuid, text, text, integer, text)
  to authenticated;

revoke execute on function public.admit_emergency_case(uuid, uuid, text, text, integer, text)
  from public, anon;
grant execute on function public.admit_emergency_case(uuid, uuid, text, text, integer, text)
  to authenticated;

revoke execute on function public.transfer_admission(uuid, uuid, text) from public, anon;
grant execute on function public.transfer_admission(uuid, uuid, text) to authenticated;

revoke execute on function public.post_inpatient_bed_charges(uuid) from public, anon;
grant execute on function public.post_inpatient_bed_charges(uuid) to authenticated;
