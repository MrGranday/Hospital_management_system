-- Transactional operations for billing, dispensing, stock and bed assignment.

create or replace function private.deduct_stock_line(
  p_hospital_id uuid,
  p_item_id uuid,
  p_quantity integer,
  p_movement_type text,
  p_note text,
  p_actor_user_id uuid,
  p_today date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch record;
  v_remaining integer := p_quantity;
  v_take integer;
  v_available integer;
  v_first_batch uuid;
begin
  if p_quantity <= 0 then
    raise exception 'Quantity must be greater than zero.';
  end if;

  select coalesce(sum(quantity), 0)
    into v_available
    from public.item_batches
   where hospital_id = p_hospital_id
     and item_id = p_item_id
     and quantity > 0
     and expiry_date >= p_today;

  if v_available < p_quantity then
    raise exception using
      message = format(
        'Insufficient non-expired stock (available: %s, needed: %s). Expired batches are blocked.',
        v_available,
        p_quantity
      ),
      errcode = 'P0001';
  end if;

  for v_batch in
    select id, quantity
      from public.item_batches
     where hospital_id = p_hospital_id
       and item_id = p_item_id
       and quantity > 0
       and expiry_date >= p_today
     order by expiry_date asc, id asc
     for update
  loop
    exit when v_remaining <= 0;
    v_take := least(v_batch.quantity, v_remaining);
    if v_take > 0 then
      if v_first_batch is null then
        v_first_batch := v_batch.id;
      end if;

      update public.item_batches
         set quantity = quantity - v_take
       where id = v_batch.id
         and hospital_id = p_hospital_id;

      insert into public.stock_movements (
        hospital_id, item_id, batch_id, quantity_change, movement_type, note, created_by
      ) values (
        p_hospital_id,
        p_item_id,
        v_batch.id,
        -v_take,
        p_movement_type,
        coalesce(p_note, ''),
        p_actor_user_id
      );

      v_remaining := v_remaining - v_take;
    end if;
  end loop;

  if v_remaining > 0 then
    raise exception 'Insufficient non-expired stock. Expired batches are blocked.';
  end if;

  return v_first_batch;
end;
$$;

create or replace function public.collect_invoice_payment(
  p_hospital_id uuid,
  p_invoice_id uuid,
  p_actor_user_id uuid,
  p_amount_minor integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv record;
  v_balance integer;
  v_new_paid integer;
  v_new_status text;
begin
  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception 'Amount must be greater than zero.';
  end if;

  select id, total_minor, discount_minor, paid_minor, status
    into v_inv
    from public.invoices
   where id = p_invoice_id
     and hospital_id = p_hospital_id
   for update;

  if not found then
    raise exception 'Bill not found.';
  end if;
  if v_inv.status = 'cancelled' then
    raise exception 'Bill is cancelled.';
  end if;

  v_balance := v_inv.total_minor - v_inv.discount_minor - v_inv.paid_minor;
  if v_balance <= 0 then
    raise exception 'Bill is already paid in full.';
  end if;
  if p_amount_minor > v_balance then
    raise exception using
      message = format('Amount exceeds remaining balance (%s AFN).', v_balance),
      errcode = 'P0001';
  end if;

  v_new_paid := v_inv.paid_minor + p_amount_minor;
  v_new_status := case
    when v_inv.total_minor - v_inv.discount_minor <= 0 then 'paid'
    when v_new_paid >= v_inv.total_minor - v_inv.discount_minor then 'paid'
    when v_new_paid > 0 then 'partial'
    else 'unpaid'
  end;

  update public.invoices
     set paid_minor = v_new_paid,
         status = v_new_status
   where id = v_inv.id
     and hospital_id = p_hospital_id;

  insert into public.payments (
    hospital_id, invoice_id, amount_minor, cashier_id, created_by
  ) values (
    p_hospital_id, v_inv.id, p_amount_minor, p_actor_user_id, p_actor_user_id
  );

  return jsonb_build_object(
    'invoice_id', v_inv.id,
    'new_paid_minor', v_new_paid,
    'new_status', v_new_status
  );
end;
$$;

create or replace function public.dispense_prescription_stock(
  p_hospital_id uuid,
  p_prescription_id uuid,
  p_actor_user_id uuid,
  p_today date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rx record;
  v_inv record;
  v_item record;
  v_first_batch uuid;
  v_pending_count integer := 0;
  v_has_admission boolean := false;
begin
  select id, visit_id, invoice_id, status
    into v_rx
    from public.prescriptions
   where id = p_prescription_id
     and hospital_id = p_hospital_id
   for update;

  if not found then
    raise exception 'Prescription not found.';
  end if;
  if v_rx.status = 'cancelled' then
    raise exception 'Prescription was cancelled.';
  end if;
  if v_rx.status = 'dispensed' then
    raise exception 'Already dispensed.';
  end if;

  if v_rx.invoice_id is not null then
    select status
      into v_inv
      from public.invoices
     where id = v_rx.invoice_id
       and hospital_id = p_hospital_id;
    if not found then
      raise exception 'Prescription bill not found.';
    end if;
    if v_inv.status = 'cancelled' then
      raise exception 'Prescription bill was cancelled.';
    end if;

    select exists (
      select 1
        from public.admissions
       where visit_id = v_rx.visit_id
         and hospital_id = p_hospital_id
         and discharged_at is null
    ) into v_has_admission;

    if v_inv.status <> 'paid' and not v_has_admission then
      raise exception 'Patient must pay at cashier before dispensing.';
    end if;
  end if;

  for v_item in
    select id, medicine_id, medicine_name, quantity
      from public.prescription_items
     where prescription_id = v_rx.id
       and hospital_id = p_hospital_id
       and status = 'pending'
     order by created_at asc, id asc
     for update
  loop
    v_pending_count := v_pending_count + 1;
    if v_item.medicine_id is not null then
      begin
        v_first_batch := private.deduct_stock_line(
          p_hospital_id,
          v_item.medicine_id,
          v_item.quantity,
          'dispense',
          'Rx ' || v_rx.id::text,
          p_actor_user_id,
          p_today
        );
      exception when others then
        raise exception using
          message = format('%s (%s)', sqlerrm, v_item.medicine_name),
          errcode = 'P0001';
      end;

      insert into public.dispensations (
        hospital_id,
        prescription_id,
        prescription_item_id,
        batch_id,
        quantity,
        created_by
      ) values (
        p_hospital_id,
        v_rx.id,
        v_item.id,
        v_first_batch,
        v_item.quantity,
        p_actor_user_id
      );
    end if;

    update public.prescription_items
       set status = 'dispensed'
     where id = v_item.id
       and hospital_id = p_hospital_id;
  end loop;

  if v_pending_count = 0 then
    raise exception 'Prescription has no pending items to dispense.';
  end if;

  update public.prescriptions
     set status = 'dispensed'
   where id = v_rx.id
     and hospital_id = p_hospital_id;

  return jsonb_build_object('ok', true, 'items_dispensed', v_pending_count);
end;
$$;

create or replace function public.handover_walk_in_sale(
  p_hospital_id uuid,
  p_sale_id uuid,
  p_actor_user_id uuid,
  p_today date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sale record;
  v_inv record;
  v_item record;
  v_first_batch uuid;
  v_item_count integer := 0;
begin
  select id, invoice_id, status
    into v_sale
    from public.pharmacy_sales
   where id = p_sale_id
     and hospital_id = p_hospital_id
   for update;

  if not found then
    raise exception 'Sale not found.';
  end if;
  if v_sale.status = 'cancelled' then
    raise exception 'Sale was cancelled.';
  end if;
  if v_sale.status = 'handed_over' then
    raise exception 'Already handed over.';
  end if;

  if v_sale.invoice_id is not null then
    select status
      into v_inv
      from public.invoices
     where id = v_sale.invoice_id
       and hospital_id = p_hospital_id;
    if not found then
      raise exception 'Sale bill not found.';
    end if;
    if v_inv.status <> 'paid' then
      raise exception 'Customer must pay at cashier before handover.';
    end if;
  end if;

  for v_item in
    select id, item_id, quantity
      from public.pharmacy_sale_items
     where sale_id = v_sale.id
       and hospital_id = p_hospital_id
     order by created_at asc, id asc
     for update
  loop
    v_item_count := v_item_count + 1;
    v_first_batch := private.deduct_stock_line(
      p_hospital_id,
      v_item.item_id,
      v_item.quantity,
      'sale',
      'Walk-in sale ' || v_sale.id::text,
      p_actor_user_id,
      p_today
    );
    update public.pharmacy_sale_items
       set batch_id = v_first_batch
     where id = v_item.id
       and hospital_id = p_hospital_id;
  end loop;

  if v_item_count = 0 then
    raise exception 'Sale has no items to hand over.';
  end if;

  update public.pharmacy_sales
     set status = 'handed_over'
   where id = v_sale.id
     and hospital_id = p_hospital_id;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admit_patient_to_bed(
  p_hospital_id uuid,
  p_visit_id uuid,
  p_bed_id uuid,
  p_actor_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_visit record;
  v_bed record;
  v_admission_id uuid;
begin
  select id, status
    into v_visit
    from public.visits
   where id = p_visit_id
     and hospital_id = p_hospital_id
   for update;

  if not found or v_visit.status <> 'open' then
    raise exception 'Only open visits from this hospital can be admitted.';
  end if;

  if exists (
    select 1
      from public.admissions
     where hospital_id = p_hospital_id
       and visit_id = p_visit_id
       and discharged_at is null
  ) then
    raise exception 'Patient already has an active admission.';
  end if;

  select id, status
    into v_bed
    from public.beds
   where id = p_bed_id
     and hospital_id = p_hospital_id
   for update;

  if not found or v_bed.status <> 'free' then
    raise exception 'Bed is already occupied or unavailable.';
  end if;

  if exists (
    select 1
      from public.admissions
     where hospital_id = p_hospital_id
       and bed_id = p_bed_id
       and discharged_at is null
  ) then
    raise exception 'Bed is already occupied or unavailable.';
  end if;

  update public.beds
     set status = 'occupied'
   where id = p_bed_id
     and hospital_id = p_hospital_id;

  insert into public.admissions (
    hospital_id, visit_id, bed_id, created_by
  ) values (
    p_hospital_id, p_visit_id, p_bed_id, p_actor_user_id
  ) returning id into v_admission_id;

  update public.visits
     set type = 'ipd'
   where id = p_visit_id
     and hospital_id = p_hospital_id;

  return jsonb_build_object('admission_id', v_admission_id);
end;
$$;

create or replace function public.transfer_admission_bed(
  p_hospital_id uuid,
  p_admission_id uuid,
  p_new_bed_id uuid,
  p_actor_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_adm record;
  v_bed record;
begin
  select id, visit_id, bed_id
    into v_adm
    from public.admissions
   where id = p_admission_id
     and hospital_id = p_hospital_id
     and discharged_at is null
   for update;

  if not found then
    raise exception 'Active admission not found.';
  end if;
  if v_adm.bed_id = p_new_bed_id then
    raise exception 'Patient is already in this bed.';
  end if;

  select id, status
    into v_bed
    from public.beds
   where id = p_new_bed_id
     and hospital_id = p_hospital_id
   for update;

  if not found or v_bed.status <> 'free' then
    raise exception 'Bed is already occupied or unavailable.';
  end if;

  if exists (
    select 1
      from public.admissions
     where hospital_id = p_hospital_id
       and bed_id = p_new_bed_id
       and discharged_at is null
  ) then
    raise exception 'Bed is already occupied or unavailable.';
  end if;

  update public.beds
     set status = 'free'
   where id = v_adm.bed_id
     and hospital_id = p_hospital_id;

  update public.beds
     set status = 'occupied'
   where id = p_new_bed_id
     and hospital_id = p_hospital_id;

  update public.admissions
     set bed_id = p_new_bed_id
   where id = v_adm.id
     and hospital_id = p_hospital_id;

  return jsonb_build_object('ok', true, 'admission_id', v_adm.id, 'bed_id', p_new_bed_id);
end;
$$;

create or replace function public.release_admission_bed(
  p_hospital_id uuid,
  p_admission_id uuid,
  p_discharge_note text,
  p_actor_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_adm record;
  v_unpaid integer;
begin
  select id, visit_id, bed_id
    into v_adm
    from public.admissions
   where id = p_admission_id
     and hospital_id = p_hospital_id
     and discharged_at is null
   for update;

  if not found then
    raise exception 'Active admission not found.';
  end if;

  select coalesce(sum(greatest(0, total_minor - discount_minor - paid_minor)), 0)
    into v_unpaid
    from public.invoices
   where hospital_id = p_hospital_id
     and visit_id = v_adm.visit_id
     and status <> 'cancelled';

  if v_unpaid > 0 then
    raise exception using
      message = format(
        'Patient has %s AFN unpaid. Collect payment at cashier before releasing the bed.',
        v_unpaid
      ),
      errcode = 'P0001';
  end if;

  update public.admissions
     set discharged_at = now(),
         discharge_note = coalesce(btrim(p_discharge_note), '')
   where id = v_adm.id
     and hospital_id = p_hospital_id;

  update public.beds
     set status = 'free'
   where id = v_adm.bed_id
     and hospital_id = p_hospital_id;

  return jsonb_build_object('ok', true, 'admission_id', v_adm.id);
end;
$$;

revoke execute on function private.deduct_stock_line(uuid, uuid, integer, text, text, uuid, date) from public, anon, authenticated;
grant execute on function private.deduct_stock_line(uuid, uuid, integer, text, text, uuid, date) to service_role;

revoke execute on function public.collect_invoice_payment(uuid, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.collect_invoice_payment(uuid, uuid, uuid, integer) to service_role;

revoke execute on function public.dispense_prescription_stock(uuid, uuid, uuid, date) from public, anon, authenticated;
grant execute on function public.dispense_prescription_stock(uuid, uuid, uuid, date) to service_role;

revoke execute on function public.handover_walk_in_sale(uuid, uuid, uuid, date) from public, anon, authenticated;
grant execute on function public.handover_walk_in_sale(uuid, uuid, uuid, date) to service_role;

revoke execute on function public.admit_patient_to_bed(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.admit_patient_to_bed(uuid, uuid, uuid, uuid) to service_role;

revoke execute on function public.transfer_admission_bed(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.transfer_admission_bed(uuid, uuid, uuid, uuid) to service_role;

revoke execute on function public.release_admission_bed(uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.release_admission_bed(uuid, uuid, text, uuid) to service_role;
