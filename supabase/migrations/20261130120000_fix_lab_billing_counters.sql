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
  target_hospital uuid := private.current_hospital_id();
  allocated_value bigint;
  new_order_id uuid;
  new_order_no text;
  test_name text;
begin
  if target_hospital is null or not (select private.has_permission('lab:create')) then
    raise exception 'not_authorized';
  end if;

  if p_priority not in ('routine', 'urgent', 'stat') then
    raise exception 'invalid_priority';
  end if;

  if not exists (
    select 1
    from public.patients
    where id = p_patient_id
      and hospital_id = target_hospital
      and deleted_at is null
  ) then
    raise exception 'invalid_patient';
  end if;

  if not exists (
    select 1
    from public.profiles p
    join public.user_roles ur on ur.user_id = p.user_id
    join public.roles r on r.id = ur.role_id
    where p.user_id = p_provider_id
      and p.hospital_id = target_hospital
      and p.is_active
      and r.key in ('doctor', 'nurse')
  ) then
    raise exception 'invalid_provider';
  end if;

  insert into public.hospital_counters (hospital_id, name, next_value)
  values (target_hospital, 'lab_order', 2)
  on conflict (hospital_id, name)
  do update set next_value = public.hospital_counters.next_value + 1
  returning next_value - 1 into allocated_value;

  new_order_no := 'LAB-' || left(target_hospital::text, 8) || '-' || lpad(allocated_value::text, 6, '0');

  insert into public.lab_orders (
    hospital_id,
    patient_id,
    visit_id,
    provider_id,
    order_no,
    status,
    priority,
    notes
  ) values (
    target_hospital,
    p_patient_id,
    p_visit_id,
    p_provider_id,
    new_order_no,
    'ordered',
    p_priority,
    p_notes
  )
  returning id into new_order_id;

  foreach test_name in array coalesce(p_tests, '{}'::text[]) loop
    test_name := btrim(test_name);
    if test_name <> '' then
      insert into public.lab_order_items (hospital_id, lab_order_id, test_name, status)
      values (target_hospital, new_order_id, test_name, 'pending');
    end if;
  end loop;

  return new_order_id;
end;
$$;

create or replace function public.create_invoice(
  p_patient_id uuid,
  p_currency text default 'AFN',
  p_tax_minor integer default 0,
  p_status text default 'issued',
  p_lines jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_hospital uuid := private.current_hospital_id();
  target_currency text := upper(coalesce(nullif(btrim(p_currency), ''), 'AFN'));
  allocated_value bigint;
  new_invoice_id uuid;
  new_invoice_no text;
  line_record record;
  line_count integer := 0;
  subtotal integer := 0;
begin
  if target_hospital is null or not (select private.has_permission('billing:create')) then
    raise exception 'not_authorized';
  end if;

  if p_status not in ('draft', 'issued') then
    raise exception 'invalid_status';
  end if;

  if p_tax_minor is null or p_tax_minor < 0 then
    raise exception 'invalid_tax';
  end if;

  if length(target_currency) <> 3 then
    raise exception 'invalid_currency';
  end if;

  if not exists (
    select 1
    from public.patients
    where id = p_patient_id
      and hospital_id = target_hospital
      and deleted_at is null
  ) then
    raise exception 'invalid_patient';
  end if;

  if jsonb_typeof(coalesce(p_lines, '[]'::jsonb)) <> 'array' then
    raise exception 'invalid_lines';
  end if;

  for line_record in
    select *
    from jsonb_to_recordset(coalesce(p_lines, '[]'::jsonb))
      as x(description text, quantity integer, unit_price_minor integer)
  loop
    if line_record.description is null or btrim(line_record.description) = '' then
      raise exception 'invalid_line_description';
    end if;
    if line_record.quantity is null or line_record.quantity <= 0 then
      raise exception 'invalid_line_quantity';
    end if;
    if line_record.unit_price_minor is null or line_record.unit_price_minor < 0 then
      raise exception 'invalid_line_price';
    end if;
    subtotal := subtotal + (line_record.quantity * line_record.unit_price_minor);
    line_count := line_count + 1;
  end loop;

  if line_count = 0 then
    raise exception 'invalid_lines';
  end if;

  if subtotal > 2147483647 - p_tax_minor then
    raise exception 'amount_too_large';
  end if;

  insert into public.hospital_counters (hospital_id, name, next_value)
  values (target_hospital, 'invoice', 2)
  on conflict (hospital_id, name)
  do update set next_value = public.hospital_counters.next_value + 1
  returning next_value - 1 into allocated_value;

  new_invoice_no := 'INV-' || left(target_hospital::text, 8) || '-' || lpad(allocated_value::text, 6, '0');

  insert into public.invoices (
    hospital_id,
    patient_id,
    invoice_no,
    status,
    subtotal_minor,
    tax_minor,
    total_minor,
    currency,
    issued_at
  ) values (
    target_hospital,
    p_patient_id,
    new_invoice_no,
    p_status,
    subtotal,
    p_tax_minor,
    subtotal + p_tax_minor,
    target_currency,
    case when p_status = 'issued' then now() else null end
  )
  returning id into new_invoice_id;

  insert into public.invoice_lines (
    hospital_id,
    invoice_id,
    description,
    quantity,
    unit_price_minor,
    line_total_minor
  )
  select
    target_hospital,
    new_invoice_id,
    btrim(x.description),
    x.quantity,
    x.unit_price_minor,
    x.quantity * x.unit_price_minor
  from jsonb_to_recordset(coalesce(p_lines, '[]'::jsonb))
    as x(description text, quantity integer, unit_price_minor integer);

  return new_invoice_id;
end;
$$;
