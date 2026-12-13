-- Phase 2: secure walk-in pharmacy sales.
-- Walk-in sales create a real walk-in customer, an issued unpaid invoice for the
-- cashier, ledger charges and stock movements. No fake patient or prescription is
-- created, and the pharmacy does not record payment for walk-in sales.

alter table public.walk_in_customers
  alter column phone drop not null;

alter table public.pharmacy_sales
  alter column payment_method drop not null,
  add column if not exists invoice_id uuid references public.invoices (id);

alter table public.pharmacy_sales
  drop constraint if exists pharmacy_sales_owner_exactly_one;
alter table public.pharmacy_sales
  add constraint pharmacy_sales_owner_exactly_one
    check ((patient_id is not null)::int + (walk_in_customer_id is not null)::int = 1) not valid;

drop function if exists public.create_pharmacy_sale(jsonb, uuid, text, text, integer, text);

create or replace function public.create_pharmacy_sale(
  p_items jsonb,
  p_patient_id uuid default null,
  p_walk_in_customer_id uuid default null,
  p_customer_name text default null,
  p_customer_phone text default null,
  p_customer_notes text default null,
  p_payment_method text default null,
  p_discount_minor integer default 0,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_currency char(3);
  v_sale_id uuid := gen_random_uuid();
  v_receipt_no text;
  v_customer_id uuid := p_walk_in_customer_id;
  v_customer_name text;
  v_customer_phone text;
  v_line record;
  v_item record;
  v_stock integer;
  v_unit_price integer;
  v_cost_price integer;
  v_subtotal integer := 0;
  v_discount integer;
  v_total integer;
  v_left integer;
  v_take integer;
  v_line_total integer;
  v_batch record;
  v_invoice_id uuid;
  v_invoice_no text;
  v_invoice_line_id uuid;
  v_counter_value bigint;
begin
  if v_hospital_id is null or not private.has_permission('pharmacy:sale:create') then
    raise exception 'not_authorized';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'invalid_items';
  end if;
  if (
    select count(*) from jsonb_to_recordset(p_items) as x(item_id uuid, quantity integer)
  ) <> (
    select count(distinct x.item_id) from jsonb_to_recordset(p_items) as x(item_id uuid, quantity integer)
  ) then
    raise exception 'duplicate_items';
  end if;

  if p_patient_id is not null and v_customer_id is not null then
    raise exception 'conflicting_sale_owner';
  end if;
  if p_patient_id is null and v_customer_id is null
    and (p_customer_name is null or btrim(p_customer_name) = '') then
    raise exception 'invalid_customer';
  end if;
  if p_discount_minor is null or p_discount_minor < 0 then
    raise exception 'invalid_discount';
  end if;

  if p_patient_id is not null then
    if p_payment_method is null or p_payment_method not in ('cash', 'card', 'insurance', 'other') then
      raise exception 'invalid_payment_method';
    end if;
    if not exists (
      select 1 from public.patients
      where id = p_patient_id and hospital_id = v_hospital_id and deleted_at is null
    ) then
      raise exception 'invalid_patient';
    end if;
  else
    if p_discount_minor <> 0 then
      raise exception 'cashier_discount_required';
    end if;

    if v_customer_id is not null then
      select c.full_name, nullif(btrim(c.phone), '')
        into v_customer_name, v_customer_phone
      from public.walk_in_customers c
      where c.id = v_customer_id
        and c.hospital_id = v_hospital_id
        and c.deleted_at is null;
      if not found then
        raise exception 'invalid_customer';
      end if;
    else
      v_customer_name := btrim(p_customer_name);
      v_customer_phone := nullif(btrim(p_customer_phone), '');

      insert into public.walk_in_customers (hospital_id, full_name, phone, notes)
      values (
        v_hospital_id,
        v_customer_name,
        v_customer_phone,
        nullif(btrim(p_customer_notes), '')
      )
      returning id into v_customer_id;
    end if;
  end if;

  select currency into v_currency from public.hospitals where id = v_hospital_id;

  for v_line in
    select * from jsonb_to_recordset(p_items) as x(item_id uuid, quantity integer)
  loop
    if v_line.item_id is null or coalesce(v_line.quantity, 0) <= 0 then
      raise exception 'invalid_sale_line';
    end if;

    select i.id, i.name into v_item
    from public.items i
    where i.id = v_line.item_id
      and i.hospital_id = v_hospital_id
      and i.deleted_at is null
      and i.is_active;

    if v_item.id is null then
      raise exception 'invalid_item';
    end if;

    select coalesce(sum(sm.quantity), 0)::integer into v_stock
    from public.stock_movements sm
    where sm.hospital_id = v_hospital_id and sm.item_id = v_item.id;

    if v_stock < v_line.quantity then
      raise exception 'insufficient_stock';
    end if;

    select coalesce((
      select ib.sale_price_minor
      from public.item_batches ib
      where ib.hospital_id = v_hospital_id
        and ib.item_id = v_item.id
        and ib.deleted_at is null
        and ib.expiry_date >= current_date
      order by ib.expiry_date asc
      limit 1
    ), 0) into v_unit_price;

    v_subtotal := v_subtotal + (v_unit_price * v_line.quantity);
  end loop;

  v_discount := greatest(0, least(p_discount_minor, v_subtotal));
  v_total := v_subtotal - v_discount;
  v_receipt_no := 'PH-' || to_char(now(), 'YYYYMMDD') || '-' ||
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.pharmacy_sales (
    id, hospital_id, receipt_no, patient_id, walk_in_customer_id, customer_name,
    subtotal_minor, discount_minor, total_minor, currency, payment_method,
    sale_type, notes, created_by
  ) values (
    v_sale_id, v_hospital_id, v_receipt_no, p_patient_id, v_customer_id,
    v_customer_name, v_subtotal, v_discount, v_total, v_currency,
    case when p_patient_id is not null then p_payment_method else null end,
    case when p_patient_id is not null then 'prescription' else 'walk_in' end,
    nullif(btrim(p_notes), ''), auth.uid()
  );

  for v_line in
    select * from jsonb_to_recordset(p_items) as x(item_id uuid, quantity integer)
  loop
    select i.id, i.name into v_item
    from public.items i
    where i.id = v_line.item_id
      and i.hospital_id = v_hospital_id
      and i.deleted_at is null;

    select coalesce((
      select ib.sale_price_minor
      from public.item_batches ib
      where ib.hospital_id = v_hospital_id
        and ib.item_id = v_item.id
        and ib.deleted_at is null
        and ib.expiry_date >= current_date
      order by ib.expiry_date asc
      limit 1
    ), 0) into v_unit_price;

    v_cost_price := coalesce((
      select ib.cost_price_minor
      from public.item_batches ib
      where ib.hospital_id = v_hospital_id
        and ib.item_id = v_item.id
        and ib.deleted_at is null
        and ib.expiry_date >= current_date
      order by ib.expiry_date asc
      limit 1
    ), 0);

    v_left := v_line.quantity;

    for v_batch in
      select b.id,
        coalesce(sum(sm.quantity), 0)::integer as stock
      from public.item_batches b
      left join public.stock_movements sm
        on sm.batch_id = b.id
       and sm.hospital_id = b.hospital_id
      where b.hospital_id = v_hospital_id
        and b.item_id = v_item.id
        and b.deleted_at is null
        and b.expiry_date >= current_date
      group by b.id, b.expiry_date, b.created_at
      having coalesce(sum(sm.quantity), 0) > 0
      order by b.expiry_date asc, b.created_at asc
    loop
      v_take := least(v_left, v_batch.stock);
      if v_take > 0 then
        insert into public.stock_movements (
          hospital_id, item_id, batch_id, movement_type, quantity,
          reference_type, reference_id, notes, created_by
        ) values (
          v_hospital_id, v_item.id, v_batch.id, 'out', -v_take,
          'pharmacy_sale', v_sale_id, 'Pharmacy sale ' || v_receipt_no, auth.uid()
        );
        v_left := v_left - v_take;
      end if;
      exit when v_left = 0;
    end loop;

    if v_left > 0 then
      raise exception 'insufficient_stock';
    end if;

    v_line_total := v_unit_price * v_line.quantity;

    insert into public.pharmacy_sale_items (
      hospital_id, sale_id, item_id, item_name, quantity, unit_price_minor,
      cost_price_minor, total_minor, created_by
    ) values (
      v_hospital_id, v_sale_id, v_item.id, v_item.name, v_line.quantity,
      v_unit_price, v_cost_price, v_line_total, auth.uid()
    );
  end loop;

  if v_customer_id is not null then
    insert into public.hospital_counters (hospital_id, name, next_value)
    values (v_hospital_id, 'invoice', 2)
    on conflict (hospital_id, name)
    do update set next_value = public.hospital_counters.next_value + 1
    returning next_value - 1 into v_counter_value;

    v_invoice_no := 'INV-' || left(v_hospital_id::text, 8) || '-' ||
      lpad(v_counter_value::text, 6, '0');

    insert into public.invoices (
      hospital_id, walk_in_customer_id, invoice_no, status, subtotal_minor,
      tax_minor, discount_minor, total_minor, currency, issued_at, source
    ) values (
      v_hospital_id, v_customer_id, v_invoice_no, 'issued', v_subtotal,
      0, 0, v_total, v_currency, now(), 'pharmacy'
    ) returning id into v_invoice_id;

    for v_line in
      select item_id, item_name, quantity, unit_price_minor, total_minor
      from public.pharmacy_sale_items
      where sale_id = v_sale_id and hospital_id = v_hospital_id
    loop
      insert into public.invoice_lines (
        hospital_id, invoice_id, description, quantity, unit_price_minor,
        line_total_minor, department
      ) values (
        v_hospital_id, v_invoice_id, v_line.item_name, v_line.quantity,
        v_line.unit_price_minor, v_line.total_minor, 'pharmacy'
      ) returning id into v_invoice_line_id;

      insert into public.charges (
        hospital_id, walk_in_customer_id, source_module, source_ref,
        description, quantity, unit_price_minor, currency, status,
        invoice_line_id, department
      ) values (
        v_hospital_id, v_customer_id, 'pharmacy',
        'pharmacy:' || v_sale_id::text || ':' || v_line.item_id::text,
        v_line.item_name, v_line.quantity, v_line.unit_price_minor, v_currency,
        'invoiced', v_invoice_line_id, 'pharmacy'
      );
    end loop;

    update public.pharmacy_sales
    set invoice_id = v_invoice_id
    where id = v_sale_id and hospital_id = v_hospital_id;
  end if;

  return v_sale_id;
end;
$$;

revoke execute on function public.create_pharmacy_sale(
  jsonb, uuid, uuid, text, text, text, text, integer, text
) from public, anon;
grant execute on function public.create_pharmacy_sale(
  jsonb, uuid, uuid, text, text, text, text, integer, text
) to authenticated;

drop function if exists public.list_pharmacy_sales(integer);

create or replace function public.list_pharmacy_sales(p_limit integer default 100)
returns table (
  id uuid,
  receipt_no text,
  customer_name text,
  patient_id uuid,
  walk_in_customer_id uuid,
  customer_phone text,
  payment_method text,
  total_minor integer,
  currency char(3),
  item_count integer,
  invoice_id uuid,
  invoice_no text,
  invoice_status text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.receipt_no,
    coalesce(pa.full_name, wc.full_name, s.customer_name, 'Walk-in customer'),
    s.patient_id,
    s.walk_in_customer_id,
    wc.phone,
    s.payment_method,
    s.total_minor,
    s.currency,
    count(si.id)::integer,
    s.invoice_id,
    inv.invoice_no,
    inv.status,
    s.created_at
  from public.pharmacy_sales s
  left join public.patients pa
    on pa.id = s.patient_id
   and pa.hospital_id = s.hospital_id
  left join public.walk_in_customers wc
    on wc.id = s.walk_in_customer_id
   and wc.hospital_id = s.hospital_id
  left join public.invoices inv
    on inv.id = s.invoice_id
   and inv.hospital_id = s.hospital_id
  left join public.pharmacy_sale_items si
    on si.sale_id = s.id
   and si.hospital_id = s.hospital_id
  where s.hospital_id = private.current_hospital_id()
    and private.has_permission('pharmacy:read')
  group by
    s.id, s.receipt_no, pa.full_name, wc.full_name, wc.phone, s.customer_name,
    s.patient_id, s.walk_in_customer_id, s.payment_method, s.total_minor,
    s.currency, s.invoice_id, inv.invoice_no, inv.status, s.created_at
  order by s.created_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 500));
$$;

revoke execute on function public.list_pharmacy_sales(integer) from public, anon;
grant execute on function public.list_pharmacy_sales(integer) to authenticated;
