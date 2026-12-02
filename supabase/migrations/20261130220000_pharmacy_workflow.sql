-- Real pharmacy workflow: medicine catalog fields, stock receiving, prescription
-- dispensing and over-the-counter sales. Sales and dispensations are final and
-- append-only; stock leaves through the core movement ledger.

alter table public.items
  add column if not exists generic_name text,
  add column if not exists strength text,
  add column if not exists dosage_form text,
  add column if not exists reorder_level integer not null default 0
    check (reorder_level >= 0);

grant insert (generic_name, strength, dosage_form, reorder_level)
  on public.items to authenticated;
grant update (generic_name, strength, dosage_form, reorder_level)
  on public.items to authenticated;

alter table public.dispensations
  add column if not exists created_by uuid references auth.users (id),
  add column if not exists updated_by uuid references auth.users (id);

create table public.pharmacy_sales (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  receipt_no text not null check (btrim(receipt_no) <> ''),
  patient_id uuid references public.patients (id),
  customer_name text,
  prescription_id uuid references public.prescriptions (id),
  subtotal_minor integer not null check (subtotal_minor >= 0),
  discount_minor integer not null default 0 check (discount_minor >= 0),
  total_minor integer not null check (total_minor >= 0),
  currency char(3) not null,
  payment_method text not null check (payment_method in ('cash', 'card', 'insurance', 'other')),
  notes text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint pharmacy_sales_receipt_hospital_key unique (hospital_id, receipt_no)
);

create index pharmacy_sales_hospital_created_idx
  on public.pharmacy_sales (hospital_id, created_at desc);

create trigger pharmacy_sales_audit
after insert on public.pharmacy_sales
for each row execute function private.write_audit_event();

alter table public.pharmacy_sales enable row level security;

create policy pharmacy_sales_select on public.pharmacy_sales
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('pharmacy:read'))
);

revoke all on public.pharmacy_sales from authenticated, anon;
grant select on public.pharmacy_sales to authenticated;

create table public.pharmacy_sale_items (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  sale_id uuid not null references public.pharmacy_sales (id),
  item_id uuid not null references public.items (id),
  item_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price_minor integer not null check (unit_price_minor >= 0),
  cost_price_minor integer not null default 0 check (cost_price_minor >= 0),
  total_minor integer not null check (total_minor >= 0),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id)
);

create index pharmacy_sale_items_hospital_sale_idx
  on public.pharmacy_sale_items (hospital_id, sale_id);

create trigger pharmacy_sale_items_audit
after insert on public.pharmacy_sale_items
for each row execute function private.write_audit_event();

alter table public.pharmacy_sale_items enable row level security;

create policy pharmacy_sale_items_select on public.pharmacy_sale_items
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('pharmacy:read'))
);

revoke all on public.pharmacy_sale_items from authenticated, anon;
grant select on public.pharmacy_sale_items to authenticated;

create or replace function public.create_pharmacy_item(
  p_sku text,
  p_name text,
  p_generic_name text,
  p_strength text,
  p_dosage_form text,
  p_category text,
  p_unit text,
  p_reorder_level integer,
  p_requires_prescription boolean,
  p_is_controlled boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_item_id uuid;
begin
  if not (
    private.has_permission('pharmacy:create')
    or private.has_permission('inventory:create')
  ) then
    raise exception 'Not authorized';
  end if;

  if btrim(coalesce(p_sku, '')) = '' or btrim(coalesce(p_name, '')) = '' then
    raise exception 'SKU and name are required';
  end if;

  insert into public.items (
    hospital_id, sku, name, generic_name, strength, dosage_form, category, unit,
    is_active, requires_prescription, is_controlled, reorder_level
  ) values (
    v_hospital_id, btrim(p_sku), btrim(p_name), nullif(btrim(p_generic_name), ''),
    nullif(btrim(p_strength), ''), nullif(btrim(p_dosage_form), ''),
    nullif(btrim(p_category), ''), coalesce(nullif(btrim(p_unit), ''), 'piece'),
    true, coalesce(p_requires_prescription, false), coalesce(p_is_controlled, false),
    greatest(coalesce(p_reorder_level, 0), 0)
  )
  returning id into v_item_id;

  return v_item_id;
end;
$$;

create or replace function public.receive_pharmacy_stock(
  p_item_id uuid,
  p_batch_no text,
  p_expiry_date date,
  p_quantity integer,
  p_cost_price_minor integer,
  p_sale_price_minor integer,
  p_currency char(3),
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_batch_id uuid;
  v_movement_id uuid;
begin
  if not (
    private.has_permission('pharmacy:create')
    or private.has_permission('inventory:create')
    or private.has_permission('inventory:update')
  ) then
    raise exception 'Not authorized';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be greater than zero';
  end if;
  if p_expiry_date is null or p_expiry_date < current_date then
    raise exception 'Expiry date must be today or later';
  end if;
  if coalesce(p_cost_price_minor, -1) < 0 or coalesce(p_sale_price_minor, -1) < 0 then
    raise exception 'Prices cannot be negative';
  end if;
  if not exists (
    select 1 from public.items
    where id = p_item_id and hospital_id = v_hospital_id and deleted_at is null
  ) then
    raise exception 'Item not found';
  end if;

  select id into v_batch_id
  from public.item_batches
  where hospital_id = v_hospital_id
    and item_id = p_item_id
    and batch_no = btrim(p_batch_no)
    and deleted_at is null
  limit 1;

  if v_batch_id is null then
    insert into public.item_batches (
      hospital_id, item_id, batch_no, expiry_date, cost_price_minor,
      sale_price_minor, currency, received_by
    ) values (
      v_hospital_id, p_item_id, btrim(p_batch_no), p_expiry_date,
      coalesce(p_cost_price_minor, 0), coalesce(p_sale_price_minor, 0),
      p_currency, auth.uid()
    )
    returning id into v_batch_id;
  end if;

  insert into public.stock_movements (
    hospital_id, item_id, batch_id, movement_type, quantity,
    reference_type, notes, created_by
  ) values (
    v_hospital_id, p_item_id, v_batch_id, 'in', p_quantity,
    'pharmacy_receive', nullif(btrim(p_notes), ''), auth.uid()
  )
  returning id into v_movement_id;

  return v_movement_id;
end;
$$;

create or replace function public.list_pharmacy_inventory(p_limit integer default 300)
returns table (
  id uuid,
  sku text,
  name text,
  generic_name text,
  strength text,
  dosage_form text,
  category text,
  unit text,
  is_active boolean,
  requires_prescription boolean,
  is_controlled boolean,
  reorder_level integer,
  stock integer,
  nearest_expiry date,
  sale_price_minor integer,
  cost_price_minor integer,
  currency char(3)
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.id,
    i.sku,
    i.name,
    i.generic_name,
    i.strength,
    i.dosage_form,
    i.category,
    i.unit,
    i.is_active,
    i.requires_prescription,
    i.is_controlled,
    i.reorder_level,
    coalesce(st.stock, 0)::integer,
    b.nearest_expiry,
    coalesce(b.sale_price_minor, 0),
    coalesce(b.cost_price_minor, 0),
    coalesce(b.currency, 'AFN'::char(3))
  from public.items i
  left join lateral (
    select coalesce(sum(sm.quantity), 0)::integer as stock
    from public.stock_movements sm
    where sm.hospital_id = i.hospital_id
      and sm.item_id = i.id
  ) st on true
  left join lateral (
    select
      min(ib.expiry_date) as nearest_expiry,
      (array_agg(ib.sale_price_minor order by ib.expiry_date asc))[1] as sale_price_minor,
      (array_agg(ib.cost_price_minor order by ib.expiry_date desc))[1] as cost_price_minor,
      (array_agg(ib.currency order by ib.expiry_date desc))[1] as currency
    from public.item_batches ib
    where ib.hospital_id = i.hospital_id
      and ib.item_id = i.id
      and ib.deleted_at is null
  ) b on true
  where i.hospital_id = private.current_hospital_id()
    and i.deleted_at is null
    and (
      private.has_permission('pharmacy:read')
      or private.has_permission('inventory:read')
    )
  order by i.name
  limit greatest(1, least(coalesce(p_limit, 300), 1000));
$$;

create or replace function public.list_pharmacy_prescriptions(p_limit integer default 200)
returns table (
  id uuid,
  patient_id uuid,
  patient_name text,
  patient_mrn text,
  provider_name text,
  status text,
  prescribed_at timestamptz,
  item_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    pr.id,
    pr.patient_id,
    pa.full_name,
    pa.mrn,
    coalesce(pf.full_name, 'Unknown provider'),
    pr.status,
    pr.prescribed_at,
    (select count(*)::integer from public.prescription_items pi where pi.prescription_id = pr.id)
  from public.prescriptions pr
  join public.patients pa
    on pa.id = pr.patient_id
   and pa.hospital_id = pr.hospital_id
  left join public.profiles pf
    on pf.user_id = pr.provider_id
   and pf.hospital_id = pr.hospital_id
  where pr.hospital_id = private.current_hospital_id()
    and pr.deleted_at is null
    and (
      private.has_permission('prescriptions:read')
      or private.has_permission('pharmacy:read')
    )
  order by pr.prescribed_at desc
  limit greatest(1, least(coalesce(p_limit, 200), 500));
$$;

create or replace function public.list_pharmacy_prescription_items(p_limit integer default 1000)
returns table (
  id uuid,
  prescription_id uuid,
  medication_name text,
  dosage text,
  frequency text,
  duration text,
  quantity integer,
  dispensed_quantity integer,
  instructions text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    pi.id,
    pi.prescription_id,
    pi.medication_name,
    pi.dosage,
    pi.frequency,
    pi.duration,
    coalesce(pi.quantity, 0),
    coalesce(sum(abs(sm.quantity)) filter (where d.id is not null), 0)::integer,
    pi.instructions
  from public.prescription_items pi
  left join public.dispensations d
    on d.prescription_item_id = pi.id
   and d.hospital_id = pi.hospital_id
   and d.deleted_at is null
  left join public.stock_movements sm
    on sm.id = d.stock_movement_id
   and sm.hospital_id = pi.hospital_id
  where pi.hospital_id = private.current_hospital_id()
    and (
      private.has_permission('prescriptions:read')
      or private.has_permission('pharmacy:read')
    )
  group by pi.id, pi.prescription_id, pi.medication_name, pi.dosage,
    pi.frequency, pi.duration, pi.quantity, pi.instructions, pi.created_at
  order by pi.created_at
  limit greatest(1, least(coalesce(p_limit, 1000), 2000));
$$;

create or replace function public.dispense_prescription_item(
  p_prescription_item_id uuid,
  p_quantity integer default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_prescription_id uuid;
  v_medication_name text;
  v_prescribed integer;
  v_dispensed integer;
  v_remaining integer;
  v_quantity integer;
  v_left integer;
  v_item_id uuid;
  v_batch record;
  v_take integer;
  v_movement_id uuid;
begin
  if not private.has_permission('pharmacy:create') then
    raise exception 'Not authorized';
  end if;

  select pi.prescription_id, pi.medication_name, coalesce(pi.quantity, 0)
  into v_prescription_id, v_medication_name, v_prescribed
  from public.prescription_items pi
  join public.prescriptions pr
    on pr.id = pi.prescription_id
   and pr.hospital_id = pi.hospital_id
  where pi.id = p_prescription_item_id
    and pi.hospital_id = v_hospital_id
    and pr.deleted_at is null;

  if v_prescription_id is null then
    raise exception 'Prescription item not found';
  end if;

  select coalesce(sum(abs(sm.quantity)), 0)::integer
  into v_dispensed
  from public.dispensations d
  join public.stock_movements sm
    on sm.id = d.stock_movement_id
   and sm.hospital_id = d.hospital_id
  where d.hospital_id = v_hospital_id
    and d.prescription_item_id = p_prescription_item_id
    and d.deleted_at is null;

  v_remaining := greatest(v_prescribed - v_dispensed, 0);
  if v_remaining = 0 then
    raise exception 'This prescription item is already dispensed';
  end if;

  v_quantity := least(coalesce(p_quantity, v_remaining), v_remaining);
  if v_quantity <= 0 then
    raise exception 'Quantity must be greater than zero';
  end if;

  select i.id into v_item_id
  from public.items i
  where i.hospital_id = v_hospital_id
    and i.deleted_at is null
    and lower(i.name) = lower(v_medication_name)
  order by i.is_active desc, i.created_at desc
  limit 1;

  if v_item_id is null then
    raise exception 'No catalog item matches %', v_medication_name;
  end if;

  v_left := v_quantity;

  for v_batch in
    select b.id, b.cost_price_minor,
      coalesce(sum(sm.quantity), 0)::integer as stock
    from public.item_batches b
    left join public.stock_movements sm
      on sm.batch_id = b.id
     and sm.hospital_id = b.hospital_id
    where b.hospital_id = v_hospital_id
      and b.item_id = v_item_id
      and b.deleted_at is null
      and b.expiry_date >= current_date
    group by b.id, b.cost_price_minor, b.expiry_date, b.created_at
    having coalesce(sum(sm.quantity), 0) > 0
    order by b.expiry_date asc, b.created_at asc
  loop
    v_take := least(v_left, v_batch.stock);

    insert into public.stock_movements (
      hospital_id, item_id, batch_id, movement_type, quantity,
      reference_type, reference_id, notes, created_by
    ) values (
      v_hospital_id, v_item_id, v_batch.id, 'out', -v_take,
      'prescription', v_prescription_id,
      'Dispensed ' || v_medication_name, auth.uid()
    )
    returning id into v_movement_id;

    insert into public.dispensations (
      hospital_id, prescription_id, prescription_item_id, stock_movement_id,
      dispensed_by, notes
    ) values (
      v_hospital_id, v_prescription_id, p_prescription_item_id, v_movement_id,
      auth.uid(), null
    );

    v_left := v_left - v_take;
    exit when v_left = 0;
  end loop;

  if v_left > 0 then
    raise exception 'Insufficient stock for %', v_medication_name;
  end if;

  if not exists (
    select 1
    from public.prescription_items pi
    where pi.prescription_id = v_prescription_id
      and coalesce(pi.quantity, 0) > (
        select coalesce(sum(abs(sm.quantity)), 0)::integer
        from public.dispensations d
        join public.stock_movements sm on sm.id = d.stock_movement_id
        where d.prescription_item_id = pi.id
          and d.deleted_at is null
      )
  ) then
    update public.prescriptions
    set status = 'completed'
    where id = v_prescription_id
      and hospital_id = v_hospital_id
      and status = 'active';
  end if;
end;
$$;

create or replace function public.create_pharmacy_sale(
  p_items jsonb,
  p_patient_id uuid default null,
  p_customer_name text default null,
  p_payment_method text default 'cash',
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
begin
  if not private.has_permission('pharmacy:create') then
    raise exception 'Not authorized';
  end if;

  if p_payment_method not in ('cash', 'card', 'insurance', 'other') then
    raise exception 'Invalid payment method';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one item to the sale';
  end if;
  if (
    select count(*) from jsonb_to_recordset(p_items) as x(item_id uuid, quantity integer)
  ) <> (
    select count(distinct x.item_id) from jsonb_to_recordset(p_items) as x(item_id uuid, quantity integer)
  ) then
    raise exception 'Duplicate items are not allowed';
  end if;
  if p_patient_id is not null and not exists (
    select 1 from public.patients
    where id = p_patient_id and hospital_id = v_hospital_id and deleted_at is null
  ) then
    raise exception 'Patient not found';
  end if;

  select currency into v_currency from public.hospitals where id = v_hospital_id;

  for v_line in
    select * from jsonb_to_recordset(p_items) as x(item_id uuid, quantity integer)
  loop
    if v_line.item_id is null or coalesce(v_line.quantity, 0) <= 0 then
      raise exception 'Each sale line needs an item and a positive quantity';
    end if;

    select i.id, i.name into v_item
    from public.items i
    where i.id = v_line.item_id
      and i.hospital_id = v_hospital_id
      and i.deleted_at is null
      and i.is_active;

    if v_item.id is null then
      raise exception 'Sale item not found';
    end if;

    select coalesce(sum(sm.quantity), 0)::integer into v_stock
    from public.stock_movements sm
    where sm.hospital_id = v_hospital_id and sm.item_id = v_item.id;

    if v_stock < v_line.quantity then
      raise exception 'Insufficient stock for %', v_item.name;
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

  v_discount := greatest(0, least(coalesce(p_discount_minor, 0), v_subtotal));
  v_total := v_subtotal - v_discount;
  v_receipt_no := 'PH-' || to_char(now(), 'YYYYMMDD') || '-' ||
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.pharmacy_sales (
    id, hospital_id, receipt_no, patient_id, customer_name, subtotal_minor,
    discount_minor, total_minor, currency, payment_method, notes, created_by
  ) values (
    v_sale_id, v_hospital_id, v_receipt_no, p_patient_id,
    nullif(btrim(p_customer_name), ''), v_subtotal, v_discount, v_total,
    v_currency, p_payment_method, nullif(btrim(p_notes), ''), auth.uid()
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
      raise exception 'Insufficient stock for %', v_item.name;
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

  return v_sale_id;
end;
$$;

create or replace function public.list_pharmacy_sales(p_limit integer default 100)
returns table (
  id uuid,
  receipt_no text,
  customer_name text,
  patient_id uuid,
  payment_method text,
  total_minor integer,
  currency char(3),
  item_count integer,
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
    coalesce(pa.full_name, s.customer_name, 'Walk-in customer'),
    s.patient_id,
    s.payment_method,
    s.total_minor,
    s.currency,
    count(si.id)::integer,
    s.created_at
  from public.pharmacy_sales s
  left join public.patients pa
    on pa.id = s.patient_id
   and pa.hospital_id = s.hospital_id
  left join public.pharmacy_sale_items si
    on si.sale_id = s.id
   and si.hospital_id = s.hospital_id
  where s.hospital_id = private.current_hospital_id()
    and private.has_permission('pharmacy:read')
  group by s.id, s.receipt_no, pa.full_name, s.customer_name, s.patient_id,
    s.payment_method, s.total_minor, s.currency, s.created_at
  order by s.created_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 500));
$$;

create or replace function public.list_pharmacy_suppliers(p_limit integer default 100)
returns table (
  id uuid,
  supplier_code text,
  name text,
  contact_name text,
  contact_email text,
  contact_phone text,
  is_active boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.supplier_code,
    s.name,
    s.contact_name,
    s.contact_email,
    s.contact_phone,
    s.is_active
  from public.suppliers s
  where s.hospital_id = private.current_hospital_id()
    and s.deleted_at is null
    and (
      private.has_permission('purchasing:read')
      or private.has_permission('suppliers:read')
    )
  order by s.name
  limit greatest(1, least(coalesce(p_limit, 100), 300));
$$;

revoke execute on function public.create_pharmacy_item(text, text, text, text, text, text, text, integer, boolean, boolean) from public, anon;
revoke execute on function public.receive_pharmacy_stock(uuid, text, date, integer, integer, integer, char, text) from public, anon;
revoke execute on function public.list_pharmacy_inventory(integer) from public, anon;
revoke execute on function public.list_pharmacy_prescriptions(integer) from public, anon;
revoke execute on function public.list_pharmacy_prescription_items(integer) from public, anon;
revoke execute on function public.dispense_prescription_item(uuid, integer) from public, anon;
revoke execute on function public.create_pharmacy_sale(jsonb, uuid, text, text, integer, text) from public, anon;
revoke execute on function public.list_pharmacy_sales(integer) from public, anon;
revoke execute on function public.list_pharmacy_suppliers(integer) from public, anon;

grant execute on function public.create_pharmacy_item(text, text, text, text, text, text, text, integer, boolean, boolean) to authenticated;
grant execute on function public.receive_pharmacy_stock(uuid, text, date, integer, integer, integer, char, text) to authenticated;
grant execute on function public.list_pharmacy_inventory(integer) to authenticated;
grant execute on function public.list_pharmacy_prescriptions(integer) to authenticated;
grant execute on function public.list_pharmacy_prescription_items(integer) to authenticated;
grant execute on function public.dispense_prescription_item(uuid, integer) to authenticated;
grant execute on function public.create_pharmacy_sale(jsonb, uuid, text, text, integer, text) to authenticated;
grant execute on function public.list_pharmacy_sales(integer) to authenticated;
grant execute on function public.list_pharmacy_suppliers(integer) to authenticated;
