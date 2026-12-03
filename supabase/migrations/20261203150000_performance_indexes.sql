create index if not exists appointments_hospital_created_idx
  on public.appointments (hospital_id, created_at desc)
  where deleted_at is null;

create index if not exists invoices_hospital_created_idx
  on public.invoices (hospital_id, created_at desc);

create index if not exists payments_hospital_paid_idx
  on public.payments (hospital_id, paid_at desc)
  where deleted_at is null;

create index if not exists lab_orders_hospital_ordered_idx
  on public.lab_orders (hospital_id, ordered_at desc)
  where deleted_at is null;

create index if not exists lab_orders_hospital_completed_idx
  on public.lab_orders (hospital_id, completed_at desc)
  where completed_at is not null and deleted_at is null;

create index if not exists prescriptions_hospital_prescribed_idx
  on public.prescriptions (hospital_id, prescribed_at desc)
  where deleted_at is null;

create index if not exists stock_movements_hospital_created_idx
  on public.stock_movements (hospital_id, created_at desc);

create index if not exists purchase_orders_hospital_created_idx
  on public.purchase_orders (hospital_id, created_at desc)
  where deleted_at is null;

create index if not exists goods_receipts_hospital_received_idx
  on public.goods_receipts (hospital_id, received_at desc)
  where deleted_at is null;

create index if not exists visits_hospital_created_idx
  on public.visits (hospital_id, created_at desc)
  where deleted_at is null;

create index if not exists diagnoses_hospital_diagnosed_idx
  on public.diagnoses (hospital_id, diagnosed_at desc)
  where deleted_at is null;

create index if not exists shifts_hospital_updated_idx
  on public.shifts (hospital_id, updated_at desc)
  where deleted_at is null;

create index if not exists emergency_cases_hospital_triage_idx
  on public.emergency_cases (hospital_id, triage_level, status);

create index if not exists profiles_hospital_full_name_idx
  on public.profiles (hospital_id, full_name);
