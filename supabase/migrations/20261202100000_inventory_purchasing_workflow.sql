-- Inventory and purchasing workflow: item stock, transfers, suppliers, purchase
-- orders, goods receipts and supplier returns. Stock movements stay append-only;
-- corrections are new movements.

alter table public.items
  add column if not exists reorder_level integer not null default 0
    check (reorder_level >= 0);

alter table public.goods_receipts
  add column if not exists created_by uuid references auth.users (id),
  add column if not exists updated_by uuid references auth.users (id),
  add column if not exists location_id uuid references public.stock_locations (id);

alter table public.purchase_orders
  drop constraint if exists purchase_orders_status_check;
alter table public.purchase_orders
  add constraint purchase_orders_status_check check (
    status in (
      'draft', 'pending_approval', 'sent', 'approved',
      'partially_received', 'received', 'closed', 'cancelled'
    )
  );

alter table public.purchase_returns
  drop constraint if exists purchase_returns_status_check;
alter table public.purchase_returns
  add constraint purchase_returns_status_check check (
    status in ('draft', 'submitted', 'approved', 'completed', 'rejected', 'cancelled')
  );

-- Allow received quantities to advance while keeping the rest of the line frozen.
create or replace function private.prepare_po_line_row()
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
    new.purchase_order_id := old.purchase_order_id;
    new.item_id := old.item_id;
    new.description := old.description;
    new.quantity := old.quantity;
    new.unit_price_minor := old.unit_price_minor;
    new.line_total_minor := old.line_total_minor;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create table if not exists public.grn_lines (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  goods_receipt_id uuid not null references public.goods_receipts (id),
  po_line_id uuid not null references public.po_lines (id),
  item_id uuid not null references public.items (id),
  batch_id uuid not null references public.item_batches (id),
  quantity integer not null check (quantity > 0),
  unit_cost_minor integer not null check (unit_cost_minor >= 0),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id)
);

create index if not exists grn_lines_hospital_receipt_idx
  on public.grn_lines (hospital_id, goods_receipt_id);

create table if not exists public.purchase_return_lines (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  purchase_return_id uuid not null references public.purchase_returns (id),
  po_line_id uuid references public.po_lines (id),
  item_id uuid not null references public.items (id),
  batch_id uuid not null references public.item_batches (id),
  quantity integer not null check (quantity > 0),
  unit_cost_minor integer not null check (unit_cost_minor >= 0),
  line_total_minor integer not null check (line_total_minor >= 0),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id)
);

create index if not exists purchase_return_lines_hospital_return_idx
  on public.purchase_return_lines (hospital_id, purchase_return_id);

alter table public.grn_lines enable row level security;
alter table public.purchase_return_lines enable row level security;

drop policy if exists grn_lines_select on public.grn_lines;
create policy grn_lines_select on public.grn_lines
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('purchasing:read'))
    or (select private.has_permission('purchases:read'))
  )
);

drop policy if exists purchase_return_lines_select on public.purchase_return_lines;
create policy purchase_return_lines_select on public.purchase_return_lines
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('purchasing:read'))
    or (select private.has_permission('purchases:read'))
  )
);

revoke all on public.grn_lines from authenticated, anon;
revoke all on public.purchase_return_lines from authenticated, anon;
grant select on public.grn_lines to authenticated;
grant select on public.purchase_return_lines to authenticated;

-- Grant the hospital administrator the operational permissions the old seed did
-- not include, so every enabled module is usable by the administrator.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (values
  ('hospital_admin', 'inventory:create'),
  ('hospital_admin', 'inventory:update'),
  ('hospital_admin', 'inventory:adjust'),
  ('hospital_admin', 'purchases:create'),
  ('hospital_admin', 'suppliers:read'),
  ('hospital_admin', 'suppliers:create'),
  ('hospital_admin', 'suppliers:update'),
  ('hospital_admin', 'purchasing:create'),
  ('hospital_admin', 'purchasing:update')
) as grants(role_key, permission_key)
join public.roles r on r.key = grants.role_key
join public.permissions p on p.key = grants.permission_key
on conflict (role_id, permission_id) do nothing;

create or replace function public.create_inventory_item(
  p_sku text,
  p_name text,
  p_category text,
  p_unit text,
  p_reorder_level integer,
  p_description text default null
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
  if not (select private.has_permission('inventory:create')) then
    raise exception 'Not authorized';
  end if;
  if btrim(coalesce(p_sku, '')) = '' or btrim(coalesce(p_name, '')) = '' then
    raise exception 'SKU and name are required';
  end if;

  insert into public.items (
    hospital_id, sku, name, description, category, unit, reorder_level, is_active
  ) values (
    v_hospital_id, btrim(p_sku), btrim(p_name), nullif(btrim(p_description), ''),
    nullif(btrim(p_category), ''), coalesce(nullif(btrim(p_unit), ''), 'piece'),
    greatest(coalesce(p_reorder_level, 0), 0), true
  )
  returning id into v_item_id;

  return v_item_id;
end;
$$;

create or replace function public.receive_inventory_stock(
  p_item_id uuid,
  p_batch_no text,
  p_expiry_date date,
  p_quantity integer,
  p_cost_price_minor integer,
  p_sale_price_minor integer,
  p_currency char(3),
  p_location_id uuid,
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
    (select private.has_permission('inventory:create'))
    or (select private.has_permission('inventory:update'))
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
  if p_location_id is not null and not exists (
    select 1 from public.stock_locations
    where id = p_location_id and hospital_id = v_hospital_id and deleted_at is null
  ) then
    raise exception 'Location not found';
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
      v_hospital_id, p_item_id, btrim(p_batch_no), p_expiry_date, p_cost_price_minor,
      p_sale_price_minor, coalesce(p_currency, 'AFN'), auth.uid()
    )
    returning id into v_batch_id;
  end if;

  insert into public.stock_movements (
    hospital_id, item_id, batch_id, location_id, movement_type, quantity,
    reference_type, notes, created_by
  ) values (
    v_hospital_id, p_item_id, v_batch_id, p_location_id, 'in', p_quantity,
    'inventory_receive', nullif(btrim(p_notes), ''), auth.uid()
  )
  returning id into v_movement_id;

  return v_movement_id;
end;
$$;

create or replace function public.record_inventory_movement(
  p_item_id uuid,
  p_batch_id uuid,
  p_location_id uuid,
  p_movement_type text,
  p_quantity integer,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_delta integer;
  v_available integer;
  v_movement_id uuid;
begin
  if not (
    (select private.has_permission('inventory:update'))
    or (select private.has_permission('inventory:adjust'))
  ) then
    raise exception 'Not authorized';
  end if;
  if p_movement_type not in ('out', 'adjustment', 'expired', 'damaged') then
    raise exception 'Invalid movement type';
  end if;
  if p_quantity is null or p_quantity = 0 then
    raise exception 'Quantity cannot be zero';
  end if;

  v_delta := case
    when p_movement_type = 'adjustment' then p_quantity
    else -abs(p_quantity)
  end;

  if not exists (
    select 1 from public.item_batches
    where id = p_batch_id and hospital_id = v_hospital_id
      and item_id = p_item_id and deleted_at is null
  ) then
    raise exception 'Batch not found';
  end if;
  if p_location_id is not null and not exists (
    select 1 from public.stock_locations
    where id = p_location_id and hospital_id = v_hospital_id and deleted_at is null
  ) then
    raise exception 'Location not found';
  end if;

  select coalesce(sum(quantity), 0) into v_available
  from public.stock_movements
  where hospital_id = v_hospital_id and batch_id = p_batch_id
    and (p_location_id is null or location_id = p_location_id);

  if v_available + v_delta < 0 then
    raise exception 'Not enough stock for this movement';
  end if;

  insert into public.stock_movements (
    hospital_id, item_id, batch_id, location_id, movement_type, quantity,
    reference_type, notes, created_by
  ) values (
    v_hospital_id, p_item_id, p_batch_id, p_location_id, p_movement_type, v_delta,
    'inventory_adjustment', nullif(btrim(p_notes), ''), auth.uid()
  )
  returning id into v_movement_id;

  return v_movement_id;
end;
$$;

create or replace function public.transfer_inventory_stock(
  p_item_id uuid,
  p_batch_id uuid,
  p_from_location_id uuid,
  p_to_location_id uuid,
  p_quantity integer,
  p_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_available integer;
  v_reference_id uuid := gen_random_uuid();
begin
  if not (
    (select private.has_permission('inventory:update'))
    or (select private.has_permission('inventory:adjust'))
  ) then
    raise exception 'Not authorized';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be greater than zero';
  end if;
  if p_from_location_id is null or p_to_location_id is null
    or p_from_location_id = p_to_location_id then
    raise exception 'Choose two different locations';
  end if;
  if not exists (
    select 1 from public.item_batches
    where id = p_batch_id and hospital_id = v_hospital_id
      and item_id = p_item_id and deleted_at is null
  ) then
    raise exception 'Batch not found';
  end if;
  if not exists (
    select 1 from public.stock_locations
    where id = p_from_location_id and hospital_id = v_hospital_id and deleted_at is null
  ) or not exists (
    select 1 from public.stock_locations
    where id = p_to_location_id and hospital_id = v_hospital_id and deleted_at is null
  ) then
    raise exception 'Location not found';
  end if;

  select coalesce(sum(quantity), 0) into v_available
  from public.stock_movements
  where hospital_id = v_hospital_id and batch_id = p_batch_id
    and location_id = p_from_location_id;

  if v_available < p_quantity then
    raise exception 'Not enough stock at the source location';
  end if;

  insert into public.stock_movements (
    hospital_id, item_id, batch_id, location_id, movement_type, quantity,
    reference_type, reference_id, notes, created_by
  ) values
    (
      v_hospital_id, p_item_id, p_batch_id, p_from_location_id, 'out', -p_quantity,
      'inventory_transfer', v_reference_id, nullif(btrim(p_notes), ''), auth.uid()
    ),
    (
      v_hospital_id, p_item_id, p_batch_id, p_to_location_id, 'in', p_quantity,
      'inventory_transfer', v_reference_id, nullif(btrim(p_notes), ''), auth.uid()
    );
end;
$$;

create or replace function public.create_purchase_order(
  p_supplier_id uuid,
  p_lines jsonb,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_po_id uuid;
  v_po_no text;
  v_sequence bigint;
  v_line record;
  v_subtotal integer := 0;
begin
  if not (
    (select private.has_permission('purchasing:create'))
    or (select private.has_permission('purchases:create'))
  ) then
    raise exception 'Not authorized';
  end if;
  if not exists (
    select 1 from public.suppliers
    where id = p_supplier_id and hospital_id = v_hospital_id and deleted_at is null
  ) then
    raise exception 'Supplier not found';
  end if;
  if coalesce(jsonb_array_length(p_lines), 0) = 0 then
    raise exception 'Add at least one line';
  end if;

  for v_line in
    select * from jsonb_to_recordset(p_lines) as x(
      item_id uuid, description text, quantity integer, unit_price_minor integer
    )
  loop
    if btrim(coalesce(v_line.description, '')) = '' then
      raise exception 'Line description is required';
    end if;
    if coalesce(v_line.quantity, 0) <= 0 then
      raise exception 'Line quantity must be greater than zero';
    end if;
    if coalesce(v_line.unit_price_minor, -1) < 0 then
      raise exception 'Unit price cannot be negative';
    end if;
    if v_line.item_id is not null and not exists (
      select 1 from public.items
      where id = v_line.item_id and hospital_id = v_hospital_id and deleted_at is null
    ) then
      raise exception 'Item not found';
    end if;
    v_subtotal := v_subtotal + (v_line.quantity * v_line.unit_price_minor);
  end loop;

  insert into public.hospital_counters (hospital_id, name, next_value)
  values (v_hospital_id, 'po', 2)
  on conflict (hospital_id, name)
  do update set next_value = public.hospital_counters.next_value + 1
  returning next_value - 1 into v_sequence;

  v_po_no := 'PO-' || to_char(current_date, 'YYYYMMDD') || '-' || lpad(v_sequence::text, 4, '0');

  insert into public.purchase_orders (
    hospital_id, supplier_id, po_no, status, subtotal_minor, tax_minor,
    total_minor, currency, notes
  ) values (
    v_hospital_id, p_supplier_id, v_po_no, 'draft', v_subtotal, 0,
    v_subtotal, (select currency from public.hospitals where id = v_hospital_id),
    nullif(btrim(p_notes), '')
  )
  returning id into v_po_id;

  for v_line in
    select * from jsonb_to_recordset(p_lines) as x(
      item_id uuid, description text, quantity integer, unit_price_minor integer
    )
  loop
    insert into public.po_lines (
      hospital_id, purchase_order_id, item_id, description, quantity,
      unit_price_minor, line_total_minor
    ) values (
      v_hospital_id, v_po_id, v_line.item_id, btrim(v_line.description),
      v_line.quantity, v_line.unit_price_minor,
      v_line.quantity * v_line.unit_price_minor
    );
  end loop;

  return v_po_id;
end;
$$;

create or replace function public.approve_purchase_order(p_purchase_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_order public.purchase_orders%rowtype;
begin
  if not (
    (select private.has_permission('purchasing:update'))
    or (select private.has_permission('purchases:approve'))
  ) then
    raise exception 'Not authorized';
  end if;

  select * into v_order
  from public.purchase_orders
  where id = p_purchase_order_id and hospital_id = v_hospital_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Purchase order not found';
  end if;
  if v_order.status not in ('draft', 'pending_approval', 'sent') then
    raise exception 'This purchase order cannot be approved';
  end if;
  if v_order.created_by = auth.uid() then
    raise exception 'The creator cannot approve their own purchase order';
  end if;

  update public.purchase_orders
  set status = 'approved'
  where id = p_purchase_order_id;
end;
$$;

create or replace function public.cancel_purchase_order(
  p_purchase_order_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
begin
  if not (
    (select private.has_permission('purchasing:update'))
    or (select private.has_permission('purchases:approve'))
  ) then
    raise exception 'Not authorized';
  end if;

  update public.purchase_orders
  set status = 'cancelled',
      notes = concat_ws(' ', notes, nullif(btrim(p_reason), ''))
  where id = p_purchase_order_id
    and hospital_id = v_hospital_id
    and status in ('draft', 'pending_approval', 'sent', 'approved')
    and deleted_at is null;

  if not found then
    raise exception 'This purchase order cannot be cancelled';
  end if;
end;
$$;

create or replace function public.receive_purchase_order(
  p_purchase_order_id uuid,
  p_lines jsonb,
  p_location_id uuid default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_order public.purchase_orders%rowtype;
  v_receipt_id uuid;
  v_receipt_no text;
  v_sequence bigint;
  v_line record;
  v_po_line public.po_lines%rowtype;
  v_batch_id uuid;
  v_amount integer := 0;
  v_all_received boolean;
begin
  if not (
    (select private.has_permission('purchasing:create'))
    or (select private.has_permission('purchasing:update'))
    or (select private.has_permission('purchases:create'))
  ) then
    raise exception 'Not authorized';
  end if;

  select * into v_order
  from public.purchase_orders
  where id = p_purchase_order_id and hospital_id = v_hospital_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Purchase order not found';
  end if;
  if v_order.status not in ('approved', 'partially_received') then
    raise exception 'This purchase order is not ready to receive';
  end if;
  if coalesce(jsonb_array_length(p_lines), 0) = 0 then
    raise exception 'Add at least one receipt line';
  end if;
  if p_location_id is not null and not exists (
    select 1 from public.stock_locations
    where id = p_location_id and hospital_id = v_hospital_id and deleted_at is null
  ) then
    raise exception 'Location not found';
  end if;

  insert into public.hospital_counters (hospital_id, name, next_value)
  values (v_hospital_id, 'grn', 2)
  on conflict (hospital_id, name)
  do update set next_value = public.hospital_counters.next_value + 1
  returning next_value - 1 into v_sequence;

  v_receipt_no := 'GRN-' || to_char(current_date, 'YYYYMMDD') || '-' || lpad(v_sequence::text, 4, '0');

  insert into public.goods_receipts (
    hospital_id, purchase_order_id, receipt_no, received_by, location_id, notes
  ) values (
    v_hospital_id, p_purchase_order_id, v_receipt_no, auth.uid(), p_location_id,
    nullif(btrim(p_notes), '')
  )
  returning id into v_receipt_id;

  for v_line in
    select * from jsonb_to_recordset(p_lines) as x(
      po_line_id uuid, quantity integer, batch_no text,
      expiry_date date, unit_cost_minor integer
    )
  loop
    select * into v_po_line
    from public.po_lines
    where id = v_line.po_line_id and hospital_id = v_hospital_id
      and purchase_order_id = p_purchase_order_id
    for update;

    if not found then
      raise exception 'Purchase order line not found';
    end if;
    if v_po_line.item_id is null then
      raise exception 'Link the purchase order line to an item before receiving it';
    end if;
    if coalesce(v_line.quantity, 0) <= 0 then
      raise exception 'Received quantity must be greater than zero';
    end if;
    if v_po_line.received_quantity + v_line.quantity > v_po_line.quantity then
      raise exception 'Received quantity exceeds the ordered quantity';
    end if;
    if btrim(coalesce(v_line.batch_no, '')) = '' then
      raise exception 'Batch number is required';
    end if;
    if v_line.expiry_date is null or v_line.expiry_date < current_date then
      raise exception 'Expiry date must be today or later';
    end if;

    select id into v_batch_id
    from public.item_batches
    where hospital_id = v_hospital_id and item_id = v_po_line.item_id
      and batch_no = btrim(v_line.batch_no) and deleted_at is null
    limit 1;

    if v_batch_id is null then
      insert into public.item_batches (
        hospital_id, item_id, batch_no, expiry_date, cost_price_minor,
        sale_price_minor, currency, received_by
      ) values (
        v_hospital_id, v_po_line.item_id, btrim(v_line.batch_no), v_line.expiry_date,
        coalesce(v_line.unit_cost_minor, v_po_line.unit_price_minor),
        coalesce(v_line.unit_cost_minor, v_po_line.unit_price_minor),
        v_order.currency, auth.uid()
      )
      returning id into v_batch_id;
    end if;

    insert into public.stock_movements (
      hospital_id, item_id, batch_id, location_id, movement_type, quantity,
      reference_type, reference_id, notes, created_by
    ) values (
      v_hospital_id, v_po_line.item_id, v_batch_id, p_location_id, 'in',
      v_line.quantity, 'goods_receipt', v_receipt_id, v_receipt_no, auth.uid()
    );

    insert into public.grn_lines (
      hospital_id, goods_receipt_id, po_line_id, item_id, batch_id, quantity,
      unit_cost_minor, created_by
    ) values (
      v_hospital_id, v_receipt_id, v_po_line.id, v_po_line.item_id, v_batch_id,
      v_line.quantity, coalesce(v_line.unit_cost_minor, v_po_line.unit_price_minor),
      auth.uid()
    );

    update public.po_lines
    set received_quantity = received_quantity + v_line.quantity
    where id = v_po_line.id;

    v_amount := v_amount + (
      v_line.quantity * coalesce(v_line.unit_cost_minor, v_po_line.unit_price_minor)
    );
  end loop;

  select not exists (
    select 1 from public.po_lines
    where purchase_order_id = p_purchase_order_id and received_quantity < quantity
  ) into v_all_received;

  update public.purchase_orders
  set status = case when v_all_received then 'received' else 'partially_received' end,
      received_at = case when v_all_received then now() else received_at end
  where id = p_purchase_order_id;

  insert into public.supplier_ledger (
    hospital_id, supplier_id, reference_type, reference_id, amount_minor,
    currency, description, created_by
  ) values (
    v_hospital_id, v_order.supplier_id, 'goods_receipt', v_receipt_id, v_amount,
    v_order.currency, v_receipt_no, auth.uid()
  );

  return v_receipt_id;
end;
$$;

create or replace function public.create_purchase_return(
  p_purchase_order_id uuid,
  p_goods_receipt_id uuid,
  p_reason text,
  p_lines jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_return_id uuid;
  v_return_no text;
  v_sequence bigint;
  v_line record;
  v_amount integer := 0;
begin
  if not (
    (select private.has_permission('purchasing:create'))
    or (select private.has_permission('purchasing:update'))
    or (select private.has_permission('purchases:create'))
  ) then
    raise exception 'Not authorized';
  end if;
  if btrim(coalesce(p_reason, '')) = '' then
    raise exception 'Enter a reason';
  end if;
  if not exists (
    select 1 from public.purchase_orders
    where id = p_purchase_order_id and hospital_id = v_hospital_id and deleted_at is null
  ) then
    raise exception 'Purchase order not found';
  end if;
  if p_goods_receipt_id is not null and not exists (
    select 1 from public.goods_receipts
    where id = p_goods_receipt_id and hospital_id = v_hospital_id
      and purchase_order_id = p_purchase_order_id and deleted_at is null
  ) then
    raise exception 'Goods receipt not found';
  end if;
  if coalesce(jsonb_array_length(p_lines), 0) = 0 then
    raise exception 'Add at least one return line';
  end if;

  for v_line in
    select * from jsonb_to_recordset(p_lines) as x(
      po_line_id uuid, item_id uuid, batch_id uuid, quantity integer,
      unit_cost_minor integer
    )
  loop
    if coalesce(v_line.quantity, 0) <= 0 then
      raise exception 'Return quantity must be greater than zero';
    end if;
    if coalesce(v_line.unit_cost_minor, -1) < 0 then
      raise exception 'Unit cost cannot be negative';
    end if;
    if not exists (
      select 1 from public.item_batches
      where id = v_line.batch_id and hospital_id = v_hospital_id
        and item_id = v_line.item_id and deleted_at is null
    ) then
      raise exception 'Batch not found';
    end if;
    v_amount := v_amount + (v_line.quantity * v_line.unit_cost_minor);
  end loop;

  if v_amount <= 0 then
    raise exception 'Return total must be greater than zero';
  end if;

  insert into public.hospital_counters (hospital_id, name, next_value)
  values (v_hospital_id, 'purchase_return', 2)
  on conflict (hospital_id, name)
  do update set next_value = public.hospital_counters.next_value + 1
  returning next_value - 1 into v_sequence;

  v_return_no := 'PR-' || to_char(current_date, 'YYYYMMDD') || '-' || lpad(v_sequence::text, 4, '0');

  insert into public.purchase_returns (
    hospital_id, purchase_order_id, goods_receipt_id, return_no, status,
    reason, amount_minor, currency
  ) values (
    v_hospital_id, p_purchase_order_id, p_goods_receipt_id, v_return_no, 'draft',
    btrim(p_reason), v_amount, (select currency from public.hospitals where id = v_hospital_id)
  )
  returning id into v_return_id;

  for v_line in
    select * from jsonb_to_recordset(p_lines) as x(
      po_line_id uuid, item_id uuid, batch_id uuid, quantity integer,
      unit_cost_minor integer
    )
  loop
    insert into public.purchase_return_lines (
      hospital_id, purchase_return_id, po_line_id, item_id, batch_id, quantity,
      unit_cost_minor, line_total_minor, created_by
    ) values (
      v_hospital_id, v_return_id, v_line.po_line_id, v_line.item_id, v_line.batch_id,
      v_line.quantity, v_line.unit_cost_minor,
      v_line.quantity * v_line.unit_cost_minor, auth.uid()
    );
  end loop;

  return v_return_id;
end;
$$;

create or replace function public.approve_purchase_return(p_purchase_return_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
begin
  if not (
    (select private.has_permission('purchasing:update'))
    or (select private.has_permission('purchases:approve'))
  ) then
    raise exception 'Not authorized';
  end if;

  update public.purchase_returns
  set status = 'approved'
  where id = p_purchase_return_id
    and hospital_id = v_hospital_id
    and status = 'draft'
    and deleted_at is null;

  if not found then
    raise exception 'This return cannot be approved';
  end if;
end;
$$;

create or replace function public.complete_purchase_return(p_purchase_return_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_return public.purchase_returns%rowtype;
  v_line record;
  v_available integer;
begin
  if not (
    (select private.has_permission('purchasing:update'))
    or (select private.has_permission('purchases:approve'))
  ) then
    raise exception 'Not authorized';
  end if;

  select * into v_return
  from public.purchase_returns
  where id = p_purchase_return_id and hospital_id = v_hospital_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Purchase return not found';
  end if;
  if v_return.status <> 'approved' then
    raise exception 'Approve the return before completing it';
  end if;

  for v_line in
    select * from public.purchase_return_lines
    where purchase_return_id = p_purchase_return_id
  loop
    select coalesce(sum(quantity), 0) into v_available
    from public.stock_movements
    where hospital_id = v_hospital_id and batch_id = v_line.batch_id;

    if v_available < v_line.quantity then
      raise exception 'Not enough stock to complete this return';
    end if;

    insert into public.stock_movements (
      hospital_id, item_id, batch_id, movement_type, quantity,
      reference_type, reference_id, notes, created_by
    ) values (
      v_hospital_id, v_line.item_id, v_line.batch_id, 'out', -v_line.quantity,
      'purchase_return', p_purchase_return_id, v_return.return_no, auth.uid()
    );
  end loop;

  update public.purchase_returns
  set status = 'completed'
  where id = p_purchase_return_id;

  insert into public.supplier_ledger (
    hospital_id, supplier_id, reference_type, reference_id, amount_minor,
    currency, description, created_by
  ) values (
    v_hospital_id, (select supplier_id from public.purchase_orders where id = v_return.purchase_order_id),
    'purchase_return', p_purchase_return_id, -v_return.amount_minor,
    v_return.currency, v_return.return_no, auth.uid()
  );
end;
$$;

grant execute on function public.create_inventory_item(text, text, text, text, integer, text) to authenticated;
grant execute on function public.receive_inventory_stock(uuid, text, date, integer, integer, integer, char, uuid, text) to authenticated;
grant execute on function public.record_inventory_movement(uuid, uuid, uuid, text, integer, text) to authenticated;
grant execute on function public.transfer_inventory_stock(uuid, uuid, uuid, uuid, integer, text) to authenticated;
grant execute on function public.create_purchase_order(uuid, jsonb, text) to authenticated;
grant execute on function public.approve_purchase_order(uuid) to authenticated;
grant execute on function public.cancel_purchase_order(uuid, text) to authenticated;
grant execute on function public.receive_purchase_order(uuid, jsonb, uuid, text) to authenticated;
grant execute on function public.create_purchase_return(uuid, uuid, text, jsonb) to authenticated;
grant execute on function public.approve_purchase_return(uuid) to authenticated;
grant execute on function public.complete_purchase_return(uuid) to authenticated;
