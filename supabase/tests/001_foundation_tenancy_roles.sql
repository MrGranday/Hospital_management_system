-- Fixed roles, tenant isolation, current-user access and auth hook tests (pgTAP).
-- Run with: supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(50);

-- ---------------------------------------------------------------------------
-- Fixtures: two hospitals, fixed-role users, rows in every domain table
-- ---------------------------------------------------------------------------

insert into auth.users
  (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
   raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111',
   'authenticated', 'authenticated', 'admin-a@hospital-a.invalid', 'x', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222',
   'authenticated', 'authenticated', 'admin-b@hospital-b.invalid', 'x', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333',
   'authenticated', 'authenticated', 'super.admin@platform.invalid', 'x', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444',
   'authenticated', 'authenticated', 'doctor-a@hospital-a.invalid', 'x', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555',
   'authenticated', 'authenticated', 'doctor-b@hospital-b.invalid', 'x', now(), '{}', '{}', now(), now());

insert into public.hospitals (id, code, name_en, name_local, has_ipd, timezone, currency)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'hospital-a', 'Hospital A', 'Hospital Alef', true, 'Asia/Kabul', 'AFN'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'hospital-b', 'Hospital B', '', false, 'Asia/Kabul', 'AFN');

insert into public.hospital_settings (hospital_id, created_by)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222');

insert into public.profiles
  (user_id, hospital_id, username, full_name, role, must_change_password)
values
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin-a', 'Admin A', 'hospital_admin', false),
  ('22222222-2222-2222-2222-222222222222', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'admin-b', 'Admin B', 'hospital_admin', false),
  ('33333333-3333-3333-3333-333333333333', null, 'super.admin', 'Super Admin', 'super_admin', false),
  ('44444444-4444-4444-4444-444444444444', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'doctor-a', 'Doctor A', 'doctor', false),
  ('55555555-5555-5555-5555-555555555555', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'doctor-b', 'Doctor B', 'doctor', false);

insert into public.departments (id, hospital_id, name)
values ('b0000000-0000-0000-0000-000000000030', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'OPD');

insert into public.doctor_profiles (id, hospital_id, user_id, department_id, consultation_fee_minor)
values ('b0000000-0000-0000-0000-000000000029', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '55555555-5555-5555-5555-555555555555', 'b0000000-0000-0000-0000-000000000030', 500);

insert into public.patients (id, hospital_id, mrn, full_name, age_years, sex, phone)
values
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'A-1000', 'Patient A', 40, 'female', '0700000001'),
  ('b0000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'B-1000', 'Patient B', 30, 'male', '0700000002');

insert into public.visits (id, hospital_id, patient_id, type)
values ('b0000000-0000-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000002', 'opd');

insert into public.appointments
  (id, hospital_id, patient_id, doctor_id, department_id, visit_id, token_number, fee_minor)
values
  ('b0000000-0000-0000-0000-000000000004', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'b0000000-0000-0000-0000-000000000002', '55555555-5555-5555-5555-555555555555',
   'b0000000-0000-0000-0000-000000000030', 'b0000000-0000-0000-0000-000000000003', 1, 500);

insert into public.checkups (id, hospital_id, visit_id, doctor_id, diagnosis)
values ('b0000000-0000-0000-0000-000000000026', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000003', '55555555-5555-5555-5555-555555555555', 'Flu');

insert into public.allergies (id, hospital_id, patient_id, allergy)
values ('b0000000-0000-0000-0000-000000000027', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000002', 'Penicillin');

insert into public.services (id, hospital_id, name, price_minor)
values ('b0000000-0000-0000-0000-000000000028', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Dressing', 100);

insert into public.items (id, hospital_id, brand_name, sale_price_minor, low_stock_level)
values ('b0000000-0000-0000-0000-000000000005', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Panadol', 100, 5);

insert into public.item_batches (id, hospital_id, item_id, quantity, expiry_date, supplier_name)
values ('b0000000-0000-0000-0000-000000000006', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000005', 10, '2030-01-01', 'Supplier B');

insert into public.invoices
  (id, hospital_id, bill_no, walk_in_name, category, total_minor, paid_minor, status)
values
  ('b0000000-0000-0000-0000-000000000007', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'B-1000', 'Walk-in B', 'other', 1000, 100, 'partial');

insert into public.invoice_lines
  (id, hospital_id, invoice_id, category, description, quantity, unit_price_minor, line_total_minor)
values
  ('b0000000-0000-0000-0000-000000000008', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000007', 'other', 'Service', 1, 1000, 1000);

insert into public.payments (id, hospital_id, invoice_id, amount_minor, cashier_id)
values ('b0000000-0000-0000-0000-000000000009', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000007', 100, '22222222-2222-2222-2222-222222222222');

insert into public.refunds (id, hospital_id, invoice_id, payment_id, amount_minor, reason)
values ('b0000000-0000-0000-0000-000000000010', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000007', 'b0000000-0000-0000-0000-000000000009', 10, 'Customer request');

insert into public.prescriptions (id, hospital_id, visit_id, patient_id, doctor_id)
values ('b0000000-0000-0000-0000-000000000011', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002', '55555555-5555-5555-5555-555555555555');

insert into public.prescription_items
  (id, hospital_id, prescription_id, medicine_id, dose, frequency, days, quantity)
values ('b0000000-0000-0000-0000-000000000012', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000011', 'b0000000-0000-0000-0000-000000000005', '1 tab', 'twice daily', 3, 6);

insert into public.dispensations (id, hospital_id, prescription_id, prescription_item_id, batch_id, quantity)
values ('b0000000-0000-0000-0000-000000000024', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000011', 'b0000000-0000-0000-0000-000000000012', 'b0000000-0000-0000-0000-000000000006', 1);

insert into public.stock_movements (id, hospital_id, item_id, batch_id, quantity_change, movement_type, note)
values ('b0000000-0000-0000-0000-000000000025', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000005', 'b0000000-0000-0000-0000-000000000006', 10, 'receive', 'Initial stock');

insert into public.pharmacy_sales (id, hospital_id, walk_in_name, status)
values ('b0000000-0000-0000-0000-000000000022', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Walk-in Pharmacy', 'waiting_payment');

insert into public.pharmacy_sale_items
  (id, hospital_id, sale_id, item_id, batch_id, quantity, unit_price_minor, line_total_minor)
values ('b0000000-0000-0000-0000-000000000023', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000022', 'b0000000-0000-0000-0000-000000000005', 'b0000000-0000-0000-0000-000000000006', 1, 100, 100);

insert into public.lab_tests (id, hospital_id, name, category, price_minor)
values ('b0000000-0000-0000-0000-000000000013', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'CBC', 'lab', 200);

insert into public.lab_orders (id, hospital_id, walk_in_name, walk_in_age, walk_in_sex, status)
values ('b0000000-0000-0000-0000-000000000014', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Walk-in Lab', 25, 'female', 'new');

insert into public.lab_order_items (id, hospital_id, lab_order_id, test_id)
values ('b0000000-0000-0000-0000-000000000015', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000014', 'b0000000-0000-0000-0000-000000000013');

insert into public.wards (id, hospital_id, name)
values ('b0000000-0000-0000-0000-000000000016', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Ward 1');

insert into public.beds (id, hospital_id, ward_id, bed_number, daily_price_minor, status)
values ('b0000000-0000-0000-0000-000000000017', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000016', 'Bed 1', 300, 'occupied');

insert into public.admissions (id, hospital_id, visit_id, bed_id)
values ('b0000000-0000-0000-0000-000000000018', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000017');

insert into public.ward_notes (id, hospital_id, admission_id, note)
values ('b0000000-0000-0000-0000-000000000019', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000018', 'Stable');

insert into public.expense_categories (id, hospital_id, name)
values ('b0000000-0000-0000-0000-000000000020', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Utilities');

insert into public.expenses (id, hospital_id, category_id, description, amount_minor)
values ('b0000000-0000-0000-0000-000000000021', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000020', 'Electricity', 500);

-- ---------------------------------------------------------------------------
-- Tenant A (hospital admin)
-- ---------------------------------------------------------------------------

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"hospital_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"hospital_admin"}}';

select is((select count(*)::int from public.hospitals), 1, 'tenant A sees exactly one hospital');
select is((select id from public.hospitals), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'tenant A sees only its own hospital');
select is((select count(*)::int from public.hospital_settings), 1, 'tenant A sees exactly one settings row');
select is((select hospital_id from public.hospital_settings), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'tenant A sees only its own settings');
select is((select count(*)::int from public.profiles), 2, 'tenant A sees only profiles in its hospital');

select throws_ok(
  'select * from public.hospital_counters limit 1',
  '42501',
  null,
  'tenant A cannot read hospital_counters'
);

select throws_ok(
  $$insert into public.hospitals (code, name_en) values ('evil', 'Evil')$$,
  '42501',
  null,
  'tenant A cannot create a hospital'
);

select throws_ok(
  $$insert into public.profiles (user_id, username, full_name, role)
    values ('99999999-9999-9999-9999-999999999999', 'evil', 'Evil', 'doctor')$$,
  '42501',
  null,
  'tenant A cannot create profiles'
);

update public.hospital_settings
set calendar = 'gregorian'
where hospital_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
reset role;
select is(
  (select calendar from public.hospital_settings where hospital_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  'jalali',
  'tenant A cannot update another hospital settings'
);

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"hospital_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"hospital_admin"}}';
update public.patients
set full_name = 'Hacked'
where hospital_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
reset role;
select is(
  (select full_name from public.patients where id = 'b0000000-0000-0000-0000-000000000002'),
  'Patient B',
  'tenant A cannot update another hospital patient'
);

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"hospital_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"hospital_admin"}}';
select is((select count(*)::int from public.patients), 1, 'tenant A sees only its own patients');
select is(
  (select count(*)::int from public.patients where hospital_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  0,
  'tenant A cannot see tenant B patients'
);

-- Doctor A: fixed role cannot register or edit patients.
set local "request.jwt.claims" = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","app_metadata":{"hospital_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"doctor"}}';
select is((select count(*)::int from public.patients), 1, 'doctor sees tenant patients');
select throws_ok(
  $$insert into public.patients (hospital_id, mrn, full_name, age_years, sex)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'A-DOC', 'Doc Patient', 30, 'male')$$,
  '42501',
  null,
  'doctor cannot register patients'
);
update public.patients set phone = 'hacked' where hospital_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
reset role;
select is(
  (select phone from public.patients where id = 'a0000000-0000-0000-0000-000000000002'),
  '0700000001',
  'doctor cannot edit patient demographics'
);

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"hospital_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"hospital_admin"}}';
insert into public.patients (hospital_id, mrn, full_name, age_years, sex)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'A-2000', 'New Patient', 25, 'male');
select is(
  (select count(*)::int from public.patients where mrn = 'A-2000'),
  1,
  'hospital admin can register a patient in its own hospital'
);
select throws_ok(
  $$insert into public.patients (hospital_id, mrn, full_name, age_years, sex)
    values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'B-EVIL', 'Evil Patient', 30, 'male')$$,
  '42501',
  null,
  'hospital admin cannot register a patient into another hospital'
);

create temp table tenant_leaks (table_name text, visible_rows bigint);
do $$
declare
  rel record;
  leaked bigint;
begin
  for rel in
    select c.table_name
    from information_schema.columns c
    join pg_class pc on pc.relname = c.table_name
    join pg_namespace pn on pn.oid = pc.relnamespace and pn.nspname = 'public'
    where c.table_schema = 'public'
      and c.column_name = 'hospital_id'
      and c.table_name <> 'hospital_counters'
      and pc.relkind in ('r', 'p')
  loop
    execute format(
      'select count(*) from public.%I where hospital_id = %L',
      rel.table_name,
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
    )
    into leaked;
    if leaked > 0 then
      insert into tenant_leaks values (rel.table_name, leaked);
    end if;
  end loop;
end;
$$;
select is_empty('select * from tenant_leaks', 'no public hospital_id table leaks another tenant rows');

-- ---------------------------------------------------------------------------
-- Super admin and anon boundaries
-- ---------------------------------------------------------------------------

set local "request.jwt.claims" = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","app_metadata":{"hospital_id":null,"role":"super_admin"}}';
select is((select count(*)::int from public.hospitals), 2, 'super admin sees every hospital');
select is((select count(*)::int from public.patients), 0, 'super admin sees no patient medical data');
select is((select count(*)::int from public.profiles), 5, 'super admin sees platform and hospital profiles');
select is((select count(*)::int from audit.events), 0, 'super admin cannot read hospital audit events');

reset role;
set local role anon;
set local "request.jwt.claims" = '{}';
select is(public.preload_hospital('hospital-a') ->> 'name', 'Hospital A', 'anon can preload an active hospital name');
select throws_ok(
  'select * from public.hospitals',
  '42501',
  null,
  'anon cannot read hospitals'
);
reset role;

-- ---------------------------------------------------------------------------
-- Fixed-role permission catalog
-- ---------------------------------------------------------------------------

select is(cardinality(private.role_permissions('nurse')), 0, 'unknown roles have no permissions');
select ok(
  'platform:hospitals:read' = any(private.role_permissions('super_admin')),
  'super admin has platform hospital permission'
);
select ok(
  not ('platform:hospitals:read' = any(private.role_permissions('hospital_admin'))),
  'hospital admin has no platform permission'
);
select ok(
  not (private.role_permissions('doctor') && array['payments:create', 'billing:approve']::text[]),
  'doctor cannot collect money or approve billing changes'
);
select ok(
  not ('payments:create' = any(private.role_permissions('receptionist'))),
  'receptionist cannot collect money'
);
select ok(
  'payments:create' = any(private.role_permissions('cashier'))
  and not ('billing:approve' = any(private.role_permissions('cashier'))),
  'cashier collects money but cannot approve discounts or refunds'
);
select ok(
  'pharmacy:dispense' = any(private.role_permissions('pharmacist'))
  and not ('payments:create' = any(private.role_permissions('pharmacist'))),
  'pharmacist dispenses but cannot collect money'
);
select ok(
  'lab:result:write' = any(private.role_permissions('lab_technician'))
  and not ('billing:write' = any(private.role_permissions('lab_technician'))),
  'lab technician enters results but cannot edit bills'
);
select ok(
  'admissions:admit' = any(private.role_permissions('ward_staff'))
  and not ('payments:create' = any(private.role_permissions('ward_staff'))),
  'ward staff manages beds but cannot collect money'
);
select ok(
  'finance:read' = any(private.role_permissions('finance_manager'))
  and 'expenses:create' = any(private.role_permissions('finance_manager'))
  and not ('patients:create' = any(private.role_permissions('finance_manager'))),
  'finance manager records expenses and reports without medical edits'
);
select ok(
  not exists (
    select 1
    from unnest(array[
      'hospital_admin', 'receptionist', 'doctor', 'cashier', 'pharmacist',
      'lab_technician', 'ward_staff', 'finance_manager'
    ]) as r(role)
    where not (private.role_permissions(r.role) <@ private.role_permissions('super_admin'))
  ),
  'every fixed role uses only declared permission keys'
);

-- ---------------------------------------------------------------------------
-- Current-user access, counters and auth hook
-- ---------------------------------------------------------------------------

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"hospital_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"hospital_admin"}}';
select is(public.current_user_access() ->> 'role', 'hospital_admin', 'current_user_access returns fresh fixed role');
select is(public.current_user_access() ->> 'has_ipd', 'true', 'current_user_access returns hospital IPD flag');
select ok(
  (public.current_user_access() -> 'permissions') @> '"settings:manage"'::jsonb,
  'current_user_access returns fixed permissions'
);
select is(private.next_counter('mrn'), 1::bigint, 'tenant A counter starts at 1');
select is(private.next_counter('mrn'), 2::bigint, 'tenant A counter increments');

set local "request.jwt.claims" = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","app_metadata":{"hospital_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"hospital_admin"}}';
select is(private.next_counter('mrn'), 1::bigint, 'tenant B counter is independent');
reset role;

select is(
  public.custom_access_token_hook('{"user_id":"11111111-1111-1111-1111-111111111111","claims":{}}'::jsonb)
    -> 'claims' -> 'app_metadata' ->> 'role',
  'hospital_admin',
  'auth hook adds fixed role claim'
);
select is(
  public.custom_access_token_hook('{"user_id":"11111111-1111-1111-1111-111111111111","claims":{}}'::jsonb)
    -> 'claims' -> 'app_metadata' ->> 'hospital_id',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'auth hook adds hospital_id claim'
);
select is(
  public.custom_access_token_hook('{"user_id":"11111111-1111-1111-1111-111111111111","claims":{}}'::jsonb)
    -> 'claims' -> 'app_metadata' ->> 'username',
  'admin-a',
  'auth hook adds username claim'
);
select ok(
  (
    public.custom_access_token_hook('{"user_id":"11111111-1111-1111-1111-111111111111","claims":{}}'::jsonb)
      -> 'claims' -> 'app_metadata' -> 'permissions'
  ) @> '"patients:read"'::jsonb,
  'auth hook adds fixed-role permissions claim'
);
select is(
  public.custom_access_token_hook('{"user_id":"33333333-3333-3333-3333-333333333333","claims":{}}'::jsonb)
    -> 'claims' -> 'app_metadata' -> 'hospital_id',
  'null'::jsonb,
  'auth hook keeps super admin hospital_id null'
);

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","app_metadata":{"hospital_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"hospital_admin"}}';
select ok(
  (
    select count(*) from audit.events
    where hospital_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
      and action = 'INSERT'
      and table_name = 'public.patients'
  ) > 0,
  'audit triggers record inserts'
);
reset role;

update public.profiles
set is_active = false
where user_id = '44444444-4444-4444-4444-444444444444';

select throws_ok(
  $$select public.custom_access_token_hook('{"user_id":"44444444-4444-4444-4444-444444444444","claims":{}}'::jsonb)$$,
  'P0001',
  'user_inactive',
  'inactive users cannot receive a token'
);

update public.hospitals
set status = 'suspended'
where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

select throws_ok(
  $$select public.custom_access_token_hook('{"user_id":"11111111-1111-1111-1111-111111111111","claims":{}}'::jsonb)$$,
  'P0001',
  'hospital_inactive',
  'suspended hospitals cannot receive a token'
);

select throws_ok(
  $$select public.custom_access_token_hook('{"user_id":"99999999-9999-9999-9999-999999999999","claims":{}}'::jsonb)$$,
  'P0001',
  'profile_missing',
  'users without a profile cannot receive a token'
);

select * from finish();
rollback;
