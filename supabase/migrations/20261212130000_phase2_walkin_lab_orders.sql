-- Phase 2: secure walk-in laboratory orders.
--
-- The earlier Phase D.4 helper accepted caller-supplied hospital/provider IDs,
-- trusted them, and inserted lab_order_items without hospital_id/test_name.
-- Replace it with a tenant-safe RPC that derives the hospital and actor from
-- the session, validates the catalog, creates or reuses a walk-in customer,
-- and writes the per-test charges.

alter table public.lab_orders
  alter column patient_id drop not null,
  alter column provider_id drop not null;

alter table public.lab_orders
  drop constraint if exists lab_orders_owner_exactly_one;
alter table public.lab_orders
  add constraint lab_orders_owner_exactly_one
    check ((patient_id is not null)::int + (walk_in_customer_id is not null)::int = 1)
    not valid;

-- Lab staff need to see the walk-in customer behind a walk-in order.
drop policy if exists walk_in_customers_select on public.walk_in_customers;
create policy walk_in_customers_select on public.walk_in_customers
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('billing:read'))
    or (select private.has_permission('pharmacy:read'))
    or (select private.has_permission('patients:read'))
    or (select private.has_permission('lab:read'))
  )
  and deleted_at is null
);

-- Allow lab staff to find a walk-in customer while creating an order.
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
      or (select private.has_permission('lab:read'))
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

drop function if exists public.create_walk_in_lab_order(uuid, uuid, uuid[], uuid, text, text);

create or replace function public.create_walk_in_lab_order(
  p_customer_id uuid default null,
  p_full_name text default null,
  p_phone text default null,
  p_customer_notes text default null,
  p_provider_id uuid default null,
  p_priority text default 'routine',
  p_notes text default null,
  p_test_ids uuid[] default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_customer uuid := p_customer_id;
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

  if v_customer is not null then
    if not exists (
      select 1 from public.walk_in_customers
      where id = v_customer and hospital_id = v_hospital and deleted_at is null
    ) then
      raise exception 'invalid_customer';
    end if;
  else
    if btrim(coalesce(p_full_name, '')) = '' then
      raise exception 'invalid_name';
    end if;
    if btrim(coalesce(p_phone, '')) = '' then
      raise exception 'invalid_phone';
    end if;
    insert into public.walk_in_customers (hospital_id, full_name, phone, notes)
    values (
      v_hospital, btrim(p_full_name), btrim(p_phone),
      nullif(btrim(coalesce(p_customer_notes, '')), '')
    )
    returning id into v_customer;
  end if;

  if p_provider_id is not null and not exists (
    select 1
    from public.profiles p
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
    hospital_id, patient_id, walk_in_customer_id, provider_id, order_no,
    status, priority, notes, is_walk_in
  ) values (
    v_hospital, null, v_customer, p_provider_id, v_order_no,
    'ordered', p_priority, nullif(btrim(coalesce(p_notes, '')), ''), true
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
        hospital_id, walk_in_customer_id, source_module, source_ref,
        description, quantity, unit_price_minor, currency, status, department
      ) values (
        v_hospital, v_customer, 'lab',
        'lab:' || v_order::text || ':' || v_item::text,
        v_test.name, 1, v_test.price_minor, v_currency, 'pending', 'lab'
      );
    end if;
  end loop;

  return v_order;
end;
$$;

revoke execute on function public.create_walk_in_lab_order(
  uuid, text, text, text, uuid, text, text, uuid[]
) from public, anon;
grant execute on function public.create_walk_in_lab_order(
  uuid, text, text, text, uuid, text, text, uuid[]
) to authenticated;

drop function if exists public.list_lab_orders(integer);

create or replace function public.list_lab_orders(p_limit integer default 200)
returns table (
  id uuid,
  patient_id uuid,
  walk_in_customer_id uuid,
  is_walk_in boolean,
  provider_id uuid,
  order_no text,
  status text,
  priority text,
  ordered_at timestamptz,
  collected_at timestamptz,
  completed_at timestamptz,
  version integer,
  patient_name text,
  patient_mrn text,
  customer_phone text,
  provider_name text
)
language sql
security definer
set search_path = ''
as $$
  select
    o.id,
    o.patient_id,
    o.walk_in_customer_id,
    o.is_walk_in,
    o.provider_id,
    o.order_no,
    o.status,
    o.priority,
    o.ordered_at,
    o.collected_at,
    o.completed_at,
    o.version,
    coalesce(p.full_name, c.full_name, 'Walk-in customer'),
    coalesce(p.mrn, ''),
    c.phone,
    coalesce(pr.full_name, 'Walk-in')
  from public.lab_orders o
  left join public.patients p
    on p.id = o.patient_id
   and p.hospital_id = o.hospital_id
  left join public.walk_in_customers c
    on c.id = o.walk_in_customer_id
   and c.hospital_id = o.hospital_id
  left join public.profiles pr
    on pr.user_id = o.provider_id
   and pr.hospital_id = o.hospital_id
  where o.hospital_id = private.current_hospital_id()
    and o.deleted_at is null
    and (select private.has_permission('lab:read'))
  order by o.ordered_at desc
  limit greatest(1, least(coalesce(p_limit, 200), 500));
$$;

revoke execute on function public.list_lab_orders(integer) from public, anon;
grant execute on function public.list_lab_orders(integer) to authenticated;
