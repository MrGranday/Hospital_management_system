insert into public.expense_categories (hospital_id, name)
select h.id, 'General'
from public.hospitals h
where not exists (
  select 1
  from public.expense_categories ec
  where ec.hospital_id = h.id
);

create or replace function private.sync_paid_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    update public.prescriptions
       set status = 'ready'
     where hospital_id = new.hospital_id
       and invoice_id = new.id
       and status = 'waiting_payment';

    update public.lab_orders
       set status = 'new'
     where hospital_id = new.hospital_id
       and invoice_id = new.id
       and status = 'waiting_payment';

    update public.pharmacy_sales
       set status = 'paid'
     where hospital_id = new.hospital_id
       and invoice_id = new.id
       and status = 'waiting_payment';
  end if;

  return new;
end;
$$;

drop trigger if exists invoices_sync_paid_orders on public.invoices;
create trigger invoices_sync_paid_orders
after update of status on public.invoices
for each row execute function private.sync_paid_order_status();

revoke execute on function private.sync_paid_order_status() from public, anon, authenticated;

alter table public.lab_order_items
  add column if not exists result_by uuid,
  add column if not exists result_at timestamptz;

alter table public.lab_order_items
  drop constraint if exists lab_order_items_result_by_fk,
  add constraint lab_order_items_result_by_fk
  foreign key (result_by, hospital_id)
  references public.profiles (user_id, hospital_id);

alter table public.hospitals
  drop constraint if exists hospitals_logo_path_tenant_check,
  add constraint hospitals_logo_path_tenant_check check (
    logo_path is null
    or (
      logo_path ~ ('^' || id::text || '/[A-Za-z0-9._-]+$')
      and position('..' in logo_path) = 0
    )
  );

create or replace function public.receive_stock_batch(
  p_hospital_id uuid,
  p_item_id uuid,
  p_quantity integer,
  p_expiry_date date,
  p_purchase_price_minor integer,
  p_supplier_name text,
  p_actor_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch_id uuid;
  v_supplier text := coalesce(btrim(p_supplier_name), '');
begin
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be greater than zero.';
  end if;
  if p_purchase_price_minor is null or p_purchase_price_minor < 0 then
    raise exception 'Purchase price cannot be negative.';
  end if;
  if p_expiry_date is null then
    raise exception 'Expiry date is required.';
  end if;
  if p_actor_user_id is null or not exists (
    select 1
    from public.profiles
    where user_id = p_actor_user_id
      and hospital_id = p_hospital_id
      and is_active
  ) then
    raise exception 'Active hospital user is required.';
  end if;

  perform 1
  from public.items
  where id = p_item_id
    and hospital_id = p_hospital_id
  for update;

  if not found then
    raise exception 'Medicine not found in this hospital.';
  end if;

  insert into public.item_batches (
    hospital_id,
    item_id,
    quantity,
    expiry_date,
    purchase_price_minor,
    supplier_name,
    created_by
  ) values (
    p_hospital_id,
    p_item_id,
    p_quantity,
    p_expiry_date,
    p_purchase_price_minor,
    v_supplier,
    p_actor_user_id
  ) returning id into v_batch_id;

  insert into public.stock_movements (
    hospital_id,
    item_id,
    batch_id,
    quantity_change,
    movement_type,
    note,
    created_by
  ) values (
    p_hospital_id,
    p_item_id,
    v_batch_id,
    p_quantity,
    'receive',
    case when v_supplier <> '' then 'Supplier: ' || v_supplier else 'Stock received' end,
    p_actor_user_id
  );

  return jsonb_build_object('batch_id', v_batch_id);
end;
$$;

revoke execute on function public.receive_stock_batch(uuid, uuid, integer, date, integer, text, uuid) from public, anon, authenticated;
grant execute on function public.receive_stock_batch(uuid, uuid, integer, date, integer, text, uuid) to service_role;

create or replace function private.write_audit_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb;
  v_old jsonb;
  v_hospital uuid;
  v_record_id text;
  v_actor uuid;
  v_actor_role text;
  v_headers text;
begin
  if tg_op = 'INSERT' then
    v_row := to_jsonb(new);
  elsif tg_op = 'UPDATE' then
    v_row := to_jsonb(new);
    v_old := to_jsonb(old);
  else
    v_row := to_jsonb(old);
    v_old := to_jsonb(old);
  end if;

  v_hospital := nullif(v_row ->> 'hospital_id', '')::uuid;
  v_record_id := coalesce(v_row ->> 'id', v_row ->> 'user_id');

  v_actor := auth.uid();
  if v_actor is null then
    begin
      v_headers := current_setting('request.headers', true);
      if v_headers is not null and btrim(v_headers) <> '' then
        v_actor := nullif((v_headers::jsonb) ->> 'x-audit-actor-id', '')::uuid;
      end if;
    exception when others then
      v_actor := null;
    end;
  end if;
  if v_actor is not null and not exists (
    select 1
    from public.profiles p
    where p.user_id = v_actor
      and (p.hospital_id = v_hospital or p.role = 'super_admin')
  ) then
    v_actor := null;
  end if;
  if v_actor is null and tg_op = 'INSERT' then
    v_actor := nullif(v_row ->> 'created_by', '')::uuid;
  end if;

  if v_actor is not null then
    select p.role
      into v_actor_role
      from public.profiles p
     where p.user_id = v_actor
       and p.hospital_id = v_hospital
     limit 1;
  end if;
  v_actor_role := coalesce(v_actor_role, auth.jwt() -> 'app_metadata' ->> 'role');

  if v_hospital is not null then
    insert into audit.events (
      hospital_id, actor_id, actor_role, action, table_name, record_id, before, after
    ) values (
      v_hospital,
      v_actor,
      v_actor_role,
      tg_op,
      tg_table_schema || '.' || tg_table_name,
      v_record_id,
      case when tg_op = 'UPDATE' then v_old else null end,
      case when tg_op = 'DELETE' then null else v_row end
    );
  end if;

  return coalesce(new, old);
end;
$$;

revoke execute on function private.write_audit_event() from public, anon, authenticated;
