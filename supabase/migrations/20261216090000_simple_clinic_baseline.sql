-- Simple hospital/clinic baseline. Replaces the old complex schema.
-- Fixed roles, strict tenant isolation, integer money (AFN minor units),
-- append-only money/audit/stock records, and no hard deletes.

create schema if not exists private;
create schema if not exists audit;
create schema if not exists platform;

revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;
grant usage on schema audit, platform to authenticated;

-- ---------------------------------------------------------------------------
-- Fixed role permissions
-- ---------------------------------------------------------------------------

create or replace function private.role_permissions(p_role text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_role
    when 'super_admin' then array[
      'platform:hospitals:read', 'platform:hospitals:write', 'platform:audit:read',
      'settings:manage', 'users:manage',
      'patients:read', 'patients:create', 'patients:update',
      'appointments:read', 'appointments:create', 'appointments:update',
      'appointments:cancel', 'appointments:print',
      'visits:read', 'visits:update', 'visits:checkout',
      'opd:read', 'opd:write', 'checkups:write', 'prescriptions:write',
      'pharmacy:read', 'pharmacy:dispense', 'pharmacy_sales:create',
      'medicines:manage', 'stock:receive', 'stock:read',
      'lab:read', 'lab:result:write', 'lab:print', 'lab_walkin:create',
      'lab_tests:manage', 'ipd:read', 'beds:manage',
      'admissions:admit', 'admissions:transfer', 'admissions:release',
      'admissions:request', 'ward_notes:write',
      'billing:read', 'billing:write', 'billing:approve', 'billing:print',
      'payments:create', 'cashier:reports:read',
      'finance:read', 'expenses:create', 'reports:read', 'reports:export',
      'audit:read', 'doctor_profile:manage'
    ]::text[]
    when 'hospital_admin' then array[
      'settings:manage', 'users:manage',
      'patients:read', 'patients:create', 'patients:update',
      'appointments:read', 'appointments:create', 'appointments:update',
      'appointments:cancel', 'appointments:print',
      'visits:read', 'visits:update', 'visits:checkout',
      'opd:read', 'opd:write', 'checkups:write', 'prescriptions:write',
      'pharmacy:read', 'pharmacy:dispense', 'pharmacy_sales:create',
      'medicines:manage', 'stock:receive', 'stock:read',
      'lab:read', 'lab:result:write', 'lab:print', 'lab_walkin:create',
      'lab_tests:manage', 'ipd:read', 'beds:manage',
      'admissions:admit', 'admissions:transfer', 'admissions:release',
      'admissions:request', 'ward_notes:write',
      'billing:read', 'billing:write', 'billing:approve', 'billing:print',
      'payments:create', 'cashier:reports:read',
      'finance:read', 'expenses:create', 'reports:read', 'reports:export',
      'audit:read', 'doctor_profile:manage'
    ]::text[]
    when 'receptionist' then array[
      'patients:read', 'patients:create', 'patients:update',
      'appointments:read', 'appointments:create', 'appointments:update',
      'appointments:cancel', 'appointments:print',
      'visits:read', 'visits:update', 'visits:checkout',
      'opd:read', 'billing:read', 'billing:write', 'billing:print',
      'lab:read', 'lab_walkin:create', 'lab:print',
      'ipd:read', 'beds:manage', 'admissions:admit', 'admissions:release',
      'reports:read'
    ]::text[]
    when 'doctor' then array[
      'patients:read', 'appointments:read', 'appointments:print',
      'visits:read', 'visits:update', 'visits:checkout',
      'opd:read', 'opd:write', 'checkups:write', 'prescriptions:write',
      'pharmacy:read', 'lab:read', 'lab:print', 'lab_walkin:create',
      'ipd:read', 'beds:manage', 'admissions:admit', 'admissions:transfer',
      'admissions:release', 'admissions:request', 'ward_notes:write',
      'billing:read', 'reports:read', 'doctor_profile:manage'
    ]::text[]
    when 'cashier' then array[
      'patients:read', 'appointments:read', 'appointments:print',
      'visits:read', 'visits:update', 'visits:checkout',
      'opd:read', 'lab:read', 'lab:print',
      'billing:read', 'billing:write', 'billing:print',
      'payments:create', 'cashier:reports:read', 'reports:read',
      'reports:export'
    ]::text[]
    when 'pharmacist' then array[
      'patients:read', 'visits:read', 'opd:read',
      'pharmacy:read', 'pharmacy:dispense', 'pharmacy_sales:create',
      'medicines:manage', 'stock:receive', 'stock:read',
      'billing:read', 'reports:read', 'reports:export'
    ]::text[]
    when 'lab_technician' then array[
      'patients:read', 'visits:read', 'opd:read',
      'lab:read', 'lab:result:write', 'lab:print', 'lab_walkin:create',
      'lab_tests:manage', 'billing:read', 'reports:read', 'reports:export'
    ]::text[]
    when 'ward_staff' then array[
      'patients:read', 'visits:read', 'opd:read', 'ipd:read',
      'beds:manage', 'admissions:admit', 'admissions:transfer',
      'admissions:release', 'admissions:request', 'ward_notes:write',
      'billing:read'
    ]::text[]
    when 'finance_manager' then array[
      'patients:read', 'visits:read', 'billing:read', 'payments:create',
      'finance:read', 'expenses:create', 'reports:read', 'reports:export',
      'cashier:reports:read'
    ]::text[]
    else array[]::text[]
  end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.hospitals (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name_en text not null check (btrim(name_en) <> ''),
  name_local text not null default '',
  address text not null default '',
  phones text[] not null default '{}',
  logo_path text,
  status text not null default 'active' check (status in ('active', 'suspended')),
  timezone text not null default 'Asia/Kabul',
  currency text not null default 'AFN',
  has_ipd boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete restrict,
  hospital_id uuid references public.hospitals (id) on delete restrict,
  username text not null check (username ~ '^[a-z0-9][a-z0-9._-]{1,49}$'),
  full_name text not null check (btrim(full_name) <> ''),
  role text not null check (role in (
    'super_admin', 'hospital_admin', 'receptionist', 'doctor', 'cashier',
    'pharmacist', 'lab_technician', 'ward_staff', 'finance_manager'
  )),
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint profiles_hospital_username_key unique (hospital_id, username),
  constraint profiles_user_hospital_key unique (user_id, hospital_id),
  constraint profiles_super_admin_scope check (
    (role = 'super_admin' and hospital_id is null)
    or (role <> 'super_admin' and hospital_id is not null)
  )
);

create unique index profiles_platform_username_key
  on public.profiles (username) where hospital_id is null;

create table public.hospital_settings (
  hospital_id uuid primary key references public.hospitals (id) on delete restrict,
  calendar text not null default 'jalali' check (calendar in ('jalali', 'gregorian')),
  print_language text not null default 'en' check (print_language in ('en', 'fa', 'ps')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id)
);

create table public.hospital_counters (
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  counter_key text not null,
  value bigint not null default 0 check (value >= 0),
  primary key (hospital_id, counter_key)
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint departments_id_hospital_key unique (id, hospital_id),
  constraint departments_hospital_name_key unique (hospital_id, name)
);

create table public.doctor_profiles (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  user_id uuid not null,
  department_id uuid,
  consultation_fee_minor integer not null default 0 check (consultation_fee_minor >= 0),
  prescription_header text not null default '',
  prescription_footer text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint doctor_profiles_id_hospital_key unique (id, hospital_id),
  constraint doctor_profiles_hospital_user_key unique (hospital_id, user_id),
  constraint doctor_profiles_user_fk foreign key (user_id, hospital_id)
    references public.profiles (user_id, hospital_id),
  constraint doctor_profiles_department_fk foreign key (department_id, hospital_id)
    references public.departments (id, hospital_id)
);

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  mrn text not null check (btrim(mrn) <> ''),
  full_name text not null check (btrim(full_name) <> ''),
  father_name text not null default '',
  phone text not null default '',
  age_years integer not null check (age_years between 0 and 150),
  sex text not null check (sex in ('male', 'female')),
  address text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint patients_id_hospital_key unique (id, hospital_id),
  constraint patients_hospital_mrn_key unique (hospital_id, mrn)
);

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  patient_id uuid not null,
  type text not null check (type in ('opd', 'ipd', 'emergency')),
  status text not null default 'open' check (status in ('open', 'closed')),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint visits_id_hospital_key unique (id, hospital_id),
  constraint visits_patient_fk foreign key (patient_id, hospital_id)
    references public.patients (id, hospital_id),
  constraint visits_closed_after_open check (closed_at is null or closed_at >= opened_at),
  constraint visits_closed_status check (
    (status = 'open' and closed_at is null)
    or (status = 'closed' and closed_at is not null)
  )
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  patient_id uuid not null,
  doctor_id uuid not null,
  department_id uuid,
  visit_id uuid not null,
  appointment_date date not null default current_date,
  appointment_time time,
  token_number integer not null check (token_number > 0),
  status text not null default 'scheduled' check (
    status in ('scheduled', 'present', 'in_consultation', 'completed', 'cancelled', 'no_show')
  ),
  fee_minor integer not null default 0 check (fee_minor >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint appointments_id_hospital_key unique (id, hospital_id),
  constraint appointments_hospital_visit_key unique (hospital_id, visit_id),
  constraint appointments_token_key unique (hospital_id, doctor_id, appointment_date, token_number),
  constraint appointments_patient_fk foreign key (patient_id, hospital_id)
    references public.patients (id, hospital_id),
  constraint appointments_doctor_fk foreign key (doctor_id, hospital_id)
    references public.profiles (user_id, hospital_id),
  constraint appointments_department_fk foreign key (department_id, hospital_id)
    references public.departments (id, hospital_id),
  constraint appointments_visit_fk foreign key (visit_id, hospital_id)
    references public.visits (id, hospital_id)
);

create table public.checkups (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  visit_id uuid not null,
  doctor_id uuid not null,
  complaint text not null default '',
  history text not null default '',
  examination text not null default '',
  diagnosis text not null default '',
  plan text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint checkups_id_hospital_key unique (id, hospital_id),
  constraint checkups_hospital_visit_key unique (hospital_id, visit_id),
  constraint checkups_visit_fk foreign key (visit_id, hospital_id)
    references public.visits (id, hospital_id),
  constraint checkups_doctor_fk foreign key (doctor_id, hospital_id)
    references public.profiles (user_id, hospital_id)
);

create table public.allergies (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  patient_id uuid not null,
  allergy text not null check (btrim(allergy) <> ''),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint allergies_id_hospital_key unique (id, hospital_id),
  constraint allergies_patient_fk foreign key (patient_id, hospital_id)
    references public.patients (id, hospital_id)
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  name text not null check (btrim(name) <> ''),
  price_minor integer not null default 0 check (price_minor >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint services_id_hospital_key unique (id, hospital_id),
  constraint services_hospital_name_key unique (hospital_id, name)
);

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint expense_categories_id_hospital_key unique (id, hospital_id),
  constraint expense_categories_hospital_name_key unique (hospital_id, name)
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  brand_name text not null check (btrim(brand_name) <> ''),
  generic_name text not null default '',
  form text not null default '',
  strength text not null default '',
  sale_price_minor integer not null default 0 check (sale_price_minor >= 0),
  low_stock_level integer not null default 0 check (low_stock_level >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint items_id_hospital_key unique (id, hospital_id)
);

create table public.item_batches (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  item_id uuid not null,
  quantity integer not null default 0 check (quantity >= 0),
  expiry_date date not null,
  purchase_price_minor integer not null default 0 check (purchase_price_minor >= 0),
  supplier_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint item_batches_id_hospital_key unique (id, hospital_id),
  constraint item_batches_item_fk foreign key (item_id, hospital_id)
    references public.items (id, hospital_id)
);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  bill_no text not null check (btrim(bill_no) <> ''),
  patient_id uuid,
  walk_in_name text not null default '',
  visit_id uuid,
  category text not null check (category in (
    'appointment', 'pharmacy_patient', 'pharmacy_walkin', 'lab_patient',
    'lab_walkin', 'bed_stay', 'other'
  )),
  total_minor integer not null default 0 check (total_minor >= 0),
  discount_minor integer not null default 0 check (discount_minor >= 0),
  discount_reason text not null default '',
  discount_approved_by uuid,
  paid_minor integer not null default 0 check (paid_minor >= 0),
  status text not null default 'unpaid' check (status in ('unpaid', 'partial', 'paid', 'cancelled')),
  cancel_reason text not null default '',
  cancelled_at timestamptz,
  cancelled_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint invoices_id_hospital_key unique (id, hospital_id),
  constraint invoices_hospital_bill_no_key unique (hospital_id, bill_no),
  constraint invoices_patient_fk foreign key (patient_id, hospital_id)
    references public.patients (id, hospital_id),
  constraint invoices_visit_fk foreign key (visit_id, hospital_id)
    references public.visits (id, hospital_id),
  constraint invoices_discount_approver_fk foreign key (discount_approved_by, hospital_id)
    references public.profiles (user_id, hospital_id),
  constraint invoices_cancelled_by_fk foreign key (cancelled_by, hospital_id)
    references public.profiles (user_id, hospital_id),
  constraint invoices_owner_check check (patient_id is not null or btrim(walk_in_name) <> ''),
  constraint invoices_discount_check check (
    discount_minor <= total_minor
    and (discount_minor = 0 or (btrim(discount_reason) <> '' and discount_approved_by is not null))
  ),
  constraint invoices_cancel_check check (
    status <> 'cancelled' or btrim(cancel_reason) <> ''
  ),
  constraint invoices_paid_check check (paid_minor <= total_minor - discount_minor)
);

create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  invoice_id uuid not null,
  category text not null check (category in (
    'appointment', 'pharmacy_patient', 'pharmacy_walkin', 'lab_patient',
    'lab_walkin', 'bed_stay', 'other'
  )),
  description text not null check (btrim(description) <> ''),
  quantity integer not null check (quantity > 0),
  unit_price_minor integer not null check (unit_price_minor >= 0),
  line_total_minor integer not null check (line_total_minor = quantity * unit_price_minor),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint invoice_lines_id_hospital_key unique (id, hospital_id),
  constraint invoice_lines_invoice_fk foreign key (invoice_id, hospital_id)
    references public.invoices (id, hospital_id)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  invoice_id uuid not null,
  amount_minor integer not null check (amount_minor > 0),
  cashier_id uuid not null,
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint payments_id_hospital_key unique (id, hospital_id),
  constraint payments_invoice_fk foreign key (invoice_id, hospital_id)
    references public.invoices (id, hospital_id),
  constraint payments_cashier_fk foreign key (cashier_id, hospital_id)
    references public.profiles (user_id, hospital_id)
);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  invoice_id uuid not null,
  payment_id uuid,
  amount_minor integer not null check (amount_minor > 0),
  reason text not null check (btrim(reason) <> ''),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint refunds_id_hospital_key unique (id, hospital_id),
  constraint refunds_invoice_fk foreign key (invoice_id, hospital_id)
    references public.invoices (id, hospital_id),
  constraint refunds_payment_fk foreign key (payment_id, hospital_id)
    references public.payments (id, hospital_id),
  constraint refunds_approver_fk foreign key (approved_by, hospital_id)
    references public.profiles (user_id, hospital_id),
  constraint refunds_approval_check check (
    status <> 'approved' or (approved_by is not null and approved_at is not null)
  )
);

create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  visit_id uuid not null,
  patient_id uuid not null,
  doctor_id uuid not null,
  invoice_id uuid,
  status text not null default 'new' check (
    status in ('new', 'waiting_payment', 'ready', 'dispensed', 'cancelled')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint prescriptions_id_hospital_key unique (id, hospital_id),
  constraint prescriptions_visit_fk foreign key (visit_id, hospital_id)
    references public.visits (id, hospital_id),
  constraint prescriptions_patient_fk foreign key (patient_id, hospital_id)
    references public.patients (id, hospital_id),
  constraint prescriptions_doctor_fk foreign key (doctor_id, hospital_id)
    references public.profiles (user_id, hospital_id),
  constraint prescriptions_invoice_fk foreign key (invoice_id, hospital_id)
    references public.invoices (id, hospital_id)
);

create table public.prescription_items (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  prescription_id uuid not null,
  medicine_id uuid,
  medicine_name text not null default '',
  dose text not null check (btrim(dose) <> ''),
  frequency text not null check (btrim(frequency) <> ''),
  days integer not null default 1 check (days > 0),
  quantity integer not null check (quantity > 0),
  instruction text not null default '',
  status text not null default 'pending' check (status in ('pending', 'dispensed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint prescription_items_id_hospital_key unique (id, hospital_id),
  constraint prescription_items_prescription_fk foreign key (prescription_id, hospital_id)
    references public.prescriptions (id, hospital_id),
  constraint prescription_items_medicine_fk foreign key (medicine_id, hospital_id)
    references public.items (id, hospital_id),
  constraint prescription_items_medicine_check check (
    medicine_id is not null or btrim(medicine_name) <> ''
  )
);

create table public.dispensations (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  prescription_id uuid not null,
  prescription_item_id uuid not null,
  batch_id uuid,
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint dispensations_id_hospital_key unique (id, hospital_id),
  constraint dispensations_prescription_fk foreign key (prescription_id, hospital_id)
    references public.prescriptions (id, hospital_id),
  constraint dispensations_item_fk foreign key (prescription_item_id, hospital_id)
    references public.prescription_items (id, hospital_id),
  constraint dispensations_batch_fk foreign key (batch_id, hospital_id)
    references public.item_batches (id, hospital_id)
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  item_id uuid not null,
  batch_id uuid,
  quantity_change integer not null check (quantity_change <> 0),
  movement_type text not null check (movement_type in ('receive', 'dispense', 'sale')),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint stock_movements_id_hospital_key unique (id, hospital_id),
  constraint stock_movements_item_fk foreign key (item_id, hospital_id)
    references public.items (id, hospital_id),
  constraint stock_movements_batch_fk foreign key (batch_id, hospital_id)
    references public.item_batches (id, hospital_id)
);

create table public.pharmacy_sales (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  patient_id uuid,
  walk_in_name text not null default '',
  walk_in_phone text not null default '',
  invoice_id uuid,
  status text not null default 'waiting_payment' check (
    status in ('waiting_payment', 'paid', 'handed_over', 'cancelled')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint pharmacy_sales_id_hospital_key unique (id, hospital_id),
  constraint pharmacy_sales_patient_fk foreign key (patient_id, hospital_id)
    references public.patients (id, hospital_id),
  constraint pharmacy_sales_invoice_fk foreign key (invoice_id, hospital_id)
    references public.invoices (id, hospital_id),
  constraint pharmacy_sales_owner_check check (
    patient_id is not null or btrim(walk_in_name) <> ''
  )
);

create table public.pharmacy_sale_items (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  sale_id uuid not null,
  item_id uuid not null,
  batch_id uuid,
  quantity integer not null check (quantity > 0),
  unit_price_minor integer not null check (unit_price_minor >= 0),
  line_total_minor integer not null check (line_total_minor = quantity * unit_price_minor),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint pharmacy_sale_items_id_hospital_key unique (id, hospital_id),
  constraint pharmacy_sale_items_sale_fk foreign key (sale_id, hospital_id)
    references public.pharmacy_sales (id, hospital_id),
  constraint pharmacy_sale_items_item_fk foreign key (item_id, hospital_id)
    references public.items (id, hospital_id),
  constraint pharmacy_sale_items_batch_fk foreign key (batch_id, hospital_id)
    references public.item_batches (id, hospital_id)
);

create table public.lab_tests (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  name text not null check (btrim(name) <> ''),
  category text not null default 'lab' check (category in ('lab', 'radiology')),
  price_minor integer not null default 0 check (price_minor >= 0),
  unit text not null default '',
  normal_range text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint lab_tests_id_hospital_key unique (id, hospital_id),
  constraint lab_tests_hospital_name_key unique (hospital_id, name, category)
);

create table public.lab_orders (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  patient_id uuid,
  visit_id uuid,
  doctor_id uuid,
  walk_in_name text not null default '',
  walk_in_age integer check (walk_in_age between 0 and 150),
  walk_in_sex text check (walk_in_sex is null or walk_in_sex in ('male', 'female')),
  invoice_id uuid,
  status text not null default 'new' check (
    status in ('new', 'waiting_payment', 'in_progress', 'done', 'cancelled')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint lab_orders_id_hospital_key unique (id, hospital_id),
  constraint lab_orders_patient_fk foreign key (patient_id, hospital_id)
    references public.patients (id, hospital_id),
  constraint lab_orders_visit_fk foreign key (visit_id, hospital_id)
    references public.visits (id, hospital_id),
  constraint lab_orders_doctor_fk foreign key (doctor_id, hospital_id)
    references public.profiles (user_id, hospital_id),
  constraint lab_orders_invoice_fk foreign key (invoice_id, hospital_id)
    references public.invoices (id, hospital_id),
  constraint lab_orders_owner_check check (
    (patient_id is not null)
    or (
      btrim(walk_in_name) <> ''
      and walk_in_age is not null
      and walk_in_sex is not null
    )
  )
);

create table public.lab_order_items (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  lab_order_id uuid not null,
  test_id uuid not null,
  result text not null default '',
  status text not null default 'pending' check (status in ('pending', 'done', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint lab_order_items_id_hospital_key unique (id, hospital_id),
  constraint lab_order_items_order_test_key unique (hospital_id, lab_order_id, test_id),
  constraint lab_order_items_order_fk foreign key (lab_order_id, hospital_id)
    references public.lab_orders (id, hospital_id),
  constraint lab_order_items_test_fk foreign key (test_id, hospital_id)
    references public.lab_tests (id, hospital_id)
);

create table public.wards (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint wards_id_hospital_key unique (id, hospital_id),
  constraint wards_hospital_name_key unique (hospital_id, name)
);

create table public.beds (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  ward_id uuid not null,
  bed_number text not null check (btrim(bed_number) <> ''),
  daily_price_minor integer not null default 0 check (daily_price_minor >= 0),
  status text not null default 'free' check (status in ('free', 'occupied')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint beds_id_hospital_key unique (id, hospital_id),
  constraint beds_hospital_ward_bed_key unique (hospital_id, ward_id, bed_number),
  constraint beds_ward_fk foreign key (ward_id, hospital_id)
    references public.wards (id, hospital_id)
);

create table public.admissions (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  visit_id uuid not null,
  bed_id uuid not null,
  admitted_at timestamptz not null default now(),
  discharged_at timestamptz,
  discharge_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint admissions_id_hospital_key unique (id, hospital_id),
  constraint admissions_visit_fk foreign key (visit_id, hospital_id)
    references public.visits (id, hospital_id),
  constraint admissions_bed_fk foreign key (bed_id, hospital_id)
    references public.beds (id, hospital_id),
  constraint admissions_discharge_after_admit check (
    discharged_at is null or discharged_at >= admitted_at
  )
);

create unique index admissions_active_bed_key
  on public.admissions (hospital_id, bed_id) where discharged_at is null;
create unique index admissions_active_visit_key
  on public.admissions (hospital_id, visit_id) where discharged_at is null;

create table public.ward_notes (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  admission_id uuid not null,
  note_date date not null default current_date,
  note text not null check (btrim(note) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint ward_notes_id_hospital_key unique (id, hospital_id),
  constraint ward_notes_admission_fk foreign key (admission_id, hospital_id)
    references public.admissions (id, hospital_id)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  category_id uuid not null,
  description text not null check (btrim(description) <> ''),
  amount_minor integer not null check (amount_minor > 0),
  spent_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  constraint expenses_id_hospital_key unique (id, hospital_id),
  constraint expenses_category_fk foreign key (category_id, hospital_id)
    references public.expense_categories (id, hospital_id)
);

-- Indexes for common queries and tenant keys.
create index profiles_hospital_role_idx on public.profiles (hospital_id, role);
create index doctor_profiles_department_idx on public.doctor_profiles (hospital_id, department_id);
create index patients_hospital_name_idx on public.patients (hospital_id, full_name);
create index patients_hospital_phone_idx on public.patients (hospital_id, phone);
create index visits_hospital_patient_status_idx on public.visits (hospital_id, patient_id, status);
create index appointments_hospital_date_doctor_idx on public.appointments (hospital_id, appointment_date, doctor_id, status);
create index checkups_hospital_doctor_idx on public.checkups (hospital_id, doctor_id);
create index allergies_hospital_patient_idx on public.allergies (hospital_id, patient_id);
create index items_hospital_brand_idx on public.items (hospital_id, brand_name);
create index item_batches_hospital_item_expiry_idx on public.item_batches (hospital_id, item_id, expiry_date);
create index stock_movements_hospital_item_idx on public.stock_movements (hospital_id, item_id, created_at desc);
create index prescriptions_hospital_visit_status_idx on public.prescriptions (hospital_id, visit_id, status);
create index prescription_items_hospital_prescription_idx on public.prescription_items (hospital_id, prescription_id);
create index dispensations_hospital_prescription_idx on public.dispensations (hospital_id, prescription_id);
create index pharmacy_sales_hospital_status_idx on public.pharmacy_sales (hospital_id, status);
create index pharmacy_sale_items_hospital_sale_idx on public.pharmacy_sale_items (hospital_id, sale_id);
create index lab_orders_hospital_status_idx on public.lab_orders (hospital_id, status);
create index lab_order_items_hospital_order_idx on public.lab_order_items (hospital_id, lab_order_id);
create index beds_hospital_ward_idx on public.beds (hospital_id, ward_id);
create index ward_notes_hospital_admission_idx on public.ward_notes (hospital_id, admission_id, note_date desc);
create index invoices_hospital_status_idx on public.invoices (hospital_id, status);
create index invoices_hospital_patient_idx on public.invoices (hospital_id, patient_id);
create index invoice_lines_hospital_invoice_idx on public.invoice_lines (hospital_id, invoice_id);
create index payments_hospital_invoice_idx on public.payments (hospital_id, invoice_id);
create index payments_hospital_paid_at_idx on public.payments (hospital_id, paid_at desc);
create index refunds_hospital_invoice_idx on public.refunds (hospital_id, invoice_id);
create index expenses_hospital_spent_on_idx on public.expenses (hospital_id, spent_on desc);

-- ---------------------------------------------------------------------------
-- Audit tables
-- ---------------------------------------------------------------------------

create table audit.events (
  id bigint generated always as identity primary key,
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  actor_id uuid,
  actor_role text,
  action text not null,
  table_name text not null,
  record_id text,
  before jsonb,
  after jsonb,
  reason text,
  occurred_at timestamptz not null default now()
);

create index audit_events_hospital_occurred_idx
  on audit.events (hospital_id, occurred_at desc);

create table platform.audit_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  actor_role text,
  action text not null,
  hospital_id uuid references public.hospitals (id) on delete restrict,
  table_name text not null,
  record_id text,
  details jsonb,
  reason text
);

create index platform_audit_events_occurred_idx
  on platform.audit_events (occurred_at desc);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function private.current_hospital_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select nullif(auth.jwt() -> 'app_metadata' ->> 'hospital_id', '')::uuid;
$$;

create or replace function private.current_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select auth.jwt() -> 'app_metadata' ->> 'role';
$$;

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select private.current_role() = 'super_admin'), false);
$$;

create or replace function private.role_permissions_for_current()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select private.role_permissions((select private.current_role()));
$$;

create or replace function private.has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_super_admin())
    or p_permission = any(private.role_permissions_for_current());
$$;

create or replace function private.has_any_permission(p_permissions text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_super_admin())
    or private.role_permissions_for_current() && p_permissions;
$$;

create or replace function private.next_counter(p_key text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hospital uuid := private.current_hospital_id();
  v_value bigint;
begin
  if v_hospital is null then
    raise exception 'hospital_required';
  end if;

  insert into public.hospital_counters as hc (hospital_id, counter_key, value)
  values (v_hospital, p_key, 1)
  on conflict (hospital_id, counter_key)
  do update set value = hc.value + 1
  returning value into v_value;

  return v_value;
end;
$$;

create or replace function private.prepare_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'hospitals' then
    if tg_op = 'INSERT' then
      new.created_at := coalesce(new.created_at, now());
    else
      new.created_at := old.created_at;
    end if;
  else
    if tg_op = 'INSERT' then
      new.created_at := coalesce(new.created_at, now());
      new.created_by := coalesce(new.created_by, auth.uid());
    else
      new.created_at := old.created_at;
      new.created_by := old.created_by;
      new.hospital_id := old.hospital_id;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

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
  v_role text;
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
  v_role := auth.jwt() -> 'app_metadata' ->> 'role';

  if v_hospital is not null then
    insert into audit.events (
      hospital_id, actor_id, actor_role, action, table_name, record_id, before, after
    ) values (
      v_hospital,
      auth.uid(),
      v_role,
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

create or replace function private.prevent_audit_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_log_append_only';
end;
$$;

create or replace function private.guard_invoice_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.hospital_id <> old.hospital_id
      or new.bill_no <> old.bill_no
      or new.patient_id is distinct from old.patient_id
      or new.walk_in_name <> old.walk_in_name
      or new.visit_id is distinct from old.visit_id
      or new.category <> old.category
      or new.created_at <> old.created_at
      or new.created_by is distinct from old.created_by then
      raise exception 'invoice_immutable_field';
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.guard_profile_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;

  if new.hospital_id is distinct from old.hospital_id then
    raise exception 'profile_hospital_immutable';
  end if;
  if new.username <> old.username then
    raise exception 'profile_username_immutable';
  end if;

  if new.role <> old.role
    or new.is_active <> old.is_active
    or new.must_change_password <> old.must_change_password then
    if not (
      (select private.is_super_admin())
      or (
        (select private.current_hospital_id()) = old.hospital_id
        and (select private.has_permission('users:manage'))
      )
    ) then
      raise exception 'profile_field_forbidden';
    end if;
    if new.role = 'super_admin' and not (select private.is_super_admin()) then
      raise exception 'profile_role_forbidden';
    end if;
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Auth hook and current-user RPC
-- ---------------------------------------------------------------------------

create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_claims jsonb := coalesce(event -> 'claims', '{}'::jsonb);
  v_user_id uuid := nullif(event ->> 'user_id', '')::uuid;
  v_profile public.profiles%rowtype;
  v_hospital public.hospitals%rowtype;
  v_permissions text[];
begin
  select * into v_profile from public.profiles where user_id = v_user_id;
  if v_profile.user_id is null then
    raise exception 'profile_missing';
  end if;
  if not v_profile.is_active then
    raise exception 'user_inactive';
  end if;

  if v_profile.hospital_id is not null then
    select * into v_hospital from public.hospitals where id = v_profile.hospital_id;
    if v_hospital.id is null then
      raise exception 'hospital_missing';
    end if;
    if v_hospital.status <> 'active' then
      raise exception 'hospital_inactive';
    end if;
  end if;

  v_permissions := private.role_permissions(v_profile.role);

  v_claims := jsonb_set(
    v_claims,
    '{app_metadata}',
    coalesce(v_claims -> 'app_metadata', '{}'::jsonb) || jsonb_build_object(
      'role', v_profile.role,
      'hospital_id', v_profile.hospital_id,
      'username', v_profile.username,
      'full_name', v_profile.full_name,
      'must_change_password', v_profile.must_change_password,
      'permissions', to_jsonb(v_permissions)
    ),
    true
  );

  return jsonb_set(event, '{claims}', v_claims, true);
end;
$$;

create or replace function public.current_user_access()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_hospital public.hospitals%rowtype;
begin
  if v_user_id is null then
    return null;
  end if;

  select * into v_profile from public.profiles where user_id = v_user_id;
  if v_profile.user_id is null or not v_profile.is_active then
    return null;
  end if;

  if v_profile.hospital_id is not null then
    select * into v_hospital from public.hospitals where id = v_profile.hospital_id;
    if v_hospital.id is null or v_hospital.status <> 'active' then
      return null;
    end if;
  end if;

  return jsonb_build_object(
    'role', v_profile.role,
    'permissions', to_jsonb(private.role_permissions(v_profile.role)),
    'has_ipd', coalesce(v_hospital.has_ipd, false)
  );
end;
$$;

create or replace function public.preload_hospital(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', h.id,
    'code', h.code,
    'name', h.name_en,
    'name_local', h.name_local,
    'status', h.status,
    'has_ipd', h.has_ipd,
    'timezone', h.timezone,
    'currency', h.currency
  )
  from public.hospitals h
  where h.code = lower(btrim(p_code))
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'hospitals', 'profiles', 'hospital_settings', 'departments', 'doctor_profiles',
    'patients', 'visits', 'appointments', 'checkups', 'allergies', 'services',
    'expense_categories', 'items', 'item_batches', 'invoices', 'invoice_lines',
    'payments', 'refunds', 'prescriptions', 'prescription_items', 'dispensations',
    'stock_movements', 'pharmacy_sales', 'pharmacy_sale_items', 'lab_tests',
    'lab_orders', 'lab_order_items', 'wards', 'beds', 'admissions', 'ward_notes',
    'expenses'
  ] loop
    execute format(
      'create trigger %I_prepare before insert or update on public.%I for each row execute function private.prepare_row()',
      t, t
    );
    execute format(
      'create trigger %I_audit after insert or update or delete on public.%I for each row execute function private.write_audit_event()',
      t, t
    );
  end loop;
end;
$$;

create trigger invoices_immutable
before update on public.invoices
for each row execute function private.guard_invoice_immutable();

create trigger profiles_guard
before update on public.profiles
for each row execute function private.guard_profile_changes();

create trigger audit_events_no_update_delete
before update or delete on audit.events
for each row execute function private.prevent_audit_change();

create trigger platform_audit_events_no_update_delete
before update or delete on platform.audit_events
for each row execute function private.prevent_audit_change();

-- ---------------------------------------------------------------------------
-- RLS and grants
-- ---------------------------------------------------------------------------

alter table public.hospitals enable row level security;
alter table public.profiles enable row level security;
alter table public.hospital_settings enable row level security;
alter table public.hospital_counters enable row level security;
alter table audit.events enable row level security;
alter table platform.audit_events enable row level security;

create policy hospitals_select on public.hospitals
for select to authenticated
using (
  id = (select private.current_hospital_id())
  or (select private.is_super_admin())
);

create policy hospitals_update on public.hospitals
for update to authenticated
using (
  (id = (select private.current_hospital_id()) and (select private.has_permission('settings:manage')))
  or (select private.is_super_admin())
)
with check (
  (id = (select private.current_hospital_id()) and (select private.has_permission('settings:manage')))
  or (select private.is_super_admin())
);

create policy profiles_select_self on public.profiles
for select to authenticated
using (user_id = (select auth.uid()));

create policy profiles_select_managed on public.profiles
for select to authenticated
using (
  (select private.is_super_admin())
  or (
    hospital_id = (select private.current_hospital_id())
    and (select private.has_permission('users:manage'))
  )
);

create policy profiles_update_self on public.profiles
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy profiles_update_managed on public.profiles
for update to authenticated
using (
  (select private.is_super_admin())
  or (
    hospital_id = (select private.current_hospital_id())
    and (select private.has_permission('users:manage'))
  )
)
with check (
  (select private.is_super_admin())
  or (
    hospital_id = (select private.current_hospital_id())
    and (select private.has_permission('users:manage'))
  )
);

create policy hospital_settings_select on public.hospital_settings
for select to authenticated
using (hospital_id = (select private.current_hospital_id()));

create policy hospital_settings_update on public.hospital_settings
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('settings:manage'))
)
with check (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('settings:manage'))
);

create policy audit_events_select on audit.events
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and (select private.has_permission('audit:read'))
);

create policy platform_audit_events_select on platform.audit_events
for select to authenticated
using ((select private.is_super_admin()));

-- Tenant tables: every policy requires the caller's hospital_id and fixed permission.
do $$
declare
  r record;
  v_perms text;
  v_read_only text;
  v_insert_only text;
  v_update_only text;
begin
  for r in
    select *
    from (values
      ('departments', array[]::text[], array['settings:manage']::text[], array['settings:manage']::text[]),
      ('doctor_profiles', array[]::text[], array['doctor_profile:manage']::text[], array['doctor_profile:manage']::text[]),
      ('patients', array[]::text[], array['patients:create']::text[], array['patients:update']::text[]),
      ('visits', array[]::text[], array['opd:write', 'ipd:read', 'appointments:create']::text[], array['visits:update', 'opd:write']::text[]),
      ('appointments', array[]::text[], array['appointments:create']::text[], array['appointments:update', 'appointments:cancel']::text[]),
      ('checkups', array[]::text[], array['checkups:write']::text[], array['checkups:write']::text[]),
      ('allergies', array[]::text[], array['opd:write', 'checkups:write']::text[], array['opd:write', 'checkups:write']::text[]),
      ('services', array[]::text[], array['settings:manage']::text[], array['settings:manage']::text[]),
      ('expense_categories', array[]::text[], array['settings:manage']::text[], array['settings:manage']::text[]),
      ('items', array[]::text[], array['medicines:manage']::text[], array['medicines:manage']::text[]),
      ('item_batches', array[]::text[], array['stock:receive']::text[], array['stock:receive', 'pharmacy:dispense', 'pharmacy_sales:create']::text[]),
      ('invoices', array[]::text[], array['billing:write', 'appointments:create', 'pharmacy_sales:create', 'lab_walkin:create']::text[], array['billing:write', 'billing:approve']::text[]),
      ('invoice_lines', array[]::text[], array['billing:write', 'appointments:create', 'pharmacy_sales:create', 'lab_walkin:create']::text[], array['billing:write', 'billing:approve']::text[]),
      ('payments', array[]::text[], array['payments:create']::text[], array[]::text[]),
      ('refunds', array[]::text[], array['payments:create']::text[], array['billing:approve']::text[]),
      ('prescriptions', array[]::text[], array['prescriptions:write']::text[], array['prescriptions:write', 'pharmacy:dispense']::text[]),
      ('prescription_items', array[]::text[], array['prescriptions:write']::text[], array['prescriptions:write', 'pharmacy:dispense']::text[]),
      ('dispensations', array[]::text[], array['pharmacy:dispense']::text[], array[]::text[]),
      ('stock_movements', array[]::text[], array['stock:receive', 'pharmacy:dispense', 'pharmacy_sales:create']::text[], array[]::text[]),
      ('pharmacy_sales', array[]::text[], array['pharmacy_sales:create']::text[], array['pharmacy_sales:create', 'pharmacy:dispense']::text[]),
      ('pharmacy_sale_items', array[]::text[], array['pharmacy_sales:create']::text[], array[]::text[]),
      ('lab_tests', array[]::text[], array['lab_tests:manage']::text[], array['lab_tests:manage']::text[]),
      ('lab_orders', array[]::text[], array['lab_walkin:create', 'prescriptions:write']::text[], array['lab:result:write', 'prescriptions:write']::text[]),
      ('lab_order_items', array[]::text[], array['prescriptions:write']::text[], array['lab:result:write']::text[]),
      ('wards', array[]::text[], array['beds:manage']::text[], array['beds:manage']::text[]),
      ('beds', array[]::text[], array['beds:manage']::text[], array['beds:manage', 'admissions:admit', 'admissions:release']::text[]),
      ('admissions', array[]::text[], array['admissions:admit']::text[], array['admissions:transfer', 'admissions:release']::text[]),
      ('ward_notes', array[]::text[], array['ward_notes:write']::text[], array['ward_notes:write']::text[]),
      ('expenses', array[]::text[], array['expenses:create']::text[], array['expenses:create']::text[])
    ) as t(tbl, read_perms, insert_perms, update_perms)
  loop
    execute format('alter table public.%I enable row level security', r.tbl);

    v_perms := case
      when coalesce(array_length(r.read_perms, 1), 0) = 0 then ''
      else ' and (select private.has_any_permission(array[' ||
        (select string_agg(quote_literal(p), ', ') from unnest(r.read_perms) p) ||
        ']::text[]))'
    end;
    execute format(
      'create policy %I on public.%I for select to authenticated using (hospital_id = (select private.current_hospital_id())%s)',
      r.tbl || '_select', r.tbl, v_perms
    );

    if coalesce(array_length(r.insert_perms, 1), 0) > 0 then
      v_insert_only := ' and (select private.has_any_permission(array[' ||
        (select string_agg(quote_literal(p), ', ') from unnest(r.insert_perms) p) ||
        ']::text[]))';
      execute format(
        'create policy %I on public.%I for insert to authenticated with check (hospital_id = (select private.current_hospital_id())%s)',
        r.tbl || '_insert', r.tbl, v_insert_only
      );
    end if;

    if coalesce(array_length(r.update_perms, 1), 0) > 0 then
      v_update_only := ' and (select private.has_any_permission(array[' ||
        (select string_agg(quote_literal(p), ', ') from unnest(r.update_perms) p) ||
        ']::text[]))';
      execute format(
        'create policy %I on public.%I for update to authenticated using (hospital_id = (select private.current_hospital_id())%s) with check (hospital_id = (select private.current_hospital_id())%s)',
        r.tbl || '_update', r.tbl, v_update_only, v_update_only
      );
    end if;
  end loop;
end;
$$;

-- Table grants. No DELETE grants anywhere. Append-only tables have no UPDATE grant.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all tables in schema audit from anon, authenticated;
revoke all on all tables in schema platform from anon, authenticated;

grant select on public.hospitals to authenticated;
grant update (name_en, name_local, address, phones, logo_path, status, timezone, currency, has_ipd)
  on public.hospitals to authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, role, is_active, must_change_password) on public.profiles to authenticated;

grant select on public.hospital_settings to authenticated;
grant update (calendar, print_language) on public.hospital_settings to authenticated;

grant select, insert, update on public.departments to authenticated;
grant select, insert, update on public.doctor_profiles to authenticated;
grant select, insert, update on public.patients to authenticated;
grant select, insert, update on public.visits to authenticated;
grant select, insert, update on public.appointments to authenticated;
grant select, insert, update on public.checkups to authenticated;
grant select, insert, update on public.allergies to authenticated;
grant select, insert, update on public.services to authenticated;
grant select, insert, update on public.expense_categories to authenticated;
grant select, insert, update on public.items to authenticated;
grant select, insert, update on public.item_batches to authenticated;
grant select, insert, update on public.invoices to authenticated;
grant select, insert, update on public.invoice_lines to authenticated;
grant select, insert on public.payments to authenticated;
grant select, insert, update on public.refunds to authenticated;
grant select, insert, update on public.prescriptions to authenticated;
grant select, insert, update on public.prescription_items to authenticated;
grant select, insert on public.dispensations to authenticated;
grant select, insert on public.stock_movements to authenticated;
grant select, insert, update on public.pharmacy_sales to authenticated;
grant select, insert on public.pharmacy_sale_items to authenticated;
grant select, insert, update on public.lab_tests to authenticated;
grant select, insert, update on public.lab_orders to authenticated;
grant select, insert, update on public.lab_order_items to authenticated;
grant select, insert, update on public.wards to authenticated;
grant select, insert, update on public.beds to authenticated;
grant select, insert, update on public.admissions to authenticated;
grant select, insert, update on public.ward_notes to authenticated;
grant select, insert, update on public.expenses to authenticated;

grant select on audit.events to authenticated;
grant select on platform.audit_events to authenticated;

-- ---------------------------------------------------------------------------
-- Function execute grants
-- ---------------------------------------------------------------------------

revoke execute on function private.role_permissions(text) from public, anon;
grant execute on function private.role_permissions(text) to authenticated, service_role;
revoke execute on function private.current_hospital_id() from public, anon;
grant execute on function private.current_hospital_id() to authenticated, service_role;
revoke execute on function private.current_role() from public, anon;
grant execute on function private.current_role() to authenticated, service_role;
revoke execute on function private.is_super_admin() from public, anon;
grant execute on function private.is_super_admin() to authenticated, service_role;
revoke execute on function private.role_permissions_for_current() from public, anon;
grant execute on function private.role_permissions_for_current() to authenticated, service_role;
revoke execute on function private.has_permission(text) from public, anon;
grant execute on function private.has_permission(text) to authenticated, service_role;
revoke execute on function private.has_any_permission(text[]) from public, anon;
grant execute on function private.has_any_permission(text[]) to authenticated, service_role;
revoke execute on function private.next_counter(text) from public, anon;
grant execute on function private.next_counter(text) to authenticated, service_role;
revoke execute on function private.prepare_row() from public, anon, authenticated;
revoke execute on function private.write_audit_event() from public, anon, authenticated;
revoke execute on function private.prevent_audit_change() from public, anon, authenticated;
revoke execute on function private.guard_invoice_immutable() from public, anon, authenticated;
revoke execute on function private.guard_profile_changes() from public, anon;
grant execute on function private.guard_profile_changes() to authenticated, service_role;

revoke execute on function public.custom_access_token_hook(jsonb) from public, anon, authenticated;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
grant select on public.profiles, public.hospitals to supabase_auth_admin;

revoke execute on function public.current_user_access() from public, anon;
grant execute on function public.current_user_access() to authenticated, service_role;
revoke execute on function public.preload_hospital(text) from public, anon;
grant execute on function public.preload_hospital(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Hospital logos bucket (path starts with hospital_id)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'hospital-logos',
  'hospital-logos',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy hospital_logos_select on storage.objects
for select to authenticated
using (
  bucket_id = 'hospital-logos'
  and (storage.foldername(name))[1] = (select private.current_hospital_id())::text
);

create policy hospital_logos_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'hospital-logos'
  and (storage.foldername(name))[1] = (select private.current_hospital_id())::text
  and (select private.has_permission('settings:manage'))
);

create policy hospital_logos_update on storage.objects
for update to authenticated
using (
  bucket_id = 'hospital-logos'
  and (storage.foldername(name))[1] = (select private.current_hospital_id())::text
  and (select private.has_permission('settings:manage'))
)
with check (
  bucket_id = 'hospital-logos'
  and (storage.foldername(name))[1] = (select private.current_hospital_id())::text
  and (select private.has_permission('settings:manage'))
);

create policy hospital_logos_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'hospital-logos'
  and (storage.foldername(name))[1] = (select private.current_hospital_id())::text
  and (select private.has_permission('settings:manage'))
);
