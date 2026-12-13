-- Phase 2: reachable, auditable lab order transitions.
-- Starting an order records that the laboratory has begun processing; cancelling
-- ends an order before any result is entered and requires a reason.

alter table public.lab_orders
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references auth.users (id),
  add column if not exists cancel_reason text;

-- Cancelling an order is part of updating or creating one, so existing lab
-- roles keep working through the legacy permission bridge.
insert into private.permission_equivalents (legacy_key, canonical_key)
values
  ('lab:create', 'lab:order:cancel'),
  ('lab:update', 'lab:order:cancel')
on conflict (legacy_key, canonical_key) do nothing;

create or replace function public.start_lab_order(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_status text;
begin
  if v_hospital is null or not (select private.has_permission('lab:sample:collect')) then
    raise exception 'not_authorized';
  end if;

  select status into v_status
  from public.lab_orders
  where id = p_order_id
    and hospital_id = v_hospital
    and deleted_at is null
  for update;

  if not found then
    raise exception 'invalid_order';
  end if;
  if v_status = 'in_progress' then
    return true;
  end if;
  if v_status <> 'sample_collected' then
    raise exception 'invalid_status';
  end if;

  update public.lab_orders
  set status = 'in_progress'
  where id = p_order_id and hospital_id = v_hospital;

  update public.lab_order_items
  set status = 'in_progress'
  where lab_order_id = p_order_id
    and hospital_id = v_hospital
    and deleted_at is null
    and status in ('pending', 'collected')
    and coalesce(verified, false) = false;

  return true;
end;
$$;

revoke execute on function public.start_lab_order(uuid) from public, anon;
grant execute on function public.start_lab_order(uuid) to authenticated;

create or replace function public.cancel_lab_order(
  p_order_id uuid,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_status text;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if v_hospital is null or not (select private.has_permission('lab:order:cancel')) then
    raise exception 'not_authorized';
  end if;
  if v_reason = '' then
    raise exception 'reason_required';
  end if;

  select status into v_status
  from public.lab_orders
  where id = p_order_id
    and hospital_id = v_hospital
    and deleted_at is null
  for update;

  if not found then
    raise exception 'invalid_order';
  end if;
  if v_status in ('completed', 'cancelled') then
    raise exception 'invalid_status';
  end if;

  if exists (
    select 1
    from public.lab_order_items
    where lab_order_id = p_order_id
      and hospital_id = v_hospital
      and deleted_at is null
      and status <> 'cancelled'
      and nullif(btrim(coalesce(result_value, '')), '') is not null
  ) then
    raise exception 'results_exist';
  end if;

  update public.lab_orders
  set status = 'cancelled',
      cancel_reason = v_reason,
      cancelled_at = now(),
      cancelled_by = auth.uid()
  where id = p_order_id and hospital_id = v_hospital;

  update public.lab_order_items
  set status = 'cancelled'
  where lab_order_id = p_order_id
    and hospital_id = v_hospital
    and deleted_at is null
    and status <> 'cancelled';

  return true;
end;
$$;

revoke execute on function public.cancel_lab_order(uuid, text) from public, anon;
grant execute on function public.cancel_lab_order(uuid, text) to authenticated;
