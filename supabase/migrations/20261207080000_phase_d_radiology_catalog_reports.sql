-- Radiology exam catalog, scheduling/preparation fields, append-only report
-- versions and private attachments. Orders stay in the core orders ledger.

create table if not exists public.imaging_exams (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  code text not null check (btrim(code) <> ''),
  name text not null check (btrim(name) <> ''),
  modality text not null check (btrim(modality) <> ''),
  body_part text,
  prep_instructions text,
  price_minor integer not null default 0 check (price_minor >= 0),
  currency char(3) not null default 'AFN',
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1,
  constraint imaging_exams_hospital_code_key unique (hospital_id, code)
);

create index if not exists imaging_exams_hospital_active_idx
  on public.imaging_exams (hospital_id, is_active, name)
  where deleted_at is null;

create or replace function private.prepare_imaging_exam_row()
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
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger imaging_exams_prepare
before insert or update on public.imaging_exams
for each row execute function private.prepare_imaging_exam_row();

create trigger imaging_exams_audit
after insert or update or delete on public.imaging_exams
for each row execute function private.write_audit_event();

alter table public.imaging_exams enable row level security;

create policy imaging_exams_select on public.imaging_exams
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and deleted_at is null
  and (select private.has_permission('imaging:read'))
);

create policy imaging_exams_insert on public.imaging_exams
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('imaging:create'))
);

create policy imaging_exams_update on public.imaging_exams
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('imaging:update'))
  and deleted_at is null
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('imaging:update'))
);

revoke all on public.imaging_exams from authenticated, anon;
grant select on public.imaging_exams to authenticated;

alter table public.orders
  add column if not exists exam_id uuid references public.imaging_exams (id),
  add column if not exists scheduled_at timestamptz,
  add column if not exists patient_prepared boolean not null default false,
  add column if not exists prepared_at timestamptz,
  add column if not exists performed_by uuid references public.profiles (user_id),
  add column if not exists performed_at timestamptz,
  add column if not exists report_finalized_at timestamptz,
  add column if not exists report_version integer not null default 0;

create table if not exists public.radiology_reports (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  order_id uuid not null references public.orders (id),
  version integer not null check (version > 0),
  findings text not null check (btrim(findings) <> ''),
  impression text,
  radiologist_id uuid references public.profiles (user_id),
  finalized_at timestamptz,
  amended_reason text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint radiology_reports_order_version_key unique (order_id, version)
);

create index if not exists radiology_reports_hospital_order_idx
  on public.radiology_reports (hospital_id, order_id, version desc);

create trigger radiology_reports_audit
after insert or update or delete on public.radiology_reports
for each row execute function private.write_audit_event();

alter table public.radiology_reports enable row level security;

create policy radiology_reports_select on public.radiology_reports
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('imaging:read'))
);

revoke all on public.radiology_reports from authenticated, anon;
grant select on public.radiology_reports to authenticated;

create table if not exists public.radiology_attachments (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  order_id uuid not null references public.orders (id),
  file_name text not null check (btrim(file_name) <> ''),
  storage_path text not null check (btrim(storage_path) <> ''),
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0),
  uploaded_by uuid references public.profiles (user_id),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1
);

create index if not exists radiology_attachments_hospital_order_idx
  on public.radiology_attachments (hospital_id, order_id, created_at desc)
  where deleted_at is null;

create trigger radiology_attachments_audit
after insert or update or delete on public.radiology_attachments
for each row execute function private.write_audit_event();

alter table public.radiology_attachments enable row level security;

create policy radiology_attachments_select on public.radiology_attachments
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and deleted_at is null
  and (select private.has_permission('imaging:read'))
);

create policy radiology_attachments_insert on public.radiology_attachments
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('imaging:update'))
);

create policy radiology_attachments_update on public.radiology_attachments
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('imaging:update'))
  and deleted_at is null
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('imaging:update'))
);

revoke all on public.radiology_attachments from authenticated, anon;
grant select on public.radiology_attachments to authenticated;
grant insert (
  hospital_id, order_id, file_name, storage_path, mime_type, size_bytes, uploaded_by
) on public.radiology_attachments to authenticated;
grant update (deleted_at) on public.radiology_attachments to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'radiology-attachments',
  'radiology-attachments',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy radiology_attachments_storage_select on storage.objects
for select to authenticated
using (
  bucket_id = 'radiology-attachments'
  and (storage.foldername(name))[1] = (select private.current_hospital_id())::text
  and (select private.has_permission('imaging:read'))
);

create policy radiology_attachments_storage_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'radiology-attachments'
  and (storage.foldername(name))[1] = (select private.current_hospital_id())::text
  and (select private.has_permission('imaging:update'))
);

create policy radiology_attachments_storage_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'radiology-attachments'
  and (storage.foldername(name))[1] = (select private.current_hospital_id())::text
  and (select private.has_permission('imaging:update'))
);

create or replace function public.list_imaging_exams(
  p_query text default null,
  p_include_inactive boolean default false
)
returns table (
  id uuid,
  code text,
  name text,
  modality text,
  body_part text,
  prep_instructions text,
  price_minor integer,
  currency text,
  is_active boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.id,
    e.code,
    e.name,
    e.modality,
    e.body_part,
    e.prep_instructions,
    e.price_minor,
    e.currency::text,
    e.is_active
  from public.imaging_exams e
  where e.hospital_id = private.current_hospital_id()
    and e.deleted_at is null
    and (select private.has_permission('imaging:read'))
    and (p_include_inactive or e.is_active)
    and (
      coalesce(btrim(p_query), '') = ''
      or e.name ilike '%' || btrim(p_query) || '%'
      or e.code ilike '%' || btrim(p_query) || '%'
      or e.modality ilike '%' || btrim(p_query) || '%'
    )
  order by e.name
  limit 500;
$$;

revoke execute on function public.list_imaging_exams(text, boolean) from public, anon;
grant execute on function public.list_imaging_exams(text, boolean) to authenticated;

create or replace function public.create_imaging_exam(
  p_code text,
  p_name text,
  p_modality text,
  p_body_part text default null,
  p_prep_instructions text default null,
  p_price_minor integer default 0
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_currency char(3);
  v_id uuid;
begin
  if v_hospital is null or not (select private.has_permission('imaging:create')) then
    raise exception 'not_authorized';
  end if;
  if coalesce(btrim(p_code), '') = '' or coalesce(btrim(p_name), '') = '' then
    raise exception 'invalid_exam';
  end if;
  if coalesce(btrim(p_modality), '') = '' then
    raise exception 'invalid_modality';
  end if;

  select h.currency into v_currency from public.hospitals h where h.id = v_hospital;

  insert into public.imaging_exams (
    hospital_id, code, name, modality, body_part, prep_instructions,
    price_minor, currency
  ) values (
    v_hospital, upper(btrim(p_code)), btrim(p_name), btrim(p_modality),
    nullif(btrim(coalesce(p_body_part, '')), ''),
    nullif(btrim(coalesce(p_prep_instructions, '')), ''),
    greatest(coalesce(p_price_minor, 0), 0), v_currency
  )
  returning id into v_id;

  return v_id;
exception
  when unique_violation then
    raise exception 'exam_code_exists';
end;
$$;

revoke execute on function public.create_imaging_exam(text, text, text, text, text, integer) from public, anon;
grant execute on function public.create_imaging_exam(text, text, text, text, text, integer) to authenticated;

create or replace function public.update_imaging_exam(
  p_exam_id uuid,
  p_name text,
  p_modality text,
  p_body_part text,
  p_prep_instructions text,
  p_price_minor integer,
  p_is_active boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
begin
  if v_hospital is null or not (select private.has_permission('imaging:update')) then
    raise exception 'not_authorized';
  end if;
  if coalesce(btrim(p_name), '') = '' or coalesce(btrim(p_modality), '') = '' then
    raise exception 'invalid_exam';
  end if;

  update public.imaging_exams
  set name = btrim(p_name),
      modality = btrim(p_modality),
      body_part = nullif(btrim(coalesce(p_body_part, '')), ''),
      prep_instructions = nullif(btrim(coalesce(p_prep_instructions, '')), ''),
      price_minor = greatest(coalesce(p_price_minor, 0), 0),
      is_active = coalesce(p_is_active, is_active)
  where id = p_exam_id
    and hospital_id = v_hospital
    and deleted_at is null;

  return found;
end;
$$;

revoke execute on function public.update_imaging_exam(uuid, text, text, text, text, integer, boolean) from public, anon;
grant execute on function public.update_imaging_exam(uuid, text, text, text, text, integer, boolean) to authenticated;

create or replace function public.create_radiology_order_catalog(
  p_patient_id uuid,
  p_provider_id uuid,
  p_priority text,
  p_clinical_note text,
  p_exam_id uuid,
  p_visit_id uuid default null,
  p_scheduled_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_currency char(3);
  v_exam public.imaging_exams%rowtype;
  v_order uuid;
begin
  if v_hospital is null or not (select private.has_permission('imaging:create')) then
    raise exception 'not_authorized';
  end if;
  if p_priority not in ('routine', 'urgent', 'stat') then
    raise exception 'invalid_priority';
  end if;
  if not exists (
    select 1 from public.patients
    where id = p_patient_id and hospital_id = v_hospital and deleted_at is null
  ) then
    raise exception 'invalid_patient';
  end if;
  if not exists (
    select 1 from public.profiles
    where user_id = p_provider_id and hospital_id = v_hospital and is_active
  ) then
    raise exception 'invalid_provider';
  end if;

  select * into v_exam
  from public.imaging_exams
  where id = p_exam_id and hospital_id = v_hospital
    and deleted_at is null and is_active;
  if not found then
    raise exception 'invalid_exam';
  end if;

  select h.currency into v_currency from public.hospitals h where h.id = v_hospital;

  insert into public.orders (
    hospital_id, patient_id, visit_id, kind, source, ordered_by, status,
    priority, clinical_note, exam_id, exam_name, modality, body_part, scheduled_at
  ) values (
    v_hospital, p_patient_id, p_visit_id, 'radiology',
    case when p_visit_id is null then 'walk_in' else 'doctor' end,
    p_provider_id, 'ordered', p_priority,
    nullif(btrim(coalesce(p_clinical_note, '')), ''),
    v_exam.id, v_exam.name, v_exam.modality, v_exam.body_part, p_scheduled_at
  )
  returning id into v_order;

  if v_exam.price_minor > 0 then
    insert into public.charges (
      hospital_id, patient_id, visit_id, source_module, source_ref,
      description, quantity, unit_price_minor, currency, status, department
    ) values (
      v_hospital, p_patient_id, p_visit_id, 'imaging',
      'img:' || v_order::text, v_exam.name, 1, v_exam.price_minor, v_currency,
      'pending', 'radiology'
    );
  end if;

  return v_order;
end;
$$;

revoke execute on function public.create_radiology_order_catalog(uuid, uuid, text, text, uuid, uuid, timestamptz) from public, anon;
grant execute on function public.create_radiology_order_catalog(uuid, uuid, text, text, uuid, uuid, timestamptz) to authenticated;

create or replace function public.start_radiology_study(
  p_order_id uuid,
  p_override_reason text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_order public.orders%rowtype;
  v_require_payment boolean;
  v_unpaid boolean;
begin
  if v_hospital is null or not (select private.has_permission('imaging:update')) then
    raise exception 'not_authorized';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id and hospital_id = v_hospital
    and kind = 'radiology' and deleted_at is null
  for update;
  if not found then
    raise exception 'invalid_order';
  end if;
  if v_order.status not in ('ordered', 'in_progress') then
    raise exception 'order_not_startable';
  end if;

  select require_payment_before_release into v_require_payment
  from public.hospital_settings where hospital_id = v_hospital;

  select exists (
    select 1
    from public.charges c
    left join public.invoice_lines il on il.id = c.invoice_line_id
    left join public.invoices i on i.id = il.invoice_id
    where c.hospital_id = v_hospital
      and c.source_ref = 'img:' || p_order_id::text
      and c.deleted_at is null
      and c.status <> 'void'
      and (i.id is null or i.status <> 'paid')
  ) into v_unpaid;

  if coalesce(v_require_payment, true) and v_unpaid then
    if coalesce(btrim(p_override_reason), '') = '' then
      raise exception 'payment_required';
    end if;
    if not (select private.has_permission('billing:release_unpaid')) then
      raise exception 'not_authorized';
    end if;
  end if;

  update public.orders
  set status = 'in_progress',
      patient_prepared = true,
      prepared_at = coalesce(prepared_at, now()),
      performed_by = coalesce(performed_by, auth.uid()),
      performed_at = coalesce(performed_at, now()),
      version = version + 1
  where id = p_order_id and hospital_id = v_hospital;

  return true;
end;
$$;

revoke execute on function public.start_radiology_study(uuid, text) from public, anon;
grant execute on function public.start_radiology_study(uuid, text) to authenticated;

create or replace function public.save_radiology_report(
  p_order_id uuid,
  p_findings text,
  p_impression text default null,
  p_finalize boolean default false,
  p_amend_reason text default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_order public.orders%rowtype;
  v_next integer;
  v_report text;
begin
  if v_hospital is null then
    raise exception 'not_authorized';
  end if;
  if p_finalize and not (select private.has_permission('imaging:print')) then
    raise exception 'not_authorized';
  end if;
  if not p_finalize and not (select private.has_permission('imaging:update')) then
    raise exception 'not_authorized';
  end if;
  if coalesce(btrim(p_findings), '') = '' then
    raise exception 'findings_required';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id and hospital_id = v_hospital
    and kind = 'radiology' and deleted_at is null
  for update;
  if not found then
    raise exception 'invalid_order';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'order_cancelled';
  end if;
  if v_order.report_finalized_at is not null and not p_finalize then
    raise exception 'report_already_finalized';
  end if;
  if v_order.report_finalized_at is not null
    and p_finalize
    and coalesce(btrim(p_amend_reason), '') = '' then
    raise exception 'amend_reason_required';
  end if;

  select coalesce(max(r.version), 0) + 1 into v_next
  from public.radiology_reports r
  where r.order_id = p_order_id and r.hospital_id = v_hospital;

  insert into public.radiology_reports (
    hospital_id, order_id, version, findings, impression,
    radiologist_id, finalized_at, amended_reason
  ) values (
    v_hospital, p_order_id, v_next, btrim(p_findings),
    nullif(btrim(coalesce(p_impression, '')), ''),
    auth.uid(),
    case when p_finalize then now() else null end,
    case when p_finalize and v_order.report_finalized_at is not null
      then btrim(p_amend_reason) else null end
  );

  v_report := btrim(p_findings);
  if coalesce(btrim(p_impression), '') <> '' then
    v_report := v_report || E'\n\nImpression: ' || btrim(p_impression);
  end if;

  update public.orders
  set report = v_report,
      reported_by = auth.uid(),
      reported_at = now(),
      report_version = v_next,
      report_finalized_at = case when p_finalize then now() else report_finalized_at end,
      status = case when p_finalize then 'completed' else status end,
      version = version + 1
  where id = p_order_id and hospital_id = v_hospital;

  return v_next;
end;
$$;

revoke execute on function public.save_radiology_report(uuid, text, text, boolean, text) from public, anon;
grant execute on function public.save_radiology_report(uuid, text, text, boolean, text) to authenticated;

drop function if exists public.list_radiology_orders(integer);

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
  exam_id uuid,
  exam_name text,
  modality text,
  body_part text,
  prep_instructions text,
  clinical_note text,
  report text,
  report_findings text,
  report_impression text,
  report_version integer,
  report_finalized_at timestamptz,
  scheduled_at timestamptz,
  patient_prepared boolean,
  performed_by uuid,
  performed_by_name text,
  performed_at timestamptz,
  attachment_count integer,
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
    o.exam_id,
    o.exam_name,
    o.modality,
    o.body_part,
    e.prep_instructions,
    o.clinical_note,
    o.report,
    latest.findings,
    latest.impression,
    o.report_version,
    o.report_finalized_at,
    o.scheduled_at,
    o.patient_prepared,
    o.performed_by,
    perf.full_name,
    o.performed_at,
    (
      select count(*)::integer from public.radiology_attachments a
      where a.order_id = o.id and a.hospital_id = o.hospital_id and a.deleted_at is null
    ),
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
  left join public.profiles perf
    on perf.user_id = o.performed_by
   and perf.hospital_id = o.hospital_id
  left join public.imaging_exams e
    on e.id = o.exam_id
   and e.hospital_id = o.hospital_id
  left join lateral (
    select r.findings, r.impression
    from public.radiology_reports r
    where r.order_id = o.id and r.hospital_id = o.hospital_id
    order by r.version desc
    limit 1
  ) latest on true
  where o.hospital_id = private.current_hospital_id()
    and o.kind = 'radiology'
    and o.deleted_at is null
    and (select private.has_permission('imaging:read'))
  order by o.created_at desc
  limit greatest(1, least(coalesce(p_limit, 200), 500));
$$;

revoke execute on function public.list_radiology_orders(integer) from public, anon;
grant execute on function public.list_radiology_orders(integer) to authenticated;

create or replace function public.delete_radiology_attachment(p_attachment_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.has_permission('imaging:update')) then
    raise exception 'not_authorized';
  end if;

  update public.radiology_attachments
  set deleted_at = now()
  where id = p_attachment_id
    and hospital_id = private.current_hospital_id()
    and deleted_at is null;

  return found;
end;
$$;

revoke execute on function public.delete_radiology_attachment(uuid) from public, anon;
grant execute on function public.delete_radiology_attachment(uuid) to authenticated;
