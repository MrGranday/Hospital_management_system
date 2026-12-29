-- Additional indexes for searched and sorted columns across modules.

create index if not exists patients_hospital_created_idx
  on public.patients (hospital_id, created_at desc);

create index if not exists visits_hospital_status_opened_idx
  on public.visits (hospital_id, status, opened_at desc);

create index if not exists appointments_hospital_date_token_idx
  on public.appointments (hospital_id, appointment_date desc, token_number asc);

create index if not exists invoices_hospital_created_idx
  on public.invoices (hospital_id, created_at desc);

create index if not exists invoices_hospital_visit_idx
  on public.invoices (hospital_id, visit_id);

create index if not exists prescriptions_hospital_created_idx
  on public.prescriptions (hospital_id, created_at desc);

create index if not exists lab_orders_hospital_created_idx
  on public.lab_orders (hospital_id, created_at desc);

create index if not exists pharmacy_sales_hospital_created_idx
  on public.pharmacy_sales (hospital_id, created_at desc);

create index if not exists audit_events_hospital_table_occurred_idx
  on audit.events (hospital_id, table_name, occurred_at desc, id desc);

create index if not exists audit_events_hospital_actor_occurred_idx
  on audit.events (hospital_id, actor_id, occurred_at desc, id desc);

create index if not exists hospitals_created_idx
  on public.hospitals (created_at desc);
