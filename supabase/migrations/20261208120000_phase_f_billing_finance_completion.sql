-- Phase F: Billing & Finance Completion
-- Credit Notes/Refunds, Patient Deposits, Cashier Shifts, Exchange Rates,
-- Managed Expense Categories, and Supplier Payments.

-- F.1 Credit Notes & Refunds (extend existing credit_notes with approval & status)
alter table public.credit_notes
  add column if not exists credit_note_no text,
  add column if not exists status text not null default 'pending',
  add column if not exists approved_by uuid references auth.users (id),
  add column if not exists approved_at timestamptz;

create index if not exists credit_notes_hospital_status_idx
  on public.credit_notes (hospital_id, status, created_at desc);

-- F.2 Patient Deposits / Advance Payments
create table if not exists public.patient_deposits (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  patient_id uuid not null references public.patients (id),
  deposit_no text not null check (btrim(deposit_no) <> ''),
  amount_minor integer not null check (amount_minor > 0),
  applied_minor integer not null check (applied_minor >= 0) default 0,
  refunded_minor integer not null check (refunded_minor >= 0) default 0,
  currency char(3) not null default 'AFN',
  payment_method text not null check (payment_method in ('cash', 'card', 'transfer')) default 'cash',
  status text not null check (status in ('active', 'applied', 'refunded')) default 'active',
  received_by uuid not null references auth.users (id) default auth.uid(),
  notes text,
  created_at timestamptz not null default now(),
  constraint patient_deposits_no_hospital_key unique (hospital_id, deposit_no)
);

create index if not exists patient_deposits_hospital_patient_idx
  on public.patient_deposits (hospital_id, patient_id, created_at desc);

create trigger patient_deposits_audit
  after insert or update or delete on public.patient_deposits
  for each row execute function private.write_audit_event();

alter table public.patient_deposits enable row level security;

create policy patient_deposits_select on public.patient_deposits
  for select to authenticated
  using (hospital_id = (select private.current_hospital_id()));

create policy patient_deposits_insert on public.patient_deposits
  for insert to authenticated
  with check (hospital_id = (select private.current_hospital_id()));

create policy patient_deposits_update on public.patient_deposits
  for update to authenticated
  using (hospital_id = (select private.current_hospital_id()))
  with check (hospital_id = (select private.current_hospital_id()));

revoke all on public.patient_deposits from anon, authenticated;
grant select, insert, update on public.patient_deposits to authenticated;

-- F.2 Cashier Shifts (open with float, close with counted cash & variance)
create table if not exists public.cash_shifts (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  shift_no text not null check (btrim(shift_no) <> ''),
  cashier_id uuid not null references auth.users (id) default auth.uid(),
  status text not null check (status in ('open', 'closed', 'reviewed')) default 'open',
  opening_float_minor integer not null check (opening_float_minor >= 0) default 0,
  expected_cash_minor integer not null check (expected_cash_minor >= 0) default 0,
  counted_cash_minor integer check (counted_cash_minor >= 0),
  variance_minor integer,
  currency char(3) not null default 'AFN',
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  reviewed_by uuid references auth.users (id),
  reviewed_at timestamptz,
  notes text,
  constraint cash_shifts_no_hospital_key unique (hospital_id, shift_no)
);

create index if not exists cash_shifts_hospital_status_idx
  on public.cash_shifts (hospital_id, status, opened_at desc);

create trigger cash_shifts_audit
  after insert or update or delete on public.cash_shifts
  for each row execute function private.write_audit_event();

alter table public.cash_shifts enable row level security;

create policy cash_shifts_select on public.cash_shifts
  for select to authenticated
  using (hospital_id = (select private.current_hospital_id()));

create policy cash_shifts_insert on public.cash_shifts
  for insert to authenticated
  with check (hospital_id = (select private.current_hospital_id()));

create policy cash_shifts_update on public.cash_shifts
  for update to authenticated
  using (hospital_id = (select private.current_hospital_id()))
  with check (hospital_id = (select private.current_hospital_id()));

revoke all on public.cash_shifts from anon, authenticated;
grant select, insert, update on public.cash_shifts to authenticated;

-- F.2 Exchange Rates (integer rational representation, zero floats)
create table if not exists public.exchange_rates (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  base_currency char(3) not null,
  quote_currency char(3) not null,
  rate_numerator integer not null check (rate_numerator > 0),
  rate_denominator integer not null check (rate_denominator > 0) default 1,
  effective_date date not null default current_date,
  is_active boolean not null default true,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists exchange_rates_hospital_pair_idx
  on public.exchange_rates (hospital_id, base_currency, quote_currency, effective_date desc);

create trigger exchange_rates_audit
  after insert or update or delete on public.exchange_rates
  for each row execute function private.write_audit_event();

alter table public.exchange_rates enable row level security;

create policy exchange_rates_select on public.exchange_rates
  for select to authenticated
  using (hospital_id = (select private.current_hospital_id()));

create policy exchange_rates_insert on public.exchange_rates
  for insert to authenticated
  with check (hospital_id = (select private.current_hospital_id()));

revoke all on public.exchange_rates from anon, authenticated;
grant select, insert on public.exchange_rates to authenticated;

-- F.3 Managed Expense Categories
create table if not exists public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  name text not null check (btrim(name) <> ''),
  approval_threshold_minor integer not null check (approval_threshold_minor >= 0) default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint expense_categories_name_hospital_key unique (hospital_id, name)
);

alter table public.expense_categories enable row level security;

create policy expense_categories_select on public.expense_categories
  for select to authenticated
  using (hospital_id = (select private.current_hospital_id()));

create policy expense_categories_insert on public.expense_categories
  for insert to authenticated
  with check (hospital_id = (select private.current_hospital_id()));

revoke all on public.expense_categories from anon, authenticated;
grant select, insert on public.expense_categories to authenticated;

-- F.3 Supplier Payments (payables settlement)
create table if not exists public.supplier_payments (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  supplier_id uuid not null references public.suppliers (id),
  payment_no text not null check (btrim(payment_no) <> ''),
  amount_minor integer not null check (amount_minor > 0),
  currency char(3) not null default 'AFN',
  payment_method text not null check (payment_method in ('cash', 'card', 'transfer')) default 'transfer',
  reference_no text,
  paid_by uuid not null references auth.users (id) default auth.uid(),
  paid_at timestamptz not null default now(),
  notes text,
  created_at timestamptz not null default now(),
  constraint supplier_payments_no_hospital_key unique (hospital_id, payment_no)
);

create index if not exists supplier_payments_hospital_supplier_idx
  on public.supplier_payments (hospital_id, supplier_id, paid_at desc);

create trigger supplier_payments_audit
  after insert or update or delete on public.supplier_payments
  for each row execute function private.write_audit_event();

alter table public.supplier_payments enable row level security;

create policy supplier_payments_select on public.supplier_payments
  for select to authenticated
  using (hospital_id = (select private.current_hospital_id()));

create policy supplier_payments_insert on public.supplier_payments
  for insert to authenticated
  with check (hospital_id = (select private.current_hospital_id()));

revoke all on public.supplier_payments from anon, authenticated;
grant select, insert on public.supplier_payments to authenticated;
