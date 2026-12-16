-- Phase 2: finance/invoice reads use canonical finance permissions directly,
-- so access no longer depends on the legacy billing UI permission. The
-- compatibility bridge still lets legacy billing:read holders through.

create or replace function public.list_invoices(p_limit integer default 200)
returns table (
  id uuid,
  patient_id uuid,
  invoice_no text,
  status text,
  subtotal_minor integer,
  tax_minor integer,
  total_minor integer,
  currency text,
  issued_at timestamptz,
  created_at timestamptz,
  version integer,
  patient_name text,
  patient_mrn text,
  paid_minor bigint,
  credit_minor bigint
)
language sql
security definer
set search_path = public, pg_temp
as $$
  select
    i.id,
    i.patient_id,
    i.invoice_no,
    i.status,
    i.subtotal_minor,
    i.tax_minor,
    i.total_minor,
    i.currency::text,
    i.issued_at,
    i.created_at,
    i.version,
    p.full_name,
    p.mrn,
    coalesce((
      select sum(pay.amount_minor)
      from public.payments pay
      where pay.invoice_id = i.id
        and pay.hospital_id = i.hospital_id
        and pay.deleted_at is null
    ), 0)::bigint,
    coalesce((
      select sum(cn.amount_minor)
      from public.credit_notes cn
      where cn.invoice_id = i.id
        and cn.hospital_id = i.hospital_id
    ), 0)::bigint
  from public.invoices i
  join public.patients p
    on p.id = i.patient_id
   and p.hospital_id = i.hospital_id
  where i.hospital_id = private.current_hospital_id()
    and i.deleted_at is null
    and (select private.has_permission('finance:invoice:read'))
  order by i.created_at desc
  limit greatest(1, least(coalesce(p_limit, 200), 500));
$$;

revoke execute on function public.list_invoices(integer) from public, anon;
grant execute on function public.list_invoices(integer) to authenticated;

drop policy if exists invoices_select on public.invoices;
create policy invoices_select on public.invoices
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('finance:invoice:read'))
  and deleted_at is null
);

drop policy if exists invoice_lines_select on public.invoice_lines;
create policy invoice_lines_select on public.invoice_lines
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('finance:invoice:read'))
);

drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('finance:invoice:read'))
);

drop policy if exists credit_notes_select on public.credit_notes;
create policy credit_notes_select on public.credit_notes
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('finance:invoice:read'))
);

drop policy if exists receipts_select on public.receipts;
create policy receipts_select on public.receipts
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('finance:invoice:read'))
);

drop policy if exists expenses_select on public.expenses;
create policy expenses_select on public.expenses
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (
    (select private.has_permission('finance:dashboard:read'))
    or (select private.has_permission('finance:expense:create'))
    or (select private.has_permission('finance:report:read'))
  )
  and deleted_at is null
);
