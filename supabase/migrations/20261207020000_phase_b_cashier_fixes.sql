-- Phase B cashier corrections: payment cash/change columns and function fixes.
-- Additive migration only.

alter table public.payments
  add column if not exists received_minor integer
    check (received_minor is null or received_minor >= 0),
  add column if not exists change_minor integer
    check (change_minor is null or change_minor >= 0);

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
