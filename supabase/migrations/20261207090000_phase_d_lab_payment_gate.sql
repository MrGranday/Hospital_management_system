-- Lab collection now honours the hospital release rule. The override is audited
-- through the order/charge audit trail and requires billing:release_unpaid.

drop function if exists public.collect_lab_specimen(uuid, text);

create or replace function public.collect_lab_specimen(
  p_order_id uuid,
  p_sample_type text default null,
  p_override_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_specimen uuid;
  v_no text;
  v_type text;
  v_order public.lab_orders%rowtype;
  v_require_payment boolean;
  v_unpaid boolean;
begin
  if v_hospital is null or not (select private.has_permission('lab:update')) then
    raise exception 'not_authorized';
  end if;

  select * into v_order
  from public.lab_orders
  where id = p_order_id and hospital_id = v_hospital and deleted_at is null
  for update;
  if not found then
    raise exception 'invalid_order';
  end if;
  if v_order.status not in ('ordered', 'sample_collected') then
    raise exception 'order_not_collectable';
  end if;

  select require_payment_before_release into v_require_payment
  from public.hospital_settings where hospital_id = v_hospital;

  select exists (
    select 1
    from public.charges c
    left join public.invoice_lines il on il.id = c.invoice_line_id
    left join public.invoices i on i.id = il.invoice_id
    where c.hospital_id = v_hospital
      and c.source_ref like 'lab:' || p_order_id::text || ':%'
      and c.deleted_at is null
      and c.status <> 'void'
      and (i.id is null or i.status <> 'paid')
  ) into v_unpaid;

  if coalesce(v_require_payment, true) and v_unpaid then
    if coalesce(btrim(p_override_reason), '') = '' then
      raise exception 'payment_required';
    end if;
    if not (select private.has_permission('billing:release_unpaid')) then
      raise exception 'not_authorized';
    end if;
  end if;

  select coalesce(nullif(btrim(coalesce(p_sample_type, '')), ''), i.sample_type, 'blood')
  into v_type
  from public.lab_order_items i
  where i.lab_order_id = p_order_id and i.hospital_id = v_hospital
  order by i.created_at
  limit 1;

  v_no := 'SPC-' || to_char(now(), 'YYYYMMDD') || '-' ||
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  insert into public.specimens (
    hospital_id, lab_order_id, specimen_no, sample_type, status, collected_by, collected_at
  ) values (
    v_hospital, p_order_id, v_no, coalesce(v_type, 'blood'), 'collected', auth.uid(), now()
  )
  returning id into v_specimen;

  update public.lab_orders
  set status = 'sample_collected',
      collected_at = coalesce(collected_at, now()),
      version = version + 1
  where id = p_order_id and hospital_id = v_hospital;

  return v_specimen;
end;
$$;

revoke execute on function public.collect_lab_specimen(uuid, text, text) from public, anon;
grant execute on function public.collect_lab_specimen(uuid, text, text) to authenticated;
