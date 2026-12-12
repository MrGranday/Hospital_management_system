-- Phase 2: OPD certificates and referrals
-- Stores issued clinical documents, allocates printable document numbers,
-- tracks printing, and restricts access to certificate/print permissions.

create table public.clinical_documents (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  patient_id uuid not null references public.patients (id),
  visit_id uuid references public.visits (id),
  provider_id uuid not null references public.profiles (user_id),
  document_type text not null check (
    document_type in ('medical_certificate', 'sick_leave', 'referral')
  ),
  document_number text not null,
  status text not null default 'issued' check (status in ('issued', 'cancelled')),
  issue_date date not null default current_date,
  valid_from date,
  valid_until date,
  diagnosis text,
  clinical_summary text,
  recommendations text,
  rest_days integer check (rest_days is null or rest_days between 0 and 365),
  fit_status text check (
    fit_status is null or fit_status in ('fit', 'unfit', 'fit_with_restrictions')
  ),
  referred_to text,
  referred_specialty text,
  referral_urgency text check (
    referral_urgency is null or referral_urgency in ('routine', 'urgent', 'emergency')
  ),
  notes text,
  provider_license text,
  issued_at timestamptz not null default now(),
  printed_at timestamptz,
  print_count integer not null default 0 check (print_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1,
  constraint clinical_documents_number_hospital_unique unique (hospital_id, document_number),
  constraint clinical_documents_valid_range check (
    valid_until is null or valid_from is null or valid_until >= valid_from
  ),
  constraint clinical_documents_referral_target check (
    document_type <> 'referral'
    or coalesce(btrim(referred_to), '') <> ''
    or coalesce(btrim(referred_specialty), '') <> ''
  ),
  constraint clinical_documents_content_present check (
    coalesce(btrim(diagnosis), '') <> ''
    or coalesce(btrim(clinical_summary), '') <> ''
  )
);

create index clinical_documents_hospital_patient_idx
  on public.clinical_documents (hospital_id, patient_id, issue_date desc);
create index clinical_documents_hospital_visit_idx
  on public.clinical_documents (hospital_id, visit_id, issue_date desc)
  where visit_id is not null;

create or replace function private.prepare_clinical_document_row()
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
    new.patient_id := old.patient_id;
    new.visit_id := old.visit_id;
    new.provider_id := old.provider_id;
    new.document_type := old.document_type;
    new.document_number := old.document_number;
    new.status := old.status;
    new.issue_date := old.issue_date;
    new.valid_from := old.valid_from;
    new.valid_until := old.valid_until;
    new.diagnosis := old.diagnosis;
    new.clinical_summary := old.clinical_summary;
    new.recommendations := old.recommendations;
    new.rest_days := old.rest_days;
    new.fit_status := old.fit_status;
    new.referred_to := old.referred_to;
    new.referred_specialty := old.referred_specialty;
    new.referral_urgency := old.referral_urgency;
    new.notes := old.notes;
    new.provider_license := old.provider_license;
    new.issued_at := old.issued_at;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger clinical_documents_prepare
before insert or update on public.clinical_documents
for each row execute function private.prepare_clinical_document_row();

create trigger clinical_documents_audit
after insert or update or delete on public.clinical_documents
for each row execute function private.write_audit_event();

alter table public.clinical_documents enable row level security;

create policy clinical_documents_select on public.clinical_documents
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('opd:certificate:create'))
    or (select private.has_permission('opd:certificate:print'))
  )
);

create policy clinical_documents_insert on public.clinical_documents
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('opd:certificate:create'))
);

revoke all on public.clinical_documents from authenticated, anon;
grant select on public.clinical_documents to authenticated;

create or replace function public.create_clinical_document(
  p_patient_id uuid,
  p_visit_id uuid default null,
  p_document_type text default 'medical_certificate',
  p_issue_date date default null,
  p_valid_from date default null,
  p_valid_until date default null,
  p_diagnosis text default null,
  p_clinical_summary text default null,
  p_recommendations text default null,
  p_rest_days integer default null,
  p_fit_status text default null,
  p_referred_to text default null,
  p_referred_specialty text default null,
  p_referral_urgency text default null,
  p_notes text default null,
  p_provider_license text default null
)
returns public.clinical_documents
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  document_sequence bigint;
  document_prefix text;
  created_document public.clinical_documents;
begin
  if target_hospital is null
     or not (select private.has_permission('opd:certificate:create')) then
    raise exception 'not_authorized';
  end if;

  if p_document_type not in ('medical_certificate', 'sick_leave', 'referral') then
    raise exception 'invalid_document_type';
  end if;

  if coalesce(btrim(p_diagnosis), '') = ''
     and coalesce(btrim(p_clinical_summary), '') = '' then
    raise exception 'missing_clinical_content';
  end if;

  if p_document_type = 'referral'
     and coalesce(btrim(p_referred_to), '') = ''
     and coalesce(btrim(p_referred_specialty), '') = '' then
    raise exception 'invalid_referral_target';
  end if;

  if p_valid_from is not null
     and p_valid_until is not null
     and p_valid_until < p_valid_from then
    raise exception 'invalid_date_range';
  end if;

  if not exists (
    select 1
    from public.patients p
    where p.id = p_patient_id
      and p.hospital_id = target_hospital
      and p.deleted_at is null
      and p.merged_into_id is null
  ) then
    raise exception 'invalid_patient';
  end if;

  if p_visit_id is not null and not exists (
    select 1
    from public.visits v
    where v.id = p_visit_id
      and v.hospital_id = target_hospital
      and v.patient_id = p_patient_id
      and v.deleted_at is null
  ) then
    raise exception 'invalid_visit';
  end if;

  insert into public.hospital_counters (hospital_id, name, next_value)
  values (target_hospital, 'clinical_document', 2)
  on conflict (hospital_id, name)
  do update set next_value = public.hospital_counters.next_value + 1
  returning next_value - 1 into document_sequence;

  document_prefix := case p_document_type
    when 'sick_leave' then 'SL'
    when 'referral' then 'REF'
    else 'CERT'
  end;

  insert into public.clinical_documents (
    hospital_id,
    patient_id,
    visit_id,
    provider_id,
    document_type,
    document_number,
    status,
    issue_date,
    valid_from,
    valid_until,
    diagnosis,
    clinical_summary,
    recommendations,
    rest_days,
    fit_status,
    referred_to,
    referred_specialty,
    referral_urgency,
    notes,
    provider_license,
    issued_at,
    created_by,
    updated_by
  )
  values (
    target_hospital,
    p_patient_id,
    p_visit_id,
    auth.uid(),
    p_document_type,
    document_prefix || '-' || lpad(document_sequence::text, 6, '0'),
    'issued',
    coalesce(p_issue_date, current_date),
    p_valid_from,
    p_valid_until,
    nullif(btrim(p_diagnosis), ''),
    nullif(btrim(p_clinical_summary), ''),
    nullif(btrim(p_recommendations), ''),
    p_rest_days,
    nullif(btrim(p_fit_status), ''),
    case
      when p_document_type = 'referral' then nullif(btrim(p_referred_to), '')
      else null
    end,
    case
      when p_document_type = 'referral' then nullif(btrim(p_referred_specialty), '')
      else null
    end,
    case
      when p_document_type = 'referral'
        then coalesce(nullif(btrim(p_referral_urgency), ''), 'routine')
      else null
    end,
    nullif(btrim(p_notes), ''),
    nullif(btrim(p_provider_license), ''),
    now(),
    auth.uid(),
    auth.uid()
  )
  returning * into created_document;

  return created_document;
end;
$$;

revoke execute on function public.create_clinical_document(
  uuid, uuid, text, date, date, date, text, text, text, integer, text, text, text, text, text, text
) from public, anon;
grant execute on function public.create_clinical_document(
  uuid, uuid, text, date, date, date, text, text, text, integer, text, text, text, text, text, text
) to authenticated;

create or replace function public.list_clinical_documents(
  p_patient_id uuid,
  p_visit_id uuid default null,
  p_limit integer default 50
)
returns table (
  id uuid,
  patient_id uuid,
  visit_id uuid,
  provider_id uuid,
  provider_name text,
  document_type text,
  document_number text,
  status text,
  issue_date date,
  valid_from date,
  valid_until date,
  diagnosis text,
  clinical_summary text,
  recommendations text,
  rest_days integer,
  fit_status text,
  referred_to text,
  referred_specialty text,
  referral_urgency text,
  notes text,
  provider_license text,
  issued_at timestamptz,
  printed_at timestamptz,
  print_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    d.id,
    d.patient_id,
    d.visit_id,
    d.provider_id,
    pr.full_name as provider_name,
    d.document_type,
    d.document_number,
    d.status,
    d.issue_date,
    d.valid_from,
    d.valid_until,
    d.diagnosis,
    d.clinical_summary,
    d.recommendations,
    d.rest_days,
    d.fit_status,
    d.referred_to,
    d.referred_specialty,
    d.referral_urgency,
    d.notes,
    d.provider_license,
    d.issued_at,
    d.printed_at,
    d.print_count
  from public.clinical_documents d
  join public.profiles pr on pr.user_id = d.provider_id
  where d.hospital_id = private.current_hospital_id()
    and (
      (select private.has_permission('opd:certificate:create'))
      or (select private.has_permission('opd:certificate:print'))
    )
    and d.patient_id = p_patient_id
    and (p_visit_id is null or d.visit_id = p_visit_id)
  order by d.issue_date desc, d.issued_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

revoke execute on function public.list_clinical_documents(uuid, uuid, integer)
  from public, anon;
grant execute on function public.list_clinical_documents(uuid, uuid, integer)
  to authenticated;

create or replace function public.mark_clinical_document_printed(p_document_id uuid)
returns public.clinical_documents
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  printed_document public.clinical_documents;
begin
  if target_hospital is null
     or not (select private.has_permission('opd:certificate:print')) then
    raise exception 'not_authorized';
  end if;

  update public.clinical_documents
  set printed_at = now(),
      print_count = print_count + 1
  where id = p_document_id
    and hospital_id = target_hospital
    and status = 'issued'
  returning * into printed_document;

  if printed_document.id is null then
    raise exception 'invalid_document';
  end if;

  return printed_document;
end;
$$;

revoke execute on function public.mark_clinical_document_printed(uuid)
  from public, anon;
grant execute on function public.mark_clinical_document_printed(uuid)
  to authenticated;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (values
  ('doctor', 'opd:certificate:create'),
  ('doctor', 'opd:certificate:print')
) as grants(role_key, permission_key)
join public.roles r on r.key = grants.role_key
join public.permissions p on p.key = grants.permission_key
on conflict do nothing;
