-- Module catalog, per-hospital module enablement, per-hospital roles and the
-- platform-level schema foundations. See PLATFORM_MODULES.md §4, §9, §13.
--
-- This migration was never applied to a hosted environment before it was
-- corrected. It is intentionally idempotent where it repairs the base tenancy
-- and RBAC tables so fresh and existing environments converge.

create schema if not exists platform;
revoke all on schema platform from public;

-- ---------------------------------------------------------------------------
-- Module catalog
-- ---------------------------------------------------------------------------

create table public.modules (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (btrim(key) <> '') check (key ~ '^[a-z_][a-z0-9_]*$'),
  name text not null check (btrim(name) <> ''),
  description text,
  requires text[] not null default '{}',
  soft_requires text[] not null default '{}',
  sort integer not null default 0,
  is_deferred boolean not null default false,
  is_core boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1
);

create index modules_key_idx on public.modules (key);
create index modules_is_deferred_idx on public.modules (is_deferred);
create index modules_is_core_idx on public.modules (is_core);

create trigger modules_touch_updated_at
before update on public.modules
for each row execute function private.touch_updated_at();

alter table public.modules enable row level security;

create policy modules_select on public.modules
for select to authenticated
using (true);

revoke all on public.modules from authenticated, anon;
grant select on public.modules to authenticated;

insert into public.modules (key, name, description, requires, soft_requires, sort, is_deferred, is_core)
values
  ('reception', 'Reception', 'Patient registration, search, edit, merge, archive, documents; appointments; queue/check-in', '{}', '{}', 0, false, true),
  ('opd', 'Doctors and OPD', 'Visits, consultation, vitals, diagnoses, prescriptions and patient history', '{}', '{lab,radiology,pharmacy,finance}', 1, false, false),
  ('lab', 'Laboratory', 'Worklist, walk-in order, results, verification, reports and test catalog', '{}', '{opd,finance}', 2, false, false),
  ('radiology', 'Radiology', 'Worklist, walk-in order, reports, attachments and exam catalog', '{}', '{opd,finance}', 3, false, false),
  ('pharmacy', 'Pharmacy', 'Prescriptions to dispense, POS sale, stock and batches, expiry and returns', '{}', '{opd,finance,inventory}', 4, false, false),
  ('inventory', 'Inventory and Purchasing', 'Items, batches, stock movements, suppliers, purchase orders and goods receipts', '{}', '{finance,pharmacy}', 5, false, false),
  ('finance', 'Finance', 'Invoices, payments, credit notes, daily close, expenses, payables and reports', '{}', '{}', 6, false, false),
  ('hr', 'HR', 'Staff directory, departments, shifts, attendance and leave', '{}', '{finance}', 7, false, false),
  ('inpatient', 'Inpatient, Nursing and Emergency', 'Bed board, admissions, transfers, discharge, nursing tasks and emergency triage', '{opd}', '{pharmacy,lab,finance}', 8, false, false)
on conflict (key) do update
set name = excluded.name,
    description = excluded.description,
    requires = excluded.requires,
    soft_requires = excluded.soft_requires,
    sort = excluded.sort,
    is_deferred = excluded.is_deferred,
    is_core = excluded.is_core,
    updated_at = now();

-- ---------------------------------------------------------------------------
-- Per-hospital module enablement
-- ---------------------------------------------------------------------------

create table public.hospital_modules (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  module_key text not null references public.modules (key) on delete cascade,
  enabled boolean not null default true,
  enabled_at timestamptz not null default now(),
  enabled_by uuid references auth.users (id),
  disabled_at timestamptz,
  disabled_by uuid references auth.users (id),
  constraint hospital_modules_hospital_module_key unique (hospital_id, module_key)
);

create index hospital_modules_hospital_idx on public.hospital_modules (hospital_id);
create index hospital_modules_module_idx on public.hospital_modules (module_key);

alter table public.hospital_modules enable row level security;

create policy hospital_modules_select on public.hospital_modules
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  or (select private.is_super_admin())
);

create policy hospital_modules_manage on public.hospital_modules
for all to authenticated
using ((select private.is_super_admin()))
with check ((select private.is_super_admin()));

revoke all on public.hospital_modules from authenticated, anon;
grant all on public.hospital_modules to authenticated;

-- Existing hospitals start with the full catalog enabled; the platform can
-- switch modules off afterwards without deleting data.
insert into public.hospital_modules (hospital_id, module_key, enabled)
select h.id, m.key, true
from public.hospitals h
cross join public.modules m
on conflict (hospital_id, module_key) do nothing;

-- ---------------------------------------------------------------------------
-- Support sessions
-- ---------------------------------------------------------------------------

create table public.support_sessions (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  super_admin_id uuid not null references auth.users (id),
  mode text not null check (mode in ('view', 'act')) default 'view',
  reason text not null check (char_length(btrim(reason)) >= 20),
  status text not null check (status in ('requested', 'approved', 'active', 'denied', 'ended', 'expired')) default 'requested',
  requested_at timestamptz not null default now(),
  approved_by uuid references auth.users (id),
  approved_at timestamptz,
  starts_at timestamptz,
  expires_at timestamptz not null,
  ended_at timestamptz,
  ended_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1
);

create index support_sessions_hospital_idx on public.support_sessions (hospital_id, status);
create index support_sessions_super_admin_idx on public.support_sessions (super_admin_id);
create index support_sessions_expires_idx on public.support_sessions (expires_at)
  where status = 'active';

create trigger support_sessions_touch_updated_at
before update on public.support_sessions
for each row execute function private.touch_updated_at();

alter table public.support_sessions enable row level security;

create policy support_sessions_select on public.support_sessions
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  or super_admin_id = (select auth.uid())
  or (select private.is_super_admin())
);

create policy support_sessions_insert on public.support_sessions
for insert to authenticated
with check (
  super_admin_id = (select auth.uid())
  and (select private.is_super_admin())
);

create policy support_sessions_update on public.support_sessions
for update to authenticated
using (
  (select private.is_super_admin())
  or hospital_id = (select private.current_hospital_id())
)
with check (
  (select private.is_super_admin())
  or hospital_id = (select private.current_hospital_id())
);

revoke all on public.support_sessions from authenticated, anon;
grant all on public.support_sessions to authenticated;

create trigger support_sessions_audit
after insert or update or delete on public.support_sessions
for each row execute function private.write_audit_event();

-- ---------------------------------------------------------------------------
-- Row preparation triggers
-- ---------------------------------------------------------------------------

create or replace function private.prepare_order_row()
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
    new.patient_id := old.patient_id;
    new.visit_id := old.visit_id;
    new.kind := old.kind;
    new.source := old.source;
    new.paper_ref := old.paper_ref;
    new.ordered_by := old.ordered_by;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.prepare_charge_row()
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
    new.patient_id := old.patient_id;
    new.visit_id := old.visit_id;
    new.source_module := old.source_module;
    new.source_ref := old.source_ref;
    new.service_id := old.service_id;
    new.description := old.description;
    new.quantity := old.quantity;
    new.unit_price_minor := old.unit_price_minor;
    new.currency := old.currency;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_by := coalesce(auth.uid(), old.updated_by);
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Core orders and charges ledger
-- ---------------------------------------------------------------------------

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  patient_id uuid not null references public.patients (id),
  visit_id uuid references public.visits (id),
  kind text not null check (kind in ('lab', 'radiology')),
  source text not null check (source in ('doctor', 'walk_in')),
  paper_ref text,
  ordered_by uuid not null references public.profiles (user_id),
  status text not null check (status in ('ordered', 'sample_collected', 'in_progress', 'completed', 'cancelled')),
  priority text not null check (priority in ('routine', 'urgent', 'stat')) default 'routine',
  clinical_note text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1,
  constraint orders_hospital_patient_composite unique (hospital_id, id)
);

create index orders_hospital_patient_idx on public.orders (hospital_id, patient_id, created_at desc)
  where deleted_at is null;
create index orders_hospital_status_idx on public.orders (hospital_id, status, created_at desc)
  where deleted_at is null;
create index orders_hospital_kind_idx on public.orders (hospital_id, kind, created_at desc)
  where deleted_at is null;

create trigger orders_prepare
before insert or update on public.orders
for each row execute function private.prepare_order_row();

create trigger orders_audit
after insert or update or delete on public.orders
for each row execute function private.write_audit_event();

alter table public.orders enable row level security;

create policy orders_select on public.orders
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and deleted_at is null
);

create policy orders_insert on public.orders
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
);

create policy orders_update on public.orders
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and deleted_at is null
)
with check (
  hospital_id = (select private.current_hospital_id())
  and deleted_at is null
);

revoke all on public.orders from authenticated, anon;
grant select on public.orders to authenticated;
grant insert (
  hospital_id, patient_id, visit_id, kind, source, paper_ref, ordered_by, status, priority, clinical_note
) on public.orders to authenticated;
grant update (
  status, priority, clinical_note
) on public.orders to authenticated;

create table public.charges (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id),
  patient_id uuid not null references public.patients (id),
  visit_id uuid references public.visits (id),
  source_module text not null check (btrim(source_module) <> ''),
  source_ref text not null check (btrim(source_ref) <> ''),
  service_id uuid,
  description text not null check (btrim(description) <> ''),
  quantity integer not null check (quantity > 0) default 1,
  unit_price_minor integer not null check (unit_price_minor >= 0),
  currency char(3) not null default 'AFN',
  status text not null check (status in ('pending', 'invoiced', 'settled_slip', 'void')) default 'pending',
  invoice_line_id uuid references public.invoice_lines (id),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  version integer not null default 1,
  constraint charges_hospital_patient_composite unique (hospital_id, id)
);

create index charges_hospital_patient_idx on public.charges (hospital_id, patient_id, created_at desc)
  where deleted_at is null;
create index charges_hospital_status_idx on public.charges (hospital_id, status, created_at desc)
  where deleted_at is null;
create index charges_hospital_source_idx on public.charges (hospital_id, source_module, source_ref)
  where deleted_at is null;

create trigger charges_prepare
before insert or update on public.charges
for each row execute function private.prepare_charge_row();

create trigger charges_audit
after insert or update or delete on public.charges
for each row execute function private.write_audit_event();

alter table public.charges enable row level security;

create policy charges_select on public.charges
for select to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and deleted_at is null
);

create policy charges_insert on public.charges
for insert to authenticated
with check (
  hospital_id = (select private.current_hospital_id())
);

create policy charges_update on public.charges
for update to authenticated
using (
  hospital_id = (select private.current_hospital_id())
  and deleted_at is null
)
with check (
  hospital_id = (select private.current_hospital_id())
  and deleted_at is null
);

revoke all on public.charges from authenticated, anon;
grant select on public.charges to authenticated;
grant insert (
  hospital_id, patient_id, visit_id, source_module, source_ref, service_id, description,
  quantity, unit_price_minor, currency, status
) on public.charges to authenticated;
grant update (
  status, invoice_line_id
) on public.charges to authenticated;

-- ---------------------------------------------------------------------------
-- Dashboard summaries
-- ---------------------------------------------------------------------------

create table public.dashboard_summaries (
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  module_key text not null check (btrim(module_key) <> ''),
  metric_key text not null check (btrim(metric_key) <> ''),
  period text not null check (period in ('today', '7d', '30d')),
  value jsonb not null default '{}'::jsonb,
  computed_at timestamptz not null default now(),
  primary key (hospital_id, module_key, metric_key, period)
);

create index dashboard_summaries_hospital_idx on public.dashboard_summaries (hospital_id, computed_at desc);

alter table public.dashboard_summaries enable row level security;

create policy dashboard_summaries_select on public.dashboard_summaries
for select to authenticated
using (hospital_id = (select private.current_hospital_id()));

revoke all on public.dashboard_summaries from authenticated, anon;
grant select on public.dashboard_summaries to authenticated;

-- ---------------------------------------------------------------------------
-- Per-hospital roles and tenancy columns
-- ---------------------------------------------------------------------------

alter table public.hospitals
  add column if not exists auth_version integer not null default 1,
  add column if not exists updated_by uuid references auth.users (id),
  add column if not exists address text,
  add column if not exists phone text;

alter table public.hospital_settings
  add column if not exists created_by uuid references auth.users (id);

alter table public.roles
  add column if not exists hospital_id uuid references public.hospitals (id) on delete cascade,
  add column if not exists description text,
  add column if not exists created_by uuid references auth.users (id),
  add column if not exists updated_by uuid references auth.users (id),
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists deleted_at timestamptz,
  add column if not exists version integer not null default 1;

alter table public.roles drop constraint if exists roles_key_key;

create unique index if not exists roles_global_key_unique
  on public.roles (key)
  where hospital_id is null;

create unique index if not exists roles_hospital_key_unique
  on public.roles (hospital_id, key)
  where hospital_id is not null;

create index if not exists roles_hospital_idx on public.roles (hospital_id);

alter table public.role_permissions
  add column if not exists hospital_id uuid references public.hospitals (id) on delete cascade;

create index if not exists role_permissions_hospital_idx on public.role_permissions (hospital_id);

alter table public.user_roles
  add column if not exists hospital_id uuid references public.hospitals (id) on delete cascade;

create index if not exists user_roles_hospital_idx on public.user_roles (hospital_id);

update public.user_roles ur
set hospital_id = p.hospital_id
from public.profiles p
where p.user_id = ur.user_id
  and ur.hospital_id is null
  and p.hospital_id is not null;

alter table public.profiles
  add column if not exists role_id uuid references public.roles (id);

create index if not exists profiles_role_idx on public.profiles (role_id);

-- Permissions may use the legacy two-part key or the documented three-part
-- key. Existing RLS policies keep working while new module configs can use the
-- full <module>:<resource>:<action> format.
alter table public.permissions
  add column if not exists label text not null default '',
  add column if not exists clinical_authoring boolean not null default false,
  add column if not exists sod_group text;

alter table public.permissions drop constraint if exists permissions_key_format;
alter table public.permissions
  add constraint permissions_key_format check (key ~ '^[a-z_]+(:[a-z_]+){1,2}$');

update public.permissions
set label = initcap(replace(key, '_', ' '))
where label = '' or label is null;

-- ---------------------------------------------------------------------------
-- Module and permission helpers
-- ---------------------------------------------------------------------------

create or replace function private.module_enabled(p_module_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.hospital_modules hm
    where hm.module_key = p_module_key
      and hm.enabled
      and hm.hospital_id = (select private.current_hospital_id())
  );
$$;

grant execute on function private.module_enabled(text) to authenticated, service_role;

create or replace function private.effective_permissions()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  with caller as (
    select
      (auth.jwt() -> 'app_metadata' ->> 'role')::text as role_key,
      (auth.jwt() -> 'app_metadata' ->> 'hospital_id')::uuid as hospital_id
  )
  select coalesce(array_agg(distinct p.key), '{}')
  from public.permissions p
  cross join caller c
  where
    c.role_key = 'super_admin'
    or (
      c.role_key = 'hospital_admin'
      and (select private.module_enabled(p.module))
      and not p.clinical_authoring
    )
    or exists (
      select 1
      from public.user_roles ur
      join public.roles r on r.id = ur.role_id
      join public.role_permissions rp on rp.role_id = r.id
      where ur.user_id = (select auth.uid())
        and rp.permission_id = p.id
        and (r.hospital_id is null or r.hospital_id = c.hospital_id)
        and (select private.module_enabled(p.module))
    );
$$;

grant execute on function private.effective_permissions() to authenticated, service_role;
