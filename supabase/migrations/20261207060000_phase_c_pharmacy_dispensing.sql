-- Phase C: pharmacy dispensing lifecycle.
--
-- * Items carry a medicine identity so prescriptions match by medicine, not
--   fragile free-text name comparison.
-- * Prescription items remember the prescribed catalog item/medicine, and a
--   prescription can allow substitution.
-- * Preparing a prescription creates pending charges on the patient's bill.
-- * Dispensing requires payment (unless released with an audited reason),
--   consumes earliest-expiry batches first, supports partial quantities, and
--   keeps the bill correct for unpaid releases.
-- * List RPCs expose prepared and payment state for the pharmacy queue.

-- ---------------------------------------------------------------------------
-- Medicine identity and prescription metadata
-- ---------------------------------------------------------------------------

alter table public.items
  add column if not exists medicine_id uuid;

update public.items
set medicine_id = id
where medicine_id is null;

create index if not exists items_hospital_medicine_idx
  on public.items (hospital_id, medicine_id)
  where deleted_at is null;

grant insert (medicine_id) on public.items to authenticated;
grant update (medicine_id) on public.items to authenticated;

create or replace function private.prepare_item_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.medicine_id := coalesce(new.medicine_id, new.id);
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.updated_by := coalesce(auth.uid(), new.updated_by);
  else
    new.hospital_id := old.hospital_id;
    new.sku := old.sku;
    new.name := old.name;
    new.description := old.description;
    new.category := old.category;
    new.unit := old.unit;
    new.is_active := old.is_active;
    new.requires_prescription := old.requires_prescription;
    new.is_controlled := old.is_controlled;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

alter table public.prescription_items
  add column if not exists item_id uuid references public.items (id),
  add column if not exists medicine_id uuid;

create index if not exists prescription_items_hospital_medicine_idx
  on public.prescription_items (hospital_id, medicine_id);

alter table public.prescriptions
  add column if not exists substitution_allowed boolean not null default false,
  add column if not exists signed_at timestamptz,
  add column if not exists prepared_at timestamptz,
  add column if not exists prepared_by uuid references auth.users (id);

update public.prescriptions
set signed_at = prescribed_at
where signed_at is null;

alter table public.prescriptions
  alter column signed_at set default now();

alter table public.prescriptions
  alter column signed_at set not null;

alter table public.dispensations
  add column if not exists item_id uuid references public.items (id),
  add column if not exists batch_id uuid references public.item_batches (id),
  add column if not exists quantity integer check (quantity > 0),
  add column if not exists unit_price_minor integer check (unit_price_minor >= 0),
  add column if not exists currency char(3),
  add column if not exists charge_id uuid references public.charges (id),
  add column if not exists is_substitution boolean not null default false,
  add column if not exists substitution_reason text,
  add column if not exists released_unpaid boolean not null default false,
  add column if not exists release_reason text;

update public.dispensations d
set item_id = sm.item_id,
    batch_id = sm.batch_id,
    quantity = abs(sm.quantity),
    currency = ib.currency
from public.stock_movements sm
left join public.item_batches ib
  on ib.id = sm.batch_id
 and ib.hospital_id = sm.hospital_id
where sm.id = d.stock_movement_id
  and d.item_id is null;

create or replace function private.prepare_dispensation_row()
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
    new.prescription_id := old.prescription_id;
    new.prescription_item_id := old.prescription_item_id;
    new.stock_movement_id := old.stock_movement_id;
    new.dispensed_at := old.dispensed_at;
    new.dispensed_by := old.dispensed_by;
    new.notes := old.notes;
    new.item_id := old.item_id;
    new.batch_id := old.batch_id;
    new.quantity := old.quantity;
    new.unit_price_minor := old.unit_price_minor;
    new.currency := old.currency;
    new.is_substitution := old.is_substitution;
    new.substitution_reason := old.substitution_reason;
    new.released_unpaid := old.released_unpaid;
    new.release_reason := old.release_reason;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

grant insert (
  item_id, batch_id, quantity, unit_price_minor, currency, charge_id,
  is_substitution, substitution_reason, released_unpaid, release_reason
) on public.dispensations to authenticated;

grant update (charge_id) on public.dispensations to authenticated;

-- ---------------------------------------------------------------------------
-- Prescription creation with catalog identity and substitution flag
-- ---------------------------------------------------------------------------

drop function if exists public.create_prescription_with_items(
  uuid, uuid, uuid, text, jsonb, boolean
);

create or replace function public.create_prescription_with_items(
  p_patient_id uuid,
  p_provider_id uuid,
  p_visit_id uuid default null,
  p_notes text default null,
  p_items jsonb default '[]'::jsonb,
  p_allow_allergy_override boolean default false,
  p_substitution_allowed boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_prescription_id uuid;
  v_allergens text[];
  v_allergen text;
  v_item record;
begin
  if not (
    (select private.has_permission('prescriptions:create'))
    or (select private.has_permission('emr:create'))
  ) then
    raise exception 'Not authorized';
  end if;

  if not exists (
    select 1 from public.patients
    where id = p_patient_id
      and hospital_id = v_hospital_id
      and deleted_at is null
  ) then
    raise exception 'Patient not found';
  end if;

  if not exists (
    select 1 from public.profiles
    where user_id = p_provider_id
      and hospital_id = v_hospital_id
      and is_active
  ) then
    raise exception 'Provider not found';
  end if;

  if p_visit_id is not null and not exists (
    select 1 from public.visits
    where id = p_visit_id
      and patient_id = p_patient_id
      and hospital_id = v_hospital_id
      and deleted_at is null
  ) then
    raise exception 'Visit not found';
  end if;

  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'At least one medication is required';
  end if;

  select array_agg(lower(btrim(allergen)))
  into v_allergens
  from public.allergies
  where hospital_id = v_hospital_id
    and patient_id = p_patient_id
    and is_active
    and deleted_at is null
    and btrim(coalesce(allergen, '')) <> '';

  insert into public.prescriptions (
    hospital_id, patient_id, visit_id, provider_id, status, notes,
    substitution_allowed
  ) values (
    v_hospital_id, p_patient_id, p_visit_id, p_provider_id, 'active',
    nullif(btrim(coalesce(p_notes, '')), ''),
    coalesce(p_substitution_allowed, false)
  )
  returning id into v_prescription_id;

  for v_item in
    select *
    from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as x(
      medication_name text,
      generic_name text,
      item_id uuid,
      medicine_id uuid,
      dosage text,
      frequency text,
      duration text,
      quantity integer,
      refills integer,
      instructions text
    )
  loop
    if btrim(coalesce(v_item.medication_name, '')) = '' then
      raise exception 'Medication is required';
    end if;
    if btrim(coalesce(v_item.dosage, '')) = '' then
      raise exception 'Dosage is required for %', v_item.medication_name;
    end if;
    if btrim(coalesce(v_item.frequency, '')) = '' then
      raise exception 'Frequency is required for %', v_item.medication_name;
    end if;
    if coalesce(v_item.quantity, 0) <= 0 then
      raise exception 'Quantity is required for %', v_item.medication_name;
    end if;

    if v_allergens is not null and not p_allow_allergy_override then
      foreach v_allergen in array v_allergens loop
        if lower(v_item.medication_name) like '%' || v_allergen || '%'
           or lower(coalesce(v_item.generic_name, '')) like '%' || v_allergen || '%' then
          raise exception 'allergy_conflict:%', v_item.medication_name;
        end if;
      end loop;
    end if;

    if v_item.item_id is not null and not exists (
      select 1 from public.items
      where id = v_item.item_id
        and hospital_id = v_hospital_id
        and deleted_at is null
    ) then
      raise exception 'Medication item not found';
    end if;

    insert into public.prescription_items (
      hospital_id, prescription_id, medication_name, dosage, frequency,
      duration, quantity, refills, instructions, item_id, medicine_id
    ) values (
      v_hospital_id, v_prescription_id, btrim(v_item.medication_name),
      btrim(v_item.dosage), btrim(v_item.frequency),
      nullif(btrim(coalesce(v_item.duration, '')), ''),
      v_item.quantity, coalesce(v_item.refills, 0),
      nullif(btrim(coalesce(v_item.instructions, '')), ''),
      v_item.item_id, v_item.medicine_id
    );
  end loop;

  return v_prescription_id;
end;
$$;

revoke execute on function public.create_prescription_with_items(
  uuid, uuid, uuid, text, jsonb, boolean, boolean
) from public, anon;
grant execute on function public.create_prescription_with_items(
  uuid, uuid, uuid, text, jsonb, boolean, boolean
) to authenticated;

-- ---------------------------------------------------------------------------
-- Medication picker exposes medicine identity
-- ---------------------------------------------------------------------------

drop function if exists public.list_prescription_medications(integer);

create or replace function public.list_prescription_medications(p_limit integer default 500)
returns table (
  id uuid,
  name text,
  generic_name text,
  strength text,
  dosage_form text,
  unit text,
  requires_prescription boolean,
  is_controlled boolean,
  medicine_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.id,
    i.name,
    i.generic_name,
    i.strength,
    i.dosage_form,
    i.unit,
    i.requires_prescription,
    i.is_controlled,
    i.medicine_id
  from public.items i
  where i.hospital_id = private.current_hospital_id()
    and i.deleted_at is null
    and i.is_active
    and (
      (select private.has_permission('emr:read'))
      or (select private.has_permission('prescriptions:create'))
    )
  order by i.name
  limit greatest(1, least(coalesce(p_limit, 500), 1000));
$$;

revoke execute on function public.list_prescription_medications(integer) from public, anon;
grant execute on function public.list_prescription_medications(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Inventory list exposes medicine identity
-- ---------------------------------------------------------------------------

drop function if exists public.list_pharmacy_inventory(integer);

create or replace function public.list_pharmacy_inventory(p_limit integer default 300)
returns table (
  id uuid,
  medicine_id uuid,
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
    i.medicine_id,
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

revoke execute on function public.list_pharmacy_inventory(integer) from public, anon;
grant execute on function public.list_pharmacy_inventory(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Pharmacy queue with prepared/payment state
-- ---------------------------------------------------------------------------

drop function if exists public.list_pharmacy_prescriptions(integer);

create or replace function public.list_pharmacy_prescriptions(p_limit integer default 200)
returns table (
  id uuid,
  patient_id uuid,
  patient_name text,
  patient_mrn text,
  provider_name text,
  status text,
  prescribed_at timestamptz,
  item_count integer,
  payment_status text,
  prepared boolean,
  substitution_allowed boolean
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
    (select count(*)::integer from public.prescription_items pi where pi.prescription_id = pr.id),
    coalesce((
      select case
        when count(*) filter (where ch.status = 'pending') > 0 then 'unpaid'
        when count(*) filter (where inv.status = 'paid') = count(*) then 'paid'
        when count(*) filter (where inv.status in ('issued', 'partially_paid')) > 0 then 'partly_paid'
        else 'unpaid'
      end
      from public.prescription_items pit
      join public.charges ch
        on ch.hospital_id = pit.hospital_id
       and ch.source_module = 'pharmacy'
       and ch.source_ref like 'rx:%:' || pit.id || ':%'
       and ch.deleted_at is null
       and ch.status <> 'void'
      left join public.invoice_lines il
        on il.id = ch.invoice_line_id
       and il.hospital_id = ch.hospital_id
      left join public.invoices inv
        on inv.id = il.invoice_id
       and inv.hospital_id = ch.hospital_id
      where pit.prescription_id = pr.id
    ), 'unpaid'),
    exists (
      select 1
      from public.prescription_items pit
      join public.charges ch
        on ch.hospital_id = pit.hospital_id
       and ch.source_module = 'pharmacy'
       and ch.source_ref like 'rx:%:' || pit.id || ':%'
       and ch.deleted_at is null
       and ch.status <> 'void'
      where pit.prescription_id = pr.id
    ),
    pr.substitution_allowed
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

revoke execute on function public.list_pharmacy_prescriptions(integer) from public, anon;
grant execute on function public.list_pharmacy_prescriptions(integer) to authenticated;

drop function if exists public.list_pharmacy_prescription_items(integer);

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
  instructions text,
  item_id uuid,
  medicine_id uuid,
  unit_price_minor integer,
  prepared boolean,
  payment_status text,
  substitution_allowed boolean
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
    pi.instructions,
    pi.item_id,
    pi.medicine_id,
    coalesce((
      select ch.unit_price_minor
      from public.charges ch
      where ch.hospital_id = pi.hospital_id
        and ch.source_module = 'pharmacy'
        and ch.source_ref like 'rx:%:' || pi.id || ':%'
        and ch.deleted_at is null
        and ch.status <> 'void'
      order by (ch.status = 'pending') desc, ch.created_at desc
      limit 1
    ), 0),
    exists (
      select 1
      from public.charges ch
      where ch.hospital_id = pi.hospital_id
        and ch.source_module = 'pharmacy'
        and ch.source_ref like 'rx:%:' || pi.id || ':%'
        and ch.deleted_at is null
        and ch.status <> 'void'
    ),
    case
      when not exists (
        select 1
        from public.charges ch
        where ch.hospital_id = pi.hospital_id
          and ch.source_module = 'pharmacy'
          and ch.source_ref like 'rx:%:' || pi.id || ':%'
          and ch.deleted_at is null
          and ch.status <> 'void'
      ) then 'unpaid'
      when exists (
        select 1
        from public.charges ch
        where ch.hospital_id = pi.hospital_id
          and ch.source_module = 'pharmacy'
          and ch.source_ref like 'rx:%:' || pi.id || ':%'
          and ch.deleted_at is null
          and ch.status = 'pending'
      ) then 'unpaid'
      when exists (
        select 1
        from public.charges ch
        join public.invoice_lines il
          on il.id = ch.invoice_line_id
         and il.hospital_id = ch.hospital_id
        join public.invoices inv
          on inv.id = il.invoice_id
         and inv.hospital_id = ch.hospital_id
        where ch.hospital_id = pi.hospital_id
          and ch.source_module = 'pharmacy'
          and ch.source_ref like 'rx:%:' || pi.id || ':%'
          and ch.deleted_at is null
          and ch.status <> 'void'
          and inv.status in ('issued', 'partially_paid')
      ) then 'partly_paid'
      when exists (
        select 1
        from public.charges ch
        join public.invoice_lines il
          on il.id = ch.invoice_line_id
         and il.hospital_id = ch.hospital_id
        join public.invoices inv
          on inv.id = il.invoice_id
         and inv.hospital_id = ch.hospital_id
        where ch.hospital_id = pi.hospital_id
          and ch.source_module = 'pharmacy'
          and ch.source_ref like 'rx:%:' || pi.id || ':%'
          and ch.deleted_at is null
          and ch.status <> 'void'
          and inv.status = 'paid'
      ) then 'paid'
      else 'unpaid'
    end,
    pr.substitution_allowed
  from public.prescription_items pi
  join public.prescriptions pr
    on pr.id = pi.prescription_id
   and pr.hospital_id = pi.hospital_id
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
    pi.frequency, pi.duration, pi.quantity, pi.instructions, pi.item_id,
    pi.medicine_id, pi.created_at, pr.substitution_allowed
  order by pi.created_at
  limit greatest(1, least(coalesce(p_limit, 1000), 2000));
$$;

revoke execute on function public.list_pharmacy_prescription_items(integer) from public, anon;
grant execute on function public.list_pharmacy_prescription_items(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Prepare: price the remaining prescription lines and put them on the bill
-- ---------------------------------------------------------------------------

create or replace function public.prepare_prescription(p_prescription_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_patient_id uuid;
  v_visit_id uuid;
  v_status text;
  v_pi record;
  v_item record;
  v_dispensed integer;
  v_remaining integer;
  v_price integer;
  v_currency text;
  v_count integer := 0;
begin
  if not private.has_permission('pharmacy:create') then
    raise exception 'Not authorized';
  end if;

  select patient_id, visit_id, status
  into v_patient_id, v_visit_id, v_status
  from public.prescriptions
  where id = p_prescription_id
    and hospital_id = v_hospital_id
    and deleted_at is null;

  if not found then
    raise exception 'Prescription not found';
  end if;

  if v_status <> 'active' then
    raise exception 'Prescription is not active';
  end if;

  for v_pi in
    select *
    from public.prescription_items
    where prescription_id = p_prescription_id
      and hospital_id = v_hospital_id
    order by created_at
  loop
    v_item := null;

    select coalesce(sum(abs(sm.quantity)), 0)::integer
    into v_dispensed
    from public.dispensations d
    join public.stock_movements sm
      on sm.id = d.stock_movement_id
     and sm.hospital_id = d.hospital_id
    where d.hospital_id = v_hospital_id
      and d.prescription_item_id = v_pi.id
      and d.deleted_at is null;

    v_remaining := greatest(coalesce(v_pi.quantity, 0) - v_dispensed, 0);
    continue when v_remaining = 0;

    if exists (
      select 1
      from public.charges c
      where c.hospital_id = v_hospital_id
        and c.source_module = 'pharmacy'
        and c.source_ref like 'rx:prep:' || v_pi.id || ':%'
        and c.deleted_at is null
        and c.status = 'invoiced'
    ) then
      continue;
    end if;

    if exists (
      select 1
      from public.charges c
      where c.hospital_id = v_hospital_id
        and c.source_module = 'pharmacy'
        and c.source_ref like 'rx:prep:' || v_pi.id || ':%'
        and c.deleted_at is null
        and c.status = 'pending'
        and c.quantity = v_remaining
    ) then
      continue;
    end if;

    if v_pi.item_id is not null then
      select i.id, i.name
      into v_item
      from public.items i
      where i.id = v_pi.item_id
        and i.hospital_id = v_hospital_id
        and i.deleted_at is null
        and i.is_active;
    end if;

    if v_item.id is null then
      select i.id, i.name
      into v_item
      from public.items i
      where i.hospital_id = v_hospital_id
        and i.deleted_at is null
        and i.is_active
        and (
          (v_pi.medicine_id is not null and i.medicine_id = v_pi.medicine_id)
          or (
            v_pi.medicine_id is null
            and lower(i.name) = lower(v_pi.medication_name)
          )
        )
      order by i.created_at desc
      limit 1;
    end if;

    if v_item.id is null then
      raise exception 'No catalog item matches %', v_pi.medication_name;
    end if;

    select ib.sale_price_minor, ib.currency::text
    into v_price, v_currency
    from public.item_batches ib
    where ib.hospital_id = v_hospital_id
      and ib.item_id = v_item.id
      and ib.deleted_at is null
      and ib.expiry_date >= current_date
      and coalesce((
        select sum(sm.quantity)
        from public.stock_movements sm
        where sm.batch_id = ib.id
          and sm.hospital_id = v_hospital_id
      ), 0) > 0
    order by ib.expiry_date asc, ib.created_at asc
    limit 1;

    if v_price is null then
      raise exception 'No priced stock for %', v_item.name;
    end if;

    update public.charges
    set status = 'void'
    where hospital_id = v_hospital_id
      and source_module = 'pharmacy'
      and source_ref like 'rx:prep:' || v_pi.id || ':%'
      and deleted_at is null
      and status = 'pending';

    insert into public.charges (
      hospital_id, patient_id, visit_id, source_module, source_ref,
      description, quantity, unit_price_minor, currency, status, department
    ) values (
      v_hospital_id, v_patient_id, v_visit_id, 'pharmacy',
      'rx:prep:' || v_pi.id || ':' || gen_random_uuid(),
      v_item.name, v_remaining, v_price, v_currency, 'pending', 'pharmacy'
    );

    v_count := v_count + 1;
  end loop;

  update public.prescriptions
  set prepared_at = coalesce(prepared_at, now()),
      prepared_by = coalesce(prepared_by, auth.uid())
  where id = p_prescription_id
    and hospital_id = v_hospital_id;

  return v_count;
end;
$$;

revoke execute on function public.prepare_prescription(uuid) from public, anon;
grant execute on function public.prepare_prescription(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Dispense: payment gate, FEFO batches, substitution, partial quantities
-- ---------------------------------------------------------------------------

drop function if exists public.dispense_prescription_item(uuid, integer);

create or replace function public.dispense_prescription_item(
  p_prescription_item_id uuid,
  p_quantity integer default null,
  p_item_id uuid default null,
  p_substitution_reason text default null,
  p_release_unpaid boolean default false,
  p_release_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_prescription_id uuid;
  v_patient_id uuid;
  v_visit_id uuid;
  v_status text;
  v_medication_name text;
  v_pi_item_id uuid;
  v_pi_medicine_id uuid;
  v_pi_substitution_allowed boolean;
  v_prescribed integer;
  v_dispensed integer;
  v_remaining integer;
  v_quantity integer;
  v_left integer;
  v_item record;
  v_orig record;
  v_is_substitution boolean := false;
  v_substitution_reason text := nullif(btrim(coalesce(p_substitution_reason, '')), '');
  v_unit_price integer;
  v_currency text;
  v_charge_id uuid;
  v_batch record;
  v_take integer;
  v_take_total integer := 0;
  v_movement_id uuid;
  v_released_unpaid boolean := false;
begin
  if not private.has_permission('pharmacy:create') then
    raise exception 'Not authorized';
  end if;

  select
    pi.prescription_id,
    pi.medication_name,
    coalesce(pi.quantity, 0),
    pi.item_id,
    pi.medicine_id,
    pr.patient_id,
    pr.visit_id,
    pr.status,
    pr.substitution_allowed
  into
    v_prescription_id,
    v_medication_name,
    v_prescribed,
    v_pi_item_id,
    v_pi_medicine_id,
    v_patient_id,
    v_visit_id,
    v_status,
    v_pi_substitution_allowed
  from public.prescription_items pi
  join public.prescriptions pr
    on pr.id = pi.prescription_id
   and pr.hospital_id = pi.hospital_id
  where pi.id = p_prescription_item_id
    and pi.hospital_id = v_hospital_id
    and pr.deleted_at is null;

  if not found then
    raise exception 'Prescription item not found';
  end if;

  if v_status <> 'active' then
    raise exception 'Prescription is not active';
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

  if p_item_id is not null then
    select i.id, i.name, i.medicine_id, i.strength, i.dosage_form
    into v_item
    from public.items i
    where i.id = p_item_id
      and i.hospital_id = v_hospital_id
      and i.deleted_at is null
      and i.is_active;

    if not found then
      raise exception 'Selected medicine not found';
    end if;
  else
    select i.id, i.name, i.medicine_id, i.strength, i.dosage_form
    into v_item
    from public.items i
    where i.hospital_id = v_hospital_id
      and i.deleted_at is null
      and i.is_active
      and (
        (v_pi_item_id is not null and i.id = v_pi_item_id)
        or (v_pi_medicine_id is not null and i.medicine_id = v_pi_medicine_id)
        or (
          v_pi_item_id is null
          and v_pi_medicine_id is null
          and lower(i.name) = lower(v_medication_name)
        )
      )
    order by
      (v_pi_item_id is not null and i.id = v_pi_item_id) desc,
      (v_pi_medicine_id is not null and i.medicine_id = v_pi_medicine_id) desc,
      i.created_at desc
    limit 1;

    if not found then
      raise exception 'No catalog item matches %', v_medication_name;
    end if;
  end if;

  if v_pi_item_id is not null then
    if v_item.id <> v_pi_item_id
       and (v_pi_medicine_id is null or v_item.medicine_id is distinct from v_pi_medicine_id) then
      v_is_substitution := true;
    end if;
  elsif v_pi_medicine_id is not null
        and v_item.medicine_id is distinct from v_pi_medicine_id then
    v_is_substitution := true;
  end if;

  if v_is_substitution then
    if v_substitution_reason is null then
      raise exception 'substitution_reason_required';
    end if;

    if not coalesce(v_pi_substitution_allowed, false) then
      if v_pi_item_id is null then
        raise exception 'substitution_not_allowed';
      end if;

      select i.strength, i.dosage_form
      into v_orig
      from public.items i
      where i.id = v_pi_item_id
        and i.hospital_id = v_hospital_id;

      if v_orig.strength is distinct from v_item.strength
         or v_orig.dosage_form is distinct from v_item.dosage_form then
        raise exception 'substitution_not_allowed';
      end if;
    end if;
  end if;

  v_charge_id := null;

  if coalesce((
    select require_payment_before_release
    from public.hospital_settings
    where hospital_id = v_hospital_id
  ), true) then
    select c.id
    into v_charge_id
    from public.charges c
    join public.invoice_lines il
      on il.id = c.invoice_line_id
     and il.hospital_id = c.hospital_id
    join public.invoices inv
      on inv.id = il.invoice_id
     and inv.hospital_id = c.hospital_id
    where c.hospital_id = v_hospital_id
      and c.source_module = 'pharmacy'
      and c.source_ref like 'rx:%:' || p_prescription_item_id || ':%'
      and c.deleted_at is null
      and c.status <> 'void'
      and inv.status = 'paid'
    order by c.created_at desc
    limit 1;

    if v_charge_id is null then
      if not (
        coalesce(p_release_unpaid, false)
        and private.has_permission('billing:release_unpaid')
        and btrim(coalesce(p_release_reason, '')) <> ''
      ) then
        raise exception 'payment_required';
      end if;
      v_released_unpaid := true;
    end if;
  end if;

  select ib.sale_price_minor, ib.currency::text
  into v_unit_price, v_currency
  from public.item_batches ib
  where ib.hospital_id = v_hospital_id
    and ib.item_id = v_item.id
    and ib.deleted_at is null
    and ib.expiry_date >= current_date
    and coalesce((
      select sum(sm.quantity)
      from public.stock_movements sm
      where sm.batch_id = ib.id
        and sm.hospital_id = v_hospital_id
    ), 0) > 0
  order by ib.expiry_date asc, ib.created_at asc
  limit 1;

  if v_unit_price is null then
    raise exception 'No priced stock for %', v_item.name;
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
      and b.item_id = v_item.id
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
      v_hospital_id, v_item.id, v_batch.id, 'out', -v_take,
      'prescription', v_prescription_id,
      'Dispensed ' || v_medication_name, auth.uid()
    )
    returning id into v_movement_id;

    insert into public.dispensations (
      hospital_id, prescription_id, prescription_item_id, stock_movement_id,
      dispensed_by, notes, item_id, batch_id, quantity, unit_price_minor,
      currency, charge_id, is_substitution, substitution_reason,
      released_unpaid, release_reason
    ) values (
      v_hospital_id, v_prescription_id, p_prescription_item_id, v_movement_id,
      auth.uid(), null, v_item.id, v_batch.id, v_take, v_unit_price,
      v_currency, v_charge_id, v_is_substitution, v_substitution_reason,
      v_released_unpaid, case when v_released_unpaid then nullif(btrim(coalesce(p_release_reason, '')), '') else null end
    );

    v_take_total := v_take_total + v_take;
    v_left := v_left - v_take;
    exit when v_left = 0;
  end loop;

  if v_left > 0 then
    raise exception 'Insufficient stock for %', v_medication_name;
  end if;

  if v_released_unpaid then
    update public.charges
    set status = 'void'
    where hospital_id = v_hospital_id
      and source_module = 'pharmacy'
      and source_ref like 'rx:prep:' || p_prescription_item_id || ':%'
      and deleted_at is null
      and status = 'pending';

    insert into public.charges (
      hospital_id, patient_id, visit_id, source_module, source_ref,
      description, quantity, unit_price_minor, currency, status, department
    ) values (
      v_hospital_id, v_patient_id, v_visit_id, 'pharmacy',
      'rx:disp:' || p_prescription_item_id || ':' || gen_random_uuid(),
      v_item.name, v_take_total, v_unit_price, v_currency, 'pending', 'pharmacy'
    );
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

revoke execute on function public.dispense_prescription_item(
  uuid, integer, uuid, text, boolean, text
) from public, anon;
grant execute on function public.dispense_prescription_item(
  uuid, integer, uuid, text, boolean, text
) to authenticated;
