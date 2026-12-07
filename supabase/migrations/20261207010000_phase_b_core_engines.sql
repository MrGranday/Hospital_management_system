-- Phase B: core service catalog, billing kernel, walk-in customers,
-- encounter lifecycle, order status history and cashier desk.
-- Additive migration only. Every new table has RLS, indexes and audit.

-- ---------------------------------------------------------------------------
-- Hospital settings used by billing and release rules
-- ---------------------------------------------------------------------------

alter table public.hospital_settings
  add column if not exists require_payment_before_release boolean not null default true,
  add column if not exists max_cashier_discount_percent integer
    check (max_cashier_discount_percent is null or (max_cashier_discount_percent >= 0 and max_cashier_discount_percent <= 100));

-- ---------------------------------------------------------------------------
-- Service catalog
-- ---------------------------------------------------------------------------

alter table public.services
  add column if not exists category text not null default 'other'
    check (category in ('consultation', 'lab', 'imaging', 'procedure', 'bed', 'medicine', 'other')),
  add column if not exists is_taxable boolean not null default false;

create table if not exists public.service_price_history (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  service_id uuid not null references public.services (id),
  old_price_minor integer not null check (old_price_minor >= 0),
  new_price_minor integer not null check (new_price_minor >= 0),
  currency char(3) not null,
  reason text,
  changed_by uuid references auth.users (id),
  changed_at timestamptz not null default now()
);

create index if not exists service_price_history_hospital_service_idx
  on public.service_price_history (hospital_id, service_id, changed_at desc);

alter table public.service_price_history enable row level security;

drop policy if exists service_price_history_select on public.service_price_history;
create policy service_price_history_select on public.service_price_history
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('billing:read'))
);

create trigger service_price_history_audit
after insert on public.service_price_history
for each row execute function private.write_audit_event();

revoke all on public.service_price_history from authenticated, anon;
grant select on public.service_price_history to authenticated;

create or replace function private.prepare_service_row()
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

create or replace function private.record_service_price_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.unit_price_minor is distinct from old.unit_price_minor then
    insert into public.service_price_history (
      hospital_id, service_id, old_price_minor, new_price_minor, currency, changed_by
    ) values (
      old.hospital_id, old.id, old.unit_price_minor, new.unit_price_minor,
      new.currency, coalesce(auth.uid(), new.updated_by)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists services_price_history on public.services;
create trigger services_price_history
after update of unit_price_minor on public.services
for each row execute function private.record_service_price_change();

create or replace function public.list_services(
  p_query text default null,
  p_include_inactive boolean default false
)
returns table (
  id uuid,
  code text,
  name text,
  description text,
  unit_price_minor integer,
  currency text,
  is_active boolean,
  department text,
  category text,
  is_taxable boolean,
  version integer,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id, s.code, s.name, s.description, s.unit_price_minor, s.currency::text,
    s.is_active, s.department, s.category, s.is_taxable, s.version, s.updated_at
  from public.services s
  where s.hospital_id = (select private.current_hospital_id())
    and (select private.has_permission('billing:read'))
    and s.deleted_at is null
    and (coalesce(p_include_inactive, false) or s.is_active)
    and (
      p_query is null
      or btrim(p_query) = ''
      or s.name ilike '%' || btrim(p_query) || '%'
      or s.code ilike btrim(p_query) || '%'
      or coalesce(s.department, '') ilike '%' || btrim(p_query) || '%'
    )
  order by s.category, s.name;
$$;

revoke execute on function public.list_services(text, boolean) from public, anon;
grant execute on function public.list_services(text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Walk-in customers
-- ---------------------------------------------------------------------------

create table if not exists public.walk_in_customers (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  full_name text not null check (btrim(full_name) <> ''),
  phone text not null check (btrim(phone) <> ''),
  notes text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1
);

create index if not exists walk_in_customers_hospital_search_idx
  on public.walk_in_customers (hospital_id, phone, full_name)
  where deleted_at is null;

create or replace function private.prepare_walk_in_customer_row()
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

create trigger walk_in_customers_prepare
before insert or update on public.walk_in_customers
for each row execute function private.prepare_walk_in_customer_row();

create trigger walk_in_customers_audit
after insert or update or delete on public.walk_in_customers
for each row execute function private.write_audit_event();

alter table public.walk_in_customers enable row level security;

drop policy if exists walk_in_customers_select on public.walk_in_customers;
create policy walk_in_customers_select on public.walk_in_customers
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('billing:read'))
    or (select private.has_permission('pharmacy:read'))
    or (select private.has_permission('patients:read'))
  )
  and deleted_at is null
);

drop policy if exists walk_in_customers_insert on public.walk_in_customers;
create policy walk_in_customers_insert on public.walk_in_customers
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('billing:create'))
    or (select private.has_permission('pharmacy:update'))
    or (select private.has_permission('patients:create'))
  )
);

drop policy if exists walk_in_customers_update on public.walk_in_customers;
create policy walk_in_customers_update on public.walk_in_customers
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('billing:update'))
  and deleted_at is null
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('billing:update'))
  and deleted_at is null
);

revoke all on public.walk_in_customers from authenticated, anon;
grant select on public.walk_in_customers to authenticated;
grant insert (hospital_id, full_name, phone, notes) on public.walk_in_customers to authenticated;
grant update (full_name, phone, notes) on public.walk_in_customers to authenticated;

create or replace function public.create_walk_in_customer(
  p_full_name text,
  p_phone text,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  new_id uuid;
begin
  if target_hospital is null or not (
    (select private.has_permission('billing:create'))
    or (select private.has_permission('pharmacy:update'))
    or (select private.has_permission('patients:create'))
  ) then
    raise exception 'not_authorized';
  end if;

  if p_full_name is null or btrim(p_full_name) = '' then
    raise exception 'invalid_name';
  end if;
  if p_phone is null or btrim(p_phone) = '' then
    raise exception 'invalid_phone';
  end if;

  insert into public.walk_in_customers (hospital_id, full_name, phone, notes)
  values (target_hospital, btrim(p_full_name), btrim(p_phone), nullif(btrim(p_notes), ''))
  returning id into new_id;

  return new_id;
end;
$$;

revoke execute on function public.create_walk_in_customer(text, text, text) from public, anon;
grant execute on function public.create_walk_in_customer(text, text, text) to authenticated;

create or replace function public.search_walk_in_customers(p_query text default null)
returns table (
  id uuid,
  full_name text,
  phone text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.full_name, c.phone, c.created_at
  from public.walk_in_customers c
  where c.hospital_id = (select private.current_hospital_id())
    and (
      (select private.has_permission('billing:read'))
      or (select private.has_permission('pharmacy:read'))
      or (select private.has_permission('patients:read'))
    )
    and c.deleted_at is null
    and (
      p_query is null
      or btrim(p_query) = ''
      or c.full_name ilike '%' || btrim(p_query) || '%'
      or c.phone ilike '%' || btrim(p_query) || '%'
    )
  order by c.created_at desc
  limit 25;
$$;

revoke execute on function public.search_walk_in_customers(text) from public, anon;
grant execute on function public.search_walk_in_customers(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Invoice ownership, visit link, discount and totals
-- ---------------------------------------------------------------------------

alter table public.invoices
  alter column patient_id drop not null,
  add column if not exists visit_id uuid references public.visits (id),
  add column if not exists walk_in_customer_id uuid references public.walk_in_customers (id),
  add column if not exists discount_minor integer not null default 0 check (discount_minor >= 0),
  add column if not exists discount_reason text,
  add column if not exists source text not null default 'manual'
    check (source in ('manual', 'charges', 'walk_in', 'pharmacy', 'lab', 'radiology', 'ipd'));

alter table public.invoices drop constraint if exists invoices_total_matches;
alter table public.invoices
  add constraint invoices_total_matches
    check (total_minor = subtotal_minor + tax_minor - discount_minor),
  add constraint invoices_owner_exactly_one
    check ((patient_id is not null)::int + (walk_in_customer_id is not null)::int = 1);

create index if not exists invoices_hospital_visit_idx
  on public.invoices (hospital_id, visit_id, created_at desc)
  where visit_id is not null and deleted_at is null;

create unique index if not exists invoices_hospital_visit_open_key
  on public.invoices (hospital_id, visit_id)
  where visit_id is not null
    and deleted_at is null
    and status not in ('voided', 'credited');

create or replace function private.prepare_invoice_row()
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
    new.invoice_no := old.invoice_no;
    new.patient_id := old.patient_id;
    new.walk_in_customer_id := old.walk_in_customer_id;
    new.visit_id := old.visit_id;
    new.currency := old.currency;
    new.source := old.source;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

grant insert (visit_id, walk_in_customer_id, discount_minor, discount_reason, source)
  on public.invoices to authenticated;

-- Invoice lines can point back to the charge they came from.
alter table public.invoice_lines
  add column if not exists charge_id uuid references public.charges (id),
  add column if not exists department text;

create unique index if not exists invoice_lines_charge_key
  on public.invoice_lines (hospital_id, charge_id)
  where charge_id is not null;

grant insert (charge_id, department) on public.invoice_lines to authenticated;

-- Charges can belong to a walk-in customer instead of a patient.
alter table public.charges
  alter column patient_id drop not null,
  add column if not exists walk_in_customer_id uuid references public.walk_in_customers (id),
  add column if not exists department text;

alter table public.charges drop constraint if exists charges_owner_exactly_one;
alter table public.charges
  add constraint charges_owner_exactly_one
    check ((patient_id is not null)::int + (walk_in_customer_id is not null)::int = 1);

create unique index if not exists charges_hospital_source_key
  on public.charges (hospital_id, source_module, source_ref)
  where deleted_at is null;

grant insert (walk_in_customer_id, department) on public.charges to authenticated;

create or replace function private.prepare_charge_row()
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
    new.walk_in_customer_id := old.walk_in_customer_id;
    new.visit_id := old.visit_id;
    new.source_module := old.source_module;
    new.source_ref := old.source_ref;
    new.service_id := old.service_id;
    new.description := old.description;
    new.quantity := old.quantity;
    new.unit_price_minor := old.unit_price_minor;
    new.currency := old.currency;
    new.department := old.department;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- Tighten the loose tenant-only policies created with the first core tables.
drop policy if exists orders_select on public.orders;
drop policy if exists orders_insert on public.orders;
drop policy if exists orders_update on public.orders;
create policy orders_select on public.orders
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('visits:read'))
    or (select private.has_permission('lab:read'))
    or (select private.has_permission('imaging:read'))
    or (select private.has_permission('billing:read'))
  )
  and deleted_at is null
);
create policy orders_insert on public.orders
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('visits:update'))
    or (select private.has_permission('lab:create'))
    or (select private.has_permission('imaging:create'))
  )
);
create policy orders_update on public.orders
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('visits:update'))
    or (select private.has_permission('lab:update'))
    or (select private.has_permission('imaging:update'))
  )
  and deleted_at is null
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('visits:update'))
    or (select private.has_permission('lab:update'))
    or (select private.has_permission('imaging:update'))
  )
  and deleted_at is null
);

drop policy if exists charges_select on public.charges;
drop policy if exists charges_insert on public.charges;
drop policy if exists charges_update on public.charges;
create policy charges_select on public.charges
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('billing:read'))
    or (select private.has_permission('pharmacy:read'))
    or (select private.has_permission('lab:read'))
    or (select private.has_permission('imaging:read'))
  )
  and deleted_at is null
);
create policy charges_insert on public.charges
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('billing:create'))
    or (select private.has_permission('pharmacy:update'))
    or (select private.has_permission('lab:update'))
    or (select private.has_permission('imaging:update'))
    or (select private.has_permission('visits:update'))
  )
);
create policy charges_update on public.charges
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('billing:update'))
  and deleted_at is null
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('billing:update'))
  and deleted_at is null
);

-- ---------------------------------------------------------------------------
-- Invoice creation from catalog lines and from charges
-- ---------------------------------------------------------------------------

create or replace function public.create_invoice_v2(
  p_patient_id uuid,
  p_visit_id uuid default null,
  p_currency text default null,
  p_tax_minor integer default 0,
  p_status text default 'issued',
  p_lines jsonb default '[]'::jsonb,
  p_discount_minor integer default 0,
  p_discount_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  target_currency text;
  counter_value bigint;
  new_invoice_id uuid;
  new_invoice_no text;
  line_record record;
  service_record public.services%rowtype;
  line_count integer := 0;
  subtotal integer := 0;
  line_description text;
  line_price integer;
  line_service_id uuid;
  line_department text;
begin
  if target_hospital is null or not (select private.has_permission('billing:create')) then
    raise exception 'not_authorized';
  end if;

  if p_status not in ('draft', 'issued') then
    raise exception 'invalid_status';
  end if;
  if p_tax_minor is null or p_tax_minor < 0 or p_discount_minor is null or p_discount_minor < 0 then
    raise exception 'invalid_totals';
  end if;

  if not exists (
    select 1 from public.patients
    where id = p_patient_id and hospital_id = target_hospital and deleted_at is null
  ) then
    raise exception 'invalid_patient';
  end if;

  if p_visit_id is not null then
    if not exists (
      select 1 from public.visits
      where id = p_visit_id and patient_id = p_patient_id
        and hospital_id = target_hospital and deleted_at is null
    ) then
      raise exception 'invalid_visit';
    end if;
    if exists (
      select 1 from public.invoices
      where hospital_id = target_hospital and visit_id = p_visit_id
        and deleted_at is null and status not in ('voided', 'credited')
    ) then
      raise exception 'invoice_exists';
    end if;
  end if;

  select coalesce(
    nullif(upper(btrim(p_currency)), ''),
    (select upper(currency) from public.hospital_settings where hospital_id = target_hospital),
    'AFN'
  ) into target_currency;

  if length(target_currency) <> 3 then
    raise exception 'invalid_currency';
  end if;

  if jsonb_typeof(coalesce(p_lines, '[]'::jsonb)) <> 'array' then
    raise exception 'invalid_lines';
  end if;

  for line_record in
    select * from jsonb_to_recordset(coalesce(p_lines, '[]'::jsonb))
      as x(service_id uuid, description text, quantity integer, unit_price_minor integer)
  loop
    if line_record.quantity is null or line_record.quantity <= 0 then
      raise exception 'invalid_line_quantity';
    end if;

    line_service_id := line_record.service_id;
    line_description := nullif(btrim(line_record.description), '');
    line_price := line_record.unit_price_minor;
    line_department := null;

    if line_service_id is not null then
      select * into service_record
      from public.services
      where id = line_service_id and hospital_id = target_hospital
        and deleted_at is null and is_active;

      if not found then
        raise exception 'invalid_service';
      end if;
      line_description := service_record.name;
      line_price := service_record.unit_price_minor;
      line_department := service_record.department;
    end if;

    if line_description is null then
      raise exception 'invalid_line_description';
    end if;
    if line_price is null or line_price < 0 then
      raise exception 'invalid_line_price';
    end if;

    subtotal := subtotal + (line_record.quantity * line_price);
    line_count := line_count + 1;
  end loop;

  if line_count = 0 then
    raise exception 'invalid_lines';
  end if;
  if p_discount_minor > subtotal + p_tax_minor then
    raise exception 'invalid_discount';
  end if;

  insert into public.hospital_counters (hospital_id, name, next_value)
  values (target_hospital, 'invoice', 2)
  on conflict (hospital_id, name)
  do update set next_value = public.hospital_counters.next_value + 1
  returning next_value - 1 into counter_value;

  new_invoice_no := 'INV-' || left(target_hospital::text, 8) || '-' || lpad(counter_value::text, 6, '0');

  insert into public.invoices (
    hospital_id, patient_id, visit_id, invoice_no, status, subtotal_minor,
    tax_minor, discount_minor, discount_reason, total_minor, currency,
    issued_at, source
  ) values (
    target_hospital, p_patient_id, p_visit_id, new_invoice_no, p_status, subtotal,
    p_tax_minor, p_discount_minor, nullif(btrim(p_discount_reason), ''),
    subtotal + p_tax_minor - p_discount_minor, target_currency,
    case when p_status = 'issued' then now() else null end, 'manual'
  ) returning id into new_invoice_id;

  for line_record in
    select * from jsonb_to_recordset(coalesce(p_lines, '[]'::jsonb))
      as x(service_id uuid, description text, quantity integer, unit_price_minor integer)
  loop
    line_service_id := line_record.service_id;
    line_description := nullif(btrim(line_record.description), '');
    line_price := line_record.unit_price_minor;
    line_department := null;

    if line_service_id is not null then
      select * into service_record
      from public.services
      where id = line_service_id and hospital_id = target_hospital
        and deleted_at is null and is_active;
      line_description := service_record.name;
      line_price := service_record.unit_price_minor;
      line_department := service_record.department;
    end if;

    insert into public.invoice_lines (
      hospital_id, invoice_id, service_id, description, quantity,
      unit_price_minor, line_total_minor, department
    ) values (
      target_hospital, new_invoice_id, line_service_id, line_description,
      line_record.quantity, line_price, line_record.quantity * line_price,
      line_department
    );
  end loop;

  return new_invoice_id;
end;
$$;

revoke execute on function public.create_invoice_v2(uuid, uuid, text, integer, text, jsonb, integer, text) from public, anon;
grant execute on function public.create_invoice_v2(uuid, uuid, text, integer, text, jsonb, integer, text) to authenticated;

create or replace function public.create_invoice_from_charges(
  p_patient_id uuid,
  p_visit_id uuid default null,
  p_charge_ids uuid[] default null,
  p_tax_minor integer default 0,
  p_discount_minor integer default 0,
  p_discount_reason text default null,
  p_status text default 'issued'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  target_currency text;
  counter_value bigint;
  new_invoice_id uuid;
  new_invoice_no text;
  charge_record record;
  line_id uuid;
  charge_count integer := 0;
  subtotal integer := 0;
  selected_charge_ids uuid[] := array[]::uuid[];
begin
  if target_hospital is null or not (select private.has_permission('billing:create')) then
    raise exception 'not_authorized';
  end if;

  if p_status not in ('draft', 'issued') then
    raise exception 'invalid_status';
  end if;
  if p_tax_minor is null or p_tax_minor < 0 or p_discount_minor is null or p_discount_minor < 0 then
    raise exception 'invalid_totals';
  end if;

  if not exists (
    select 1 from public.patients
    where id = p_patient_id and hospital_id = target_hospital and deleted_at is null
  ) then
    raise exception 'invalid_patient';
  end if;

  if p_visit_id is not null and not exists (
    select 1 from public.visits
    where id = p_visit_id and patient_id = p_patient_id
      and hospital_id = target_hospital and deleted_at is null
  ) then
    raise exception 'invalid_visit';
  end if;

  if p_visit_id is not null and exists (
    select 1 from public.invoices
    where hospital_id = target_hospital and visit_id = p_visit_id
      and deleted_at is null and status not in ('voided', 'credited')
  ) then
    raise exception 'invoice_exists';
  end if;

  for charge_record in
    select * from public.charges
    where hospital_id = target_hospital
      and patient_id = p_patient_id
      and deleted_at is null
      and status = 'pending'
      and (p_visit_id is null or visit_id = p_visit_id)
      and (p_charge_ids is null or id = any(p_charge_ids))
    for update
  loop
    if charge_count = 0 then
      target_currency := charge_record.currency::text;
    elsif target_currency <> charge_record.currency::text then
      raise exception 'currency_mismatch';
    end if;
    subtotal := subtotal + (charge_record.quantity * charge_record.unit_price_minor);
    selected_charge_ids := array_append(selected_charge_ids, charge_record.id);
    charge_count := charge_count + 1;
  end loop;

  if charge_count = 0 then
    raise exception 'no_pending_charges';
  end if;
  if p_discount_minor > subtotal + p_tax_minor then
    raise exception 'invalid_discount';
  end if;

  insert into public.hospital_counters (hospital_id, name, next_value)
  values (target_hospital, 'invoice', 2)
  on conflict (hospital_id, name)
  do update set next_value = public.hospital_counters.next_value + 1
  returning next_value - 1 into counter_value;

  new_invoice_no := 'INV-' || left(target_hospital::text, 8) || '-' || lpad(counter_value::text, 6, '0');

  insert into public.invoices (
    hospital_id, patient_id, visit_id, invoice_no, status, subtotal_minor,
    tax_minor, discount_minor, discount_reason, total_minor, currency,
    issued_at, source
  ) values (
    target_hospital, p_patient_id, p_visit_id, new_invoice_no, p_status, subtotal,
    p_tax_minor, p_discount_minor, nullif(btrim(p_discount_reason), ''),
    subtotal + p_tax_minor - p_discount_minor, target_currency,
    case when p_status = 'issued' then now() else null end, 'charges'
  ) returning id into new_invoice_id;

  for charge_record in
    select * from public.charges
    where id = any(selected_charge_ids) and hospital_id = target_hospital
    for update
  loop
    insert into public.invoice_lines (
      hospital_id, invoice_id, service_id, charge_id, description, quantity,
      unit_price_minor, line_total_minor, department
    ) values (
      target_hospital, new_invoice_id, charge_record.service_id, charge_record.id,
      charge_record.description, charge_record.quantity, charge_record.unit_price_minor,
      charge_record.quantity * charge_record.unit_price_minor,
      coalesce(charge_record.department, charge_record.source_module)
    ) returning id into line_id;

    update public.charges
    set status = 'invoiced', invoice_line_id = line_id
    where id = charge_record.id and hospital_id = target_hospital;
  end loop;

  return new_invoice_id;
end;
$$;

revoke execute on function public.create_invoice_from_charges(uuid, uuid, uuid[], integer, integer, text, text) from public, anon;
grant execute on function public.create_invoice_from_charges(uuid, uuid, uuid[], integer, integer, text, text) to authenticated;

create or replace function public.create_walk_in_invoice(
  p_customer_id uuid,
  p_currency text default null,
  p_tax_minor integer default 0,
  p_status text default 'issued',
  p_lines jsonb default '[]'::jsonb,
  p_discount_minor integer default 0,
  p_discount_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  target_currency text;
  counter_value bigint;
  new_invoice_id uuid;
  new_invoice_no text;
  line_record record;
  service_record public.services%rowtype;
  line_count integer := 0;
  subtotal integer := 0;
  line_description text;
  line_price integer;
  line_service_id uuid;
  line_department text;
begin
  if target_hospital is null or not (select private.has_permission('billing:create')) then
    raise exception 'not_authorized';
  end if;

  if p_status not in ('draft', 'issued') then
    raise exception 'invalid_status';
  end if;
  if p_tax_minor is null or p_tax_minor < 0 or p_discount_minor is null or p_discount_minor < 0 then
    raise exception 'invalid_totals';
  end if;

  if not exists (
    select 1 from public.walk_in_customers
    where id = p_customer_id and hospital_id = target_hospital and deleted_at is null
  ) then
    raise exception 'invalid_customer';
  end if;

  select coalesce(
    nullif(upper(btrim(p_currency)), ''),
    (select upper(currency) from public.hospital_settings where hospital_id = target_hospital),
    'AFN'
  ) into target_currency;

  if jsonb_typeof(coalesce(p_lines, '[]'::jsonb)) <> 'array' then
    raise exception 'invalid_lines';
  end if;

  for line_record in
    select * from jsonb_to_recordset(coalesce(p_lines, '[]'::jsonb))
      as x(service_id uuid, description text, quantity integer, unit_price_minor integer)
  loop
    if line_record.quantity is null or line_record.quantity <= 0 then
      raise exception 'invalid_line_quantity';
    end if;
    line_service_id := line_record.service_id;
    line_description := nullif(btrim(line_record.description), '');
    line_price := line_record.unit_price_minor;
    line_department := null;

    if line_service_id is not null then
      select * into service_record
      from public.services
      where id = line_service_id and hospital_id = target_hospital
        and deleted_at is null and is_active;
      if not found then
        raise exception 'invalid_service';
      end if;
      line_description := service_record.name;
      line_price := service_record.unit_price_minor;
      line_department := service_record.department;
    end if;

    if line_description is null then
      raise exception 'invalid_line_description';
    end if;
    if line_price is null or line_price < 0 then
      raise exception 'invalid_line_price';
    end if;

    subtotal := subtotal + (line_record.quantity * line_price);
    line_count := line_count + 1;
  end loop;

  if line_count = 0 then
    raise exception 'invalid_lines';
  end if;
  if p_discount_minor > subtotal + p_tax_minor then
    raise exception 'invalid_discount';
  end if;

  insert into public.hospital_counters (hospital_id, name, next_value)
  values (target_hospital, 'invoice', 2)
  on conflict (hospital_id, name)
  do update set next_value = public.hospital_counters.next_value + 1
  returning next_value - 1 into counter_value;

  new_invoice_no := 'INV-' || left(target_hospital::text, 8) || '-' || lpad(counter_value::text, 6, '0');

  insert into public.invoices (
    hospital_id, walk_in_customer_id, invoice_no, status, subtotal_minor,
    tax_minor, discount_minor, discount_reason, total_minor, currency,
    issued_at, source
  ) values (
    target_hospital, p_customer_id, new_invoice_no, p_status, subtotal,
    p_tax_minor, p_discount_minor, nullif(btrim(p_discount_reason), ''),
    subtotal + p_tax_minor - p_discount_minor, target_currency,
    case when p_status = 'issued' then now() else null end, 'walk_in'
  ) returning id into new_invoice_id;

  for line_record in
    select * from jsonb_to_recordset(coalesce(p_lines, '[]'::jsonb))
      as x(service_id uuid, description text, quantity integer, unit_price_minor integer)
  loop
    line_service_id := line_record.service_id;
    line_description := nullif(btrim(line_record.description), '');
    line_price := line_record.unit_price_minor;
    line_department := null;

    if line_service_id is not null then
      select * into service_record
      from public.services
      where id = line_service_id and hospital_id = target_hospital
        and deleted_at is null and is_active;
      line_description := service_record.name;
      line_price := service_record.unit_price_minor;
      line_department := service_record.department;
    end if;

    insert into public.invoice_lines (
      hospital_id, invoice_id, service_id, description, quantity,
      unit_price_minor, line_total_minor, department
    ) values (
      target_hospital, new_invoice_id, line_service_id, line_description,
      line_record.quantity, line_price, line_record.quantity * line_price,
      line_department
    );
  end loop;

  return new_invoice_id;
end;
$$;

revoke execute on function public.create_walk_in_invoice(uuid, text, integer, text, jsonb, integer, text) from public, anon;
grant execute on function public.create_walk_in_invoice(uuid, text, integer, text, jsonb, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Cashier read models, discounts, split payments and receipts
-- ---------------------------------------------------------------------------

alter table public.payments
  add column if not exists received_minor integer
    check (received_minor is null or received_minor >= 0),
  add column if not exists change_minor integer
    check (change_minor is null or change_minor >= 0);

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  invoice_id uuid not null references public.invoices (id),
  receipt_no text not null check (btrim(receipt_no) <> ''),
  amount_minor integer not null check (amount_minor > 0),
  currency char(3) not null,
  cashier_id uuid references auth.users (id),
  cashier_name text,
  issued_at timestamptz not null default now(),
  is_copy boolean not null default false,
  created_at timestamptz not null default now(),
  constraint receipts_receipt_no_hospital_key unique (hospital_id, receipt_no)
);

create index if not exists receipts_hospital_invoice_idx
  on public.receipts (hospital_id, invoice_id, issued_at desc);

create trigger receipts_audit
after insert on public.receipts
for each row execute function private.write_audit_event();

alter table public.receipts enable row level security;

create policy receipts_select on public.receipts
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('billing:read'))
);

revoke all on public.receipts from authenticated, anon;
grant select on public.receipts to authenticated;

create or replace function public.list_cashier_invoices(
  p_query text default null,
  p_limit integer default 100
)
returns table (
  id uuid,
  invoice_no text,
  status text,
  owner_name text,
  owner_mrn text,
  owner_phone text,
  visit_id uuid,
  total_minor integer,
  paid_minor bigint,
  credit_minor bigint,
  balance_minor bigint,
  currency text,
  issued_at timestamptz,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with invoice_totals as (
    select
      i.id,
      i.invoice_no,
      i.status,
      coalesce(p.full_name, c.full_name) as owner_name,
      p.mrn as owner_mrn,
      coalesce(p.phone, c.phone) as owner_phone,
      i.visit_id,
      i.total_minor,
      coalesce((select sum(amount_minor) from public.payments pay
        where pay.invoice_id = i.id and pay.hospital_id = i.hospital_id
          and pay.deleted_at is null), 0)::bigint as paid_minor,
      coalesce((select sum(amount_minor) from public.credit_notes cn
        where cn.invoice_id = i.id and cn.hospital_id = i.hospital_id), 0)::bigint as credit_minor,
      i.currency::text,
      i.issued_at,
      i.created_at
    from public.invoices i
    left join public.patients p on p.id = i.patient_id
    left join public.walk_in_customers c on c.id = i.walk_in_customer_id
    where i.hospital_id = (select private.current_hospital_id())
      and (
        (select private.has_permission('billing:read'))
        or (select private.has_permission('billing:collect'))
      )
      and i.deleted_at is null
      and i.status in ('issued', 'partially_paid')
  )
  select
    t.id, t.invoice_no, t.status, t.owner_name, t.owner_mrn, t.owner_phone,
    t.visit_id, t.total_minor, t.paid_minor, t.credit_minor,
    (t.total_minor - t.paid_minor - t.credit_minor)::bigint as balance_minor,
    t.currency, t.issued_at, t.created_at
  from invoice_totals t
  where t.total_minor - t.paid_minor - t.credit_minor > 0
    and (
      p_query is null
      or btrim(p_query) = ''
      or t.owner_name ilike '%' || btrim(p_query) || '%'
      or coalesce(t.owner_mrn, '') ilike btrim(p_query) || '%'
      or coalesce(t.owner_phone, '') ilike '%' || btrim(p_query) || '%'
      or t.invoice_no ilike '%' || btrim(p_query) || '%'
    )
  order by t.created_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 250));
$$;

revoke execute on function public.list_cashier_invoices(text, integer) from public, anon;
grant execute on function public.list_cashier_invoices(text, integer) to authenticated;

create or replace function public.get_cashier_invoice(p_invoice_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'invoice', to_jsonb(i),
    'owner', jsonb_build_object(
      'name', coalesce(p.full_name, c.full_name),
      'mrn', p.mrn,
      'phone', coalesce(p.phone, c.phone),
      'kind', case when i.patient_id is not null then 'patient' else 'walk_in' end
    ),
    'lines', coalesce((
      select jsonb_agg(to_jsonb(l) order by l.created_at)
      from public.invoice_lines l
      where l.invoice_id = i.id and l.hospital_id = i.hospital_id
    ), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(to_jsonb(pay) order by pay.paid_at)
      from public.payments pay
      where pay.invoice_id = i.id and pay.hospital_id = i.hospital_id
        and pay.deleted_at is null
    ), '[]'::jsonb),
    'receipts', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.issued_at desc)
      from public.receipts r
      where r.invoice_id = i.id and r.hospital_id = i.hospital_id
    ), '[]'::jsonb)
  )
  from public.invoices i
  left join public.patients p on p.id = i.patient_id
  left join public.walk_in_customers c on c.id = i.walk_in_customer_id
  where i.id = p_invoice_id
    and i.hospital_id = (select private.current_hospital_id())
    and (
      (select private.has_permission('billing:read'))
      or (select private.has_permission('billing:collect'))
    )
    and i.deleted_at is null;
$$;

revoke execute on function public.get_cashier_invoice(uuid) from public, anon;
grant execute on function public.get_cashier_invoice(uuid) to authenticated;

create or replace function public.apply_invoice_discount(
  p_invoice_id uuid,
  p_discount_minor integer,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  target_invoice public.invoices%rowtype;
  max_percent integer;
begin
  if target_hospital is null or not (select private.has_permission('billing:discount')) then
    raise exception 'not_authorized';
  end if;
  if p_discount_minor is null or p_discount_minor < 0 then
    raise exception 'invalid_discount';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'reason_required';
  end if;

  select * into target_invoice
  from public.invoices
  where id = p_invoice_id and hospital_id = target_hospital and deleted_at is null
  for update;

  if not found then
    raise exception 'invalid_invoice';
  end if;
  if target_invoice.status in ('paid', 'voided', 'credited') then
    raise exception 'invoice_closed';
  end if;
  if p_discount_minor > target_invoice.subtotal_minor + target_invoice.tax_minor then
    raise exception 'invalid_discount';
  end if;

  select max_cashier_discount_percent into max_percent
  from public.hospital_settings where hospital_id = target_hospital;

  if max_percent is not null
     and target_invoice.subtotal_minor + target_invoice.tax_minor > 0
     and (p_discount_minor::numeric * 100 / (target_invoice.subtotal_minor + target_invoice.tax_minor)) > max_percent
     and not (select private.has_permission('billing:approve')) then
    raise exception 'discount_requires_approval';
  end if;

  update public.invoices
  set discount_minor = p_discount_minor,
      discount_reason = btrim(p_reason),
      total_minor = subtotal_minor + tax_minor - p_discount_minor
  where id = p_invoice_id and hospital_id = target_hospital;

  return true;
end;
$$;

revoke execute on function public.apply_invoice_discount(uuid, integer, text) from public, anon;
grant execute on function public.apply_invoice_discount(uuid, integer, text) to authenticated;

create or replace function public.record_split_payment(
  p_invoice_id uuid,
  p_payments jsonb,
  p_create_receipt boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  target_invoice public.invoices%rowtype;
  payment_record record;
  paid_total bigint;
  credit_total bigint;
  balance bigint;
  requested_total bigint := 0;
  payment_ids uuid[] := array[]::uuid[];
  new_payment_id uuid;
  counter_value bigint;
  receipt_id uuid;
  receipt_no text;
  cashier_name text;
  new_status text;
begin
  if target_hospital is null or not (select private.has_permission('billing:collect')) then
    raise exception 'not_authorized';
  end if;

  if jsonb_typeof(coalesce(p_payments, '[]'::jsonb)) <> 'array' then
    raise exception 'invalid_payments';
  end if;

  select * into target_invoice
  from public.invoices
  where id = p_invoice_id and hospital_id = target_hospital and deleted_at is null
  for update;

  if not found then
    raise exception 'invalid_invoice';
  end if;
  if target_invoice.status in ('draft', 'voided', 'credited') then
    raise exception 'invoice_closed';
  end if;

  select coalesce(sum(amount_minor), 0) into paid_total
  from public.payments
  where invoice_id = p_invoice_id and hospital_id = target_hospital and deleted_at is null;

  select coalesce(sum(amount_minor), 0) into credit_total
  from public.credit_notes
  where invoice_id = p_invoice_id and hospital_id = target_hospital;

  balance := target_invoice.total_minor - paid_total - credit_total;
  if balance <= 0 then
    raise exception 'invoice_paid';
  end if;

  for payment_record in
    select * from jsonb_to_recordset(coalesce(p_payments, '[]'::jsonb))
      as x(method text, amount_minor integer, reference text, received_minor integer, change_minor integer)
  loop
    if payment_record.method not in ('cash', 'card', 'transfer') then
      raise exception 'invalid_payment_method';
    end if;
    if payment_record.amount_minor is null or payment_record.amount_minor <= 0 then
      raise exception 'invalid_amount';
    end if;
    requested_total := requested_total + payment_record.amount_minor;

    insert into public.payments (
      hospital_id, invoice_id, amount_minor, currency, payment_method,
      reference, received_minor, change_minor
    ) values (
      target_hospital, p_invoice_id, payment_record.amount_minor, target_invoice.currency,
      payment_record.method, nullif(btrim(payment_record.reference), ''),
      payment_record.received_minor, payment_record.change_minor
    ) returning id into new_payment_id;

    payment_ids := array_append(payment_ids, new_payment_id);
  end loop;

  if array_length(payment_ids, 1) is null then
    raise exception 'invalid_payments';
  end if;
  if requested_total > balance then
    raise exception 'amount_exceeds_balance';
  end if;

  new_status := case
    when paid_total + requested_total + credit_total >= target_invoice.total_minor then 'paid'
    else 'partially_paid'
  end;

  update public.invoices
  set status = new_status
  where id = p_invoice_id and hospital_id = target_hospital;

  if coalesce(p_create_receipt, true) then
    insert into public.hospital_counters (hospital_id, name, next_value)
    values (target_hospital, 'receipt', 2)
    on conflict (hospital_id, name)
    do update set next_value = public.hospital_counters.next_value + 1
    returning next_value - 1 into counter_value;

    receipt_no := 'RCP-' || left(target_hospital::text, 8) || '-' || lpad(counter_value::text, 6, '0');

    select full_name into cashier_name
    from public.profiles where user_id = auth.uid();

    insert into public.receipts (
      hospital_id, invoice_id, receipt_no, amount_minor, currency,
      cashier_id, cashier_name
    ) values (
      target_hospital, p_invoice_id, receipt_no, requested_total::integer,
      target_invoice.currency, auth.uid(), cashier_name
    ) returning id into receipt_id;
  end if;

  return jsonb_build_object(
    'invoice_id', p_invoice_id,
    'status', new_status,
    'payment_ids', to_jsonb(payment_ids),
    'receipt_id', receipt_id,
    'receipt_no', receipt_no
  );
end;
$$;

revoke execute on function public.record_split_payment(uuid, jsonb, boolean) from public, anon;
grant execute on function public.record_split_payment(uuid, jsonb, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Orders: routing and append-only status history
-- ---------------------------------------------------------------------------

alter table public.orders
  add column if not exists destination_module text
    check (destination_module is null or destination_module in ('lab', 'radiology', 'pharmacy', 'inventory', 'nursing', 'finance')),
  add column if not exists routing text not null default 'routed'
    check (routing in ('routed', 'external')),
  add column if not exists cancel_reason text,
  add column if not exists external_ref text;

create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  order_id uuid not null references public.orders (id),
  from_status text,
  to_status text not null,
  routing text,
  changed_by uuid references auth.users (id),
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists order_status_history_hospital_order_idx
  on public.order_status_history (hospital_id, order_id, created_at);

alter table public.order_status_history enable row level security;

create policy order_status_history_select on public.order_status_history
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('visits:read'))
    or (select private.has_permission('lab:read'))
    or (select private.has_permission('imaging:read'))
    or (select private.has_permission('billing:read'))
  )
);

create trigger order_status_history_audit
after insert on public.order_status_history
for each row execute function private.write_audit_event();

revoke all on public.order_status_history from authenticated, anon;
grant select on public.order_status_history to authenticated;

create or replace function private.prepare_order_row()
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
    new.kind := old.kind;
    new.source := old.source;
    new.paper_ref := old.paper_ref;
    new.ordered_by := old.ordered_by;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.record_order_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_history (
      hospital_id, order_id, from_status, to_status, routing, changed_by
    ) values (
      new.hospital_id, new.id, null, new.status, new.routing, coalesce(auth.uid(), new.created_by)
    );
  elsif new.status is distinct from old.status
     or new.routing is distinct from old.routing
     or new.cancel_reason is distinct from old.cancel_reason then
    insert into public.order_status_history (
      hospital_id, order_id, from_status, to_status, routing, changed_by, reason
    ) values (
      new.hospital_id, new.id, old.status, new.status, new.routing,
      coalesce(auth.uid(), new.updated_by), new.cancel_reason
    );
  end if;
  return new;
end;
$$;

drop trigger if exists orders_status_history on public.orders;
create trigger orders_status_history
after insert or update of status, routing, cancel_reason on public.orders
for each row execute function private.record_order_status_change();

grant insert (destination_module, routing, cancel_reason, external_ref)
  on public.orders to authenticated;

-- ---------------------------------------------------------------------------
-- Encounter lifecycle
-- ---------------------------------------------------------------------------

alter table public.visits
  add column if not exists visit_no text,
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references auth.users (id),
  add column if not exists cancel_reason text,
  add column if not exists finalized_at timestamptz;

create unique index if not exists visits_hospital_visit_no_key
  on public.visits (hospital_id, visit_no)
  where visit_no is not null;

create unique index if not exists visits_hospital_appointment_active_key
  on public.visits (hospital_id, appointment_id)
  where appointment_id is not null and status <> 'cancelled' and deleted_at is null;

create or replace function private.prepare_visit_row()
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
    new.appointment_id := old.appointment_id;
    new.provider_id := old.provider_id;
    new.visit_no := old.visit_no;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

grant insert (visit_no, cancelled_at, cancelled_by, cancel_reason, finalized_at)
  on public.visits to authenticated;

create or replace function public.create_visit(
  p_patient_id uuid,
  p_provider_id uuid,
  p_appointment_id uuid default null,
  p_chief_complaint text default null
)
returns public.visits
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  created_visit public.visits;
  max_queue integer;
  counter_value bigint;
  new_visit_no text;
  appointment_row public.appointments%rowtype;
  effective_provider uuid := p_provider_id;
begin
  if target_hospital is null or not (select private.has_permission('visits:create')) then
    raise exception 'not_authorized';
  end if;

  if not exists (
    select 1 from public.patients p
    where p.id = p_patient_id and p.hospital_id = target_hospital and p.deleted_at is null
  ) then
    raise exception 'invalid_patient';
  end if;

  if p_appointment_id is not null then
    select * into appointment_row
    from public.appointments
    where id = p_appointment_id and hospital_id = target_hospital and deleted_at is null
    for update;

    if not found then
      raise exception 'invalid_appointment';
    end if;
    if appointment_row.patient_id <> p_patient_id then
      raise exception 'appointment_patient_mismatch';
    end if;
    if appointment_row.status in ('cancelled', 'no-show', 'completed') then
      raise exception 'appointment_closed';
    end if;

    select * into created_visit
    from public.visits
    where hospital_id = target_hospital and appointment_id = p_appointment_id
      and status <> 'cancelled' and deleted_at is null
    limit 1;

    if found then
      return created_visit;
    end if;

    effective_provider := coalesce(effective_provider, appointment_row.provider_id);
  end if;

  if effective_provider is null or not exists (
    select 1 from public.profiles pr
    where pr.user_id = effective_provider and pr.hospital_id = target_hospital and pr.is_active
  ) then
    raise exception 'invalid_provider';
  end if;

  select coalesce(max(queue_position), 0) into max_queue
  from public.visits
  where hospital_id = target_hospital and status = 'waiting' and deleted_at is null;

  insert into public.hospital_counters (hospital_id, name, next_value)
  values (target_hospital, 'visit', 2)
  on conflict (hospital_id, name)
  do update set next_value = public.hospital_counters.next_value + 1
  returning next_value - 1 into counter_value;

  new_visit_no := 'VIS-' || left(target_hospital::text, 8) || '-' || lpad(counter_value::text, 6, '0');

  insert into public.visits (
    hospital_id, patient_id, appointment_id, provider_id, status, queue_position,
    chief_complaint, visit_no, created_by, updated_by
  ) values (
    target_hospital, p_patient_id, p_appointment_id, effective_provider,
    'waiting', max_queue + 1, p_chief_complaint, new_visit_no, auth.uid(), auth.uid()
  ) returning * into created_visit;

  if p_appointment_id is not null then
    update public.appointments
    set status = 'checked-in'
    where id = p_appointment_id and hospital_id = target_hospital;
  end if;

  return created_visit;
end;
$$;

revoke execute on function public.create_visit(uuid, uuid, uuid, text) from public, anon;
grant execute on function public.create_visit(uuid, uuid, uuid, text) to authenticated;

create or replace function public.check_in_appointment(p_appointment_id uuid)
returns public.visits
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  appointment_row public.appointments%rowtype;
begin
  if target_hospital is null or not (select private.has_permission('visits:create')) then
    raise exception 'not_authorized';
  end if;

  select * into appointment_row
  from public.appointments
  where id = p_appointment_id and hospital_id = target_hospital and deleted_at is null;

  if not found then
    raise exception 'invalid_appointment';
  end if;

  return public.create_visit(
    appointment_row.patient_id,
    appointment_row.provider_id,
    appointment_row.id,
    appointment_row.reason
  );
end;
$$;

revoke execute on function public.check_in_appointment(uuid) from public, anon;
grant execute on function public.check_in_appointment(uuid) to authenticated;

create or replace function public.set_appointment_status(
  p_appointment_id uuid,
  p_status text,
  p_reason text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  affected integer;
begin
  if target_hospital is null or not (select private.has_permission('appointments:update')) then
    raise exception 'not_authorized';
  end if;
  if p_status not in ('scheduled', 'checked-in', 'in-progress', 'completed', 'cancelled', 'no-show') then
    raise exception 'invalid_status';
  end if;
  if p_status in ('cancelled', 'no-show') and (p_reason is null or btrim(p_reason) = '') then
    raise exception 'reason_required';
  end if;

  update public.appointments
  set status = p_status,
      cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end,
      cancelled_by = case when p_status = 'cancelled' then auth.uid() else cancelled_by end,
      cancel_reason = case when p_status in ('cancelled', 'no-show') then btrim(p_reason) else cancel_reason end,
      no_show_at = case when p_status = 'no-show' then now() else no_show_at end
  where id = p_appointment_id and hospital_id = target_hospital and deleted_at is null
    and status not in ('completed', 'cancelled');

  get diagnostics affected = row_count;
  return affected > 0;
end;
$$;

revoke execute on function public.set_appointment_status(uuid, text, text) from public, anon;
grant execute on function public.set_appointment_status(uuid, text, text) to authenticated;

create or replace function public.cancel_visit(
  p_visit_id uuid,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  affected integer;
begin
  if target_hospital is null or not (select private.has_permission('visits:update')) then
    raise exception 'not_authorized';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'reason_required';
  end if;

  update public.visits
  set status = 'cancelled',
      queue_position = null,
      cancelled_at = now(),
      cancelled_by = auth.uid(),
      cancel_reason = btrim(p_reason)
  where id = p_visit_id and hospital_id = target_hospital and deleted_at is null
    and status not in ('completed', 'cancelled');

  get diagnostics affected = row_count;
  return affected > 0;
end;
$$;

revoke execute on function public.cancel_visit(uuid, text) from public, anon;
grant execute on function public.cancel_visit(uuid, text) to authenticated;

create or replace function public.finalize_visit(
  p_visit_id uuid,
  p_follow_up_starts_at timestamptz default null,
  p_follow_up_provider_id uuid default null,
  p_follow_up_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  visit_row public.visits%rowtype;
  new_appointment_id uuid;
  follow_provider uuid;
begin
  if target_hospital is null or not (select private.has_permission('visits:update')) then
    raise exception 'not_authorized';
  end if;

  select * into visit_row
  from public.visits
  where id = p_visit_id and hospital_id = target_hospital and deleted_at is null
  for update;

  if not found then
    raise exception 'invalid_visit';
  end if;
  if visit_row.status = 'cancelled' then
    raise exception 'visit_cancelled';
  end if;

  update public.visits
  set status = 'completed', completed_at = coalesce(completed_at, now()), finalized_at = now()
  where id = p_visit_id and hospital_id = target_hospital;

  if p_follow_up_starts_at is not null then
    if not (select private.has_permission('appointments:create')) then
      raise exception 'not_authorized';
    end if;
    follow_provider := coalesce(p_follow_up_provider_id, visit_row.provider_id);
    if not exists (
      select 1 from public.profiles
      where user_id = follow_provider and hospital_id = target_hospital and is_active
    ) then
      raise exception 'invalid_provider';
    end if;

    insert into public.appointments (
      hospital_id, patient_id, provider_id, starts_at, ends_at, type, status,
      reason, created_by, updated_by
    ) values (
      target_hospital, visit_row.patient_id, follow_provider, p_follow_up_starts_at,
      p_follow_up_starts_at + interval '30 minutes', 'follow-up', 'scheduled',
      coalesce(nullif(btrim(p_follow_up_reason), ''), 'Follow-up visit'),
      auth.uid(), auth.uid()
    ) returning id into new_appointment_id;
  end if;

  return new_appointment_id;
end;
$$;

revoke execute on function public.finalize_visit(uuid, timestamptz, uuid, text) from public, anon;
grant execute on function public.finalize_visit(uuid, timestamptz, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Appointment cancellation metadata
-- ---------------------------------------------------------------------------

alter table public.appointments
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references auth.users (id),
  add column if not exists cancel_reason text,
  add column if not exists no_show_at timestamptz;

create or replace function private.prepare_appointment_row()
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
    new.provider_id := old.provider_id;
    new.type := old.type;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

grant update (starts_at, ends_at, reason, notes, cancelled_at, cancelled_by, cancel_reason, no_show_at)
  on public.appointments to authenticated;
