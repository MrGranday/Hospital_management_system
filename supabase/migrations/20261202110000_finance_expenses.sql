-- Finance: expense tracking and reporting support.

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  expense_no text not null check (btrim(expense_no) <> ''),
  category text not null check (btrim(category) <> ''),
  description text not null check (btrim(description) <> ''),
  amount_minor integer not null check (amount_minor > 0),
  currency char(3) not null default 'AFN',
  vendor text,
  payment_method text not null default 'cash'
    check (payment_method in ('cash', 'card', 'transfer', 'cheque', 'other')),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'overdue', 'void')),
  expense_date date not null default current_date,
  paid_at timestamptz,
  notes text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1,
  constraint expenses_expense_no_hospital_key unique (hospital_id, expense_no)
);

create index expenses_hospital_date_idx
  on public.expenses (hospital_id, expense_date desc)
  where deleted_at is null;
create index expenses_hospital_status_idx
  on public.expenses (hospital_id, status)
  where deleted_at is null;

create or replace function private.prepare_expense_row()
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
    new.expense_no := old.expense_no;
    new.category := old.category;
    new.description := old.description;
    new.amount_minor := old.amount_minor;
    new.currency := old.currency;
    new.expense_date := old.expense_date;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger expenses_prepare
before insert or update on public.expenses
for each row execute function private.prepare_expense_row();

create trigger expenses_audit
after insert or update or delete on public.expenses
for each row execute function private.write_audit_event();

alter table public.expenses enable row level security;

create policy expenses_select on public.expenses
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('finance:read'))
  and deleted_at is null
);

create policy expenses_insert on public.expenses
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('finance:create'))
);

create policy expenses_update on public.expenses
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('finance:update'))
  and deleted_at is null
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('finance:update'))
  and deleted_at is null
);

revoke all on public.expenses from authenticated, anon;
grant select on public.expenses to authenticated;
grant insert (
  hospital_id, expense_no, category, description, amount_minor, currency,
  vendor, payment_method, status, expense_date, notes
) on public.expenses to authenticated;
grant update (
  status, paid_at, vendor, payment_method, notes
) on public.expenses to authenticated;

create or replace function public.create_expense(
  p_category text,
  p_description text,
  p_amount_minor integer,
  p_currency text,
  p_vendor text,
  p_payment_method text,
  p_expense_date date,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_expense_id uuid;
  v_expense_no text;
  v_sequence bigint;
  v_currency text := upper(btrim(coalesce(p_currency, '')));
begin
  if not (select private.has_permission('finance:create')) then
    raise exception 'Not authorized';
  end if;
  if btrim(coalesce(p_description, '')) = '' then
    raise exception 'Expense description is required';
  end if;
  if btrim(coalesce(p_category, '')) = '' then
    raise exception 'Expense category is required';
  end if;
  if coalesce(p_amount_minor, 0) <= 0 then
    raise exception 'Expense amount must be greater than zero';
  end if;
  if v_currency !~ '^[A-Z]{3}$' then
    raise exception 'Invalid currency';
  end if;
  if coalesce(p_payment_method, '') not in ('cash', 'card', 'transfer', 'cheque', 'other') then
    raise exception 'Invalid payment method';
  end if;

  insert into public.hospital_counters (hospital_id, name, next_value)
  values (v_hospital_id, 'expense', 2)
  on conflict (hospital_id, name)
  do update set next_value = public.hospital_counters.next_value + 1
  returning next_value - 1 into v_sequence;

  v_expense_no := 'EXP-' || to_char(current_date, 'YYYYMMDD') || '-' || lpad(v_sequence::text, 4, '0');

  insert into public.expenses (
    hospital_id, expense_no, category, description, amount_minor, currency,
    vendor, payment_method, status, expense_date, notes
  ) values (
    v_hospital_id, v_expense_no, btrim(p_category), btrim(p_description),
    p_amount_minor, v_currency, nullif(btrim(p_vendor), ''),
    p_payment_method, 'pending', coalesce(p_expense_date, current_date),
    nullif(btrim(p_notes), '')
  )
  returning id into v_expense_id;

  return v_expense_id;
end;
$$;

create or replace function public.pay_expense(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital_id uuid := private.current_hospital_id();
  v_expense public.expenses%rowtype;
begin
  if not (select private.has_permission('finance:update')) then
    raise exception 'Not authorized';
  end if;

  select * into v_expense
  from public.expenses
  where id = p_expense_id and hospital_id = v_hospital_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Expense not found';
  end if;
  if v_expense.status not in ('pending', 'overdue') then
    raise exception 'This expense cannot be paid';
  end if;

  update public.expenses
  set status = 'paid', paid_at = now()
  where id = p_expense_id;
end;
$$;

grant execute on function public.create_expense(text, text, integer, text, text, text, date, text) to authenticated;
grant execute on function public.pay_expense(uuid) to authenticated;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (values
  ('hospital_admin', 'finance:create'),
  ('hospital_admin', 'finance:update'),
  ('hospital_admin', 'finance:export')
) as grants(role_key, permission_key)
join public.roles r on r.key = grants.role_key
join public.permissions p on p.key = grants.permission_key
on conflict (role_id, permission_id) do nothing;
