create table public.lab_tests (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  code text not null check (btrim(code) <> ''),
  name text not null check (btrim(name) <> ''),
  category text not null default 'other' check (category in ('hematology', 'chemistry', 'microbiology', 'serology', 'urinalysis', 'pathology', 'other')),
  sample_type text not null default 'blood' check (btrim(sample_type) <> ''),
  unit text,
  price_minor integer not null default 0 check (price_minor >= 0),
  currency char(3) not null,
  reference_low numeric,
  reference_high numeric,
  reference_text text,
  critical_low numeric,
  critical_high numeric,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1
);

create unique index lab_tests_hospital_code_key
  on public.lab_tests (hospital_id, lower(code))
  where deleted_at is null;
create index lab_tests_hospital_name_idx
  on public.lab_tests (hospital_id, lower(name))
  where deleted_at is null and is_active;

create or replace function private.prepare_lab_test_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.updated_by := coalesce(auth.uid(), new.updated_by);
    new.currency := coalesce(
      nullif(new.currency, ''),
      (select h.currency from public.hospitals h where h.id = new.hospital_id)
    );
  else
    new.hospital_id := old.hospital_id;
    new.code := old.code;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger lab_tests_prepare
before insert or update on public.lab_tests
for each row execute function private.prepare_lab_test_row();

create trigger lab_tests_audit
after insert or update or delete on public.lab_tests
for each row execute function private.write_audit_event();

alter table public.lab_tests enable row level security;

create policy lab_tests_select on public.lab_tests
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:read'))
);

create policy lab_tests_insert on public.lab_tests
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:create'))
);

create policy lab_tests_update on public.lab_tests
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:create'))
  and deleted_at is null
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:create'))
);

revoke all on public.lab_tests from authenticated, anon;
grant select on public.lab_tests to authenticated;

create table public.lab_test_panels (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  code text not null check (btrim(code) <> ''),
  name text not null check (btrim(name) <> ''),
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1
);

create unique index lab_test_panels_hospital_code_key
  on public.lab_test_panels (hospital_id, lower(code))
  where deleted_at is null;

create table public.lab_test_panel_items (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  panel_id uuid not null references public.lab_test_panels (id),
  lab_test_id uuid not null references public.lab_tests (id),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index lab_test_panel_items_key
  on public.lab_test_panel_items (panel_id, lab_test_id);
create index lab_test_panel_items_hospital_idx
  on public.lab_test_panel_items (hospital_id, panel_id, sort_order);

create or replace function private.prepare_lab_panel_row()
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
    new.code := old.code;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger lab_test_panels_prepare
before insert or update on public.lab_test_panels
for each row execute function private.prepare_lab_panel_row();

create trigger lab_test_panels_audit
after insert or update or delete on public.lab_test_panels
for each row execute function private.write_audit_event();

create trigger lab_test_panel_items_audit
after insert or update or delete on public.lab_test_panel_items
for each row execute function private.write_audit_event();

alter table public.lab_test_panels enable row level security;
alter table public.lab_test_panel_items enable row level security;

create policy lab_test_panels_select on public.lab_test_panels
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:read'))
);
create policy lab_test_panels_insert on public.lab_test_panels
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:create'))
);
create policy lab_test_panels_update on public.lab_test_panels
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:create'))
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:create'))
);

create policy lab_test_panel_items_select on public.lab_test_panel_items
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:read'))
);
create policy lab_test_panel_items_insert on public.lab_test_panel_items
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:create'))
);
create policy lab_test_panel_items_delete on public.lab_test_panel_items
for delete to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:create'))
);

revoke all on public.lab_test_panels from authenticated, anon;
revoke all on public.lab_test_panel_items from authenticated, anon;
grant select on public.lab_test_panels to authenticated;
grant select on public.lab_test_panel_items to authenticated;

create table public.specimens (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  lab_order_id uuid not null references public.lab_orders (id),
  specimen_no text not null check (btrim(specimen_no) <> ''),
  sample_type text not null default 'blood' check (btrim(sample_type) <> ''),
  status text not null default 'collected' check (status in ('pending', 'collected', 'received', 'accepted', 'rejected')),
  collected_by uuid references auth.users (id),
  collected_at timestamptz,
  received_by uuid references auth.users (id),
  received_at timestamptz,
  rejected_by uuid references auth.users (id),
  rejected_at timestamptz,
  rejection_reason text,
  recollection_requested boolean not null default false,
  notes text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1
);

create unique index specimens_hospital_no_key
  on public.specimens (hospital_id, specimen_no)
  where deleted_at is null;
create index specimens_hospital_order_idx
  on public.specimens (hospital_id, lab_order_id, created_at desc)
  where deleted_at is null;

create or replace function private.prepare_specimen_row()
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
    new.lab_order_id := old.lab_order_id;
    new.specimen_no := old.specimen_no;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger specimens_prepare
before insert or update on public.specimens
for each row execute function private.prepare_specimen_row();

create trigger specimens_audit
after insert or update or delete on public.specimens
for each row execute function private.write_audit_event();

alter table public.specimens enable row level security;

create policy specimens_select on public.specimens
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:read'))
  and deleted_at is null
);
create policy specimens_insert on public.specimens
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:update'))
);
create policy specimens_update on public.specimens
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:update'))
  and deleted_at is null
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('lab:update'))
  and deleted_at is null
);

revoke all on public.specimens from authenticated, anon;
grant select on public.specimens to authenticated;

alter table public.lab_order_items
  add column if not exists lab_test_id uuid references public.lab_tests (id),
  add column if not exists flag text check (flag in ('normal', 'high', 'low', 'critical', 'abnormal', 'unknown')),
  add column if not exists flag_override_reason text,
  add column if not exists sample_type text,
  add column if not exists acknowledged_by uuid references auth.users (id),
  add column if not exists acknowledged_at timestamptz;

alter table public.hospital_settings
  add column if not exists require_lab_second_verifier boolean not null default false;

create or replace function public.list_lab_tests(
  p_query text default null,
  p_include_inactive boolean default false
)
returns table (
  id uuid,
  code text,
  name text,
  category text,
  sample_type text,
  unit text,
  price_minor integer,
  currency char(3),
  reference_low numeric,
  reference_high numeric,
  reference_text text,
  critical_low numeric,
  critical_high numeric,
  is_active boolean
)
language sql
security definer
set search_path = public, pg_temp
as $$
  select
    t.id, t.code, t.name, t.category, t.sample_type, t.unit,
    t.price_minor, t.currency, t.reference_low, t.reference_high,
    t.reference_text, t.critical_low, t.critical_high, t.is_active
  from public.lab_tests t
  where t.hospital_id = private.current_hospital_id()
    and t.deleted_at is null
    and (p_include_inactive or t.is_active)
    and (select private.has_permission('lab:read'))
    and (
      p_query is null
      or btrim(p_query) = ''
      or t.name ilike '%' || btrim(p_query) || '%'
      or t.code ilike '%' || btrim(p_query) || '%'
    )
  order by t.category, t.name
  limit 500;
$$;

revoke execute on function public.list_lab_tests(text, boolean) from public, anon;
grant execute on function public.list_lab_tests(text, boolean) to authenticated;

create or replace function public.create_lab_test(
  p_code text,
  p_name text,
  p_category text,
  p_sample_type text,
  p_unit text default null,
  p_price_minor integer default 0,
  p_reference_low numeric default null,
  p_reference_high numeric default null,
  p_reference_text text default null,
  p_critical_low numeric default null,
  p_critical_high numeric default null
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
  if v_hospital is null or not (select private.has_permission('lab:create')) then
    raise exception 'not_authorized';
  end if;
  if btrim(coalesce(p_code, '')) = '' or btrim(coalesce(p_name, '')) = '' then
    raise exception 'test_code_and_name_required';
  end if;
  if coalesce(p_price_minor, 0) < 0 then
    raise exception 'invalid_price';
  end if;
  if p_reference_low is not null and p_reference_high is not null and p_reference_low > p_reference_high then
    raise exception 'invalid_reference_range';
  end if;

  insert into public.lab_tests (
    hospital_id, code, name, category, sample_type, unit, price_minor,
    currency, reference_low, reference_high, reference_text,
    critical_low, critical_high
  ) values (
    v_hospital, btrim(p_code), btrim(p_name),
    coalesce(p_category, 'other'), coalesce(nullif(btrim(p_sample_type), ''), 'blood'),
    nullif(btrim(coalesce(p_unit, '')), ''), coalesce(p_price_minor, 0),
    (select h.currency from public.hospitals h where h.id = v_hospital),
    p_reference_low, p_reference_high, nullif(btrim(coalesce(p_reference_text, '')), ''),
    p_critical_low, p_critical_high
  )
  returning id into v_id;

  return v_id;
exception
  when unique_violation then
    raise exception 'test_code_exists';
end;
$$;

revoke execute on function public.create_lab_test(text, text, text, text, text, integer, numeric, numeric, text, numeric, numeric) from public, anon;
grant execute on function public.create_lab_test(text, text, text, text, text, integer, numeric, numeric, text, numeric, numeric) to authenticated;

create or replace function public.update_lab_test(
  p_id uuid,
  p_name text,
  p_category text,
  p_sample_type text,
  p_unit text default null,
  p_price_minor integer default 0,
  p_reference_low numeric default null,
  p_reference_high numeric default null,
  p_reference_text text default null,
  p_critical_low numeric default null,
  p_critical_high numeric default null,
  p_is_active boolean default true
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
begin
  if v_hospital is null or not (select private.has_permission('lab:create')) then
    raise exception 'not_authorized';
  end if;

  update public.lab_tests
  set name = btrim(p_name),
      category = coalesce(p_category, category),
      sample_type = coalesce(nullif(btrim(p_sample_type), ''), sample_type),
      unit = nullif(btrim(coalesce(p_unit, '')), ''),
      price_minor = coalesce(p_price_minor, 0),
      reference_low = p_reference_low,
      reference_high = p_reference_high,
      reference_text = nullif(btrim(coalesce(p_reference_text, '')), ''),
      critical_low = p_critical_low,
      critical_high = p_critical_high,
      is_active = coalesce(p_is_active, true)
  where id = p_id
    and hospital_id = v_hospital
    and deleted_at is null;

  return found;
end;
$$;

revoke execute on function public.update_lab_test(uuid, text, text, text, text, integer, numeric, numeric, text, numeric, numeric, boolean) from public, anon;
grant execute on function public.update_lab_test(uuid, text, text, text, text, integer, numeric, numeric, text, numeric, numeric, boolean) to authenticated;

create or replace function public.create_lab_panel(
  p_code text,
  p_name text,
  p_test_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_panel uuid;
  v_test uuid;
begin
  if v_hospital is null or not (select private.has_permission('lab:create')) then
    raise exception 'not_authorized';
  end if;
  if btrim(coalesce(p_code, '')) = '' or btrim(coalesce(p_name, '')) = '' then
    raise exception 'panel_code_and_name_required';
  end if;
  if p_test_ids is null or array_length(p_test_ids, 1) = 0 then
    raise exception 'panel_requires_tests';
  end if;

  insert into public.lab_test_panels (hospital_id, code, name)
  values (v_hospital, btrim(p_code), btrim(p_name))
  returning id into v_panel;

  foreach v_test in array p_test_ids loop
    if not exists (
      select 1 from public.lab_tests t
      where t.id = v_test and t.hospital_id = v_hospital and t.deleted_at is null
    ) then
      raise exception 'invalid_test';
    end if;
    insert into public.lab_test_panel_items (hospital_id, panel_id, lab_test_id)
    values (v_hospital, v_panel, v_test)
    on conflict do nothing;
  end loop;

  return v_panel;
end;
$$;

revoke execute on function public.create_lab_panel(text, text, uuid[]) from public, anon;
grant execute on function public.create_lab_panel(text, text, uuid[]) to authenticated;

create or replace function public.create_lab_order_catalog(
  p_patient_id uuid,
  p_provider_id uuid,
  p_priority text,
  p_notes text,
  p_test_ids uuid[],
  p_visit_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_next bigint;
  v_order uuid;
  v_order_no text;
  v_currency char(3);
  v_test record;
  v_item uuid;
  v_created integer := 0;
begin
  if v_hospital is null or not (select private.has_permission('lab:create')) then
    raise exception 'not_authorized';
  end if;
  if p_priority not in ('routine', 'urgent', 'stat') then
    raise exception 'invalid_priority';
  end if;
  if p_test_ids is null or array_length(p_test_ids, 1) = 0 then
    raise exception 'select_at_least_one_test';
  end if;
  if array_length(p_test_ids, 1) <> (select count(distinct x) from unnest(p_test_ids) as x) then
    raise exception 'duplicate_tests_not_allowed';
  end if;
  if not exists (
    select 1 from public.patients
    where id = p_patient_id and hospital_id = v_hospital and deleted_at is null
  ) then
    raise exception 'invalid_patient';
  end if;
  if not exists (
    select 1 from public.profiles p
    join public.user_roles ur on ur.user_id = p.user_id
    join public.roles r on r.id = ur.role_id
    where p.user_id = p_provider_id and p.hospital_id = v_hospital
      and p.is_active and r.key in ('doctor', 'nurse')
  ) then
    raise exception 'invalid_provider';
  end if;

  select h.currency into v_currency from public.hospitals h where h.id = v_hospital;
  select count(*) into v_created
  from public.lab_tests t
  where t.id = any(p_test_ids) and t.hospital_id = v_hospital
    and t.deleted_at is null and t.is_active;
  if v_created <> array_length(p_test_ids, 1) then
    raise exception 'invalid_test';
  end if;

  insert into public.hospital_counters (hospital_id, name, next_value)
  values (v_hospital, 'lab_order', 2)
  on conflict (hospital_id, name)
  do update set next_value = public.hospital_counters.next_value + 1
  returning next_value - 1 into v_next;

  v_order_no := 'LAB-' || left(v_hospital::text, 8) || '-' || lpad(v_next::text, 6, '0');

  insert into public.lab_orders (
    hospital_id, patient_id, visit_id, provider_id, order_no, status, priority, notes
  ) values (
    v_hospital, p_patient_id, p_visit_id, p_provider_id, v_order_no, 'ordered', p_priority,
    nullif(btrim(coalesce(p_notes, '')), '')
  )
  returning id into v_order;

  for v_test in
    select t.* from public.lab_tests t
    where t.id = any(p_test_ids) and t.hospital_id = v_hospital
      and t.deleted_at is null and t.is_active
    order by t.name
  loop
    insert into public.lab_order_items (
      hospital_id, lab_order_id, test_name, test_code, status,
      reference_range, result_unit, sample_type, lab_test_id
    ) values (
      v_hospital, v_order, v_test.name, v_test.code, 'pending',
      coalesce(v_test.reference_text,
        case when v_test.reference_low is not null and v_test.reference_high is not null
          then v_test.reference_low::text || '-' || v_test.reference_high::text ||
            coalesce(' ' || v_test.unit, '')
          else null end),
      v_test.unit, v_test.sample_type, v_test.id
    )
    returning id into v_item;

    if v_test.price_minor > 0 then
      insert into public.charges (
        hospital_id, patient_id, visit_id, source_module, source_ref,
        description, quantity, unit_price_minor, currency, status, department
      ) values (
        v_hospital, p_patient_id, p_visit_id, 'lab',
        'lab:' || v_order::text || ':' || v_item::text,
        v_test.name, 1, v_test.price_minor, v_currency, 'pending', 'lab'
      );
    end if;
  end loop;

  return v_order;
end;
$$;

revoke execute on function public.create_lab_order_catalog(uuid, uuid, text, text, uuid[], uuid) from public, anon;
grant execute on function public.create_lab_order_catalog(uuid, uuid, text, text, uuid[], uuid) to authenticated;

create or replace function public.create_lab_order(
  p_patient_id uuid,
  p_provider_id uuid,
  p_priority text,
  p_notes text default null,
  p_tests text[] default '{}',
  p_visit_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_next bigint;
  v_order uuid;
  v_order_no text;
  v_currency char(3);
  v_name text;
  v_test record;
  v_item uuid;
begin
  if v_hospital is null or not (select private.has_permission('lab:create')) then
    raise exception 'not_authorized';
  end if;
  if p_priority not in ('routine', 'urgent', 'stat') then
    raise exception 'invalid_priority';
  end if;
  if p_tests is null or array_length(p_tests, 1) = 0 then
    raise exception 'select_at_least_one_test';
  end if;
  if not exists (
    select 1 from public.patients
    where id = p_patient_id and hospital_id = v_hospital and deleted_at is null
  ) then
    raise exception 'invalid_patient';
  end if;
  if not exists (
    select 1 from public.profiles p
    join public.user_roles ur on ur.user_id = p.user_id
    join public.roles r on r.id = ur.role_id
    where p.user_id = p_provider_id and p.hospital_id = v_hospital
      and p.is_active and r.key in ('doctor', 'nurse')
  ) then
    raise exception 'invalid_provider';
  end if;

  select h.currency into v_currency from public.hospitals h where h.id = v_hospital;

  insert into public.hospital_counters (hospital_id, name, next_value)
  values (v_hospital, 'lab_order', 2)
  on conflict (hospital_id, name)
  do update set next_value = public.hospital_counters.next_value + 1
  returning next_value - 1 into v_next;

  v_order_no := 'LAB-' || left(v_hospital::text, 8) || '-' || lpad(v_next::text, 6, '0');

  insert into public.lab_orders (
    hospital_id, patient_id, visit_id, provider_id, order_no, status, priority, notes
  ) values (
    v_hospital, p_patient_id, p_visit_id, p_provider_id, v_order_no, 'ordered', p_priority,
    nullif(btrim(coalesce(p_notes, '')), '')
  )
  returning id into v_order;

  foreach v_name in array p_tests loop
    v_name := btrim(v_name);
    if v_name = '' then
      continue;
    end if;

    v_test := null;
    select t.* into v_test
    from public.lab_tests t
    where t.hospital_id = v_hospital
      and t.deleted_at is null
      and t.is_active
      and lower(t.name) = lower(v_name)
    limit 1;

    insert into public.lab_order_items (
      hospital_id, lab_order_id, test_name, test_code, status,
      reference_range, result_unit, sample_type, lab_test_id
    ) values (
      v_hospital, v_order, coalesce(v_test.name, v_name), v_test.code, 'pending',
      coalesce(v_test.reference_text,
        case when v_test.reference_low is not null and v_test.reference_high is not null
          then v_test.reference_low::text || '-' || v_test.reference_high::text ||
            coalesce(' ' || v_test.unit, '')
          else null end),
      v_test.unit, v_test.sample_type, v_test.id
    )
    returning id into v_item;

    if coalesce(v_test.price_minor, 0) > 0 then
      insert into public.charges (
        hospital_id, patient_id, visit_id, source_module, source_ref,
        description, quantity, unit_price_minor, currency, status, department
      ) values (
        v_hospital, p_patient_id, p_visit_id, 'lab',
        'lab:' || v_order::text || ':' || v_item::text,
        coalesce(v_test.name, v_name), 1, v_test.price_minor, v_currency, 'pending', 'lab'
      );
    end if;
  end loop;

  return v_order;
end;
$$;

revoke execute on function public.create_lab_order(uuid, uuid, text, text, text[], uuid) from public, anon;
grant execute on function public.create_lab_order(uuid, uuid, text, text, text[], uuid) to authenticated;

create or replace function public.collect_lab_specimen(
  p_order_id uuid,
  p_sample_type text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_specimen uuid;
  v_no text;
  v_type text;
  v_order public.lab_orders%rowtype;
begin
  if v_hospital is null or not (select private.has_permission('lab:update')) then
    raise exception 'not_authorized';
  end if;

  select * into v_order
  from public.lab_orders
  where id = p_order_id and hospital_id = v_hospital and deleted_at is null;
  if not found then
    raise exception 'invalid_order';
  end if;
  if v_order.status not in ('ordered', 'sample_collected') then
    raise exception 'order_not_collectable';
  end if;

  select coalesce(nullif(btrim(coalesce(p_sample_type, '')), ''), i.sample_type, 'blood')
  into v_type
  from public.lab_order_items i
  where i.lab_order_id = p_order_id and i.hospital_id = v_hospital
  order by i.created_at
  limit 1;

  v_no := 'SPC-' || to_char(now(), 'YYYYMMDD') || '-' ||
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  insert into public.specimens (
    hospital_id, lab_order_id, specimen_no, sample_type, status, collected_by, collected_at
  ) values (
    v_hospital, p_order_id, v_no, coalesce(v_type, 'blood'), 'collected', auth.uid(), now()
  )
  returning id into v_specimen;

  update public.lab_orders
  set status = 'sample_collected',
      collected_at = coalesce(collected_at, now())
  where id = p_order_id and hospital_id = v_hospital;

  update public.lab_order_items
  set status = 'collected'
  where lab_order_id = p_order_id and hospital_id = v_hospital
    and status = 'pending' and coalesce(verified, false) = false;

  return v_specimen;
end;
$$;

revoke execute on function public.collect_lab_specimen(uuid, text) from public, anon;
grant execute on function public.collect_lab_specimen(uuid, text) to authenticated;

create or replace function public.receive_lab_specimen(p_specimen_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
begin
  if v_hospital is null or not (select private.has_permission('lab:update')) then
    raise exception 'not_authorized';
  end if;

  update public.specimens
  set status = 'received',
      received_by = auth.uid(),
      received_at = now()
  where id = p_specimen_id and hospital_id = v_hospital
    and deleted_at is null and status = 'collected';

  return found;
end;
$$;

revoke execute on function public.receive_lab_specimen(uuid) from public, anon;
grant execute on function public.receive_lab_specimen(uuid) to authenticated;

create or replace function public.reject_lab_specimen(
  p_specimen_id uuid,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_order uuid;
begin
  if v_hospital is null or not (select private.has_permission('lab:update')) then
    raise exception 'not_authorized';
  end if;
  if btrim(coalesce(p_reason, '')) = '' then
    raise exception 'rejection_reason_required';
  end if;

  update public.specimens
  set status = 'rejected',
      rejected_by = auth.uid(),
      rejected_at = now(),
      rejection_reason = btrim(p_reason),
      recollection_requested = true
  where id = p_specimen_id and hospital_id = v_hospital
    and deleted_at is null and status in ('collected', 'received')
  returning lab_order_id into v_order;

  if v_order is null then
    return false;
  end if;

  update public.lab_orders
  set status = 'ordered', collected_at = null
  where id = v_order and hospital_id = v_hospital;

  update public.lab_order_items
  set status = 'pending'
  where lab_order_id = v_order and hospital_id = v_hospital
    and coalesce(verified, false) = false;

  return true;
end;
$$;

revoke execute on function public.reject_lab_specimen(uuid, text) from public, anon;
grant execute on function public.reject_lab_specimen(uuid, text) to authenticated;

create or replace function public.save_lab_result_by_test(
  p_item_id uuid,
  p_value text,
  p_flag_override text default null,
  p_override_reason text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_item public.lab_order_items%rowtype;
  v_test public.lab_tests%rowtype;
  v_numeric numeric;
  v_flag text := 'normal';
  v_range text;
  v_status text := 'final';
begin
  if v_hospital is null or not (select private.has_permission('lab:create')) then
    raise exception 'not_authorized';
  end if;
  if btrim(coalesce(p_value, '')) = '' then
    raise exception 'result_value_required';
  end if;

  select * into v_item
  from public.lab_order_items
  where id = p_item_id and hospital_id = v_hospital and deleted_at is null;
  if not found then
    raise exception 'invalid_lab_item';
  end if;

  if v_item.lab_test_id is not null then
    select * into v_test from public.lab_tests
    where id = v_item.lab_test_id and hospital_id = v_hospital and deleted_at is null;
  end if;

  if p_flag_override is not null then
    if p_flag_override not in ('normal', 'high', 'low', 'critical', 'abnormal', 'unknown') then
      raise exception 'invalid_flag';
    end if;
    if btrim(coalesce(p_override_reason, '')) = '' then
      raise exception 'flag_override_reason_required';
    end if;
    v_flag := p_flag_override;
  else
    begin
      v_numeric := btrim(p_value)::numeric;
    exception
      when others then
        v_numeric := null;
    end;

    if v_numeric is not null and v_test.id is not null then
      if v_test.critical_low is not null and v_numeric < v_test.critical_low then
        v_flag := 'critical';
      elsif v_test.critical_high is not null and v_numeric > v_test.critical_high then
        v_flag := 'critical';
      elsif v_test.reference_low is not null and v_numeric < v_test.reference_low then
        v_flag := 'low';
      elsif v_test.reference_high is not null and v_numeric > v_test.reference_high then
        v_flag := 'high';
      else
        v_flag := 'normal';
      end if;
    end if;
  end if;

  v_range := coalesce(
    v_test.reference_text,
    case when v_test.reference_low is not null and v_test.reference_high is not null
      then v_test.reference_low::text || '-' || v_test.reference_high::text ||
        coalesce(' ' || v_test.unit, '')
      else v_item.reference_range end
  );

  if exists (
    select 1 from public.lab_results r
    where r.lab_order_item_id = p_item_id and r.hospital_id = v_hospital
      and r.deleted_at is null
  ) then
    v_status := 'corrected';
  end if;

  insert into public.lab_results (
    hospital_id, lab_order_item_id, result_value, result_unit, reference_range,
    is_abnormal, status, entered_by
  ) values (
    v_hospital, p_item_id, btrim(p_value),
    coalesce(v_test.unit, v_item.result_unit), v_range,
    v_flag <> 'normal', v_status, auth.uid()
  );

  update public.lab_order_items
  set flag = v_flag,
      flag_override_reason = case when p_flag_override is not null
        then btrim(coalesce(p_override_reason, '')) else null end
  where id = p_item_id and hospital_id = v_hospital;

  return v_flag;
end;
$$;

revoke execute on function public.save_lab_result_by_test(uuid, text, text, text) from public, anon;
grant execute on function public.save_lab_result_by_test(uuid, text, text, text) to authenticated;

create or replace function public.verify_lab_order_with_policy(p_order_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_second boolean := false;
  v_count integer := 0;
  v_item record;
begin
  if v_hospital is null or not (select private.has_permission('lab:verify')) then
    raise exception 'not_authorized';
  end if;

  if not exists (
    select 1 from public.lab_orders
    where id = p_order_id and hospital_id = v_hospital and deleted_at is null
  ) then
    raise exception 'invalid_order';
  end if;

  select coalesce((
    select hs.require_lab_second_verifier
    from public.hospital_settings hs
    where hs.hospital_id = v_hospital
  ), false) into v_second;

  for v_item in
    select i.id, i.entered_by
    from public.lab_order_items i
    where i.lab_order_id = p_order_id and i.hospital_id = v_hospital
      and i.deleted_at is null and i.status <> 'cancelled'
      and i.result_value is not null and coalesce(i.verified, false) = false
  loop
    if v_second and v_item.entered_by is not null and v_item.entered_by = auth.uid() then
      raise exception 'second_verifier_required';
    end if;

    update public.lab_order_items
    set verified = true,
        verified_by = auth.uid(),
        verified_at = now(),
        status = 'completed'
    where id = v_item.id and hospital_id = v_hospital;
    v_count := v_count + 1;
  end loop;

  if v_count > 0 then
    update public.lab_orders
    set status = 'completed',
        completed_at = coalesce(completed_at, now())
    where id = p_order_id and hospital_id = v_hospital;
  end if;

  return v_count;
end;
$$;

revoke execute on function public.verify_lab_order_with_policy(uuid) from public, anon;
grant execute on function public.verify_lab_order_with_policy(uuid) to authenticated;

create or replace function public.list_lab_results_inbox(p_limit integer default 100)
returns table (
  item_id uuid,
  lab_order_id uuid,
  order_no text,
  patient_id uuid,
  patient_name text,
  patient_mrn text,
  test_name text,
  result_value text,
  result_unit text,
  reference_range text,
  flag text,
  verified_at timestamptz,
  priority text
)
language sql
security definer
set search_path = public, pg_temp
as $$
  select
    i.id, o.id, o.order_no, o.patient_id, p.full_name, p.mrn,
    i.test_name, i.result_value, i.result_unit, i.reference_range,
    i.flag, i.verified_at, o.priority
  from public.lab_order_items i
  join public.lab_orders o on o.id = i.lab_order_id and o.hospital_id = i.hospital_id
  join public.patients p on p.id = o.patient_id and p.hospital_id = o.hospital_id
  where i.hospital_id = private.current_hospital_id()
    and (select private.has_permission('lab:read'))
    and i.deleted_at is null
    and o.deleted_at is null
    and coalesce(i.verified, false) = true
    and i.acknowledged_at is null
  order by
    case i.flag when 'critical' then 0 when 'high' then 1 when 'low' then 2 else 3 end,
    i.verified_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 500));
$$;

revoke execute on function public.list_lab_results_inbox(integer) from public, anon;
grant execute on function public.list_lab_results_inbox(integer) to authenticated;

create or replace function public.acknowledge_lab_item(p_item_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
begin
  if v_hospital is null or not (select private.has_permission('lab:read')) then
    raise exception 'not_authorized';
  end if;

  update public.lab_order_items
  set acknowledged_by = auth.uid(),
      acknowledged_at = now()
  where id = p_item_id and hospital_id = v_hospital
    and deleted_at is null and coalesce(verified, false) = true
    and acknowledged_at is null;

  return found;
end;
$$;

revoke execute on function public.acknowledge_lab_item(uuid) from public, anon;
grant execute on function public.acknowledge_lab_item(uuid) to authenticated;
