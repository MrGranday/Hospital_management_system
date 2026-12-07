# MediCore HMS - Complete System Information

> Generated: 2026-12-07  
> Repository: `D:\projects\clinic_system-`  
> Branch audited: `develop` (local working tree)  
> Basis: source code, migrations, runtime flows, and the documents linked by `AGENTS.md`  
> Status legend: **Implemented** = wired to Supabase with server checks; **Partial** = some path is real but gaps remain; **Mock** = Zustand/in-memory only; **Designed only** = schema/docs exist without a usable screen; **Missing** = not present.

This document describes what the code currently does, not what the roadmap intends. It deliberately separates real database-backed behavior from dead components, mock state, and permission mismatches.

---

## 1. Executive Summary

MediCore is a multi-tenant hospital and clinic management system built with Next.js 16, React 19, TypeScript, Tailwind v4, shadcn/ui, Supabase, Zod, Vitest, and Playwright.

There are four distinct product surfaces:

1. **Platform console** - super-admin-only hospital provisioning, module control, hospital lifecycle, administrators, audit, and time-limited support sessions.
2. **Hospital SPA shell** - the main `/app/*` workspace with dashboard, patients, appointments, clinical, diagnostics, pharmacy, inventory, finance, HR, reports, settings, roles, and audit screens.
3. **Legacy/server-rendered routes** - separate `/patients`, `/lab`, `/staff`, `/appointments`, `/visits`, `/purchasing`, and `/hr` routes that duplicate parts of the SPA.
4. **Auth screens** - `/login`, `/mfa`, and `/change-password`.

### Current state

- The database schema, RLS, audit triggers, tenancy model, module catalogue, provisioning RPCs, billing RPCs, lab RPCs, pharmacy RPCs, inventory RPCs, inpatient RPCs, HR RPCs, and archive RPCs are substantially implemented.
- Most hospital screens load real Supabase data. Core clinical, billing, lab, radiology, pharmacy, inventory, finance, HR, settings, roles, and audit flows are real.
- **Blood bank is still Zustand-only** and loses data on refresh.
- Several `ModalHost` forms are dead or mock-only, especially POS, return, restock, stock adjustment, IPD admission, and blood bank.
- `Purchases.tsx` and `Suppliers.tsx` are dead components; the `purchases` and `suppliers` SPA routes render `Inventory` instead.
- There are two permission vocabularies: the legacy keys actually seeded and enforced at runtime, and more granular module-config keys that are not seeded.
- Several navigation guards do not match the permissions enforced by the server actions they open.
- The archive edge function is deployed but is not scheduled.
- The system is not production-complete until the gaps in Section 12 are resolved.

---

## 2. Technology and Architecture

### 2.1 Stack

| Layer | Technology | Notes |
|---|---|---|
| Framework | Next.js 16 App Router | Server Components, Server Actions, Route Handlers, `proxy.ts` |
| UI | React 19, TypeScript strict, Tailwind v4, shadcn/ui | Radix primitives; framer-motion; lucide-react; recharts |
| Validation | Zod 4 | Server-boundary schemas reused by forms |
| Client state | Zustand 5 | UI state plus remaining legacy/mock domain state |
| Server state | TanStack Query 5 | Used in the patient list and selected client flows |
| Database | Supabase Postgres 17 | Migrations, RLS, triggers, RPCs, RPC-only writes |
| Auth | Supabase Auth | Hospital code + username + password; TOTP MFA |
| Storage | Supabase Storage | Private patient documents and archive bucket |
| Realtime | Supabase Realtime | Available; not a primary data path in most modules |
| Deployment | Vercel | Target environment |
| Unit tests | Vitest 3 | `src/**/*.test.ts` |
| E2E tests | Playwright | `e2e/` and smoke scripts |
| DB tests | pgTAP | `supabase/tests/` |

### 2.2 Runtime layers

```mermaid
flowchart TD
  Browser[React 19 client components] --> SPA[Next.js 16 App Router and proxy]
  SPA --> Actions[Server Actions / Route Handlers]
  Actions --> Auth[Session and permission guards]
  Auth --> Services[Server services and Supabase clients]
  Services --> RPC[Postgres RPCs]
  Services --> Tables[RLS-protected tables]
  RPC --> Tables
  Tables --> Audit[Audit triggers]
  Tables --> Storage[Supabase Storage]
```

Expected layering from `ARCHITECTURE.md` is UI to action to service to repository. Current code often combines action and query logic in `actions.ts`, `ui-actions.ts`, or `workflow-actions.ts`; not every module has a separate repository layer.

### 2.3 Main routes

| Surface | Path | Implementation |
|---|---|---|
| Root/SPA entry | `/`, `/app/[[...slug]]` | `src/app/page.tsx`, `src/app/home-client.tsx`, `src/lib/app-routes.ts` |
| Platform | `/platform`, `/platform/hospitals`, `/platform/hospitals/new`, `/platform/hospitals/[id]`, `/platform/audit` | Super-admin console |
| Login | `/login` | Hospital preload + credentials |
| MFA | `/mfa` | TOTP enrol/verify |
| Forced password change | `/change-password` | Minimum 12 characters |
| Legacy patients | `/patients` | Server-rendered list |
| Legacy laboratory | `/lab` | Server-rendered list |
| Legacy staff | `/staff`, `/staff/roles` | Server-rendered staff and roles |
| Legacy appointments | `/appointments` | Server-rendered list |
| Legacy visits | `/visits` | Server-rendered visits |
| Purchasing | `/purchasing`, `/purchasing/suppliers` | Live supplier list; detail/new/edit targets missing |
| HR | `/hr` | Server-rendered HR surface |

### 2.4 SPA page map

`src/lib/app-routes.ts` defines these routes:

| Page key | Path |
|---|---|
| dashboard | `/app/dashboard` |
| patients | `/app/patients` |
| appointments | `/app/appointments` |
| opd | `/app/opd` |
| emergency | `/app/emergency` |
| ipd | `/app/ipd` |
| emr | `/app/emr` |
| nursing | `/app/nursing` |
| billing | `/app/billing` |
| pharmacy | `/app/pharmacy` |
| lab | `/app/lab` |
| radiology | `/app/radiology` |
| inventory | `/app/inventory` |
| blood-bank | `/app/blood-bank` |
| insurance | `/app/insurance` |
| finance | `/app/finance` |
| hr | `/app/hr` |
| reports | `/app/reports` |
| settings | `/app/settings` |
| activity-log | `/app/activity-log` |
| services | `/app/services` |
| roles | `/app/roles` |
| staff | `/app/staff` |
| purchases | `/app/purchases` |
| suppliers | `/app/suppliers` |

`purchases` and `suppliers` both render `Inventory`; `insurance` and `services` are "Coming soon" placeholders.

### 2.5 Sidebar navigation

`src/components/shared/AppShell.tsx` groups navigation as follows:

| Group | Items and gates |
|---|---|
| Clinical | Dashboard; Patients (`patients:read`, reception); Appointments (`appointments:read`, reception); OPD (`visits:read`, opd); Emergency (`visits:read`, inpatient); IPD (`visits:read`, inpatient); EMR (`emr:read`, opd); Nursing (`emr:read`, inpatient) |
| Revenue & Supply | Billing (`billing:read`, finance); Pharmacy (`prescriptions:read`, pharmacy); Laboratory (`lab:read`, lab); Radiology (`imaging:read`, radiology); Inventory (`inventory:read`, inventory); Blood Bank (`inventory:read`, blood_bank); Purchases & Returns (`purchases:read`, inventory); Suppliers (`suppliers:read`, inventory) |
| Operations | Finance (`finance:read`, finance); Human Resources (`hr:read`, hr); Reports (`reports:read`) |
| Administration | Staff accounts (`users:read`); Settings (`settings:read`); Roles & Permissions (`roles:read`); Activity Log (`audit:read`) |

The sidebar is filtered client-side. That is cosmetic; server actions and RLS remain authoritative.

---

## 3. Authentication, Identity, and Tenancy

### 3.1 Hospital and username identity

- Users do not log in with an email address.
- The user enters a **hospital code**, a **username**, and a **password**.
- The internal Supabase Auth identity is derived as:

```text
<username>@<hospital-code>.medicore.binarycode.tech
```

- The displayed username suffix is `@medicore.binarycode.tech`.
- Example login display: `s.hassan@medicore.binarycode.tech`.
- Duplicate usernames within a hospital must be rejected.
- Hospital codes are lowercase, 3-30 characters, and may contain letters, digits, and dashes.
- The reserved hospital code `platform` is used for the super-admin identity.
- There is no self-service registration or password recovery UI.

### 3.2 Login flow

1. User enters the hospital code.
2. On blur, `preloadHospitalAction` verifies the code and returns the hospital name.
3. User enters username and password.
4. `signInAction` derives the internal identifier and calls Supabase Auth.
5. If the account must change its temporary password, the user is redirected to `/change-password`.
6. If the role requires MFA and the session is not `aal2`, the user is redirected to `/mfa`.
7. A verified `super_admin` goes to `/platform`; every other role goes to `/`.
8. Non-super-admin users cannot open `/platform/*`; super admins cannot open hospital routes.

### 3.3 MFA

MFA is required for these roles:

`super_admin`, `hospital_admin`, `accountant`, `hr_manager`, `pharmacist`, `inventory_manager`, `auditor`.

TOTP only. The code is exactly six digits. `/mfa` supports enrolment when no verified factor exists and verification when a factor exists.

### 3.4 Password policy

- Minimum length: 12 characters.
- Password and confirmation must match.
- Temporary passwords are generated server-side and shown once.
- `must_change_password` forces the password-change screen before normal access.

### 3.5 Route protection

`src/lib/auth/routing.ts` enforces:

| Condition | Result |
|---|---|
| No session on a non-public path | `/login` |
| `mustChangePassword` | `/change-password` |
| MFA required and not satisfied | `/mfa` |
| Logged-in user opens auth pages | Their home path |
| Super admin opens non-platform path | `/platform` |
| Non-super-admin opens platform path | `/` |
| Otherwise | Pass |

`src/proxy.ts` also applies security headers and login/MFA rate limiting. Current POST limit: 20 requests per 5 minutes per IP for login and MFA endpoints.

### 3.6 Tenancy

- Every domain table has `hospital_id NOT NULL`.
- `hospital_id` comes from the authenticated session, never client input.
- RLS policies call private helpers such as `private.current_hospital_id()` and `private.has_permission(...)`.
- A super admin sees no hospital business data outside an audited support session.
- Support sessions are time-limited, reason-bound, audited, and can be view-only or act mode.
- Act mode requires hospital-administrator approval.

```mermaid
sequenceDiagram
  participant U as User
  participant L as /login
  participant S as Supabase Auth
  participant P as proxy.ts
  U->>L: hospital code
  L->>L: preloadHospitalAction
  U->>L: username + password
  L->>S: signIn with derived identifier
  S-->>P: session claims
  P->>P: mustChangePassword? MFA? role?
  P-->>U: /change-password, /mfa, /platform, or /app/dashboard
```

---

## 4. Roles, Permissions, and Modules

### 4.1 Database role templates

The RBAC migration seeds these role keys:

| Role key | Display intent | MFA |
|---|---|---|
| `super_admin` | Platform owner | Required |
| `hospital_admin` | Hospital administrator | Required |
| `doctor` | Clinical provider | No |
| `nurse` | Nursing | No |
| `receptionist` | Reception and appointments | No |
| `cashier` | Billing and payments | No |
| `pharmacist` | Pharmacy | Required |
| `lab_technician` | Laboratory | No |
| `radiology_technician` | Radiology | No |
| `inventory_manager` | Inventory and purchasing | Required |
| `accountant` | Displayed as Finance Manager | Required |
| `hr_manager` | Human resources | Required |
| `auditor` | Read-only audit access | Required |

A consolidation migration merges local variants into these global templates and renames `accountant` to "Finance Manager". Custom hospital roles may be created from templates or from a permission matrix.

### 4.2 Module registry

Only nine module configs are registered:

| Module | Name | Hard requirements | Runtime permission vocabulary |
|---|---|---|---|
| `reception` | Reception | None | `patients:*`, `appointments:*` |
| `opd` | Outpatient | reception | `visits:*`, `prescriptions:*`, `emr:*`, `lab:*` |
| `lab` | Laboratory | opd | `lab:read/create/update/verify` |
| `radiology` | Radiology | opd | `imaging:read/create/update` |
| `pharmacy` | Pharmacy | opd | `pharmacy:read/create` |
| `inventory` | Inventory and purchasing | opd | `inventory:*`, `purchasing:*`, `suppliers:*`, `purchases:*` |
| `finance` | Finance and billing | opd | `billing:*`, `finance:*` |
| `hr` | Human resources | None | `hr:*` |
| `inpatient` | Inpatient, nursing, emergency | opd | `inpatient:*`, `visits:*`, `emr:*` |

There is **no** module config for blood bank, reports, settings, audit, roles, staff, EMR, or insurance.

### 4.3 Critical permission mismatch

Module configs declare granular keys such as `opd:visit:read`, `reception:appointment:create`, `inventory:po:create`, and `pharmacy:prescription:read`. The database seeds and runtime actions generally use legacy keys such as `visits:read`, `appointments:create`, `purchasing:create`, and `prescriptions:read`.

Consequences:

- A role granted only module-config keys cannot use the matching server actions.
- The role editor hides permissions that the runtime actually requires.
- Sidebar gates can show a page whose server action then rejects the user.
- `purchasing:approve` is required by one purchase-order action but is not seeded in the permission catalogue.

The system must standardize on one vocabulary before production.

---

## 5. Platform Console (Super Admin)

### 5.1 Shell

- Sidebar-only shell: no top navigation bar.
- Navigation: Dashboard, Hospitals, Create hospital, Platform audit.
- Account card and sign-out.
- Collapsible desktop sidebar and a mobile drawer.
- Super-admin sessions are checked server-side.

### 5.2 Platform dashboard

Path: `/platform`

| Area | Content |
|---|---|
| KPI cards | Total hospitals, Active, Suspended, Archived, Total users |
| Hospital management | Link to tenant search/provisioning |
| Platform audit log | Link to immutable platform events |
| Recent hospitals | Name, status badge |
| Module adoption | Number of hospitals with each module enabled |
| Recent platform actions | Latest provisioning/module/lifecycle events |

### 5.3 Hospitals list

Path: `/platform/hospitals`

- Search label `Search`; placeholder `Hospital name or code`.
- Status filter: `All statuses`, `Active`, `Suspended`, `Archived`.
- Table columns: Hospital, Status, Modules, Users, Last activity, action.
- Row action: open hospital detail.
- Primary action: `Create hospital`.
- Empty states distinguish no hospitals from no filter matches.

### 5.4 Create hospital wizard

Path: `/platform/hospitals/new`

Four steps:

1. **Hospital details**
   - Hospital name, placeholder `Al Noor Hospital`.
   - Hospital code, placeholder `alnoor`; cannot be changed later.
   - Country code, placeholder `EG`; two-letter uppercase ISO code.
   - Timezone, placeholder `Africa/Cairo`; validated as an IANA timezone.
   - Currency code, placeholder `EGP`; three-letter uppercase ISO code.
   - Tax rate (%), 0-100.
   - Hospital phone, placeholder `+20 2 1234 5678`.
   - Address, placeholder `Street, city, governorate`.
2. **Modules and presets**
   - Presets:
     - Small clinic: OPD, pharmacy.
     - Clinic with diagnostics: OPD, pharmacy, lab.
     - General hospital: OPD, inpatient, lab, radiology, pharmacy, inventory, finance.
     - Full suite: all modules including HR.
   - Core modules are always selected.
   - Hard dependencies are enforced; disabling a required module is blocked.
3. **First administrator**
   - Full name, placeholder `Dr. Sarah Hassan`.
   - Username, placeholder `s.hassan`.
   - A temporary password is generated server-side.
4. **Review and create**
   - Shows hospital, code, locale, modules, administrator.
   - Creates hospital, settings, module rows, roles, and first administrator transactionally.
   - Shows credentials once with a copy button.

### 5.5 Hospital detail tabs

Path: `/platform/hospitals/[id]`

Tabs: `Overview`, `Modules`, `Users`, `Support sessions`, `Status`.

#### Overview tab

- Usage cards: Patients, Visits, Invoices, Lab orders.
- Read-only status, code, created timestamp.
- Hospital profile form:
  - Hospital name (2-120).
  - Country code (2 letters).
  - Timezone (valid IANA).
  - Currency code (3 letters).
  - Tax rate (%) 0-100.
  - Hospital phone (optional, valid phone format).
  - Address (optional, max 200).
  - Submit: `Save hospital profile`.
- Footprint: enabled modules, user accounts, prescriptions, last activity.
- Administrator password card: reset first administrator password.
- Recent platform actions table: When, Action, Target.

#### Modules tab

- Mandatory `Reason for change` textarea, minimum 3 characters in the client.
- Switch per module.
- Core modules are disabled from toggling.
- Missing hard dependencies are shown; missing soft dependencies are shown as "Works best with".
- Every change is audited.
- Optional/deferred badges.

#### Users tab

- Create additional hospital administrator:
  - Username.
  - Full name.
  - Submit: `Create administrator`.
  - Returns one-time temporary password.
- Table: User, Role, Status, Created, action.
- Status: `active` or `disabled`; a `password change` marker appears when required.
- Only hospital administrators can have their password reset here; other accounts are "Managed by hospital".

#### Support sessions tab

- Start support session:
  - Mode: `View only` or `Act (make changes)`.
  - Reason mandatory, minimum 20 characters.
  - View mode starts immediately for 60 minutes.
  - Act mode requires hospital-administrator approval.
- Session history table: Requested, Requested by, Mode, Status, Reason, Expires, action.
- Session statuses: `requested`, `approved`, `active`, `denied`, `ended`, `expired`.
- End action for requested, approved, or active sessions.

#### Status tab

- Current status notes:
  - Suspend blocks new sessions.
  - Archive makes the hospital read-only.
  - Data is never deleted.
- Active to suspended:
  - `Reason for suspension`, required, minimum 10 characters.
  - Submit: `Suspend hospital`.
- Suspended to active:
  - `Reason for reactivation`, optional.
  - Submit: `Reactivate hospital`.
- Any non-archived hospital to archived:
  - `Reason for archiving`, required, minimum 10 characters.
  - Submit: `Archive hospital`.

### 5.6 Platform audit

Path: `/platform/audit`

- Immutable platform events.
- Includes hospital lifecycle, account provisioning, module changes, and support-session events.
- Does not show clinical, billing, HR, or stock details.

---

## 6. Hospital Modules

### 6.1 Dashboard

Route: `/app/dashboard`  
Status: **Implemented**, limited to counts and module cards.

- Greeting, hospital name, date, Refresh, `Open OPD queue`.
- KPI cards are conditionally added by module:
  - Reception: patient and appointment counts.
  - OPD: queue and consultation counts.
  - Lab: pending and ready orders.
  - Radiology: ordered and in-progress studies.
  - Pharmacy: stock and pending prescriptions.
  - Finance: revenue and outstanding.
  - Inventory: low stock and open orders.
  - HR: staff and attendance.
- Module cards: Reception, OPD, Lab, Radiology, Pharmacy, Inventory, Finance, HR.
- Data path: `getDashboardOverview()` calls `hospital_dashboard_overview`, `hospital_radiology_overview`, and reads `dashboard_summaries`.
- The whole payload is Zod-validated; mismatch returns the unavailable state.
- Radiology disappears silently if its dashboard RPC permission fails.

### 6.2 Patients

Route: `/app/patients`  
Status: **Implemented** for list and create; **Partial** for statuses and export.

- Mini stats: Total, Active, Admitted, Critical.
- Search: name, MRN, or phone.
- Collapsible filters: status and gender.
- Table: Patient, MRN, Age/Gender, Contact, Last Visit, Balance, Status, Action.
- Local pagination of 8 rows plus keyset `Load more`.
- `Export` produces client-side CSV from loaded rows only.
- Drawer: contact, insurance, allergies, chronic conditions, balance; `New Visit` and `Collect Payment`.
- Create form: Full Name, Date of Birth, Gender (M/F), Phone, Email, Blood Type, Address.
- Server validation: name 2-120, sex enum, real non-future DOB, phone max 32, email max 160 and valid, address max 240, blood group enum or null, notes max 1000.
- Real data: `listPatientsPageForUi`, `listPatientsForUi`, `createPatientForUi`; RPC `register_patient`.
- Gaps: patient status is always `active` from DB; non-female sex maps to `M`; stats cover only loaded rows; admitted/critical appear only through legacy local state.

### 6.3 Appointments

Route: `/app/appointments`  
Status: **Implemented** for day calendar and create; **Partial** for week and status changes.

- Header: Appointment Scheduling / Calendar.
- Actions: `New Appointment`.
- Controls: Day, Week, Previous day, Next day.
- Fixed hour rows 08:00-16:00.
- Side panels: Doctors on Schedule, Today's Summary (Total, Completed, In Progress, Scheduled), Appointment Types.
- Hover card: doctor, time, duration, type, `Next: ...`.
- Appointment detail: Patient, Doctor, Date, Time, Next step, Close, New Appointment.
- Create form: Patient, Doctor, Type (New Visit, Follow-up, Emergency), Date, Time, Reason.
- Duration is fixed at 30 minutes; reason defaults to `General consultation`.
- Server validation: patient/provider UUID, future start, end after start, type enum, reason 3-200, notes max 1000.
- Status enum: `scheduled`, `checked-in`, `in-progress`, `completed`, `cancelled`, `no-show`.
- Real RPC: `list_appointments`, `list_providers`, `create_appointment`.
- Gaps: Week toggle never changes the grid; summary is not day-scoped; RPC caps at 100; update/cancel/archive actions are not wired; creating an appointment does not create a visit.

### 6.4 OPD

Route: `/app/opd`  
Status: **Implemented** for queue, vitals, and status; **Partial** for workflow.

- Header: Outpatient Department / OPD Queue.
- Actions: `Walk-in Registration`.
- KPIs: In Queue, In Consultation, Vitals, Completed Today.
- Tabs: Today's Queue, Waiting, Vitals, In Consultation, Completed.
- Detail panel: Reason for Visit, Vital Signs, Assigned To, primary status action, Rx, Labs, Notes.
- Vitals form: Temperature (C), Heart rate, Respiratory rate, SpO2, Systolic BP, Diastolic BP, Weight, Height, Notes.
- Vitals validation: temperature 20-45; HR 20-220; RR 5-60; SpO2 50-100; systolic 50-300; diastolic 20-200; weight and height >= 0; notes max 1000.
- Workflow: waiting or vitals -> `Start Consultation` -> consultation -> `Mark Completed`.
- Real RPCs: `list_opd_queue`, `record_vitals`; direct versioned visit update.
- Permissions: `visits:read`, `visits:update`, `visits:create`/`visits:update` for vitals.
- Gaps: config declares `opd:*` but runtime uses `visits:*`; vitals do not advance status; Lab modal receives patient but not visit; queue is today-only and excludes cancelled.

### 6.5 EMR

Route: `/app/emr`  
Status: **Implemented** for chart and notes; **Partial** for full EMR CRUD.

- Header: Electronic Medical Record / Patient Chart.
- Patient selector: `Select patient`.
- Actions: `Export`, `New Note`.
- Tabs: Overview, Timeline, Medications, Vitals, Clinical Notes.
- KPI labels: Total Visits, Active Problems, Active Medications, Clinical Notes.
- Overview sections: Active Problems, Allergies, Recent Diagnoses.
- Vitals table: Recorded, Temp, HR, RR, BP, SpO2, Weight.
- Clinical note form:
  - Visit (required).
  - Type: Consultation, Progress, Discharge, Procedure.
  - Confidential checkbox.
  - Title (required, max 200).
  - Note (required).
  - Save: `Save Note`.
- Server validation: visit UUID, note type enum, title 1-200, content minimum 1, confidentiality boolean.
- Chart reads: patient, allergies, problems, diagnoses, prescriptions and items, visits, notes, vitals, all tenant-scoped and soft-delete aware.
- Real actions: `getPatientChartAction`, `createEmrNoteAction`; `create_prescription_with_item`.
- Permissions: `emr:read`, `emr:create`, `prescriptions:create`.
- Gaps: no UI for diagnosis/allergy/problem/prescription CRUD; confidential notes lack a separate access gate; note form's visit does not update when patient changes.

### 6.6 Emergency

Route: `/app/emergency`  
Status: **Implemented** for triage and disposition; **Partial** for admission linkage.

- Header: Emergency Department / Triage Board.
- Actions: Refresh, `Register Arrival`.
- KPIs: Active Cases, Critical, Waiting, Closed Today.
- Fields in register dialog: Patient, Arrival mode, Triage level 1-5, Chief complaint, Temp, HR, RR, BP systolic, BP diastolic, SpO2, Notes.
- Arrival modes: `walk_in`, `ambulance`, `referral`, `police`, `other`.
- Triage labels: Resuscitation, Emergent, Urgent, Less urgent, Non-urgent.
- Disposition dialog: Disposition (Admit to ward, Discharge home, Refer to another facility, Record death), required outcome note.
- Status enum: `waiting`, `in_treatment`, `admitted`, `discharged`, `referred`, `died`.
- Permissions: `inpatient:emergency:triage`, `inpatient:emergency:dispose`.
- Gaps: `in_treatment` is unreachable; `Admit to ward` does not create an IPD admission/bed; Closed Today uses arrival time; no post-triage update.

### 6.7 IPD

Route: `/app/ipd`  
Status: **Implemented** for wards, beds, admissions, discharge.

- Header: Inpatient Department / Ward & Bed Board.
- Actions: Refresh, `Add Ward`, `Add Bed`, `Admit Patient`.
- KPIs: Total Beds, Occupied, Available, Pending Tasks.
- Bed board filter: `All wards`; bed shows price per day, `Admit here`, `Discharge`, `Not available`.
- Active admissions table: Patient, Bed, Diagnosis, Condition, Admitted, Action.
- Add Ward: Ward name, Type (general, private, icu, maternity, pediatric).
- Add Bed: Ward, Bed number, Daily price (minor units), Currency.
- Admit: Patient, Available bed, Admitting diagnosis, Condition (stable, observation, serious, critical), Expected stay (days), Notes.
- Discharge: Discharge summary.
- Validation: ward name 1-80; currency 3 uppercase letters; diagnosis 1-500; expected stay 0-365; notes/summary max 2000.
- RPCs: `admit_patient`, `discharge_admission`; bed is locked and status changes transactionally.
- Permissions: `inpatient:admission:read`, `inpatient:ward:manage`, `inpatient:admission:create`, `inpatient:discharge:create`.
- Gaps: `Admit here` does not preselect the bed; all available beds are listed; no transfer or bed-status UI; AppShell gate uses `visits:read`.

### 6.8 Nursing

Route: `/app/nursing`  
Status: **Implemented** for tasks.

- Header: Nursing Station / Nursing Tasks.
- Actions: Refresh, `New Task`.
- KPIs: Pending, Overdue, Completed Today, Admitted Patients.
- Filters: pending, completed, all.
- Table: Patient, Task, Type, Due, Status, Action.
- New task: Admitted patient, Task, Type (Vitals, Medication, Care, Observation, Other), Due, Instructions.
- Complete action uses version check.
- Permissions: `inpatient:admission:read`, `inpatient:task:create`, `inpatient:task:complete`.
- Gaps: `inpatient:task:create` is missing from the module config; completion does not require current status `pending`; no cancel action.

### 6.9 Billing

Route: `/app/billing`  
Status: **Implemented** for invoices, payments, void, print.

- Header: Billing.
- Status chips: All, Paid, Partial, Unpaid, Overdue.
- KPIs: Total Billed, Collected, Outstanding, Overdue.
- Search: patient, invoice number, or MRN.
- Table: Invoice #, Patient, Service, Date, Amount, Paid, Balance, Status.
- Drawer: line items, subtotal, tax, paid, credits, balance; Print, Collect, Void.
- Create Invoice dialog:
  - Service type grid: Consultation, Laboratory, Pharmacy, Dental, Procedure, Room Charge, Other.
  - Patient, Description, Quantity, Unit Price (AFN), Tax (AFN).
  - Server currency: AFN in the current modal.
- Collect Payment: methods cash, card, insurance, transfer; amount defaults to balance; reference optional.
- Validation: amount > 0 and <= balance.
- Statuses: `draft`, `issued`, `paid`, `voided`, `credited`; UI derives `partial`, `unpaid`, `overdue`.
- RPCs: `list_invoices`, `create_invoice`, `record_invoice_payment`, `void_invoice`.
- Permissions: `billing:read`, `billing:create`, `billing:update`, `billing:print`.
- Gaps: credit notes are not exposed in SPA; `billing:approve`, `billing:void`, `billing:export` are unused; legacy FormData action layer duplicates UI actions; print is client-side.

### 6.10 Pharmacy

Route: `/app/pharmacy`  
Status: **Implemented** for catalog, stock, prescriptions, sales; **Partial** for POS UI.

- Header: Pharmacy Management.
- Actions: Purchases, Receive Stock, New Sale.
- KPIs: Stock Units, Stock Value, Low Stock, Pending Rx.
- Chart: Pharmacy Sales - This Week, daily revenue and transaction count.
- Tabs: Inventory, Prescriptions, Point of Sale, Suppliers.
- Inventory search: `Search medicines, SKU or strength...`; category buttons; `Add Medicine`; medicine cards show name, generic, strength, form, category, controlled badge, stock, price, expiry, SKU, reorder level, Receive, Reorder.
- Prescription statuses: active -> Pending, completed -> Dispensed, cancelled -> Cancelled, discontinued -> Discontinued.
- Dispense is enabled only when active, remaining quantity exists, catalog name matches, and stock is sufficient.
- POS table: Receipt, Customer, Items, Payment, Time, Total, Status.
- Add Medicine fields: SKU, medicine name, generic name, strength, dosage form, category, unit (default tablet), reorder level (default 10), Requires prescription (default checked), Controlled medicine.
- Receive Stock: Medicine, batch, expiry, quantity, cost per unit, sale price, notes.
- New Sale: medicine search, cart quantity controls, optional patient, walk-in customer, payment method cash/card/insurance/other, note.
- Dispense: quantity, optional instructions.
- RPCs: `list_pharmacy_inventory`, `list_pharmacy_prescriptions`, `list_pharmacy_prescription_items`, `list_pharmacy_sales`, `list_pharmacy_suppliers`, `create_pharmacy_item`, `receive_pharmacy_stock`, `create_pharmacy_sale`, `dispense_prescription_item`.
- Permissions: `pharmacy:read`, `pharmacy:create`, `patients:read`, `purchasing:read`/`suppliers:read` for supplier view.
- Gaps: sale does not create a billing invoice; sidebar gate is `prescriptions:read`; there are no `/pharmacy/*` App Router routes.

### 6.11 Laboratory

Route: `/app/lab`  
Status: **Implemented** for orders, results, verify.

- Header: Laboratory.
- Tabs: All Orders, Pathology, Radiology. The Radiology tab is a name-based classification, not the imaging module.
- KPIs: Pending Orders, Completed Today, STAT Orders, Verified Results.
- Search: patient, order number, MRN, or test.
- Order list shows order number, priority, result-ready flag, patient, tests, ordered by/time, status.
- Result dialog per test: Result, Reference range, Flag (Normal/High/Low).
- Actions: Collect Sample, Enter Result, Verify, Print.
- Workflow: pending -> sample_collected -> result entry -> verified.
- Status enum: `pending`, `sample-collected`, `in-progress`, `completed`, `verified`, `cancelled`.
- Priority: routine, urgent, stat.
- RPCs: `list_lab_orders`, `list_lab_providers`, `create_lab_order`, `verify_lab_result`; result rows insert into `lab_results`.
- Permissions: `lab:read`, `lab:create`, `lab:update`, `lab:verify`.
- Gaps: no UI for `in_progress` or `cancelled`; result entry uses `lab:create`; the lab "Radiology" tab is unrelated to `orders.kind='radiology'`.

### 6.12 Radiology

Route: `/app/radiology`  
Status: **Implemented** for orders and reports.

- Header: Radiology.
- Tabs: All, Ordered, In Progress, Completed, Cancelled.
- KPIs: Total Studies, Waiting, In Progress, Completed.
- Search: patient, MRN, exam, modality, body part, accession.
- Table: Accession, Patient, Exam, Modality, Ordered By, Time, Priority, Status, Actions.
- Create dialog: Patient, Exam name, Modality, Body part, Priority, Clinical note.
- Modalities: X-Ray, CT, MRI, Ultrasound, Mammography, Fluoroscopy, Other.
- Report dialog: findings and impression; impression required.
- Workflow: ordered -> in_progress -> report -> completed; cancel from ordered/in_progress.
- Statuses: `ordered`, `in_progress`, `completed`, `cancelled`; priority routine/urgent/stat.
- Actions: `getRadiologySnapshotAction`, `listRadiologyPatientsAction`, `createRadiologyOrderAction`, `updateRadiologyOrderAction`.
- Permissions: `imaging:read`, `imaging:create`, `imaging:update`.
- Gaps: metrics are computed from the limited RPC result; print only shows a toast; no attachment upload; `newImagingOrder` modal type is dead.

### 6.13 Inventory, Purchasing, and Suppliers

Routes: `/app/inventory`, `/app/purchases`, `/app/suppliers`  
Status: **Implemented** for inventory and purchasing in `Inventory.tsx`; **Dead** for separate Purchases and Suppliers components.

- Header: Inventory Control.
- KPIs: Items, Stock Value, Low Stock, Open Orders.
- Tabs: Items, Stock, Suppliers, Purchase Orders, Receipts, Returns.
- Items table: Item, Category, Stock, Reorder, Cost, Value, Batches, Status, Action.
- Stock table: Date, Item, Batch, Type, Quantity, Location, By, Notes.
- Suppliers table: Supplier, Contact, Terms, Balance, Status, Action.
- Purchase Orders: Order, Supplier, Date, Total, Received, Status, Action.
- Receipts: Receipt, Purchase Order, Supplier, Received, Lines, Received By, Notes.
- Returns: Return, Purchase Order, Supplier, Reason, Credit, Status, Action.
- Add Inventory Item: Name, SKU, category, unit, reorder, description.
- Add Stock Location: Location name, type (ward, pharmacy, warehouse, clinic).
- Receive Stock: Item, location, batch number, expiry date, quantity, cost, sale price, notes.
- Record Stock Movement: Item, batch, location, movement type, quantity, reason/notes.
- Add/Edit Supplier: name, contact, email, phone, address, payment terms (Net 15, Net 30, Net 60, Cash on delivery), default net30.
- New Purchase Order: supplier, line items with item, description, quantity, unit cost, add/remove line, notes.
- Receive PO: stock location, per open line quantity/batch/expiry/unit cost, notes.
- New Purchase Return: purchase order, reason, per received line batch/quantity/unit cost, notes.
- PO statuses in DB: `draft`, `pending_approval`, `sent`, `approved`, `partially_received`, `received`, `closed`, `cancelled`.
- Return statuses: `draft`, `submitted`, `approved`, `completed`, `rejected`, `cancelled`.
- RPCs: `create_inventory_item`, `receive_inventory_stock`, `record_inventory_movement`, `transfer_inventory_stock`, `create_purchase_order`, `approve_purchase_order`, `cancel_purchase_order`, `receive_purchase_order`, `create_purchase_return`, `approve_purchase_return`, `complete_purchase_return`.
- Permissions: `inventory:read/create/update/adjust`, `purchasing:read/create/update`, `purchases:read/create/approve`, `suppliers:read/create/update`.
- Gaps: no search/filter on inventory tables; `purchasing:approve` is unseeded; `blocked` supplier status collapses to inactive; live supplier links point to missing routes; separate `Purchases.tsx` and `Suppliers.tsx` are dead.

### 6.14 Blood Bank

Route: `/app/blood-bank`  
Status: **Mock**. Pure Zustand; not persistent.

- Tabs: Inventory, Donors, Transfusions.
- KPIs: Available Bags, Expiring Soon, Eligible Donors, Transfusions.
- Available-units matrix by blood type and component.
- Inventory columns: Bag ID, Type, Component, Volume, Donor, Donation, Expiry, Location, Status, Actions.
- Donor columns: Donor, Type, Age, Phone, Last Donation, Total, Status, Actions.
- Transfusion columns: TX#, Patient, Required, Component, Units, Performed By, Date, Status, Actions.
- Dialogs: Record Blood Donation, Add Blood Donor, New Blood Transfusion.
- Bag statuses: available, reserved, transfused, discarded, expired.
- Donor statuses: eligible, deferred, blocked (UI only toggles eligible/deferred).
- Transfusion statuses: in_progress, completed, reaction.
- No Supabase table or RPC is used. Data is lost on reload.
- Navigation requires `inventory:read` and `requiredModule: blood_bank`, but no blood-bank module config exists.

### 6.15 Finance

Route: `/app/finance`  
Status: **Implemented** for expenses and finance dashboard.

- Tabs: Overview, Expenses, Reports.
- KPIs: Revenue This Month, Collected Today, Expenses This Month, Net This Month.
- Overview charts: revenue, expense, profit; collections; categories.
- Expense search: `Search expenses...`.
- Record Expense:
  - Category (free text, default `Supplies`).
  - Amount in hospital currency.
  - Description, placeholder `Diesel for backup generator`.
  - Vendor.
  - Payment method: cash, card, transfer, cheque, other.
  - Expense date.
  - Notes.
- Expense statuses: pending, paid, overdue, void.
- Actions: `getFinanceSnapshotAction`, `createExpenseAction`, `payExpenseAction`.
- RPCs: `create_expense`, `pay_expense`, `list_invoices`.
- Permissions: `finance:read`, `finance:create`, `finance:update`, `finance:export`.
- Gaps: finance invoice reads require `billing:read`; the page has no invoice creation; some exports are client-side.

### 6.16 Human Resources

Route: `/app/hr`  
Status: **Implemented** for staff, departments, attendance, shifts, leave.

- Tabs: Staff Directory, Attendance, Shifts, Leave, Reports.
- KPIs: Total Staff, Present Today, On Leave Today, Monthly Payroll.
- Staff search: `Search staff, employee ID or job title...`.
- Department filter.
- Add Department: Department name, Description.
- Add Staff: Login account, Employee ID, Job title, Department, Employment type (full-time, part-time, contract, temporary), Hire date, Annual salary, Currency, Active staff member.
- Schedule Shift: Staff member, Date, Start, End, Break minutes, Status (scheduled, confirmed).
- Record Attendance: Staff member, Date, Status (present, absent, late, leave, holiday), Clock in, Clock out.
- Request Leave: Staff member, Leave type (sick, vacation, personal, emergency, other), Start date, End date, Days, Reason.
- Leave approval actions: Approve, Reject.
- Statuses: leave pending/approved/rejected/cancelled; shift scheduled/confirmed/completed/cancelled.
- Permissions: `hr:read`, `hr:create`, `hr:update`, `hr:export`.
- Gaps: parallel `/hr` server routes; `/hr/staff/new` is linked but missing; permission keys in module config differ from runtime.

### 6.17 Reports

Route: `/app/reports`  
Status: **Implemented**; section-gated.

- Tabs: Overview, Clinical Quality, Operational, Financial, Workforce.
- KPIs: Total Patients, Appointments Today, Revenue This Month, Bed Occupancy.
- Clinical Quality:
  - Completed visits this month.
  - Average wait time.
  - Emergency active cases.
  - Completed visits, average wait, pending lab orders, pending imaging.
  - Top Diagnoses.
  - Provider Workload.
  - Patient Age Distribution.
- Operational:
  - Bed occupancy, average length of stay, emergency active, appointments today.
  - Bed Occupancy by Ward.
  - Admissions and Discharges.
  - Emergency Triage Mix.
- Financial:
  - Revenue this month, expenses this month, net this month, outstanding.
  - Revenue and Expenses.
  - Accounts Receivable Aging.
  - Collections by Method.
  - Expenses by Category.
- Workforce: Headcount, Present Today, On Leave Today, Pending Leave; staff by department.
- Real data via `getReportsSnapshotAction`.
- Permission: `reports:read`, with section-level capability checks.
- Gaps: appointment labels may not match DB statuses (`checked_in`/`no_show` versus `checked-in`/`no-show`); no module config.

### 6.18 Settings

Route: `/app/settings`  
Status: **Implemented**.

- Tabs: Users & Roles, Security, Notifications, Appearance, Hospital Profile, System.
- Users & Roles:
  - Search: `Search users...`.
  - Table: User, Username, Role, Password, Status.
  - `Manage Roles` opens `/app/roles`.
- Security:
  - Your role.
  - Two-factor authentication.
  - Password change state.
  - Granted permissions count.
  - Audit logging.
  - Session management.
- Notifications (in-app only; no email/SMS/push):
  - Critical Patient Alerts.
  - Low Stock Warnings.
  - New Appointment Bookings.
  - Payment Receipts.
  - Lab Results Ready.
  - Staff Schedule Changes.
  - `Save Preferences`.
- Appearance: Light, Dark. Stored in browser only.
- Hospital Profile:
  - Hospital Name, Address, Phone, Country, Currency, Timezone, Tax Rate.
  - Currency options: AFN, USD, EUR, GBP, PKR, INR, AED, SAR.
  - `Save Changes`; requires `settings:update`.
- System:
  - System Version, Data Storage, Modules Enabled, Accounts.
  - Module list with Enabled/Deferred/Disabled badges.
  - Quick Actions: View Activity Log, Manage Roles & Permissions.
- Permissions: `settings:read`, `settings:update`.

### 6.19 Roles and Staff Accounts

Routes: `/app/roles`, `/app/staff`  
Status: **Implemented**.

#### Roles

- Tabs: Hospital roles, Create role (only with manage permission).
- System and custom role cards, key, description, permission chips.
- Template section disables templates whose key already exists.
- Create role: role name (max 80), description (max 240), permissions grouped by module, at least one permission.
- Server guardrails: cannot grant platform/admin permissions, disabled-module permissions, clinical authoring unless allowed, or permissions the actor does not hold.
- Permissions: `roles:read`, `roles:manage`.

#### Staff accounts

- Add staff form: Full name, Role, Password (min 12), `Create account`.
- Username generated from full name and displayed with `@medicore.binarycode.tech`.
- Temporary password shown once; change required at first sign-in.
- Table: Name, Username, Role, Status, Actions.
- Row actions: change role, activate/deactivate, reset password.
- Permissions: `users:read`, `users:create`, `users:manage`.

### 6.20 Activity Log

Route: `/app/activity-log`  
Status: **Implemented**.

- KPIs: Total Events, Today, Categories, Tables.
- Search: `Search actions, users, tables, or details...`.
- Filters: Category, Change, User.
- Table: Time, User, Action, Category, Table, Details, Change.
- Export CSV.
- Latest 100 events loaded; footer states "Showing X of N events".
- Records are append-only.
- RPC: `list_hospital_audit_events`; permission `audit:read`.

### 6.21 Insurance and Services

Routes: `/app/insurance`, `/app/services`  
Status: **Missing**. Both render "Coming soon" placeholders.

---

## 7. Global Modal Host

`src/components/shared/ModalHost.tsx` hosts many cross-module dialogs. Reachability matters:

| Modal title | Status | Real data path |
|---|---|---|
| `Point of Sale` | Dead/mock | Zustand; empty `MEDICINES`; hardcoded 8% tax and `$` |
| `Process Return` | Dead/mock | Zustand; empty `MEDICINES`/`SUPPLIERS` |
| `New Purchase Order` | Real action, but only triggered by dead Purchases page | `createPurchaseOrderForUi` |
| `Receive Goods` | Dead/mock | Zustand `receiveGoods` |
| `New Purchase Return` | Dead/mock | Zustand `createPurchaseReturn` |
| `Add Supplier` | Real action, no live trigger | `createSupplierForUi` |
| `Restock Medicine` | Dead/mock | Zustand; empty catalog |
| `Adjust Stock` | Dead/mock | Zustand |
| `New Prescription` | Live from OPD/EMR | `createPrescriptionForUi` |
| `Write Clinical Note` | Live from OPD | `createEmrNoteAction`; requires visit context |
| `Admit Patient to IPD` | Dead/mock | Zustand; empty beds/doctors |
| `Book Appointment` | Live | `createAppointmentForUi` |
| `Create Invoice` | Live | `createInvoiceForUi` |
| `New Lab Order` | Live | `createLabOrderForUi` |
| `Lab Results` | Live | `saveLabResultsForUi`, `verifyLabOrderForUi` |
| `Collect Payment` | Live | `recordPaymentForUi` |
| `Record Blood Donation` | Mock | Zustand |
| `Add Blood Donor` | Mock | Zustand |
| `New Blood Transfusion` | Mock | Zustand |
| `Register New Patient` | Live | `createPatientForUi` |
| `Record Expense` | Dead/mock | Zustand |
| `Add Staff Member` | Dead/mock | Zustand |

`newImagingOrder` and `newInventoryItem` are declared modal types with no visible ModalHost branch.

---

## 8. Database and Backend

### 8.1 Table groups

| Domain | Tables |
|---|---|
| Tenancy and identity | `hospitals`, `hospital_settings`, `hospital_counters`, `profiles`, `roles`, `permissions`, `role_permissions`, `user_roles` |
| Platform | `modules`, `hospital_modules`, `support_sessions`, `platform.audit_events` |
| Patients | `patients`, `patient_documents`, `patient_merges` |
| Scheduling and visits | `appointments`, `visits`, `vitals` |
| EMR | `allergies`, `problems`, `diagnoses`, `clinical_notes`, `prescriptions`, `prescription_items` |
| Orders and charges | `orders`, `charges`, `services`, `dashboard_summaries` |
| Billing | `invoices`, `invoice_lines`, `payments`, `credit_notes` |
| Laboratory | `lab_orders`, `lab_order_items`, `lab_results` |
| Pharmacy and stock | `items`, `item_batches`, `stock_locations`, `stock_movements`, `stock_adjustments`, `dispensations`, `pharmacy_sales`, `pharmacy_sale_items` |
| Purchasing | `suppliers`, `purchase_orders`, `po_lines`, `goods_receipts`, `grn_lines`, `purchase_returns`, `purchase_return_lines`, `supplier_ledger` |
| Inpatient | `wards`, `beds`, `admissions`, `nursing_tasks`, `emergency_cases` |
| HR | `departments`, `staff`, `shifts`, `attendance`, `leave_requests` |
| Finance | `expenses` |
| Audit and archive | `audit.events`, `audit.retention_policies`, `audit.archive_manifest` |

### 8.2 Core relationships

```mermaid
erDiagram
  HOSPITALS ||--o{ PROFILES : employs
  HOSPITALS ||--o{ PATIENTS : owns
  HOSPITALS ||--o{ VISITS : records
  PATIENTS ||--o{ APPOINTMENTS : books
  PATIENTS ||--o{ VISITS : attends
  PATIENTS ||--o{ ADMISSIONS : admitted
  PATIENTS ||--o{ INVOICES : billed
  PATIENTS ||--o{ PRESCRIPTIONS : receives
  VISITS ||--o{ VITALS : has
  VISITS ||--o{ CLINICAL_NOTES : documents
  VISITS ||--o{ ORDERS : generates
  PRESCRIPTIONS ||--o{ PRESCRIPTION_ITEMS : contains
  INVOICES ||--o{ INVOICE_LINES : contains
  INVOICES ||--o{ PAYMENTS : receives
  WARDS ||--o{ BEDS : contains
  ADMISSIONS ||--o{ NURSING_TASKS : requires
  SUPPLIERS ||--o{ PURCHASE_ORDERS : supplies
  PURCHASE_ORDERS ||--o{ PO_LINES : contains
  PURCHASE_ORDERS ||--o{ GOODS_RECEIPTS : receives
  ITEMS ||--o{ ITEM_BATCHES : batches
  ITEMS ||--o{ STOCK_MOVEMENTS : moves
  STAFF ||--o{ SHIFTS : works
  STAFF ||--o{ ATTENDANCE : logs
  STAFF ||--o{ LEAVE_REQUESTS : requests
```

### 8.3 Key RPC groups

| Domain | RPCs |
|---|---|
| Tenant/auth | `current_user_access`, `preload_hospital`, `custom_access_token_hook` |
| Platform | `platform.create_hospital`, `platform.create_hospital_admin`, `platform.set_hospital_modules`, `platform.set_hospital_status`, `platform.update_hospital`, `list_hospitals`, `list_platform_audit_events` |
| Patients | `register_patient`, `list_patients`, `archive_patient`, `merge_patients` |
| Appointments/visits | `list_appointments`, `create_appointment`, `list_providers`, `list_opd_queue`, `create_visit`, `record_vitals` |
| Billing | `create_invoice`, `list_invoices`, `record_invoice_payment`, `void_invoice` |
| Lab | `create_lab_order`, `list_lab_orders`, `list_lab_providers`, `verify_lab_result` |
| Radiology | `list_radiology_orders`, `hospital_radiology_overview` |
| Pharmacy | `create_pharmacy_item`, `receive_pharmacy_stock`, `create_pharmacy_sale`, `dispense_prescription_item`, `list_pharmacy_*` |
| Prescriptions | `create_prescription_with_item`, `list_prescription_medications` |
| Inventory/purchasing | `create_inventory_item`, `receive_inventory_stock`, `record_inventory_movement`, `transfer_inventory_stock`, PO and return RPCs |
| Inpatient | `admit_patient`, `discharge_admission` |
| Finance | `create_expense`, `pay_expense` |
| Dashboard | `hospital_dashboard_overview`, `refresh_hospital_dashboard_summary`, `refresh_all_dashboard_summaries` |
| Audit/archive | `list_hospital_audit_events`, `list_archivable_partitions`, `archive_partition_rows`, `finalize_archive_partition` |

### 8.4 Security and data rules

- RLS is enabled on every domain table.
- Tenant isolation is enforced with `hospital_id` and RLS policies.
- Money is stored as integer minor units plus currency code.
- Finalized financial and stock records are append-only; corrections are new records.
- Writes to PHI, money, stock, users, or permissions produce audit events through database triggers.
- `service_role` is allowed only under `src/server/admin/*` with `import "server-only"`.
- Secrets and patient data must not be placed in local storage, session storage, cookies, or URLs.
- Only theme preference is stored locally.

### 8.5 Audit partitioning and archive

- Audit events are monthly range-partitioned.
- `audit.ensure_monthly_partitions` creates future partitions.
- `audit.retention_policies` stores retention days; current verification used 7 days.
- Archive flow:
  1. `list_archivable_partitions` finds expired partitions.
  2. Worker reads rows through `audit.archive_partition_rows`.
  3. Worker uploads compressed chunks to the private `cold-archives` bucket.
  4. Worker inserts an `archive_manifest` record.
  5. `audit.finalize_archive_partition` drops the partition.
- Public schema wrappers exist for PostgREST/service access.
- Archive edge function is deployed but unscheduled.
- Verified manual invocation returned HTTP 200 with `{"ok":true,"archived":[]}`.

### 8.6 Storage

- Patient documents use a private bucket with signed URLs and audit logging.
- Archive chunks use a private bucket.
- No PHI is stored in public buckets.

---

## 9. End-to-End Workflows

### 9.1 Patient journey

```mermaid
flowchart LR
  A[Register patient] --> B[Book appointment]
  B --> C[Reception check-in]
  C --> D[OPD queue]
  D --> E[Record vitals]
  E --> F[Consultation]
  F --> G[Prescription]
  F --> H[Lab or radiology order]
  F --> I[Invoice]
  G --> J[Pharmacy dispense]
  H --> K[Results and verify]
  I --> L[Payment]
  C --> M[Emergency]
  M --> N[Admit to IPD]
  N --> O[Nursing tasks and discharge]
```

### 9.2 Revenue flow

```mermaid
flowchart TD
  S[Service or order] --> C[Charge]
  C --> I[Invoice]
  I --> P[Payment]
  I --> V[Void or credit note]
  P --> F[Finance revenue]
  V --> F
  PH[Pharmacy sale] --> F
  EX[Expense] --> F
```

### 9.3 Procurement flow

```mermaid
flowchart LR
  S[Supplier] --> PO[Purchase order draft]
  PO --> A[Approve]
  A --> R[Receive goods]
  R --> B[Item batches and stock movements]
  R --> L[Supplier ledger]
  R --> G[Goods receipt]
  B --> RET[Purchase return]
  RET --> N[Negative stock movement]
  RET --> L
```

### 9.4 Clinical order flow

```mermaid
flowchart LR
  OPD[OPD consultation] --> RX[Prescription]
  OPD --> LAB[Lab order]
  OPD --> RAD[Radiology order]
  RX --> PHA[Pharmacy dispense]
  LAB --> RES[Lab results]
  RES --> VER[Verify]
  RAD --> REP[Radiology report]
  PHA --> STK[Stock movement]
```

---

## 10. Implementation Reality Matrix

| Area | State | Notes |
|---|---|---|
| Multi-tenant schema and RLS | Implemented | Strong baseline; tests exist but local pgTAP environment unavailable |
| Platform provisioning and lifecycle | Implemented | Real RPCs, audit, support sessions |
| Auth and MFA | Implemented | Hospital code + username, TOTP, forced password change |
| SPA routing | Implemented | Dynamic `/app` shell; some route guards mismatch |
| Dashboard | Partial | Real counts; no charts; radiology optional |
| Patients | Implemented/Partial | Real list/create; status and export gaps |
| Appointments | Implemented/Partial | Day calendar real; week view broken; status actions not wired |
| OPD | Implemented/Partial | Queue and vitals real; permission mismatch |
| EMR | Partial | Chart and notes real; most CRUD has no UI |
| Emergency | Implemented/Partial | Triage real; admission linkage missing |
| IPD | Implemented | Admissions and discharge transactional |
| Nursing | Implemented/Partial | Real tasks; missing permission in config |
| Billing | Implemented | Real invoices/payments/void; credit notes not exposed |
| Pharmacy | Implemented/Partial | Real catalog/stock/Rx/sales; no billing link |
| Laboratory | Implemented/Partial | Real orders/results/verify; missing transitions |
| Radiology | Implemented/Partial | Real orders/reports; attachments absent |
| Inventory/purchasing | Implemented | Real stock and PO/returns; no search; dead duplicate pages |
| Blood bank | Mock | Zustand only; lost on refresh |
| Finance | Implemented | Expenses and overview real; invoice coupling |
| HR | Implemented/Partial | Real staff/attendance/shifts/leave; duplicate routes |
| Reports | Implemented | Real sections; label mismatches |
| Settings | Implemented | Real profile/preferences/security |
| Roles/staff | Implemented | Real RBAC management with guardrails |
| Activity log | Implemented | Real append-only audit reader |
| Insurance/services | Missing | Coming-soon placeholders |
| Archive | Partial | Deployed and verified; not scheduled |

---

## 11. Security, Testing, Deployment, and Operations

### 11.1 Security baseline

- Server-side permission checks on every server action.
- RLS in the same migration that creates a table.
- `hospital_id` taken from session context.
- Zod validation at server boundaries.
- No client-side trust for permissions.
- Rate limiting on login and MFA.
- Security headers applied in `src/proxy.ts`.
- Audit events for sensitive writes.
- Append-only protections for finalized financial and stock records.

### 11.2 Testing

- `npm run lint`
- `npm run typecheck`
- `npm run test` (Vitest; 258 tests at the last verified run)
- `npm run build`
- `npm run test:e2e` (Playwright; environment-dependent)
- `npm run db:test` (pgTAP; requires local Docker/Supabase)

Last verified successful set: typecheck, lint, 258 Vitest tests, and production build. `next-env.d.ts` must be reverted after builds because Next toggles its type path.

### 11.3 Environment and database access

- Public env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Server env includes a database connection string for migrations.
- Use the Supabase pooler connection on port 6543 for scripts; the direct URL is IPv6-only in this environment and fails DNS resolution.
- Temporary verification scripts use `C:\Users\DAGRAN~1\AppData\Local\Temp\opencode\` and `NODE_PATH` pointing to the project `node_modules`.

### 11.4 Deployment state

- Vercel is the deployment target.
- Supabase project ref: `ptzkkbqxjampmukdmkfx`.
- Migrations through `20261206060000` are applied remotely.
- The archive edge function is deployed.
- No production schedule exists for the archive worker.
- Browser-authenticated QA still needs a controlled admin/TOTP session and cleanup.

---

## 12. Known Gaps and Risk Register

### Critical

1. **Permission vocabulary split** between module configs and runtime/RLS. Standardize before adding more roles.
2. **Blood bank is mock** and loses all data on reload. It needs tables, RLS, RPCs, and real screens, or must be removed from production navigation.
3. **Dead clinical/financial modals** in `ModalHost` can mislead users if made reachable. POS/return logic hardcodes tax and dollars.
4. **Emergency admission does not create an IPD admission**, so a "ward admitted" emergency patient has no bed or inpatient record.
5. **Archive is unscheduled**, so retention is not automatic.
6. **Permission mismatch on navigation** can show pages that the server rejects, including IPD, emergency, nursing, and blood bank.

### High

7. Purchases and Suppliers duplicate surfaces are dead; live supplier routes link to missing pages.
8. `purchasing:approve` is required but not seeded.
9. Appointments week view and day-scoped summary are wrong.
10. OPD Lab order loses visit linkage.
11. Patient status, sex mapping, and loaded-subset statistics are inaccurate.
12. EMR has no UI for diagnosis, allergy, problem, or prescription CRUD.
13. Confidential clinical notes have no separate access restriction.
14. Inventory tables have no search or filters.
15. Finance invoice access requires `billing:read`, coupling two modules.
16. Reports status labels can disagree with DB values.
17. `as any` usage remains in blood bank and selected ModalHost handlers.
18. Links to `/purchasing/suppliers/[id]`, `/edit`, `/new`, and `/hr/staff/new` are missing.

### Medium

19. Duplicate server routes and SPA routes can drift.
20. Lab `in_progress` and `cancelled` transitions have no UI.
21. Radiology print only shows a toast; no attachment upload.
22. Nursing task completion does not require pending status.
23. Emergency Closed Today is based on arrival time.
24. Blood donor `blocked` status is unreachable; transfusion expiry filtering is incomplete.
25. `newImagingOrder` and `newInventoryItem` modal types are dead.
26. Platform module changes require only a 3-character reason in the client; server validation should remain authoritative.
27. No production dashboard charts; dashboard is count-only.
28. Insurance and services are placeholders.

---

## 13. Key File Map

### App and shell

- `src/app/page.tsx`
- `src/app/home-client.tsx`
- `src/app/app/[[...slug]]/page.tsx`
- `src/lib/app-routes.ts`
- `src/store/app-store.ts`
- `src/components/shared/AppShell.tsx`
- `src/components/shared/ModalHost.tsx`
- `src/lib/prefetch/module-prefetch.ts`
- `src/proxy.ts`

### Auth and tenancy

- `src/lib/auth/identifier.ts`
- `src/lib/auth/routing.ts`
- `src/lib/auth/mfa.ts`
- `src/server/auth/session.ts`
- `src/server/auth/require-permission.ts`
- `src/server/auth/actions.ts`
- `src/app/login/login-form.tsx`
- `src/app/mfa/mfa-form.tsx`
- `src/app/change-password/change-password-form.tsx`

### Platform

- `src/app/platform/layout.tsx`
- `src/components/platform-sidebar.tsx`
- `src/components/platform-sidebar-wrapper.tsx`
- `src/app/platform/page.tsx`
- `src/app/platform/hospitals/page.tsx`
- `src/app/platform/hospitals/new/create-hospital-wizard.tsx`
- `src/app/platform/hospitals/[id]/page.tsx`
- `src/app/platform/hospitals/[id]/modules-tab.tsx`
- `src/app/platform/hospitals/[id]/create-admin-form.tsx`
- `src/app/platform/hospitals/[id]/reset-admin-password-form.tsx`
- `src/app/platform/hospitals/[id]/support-sessions-tab.tsx`
- `src/app/platform/audit/page.tsx`
- `src/server/platform/hospitals.ts`
- `src/server/platform/modules.ts`
- `src/lib/platform/schema.ts`
- `src/lib/platform/presets.ts`

### Feature modules

- `src/features/dashboard/components/Dashboard.tsx`
- `src/features/patients/`
- `src/features/appointments/`
- `src/features/opd/`
- `src/features/emr/`
- `src/features/emergency/`
- `src/features/ipd/`
- `src/features/inpatient/`
- `src/features/nursing/`
- `src/features/billing/`
- `src/features/pharmacy/`
- `src/features/lab/`
- `src/features/radiology/`
- `src/features/inventory/`
- `src/features/purchasing/`
- `src/features/purchases/`
- `src/features/suppliers/`
- `src/features/blood-bank/`
- `src/features/finance/`
- `src/features/hr/`
- `src/features/reports/`
- `src/features/settings/`
- `src/features/users-roles/`
- `src/features/audit-log/`

### Database

- `supabase/migrations/*.sql`
- `supabase/tests/001_enterprise_indexes_and_preload.sql`
- `supabase/functions/archive-old-partitions/index.ts`
- `src/types/database.ts`

### Documentation

- `AGENTS.md`
- `info.md` (owner backlog; never edit or stage without explicit instruction)
- `docs/SCOPE.md`
- `docs/ARCHITECTURE.md`
- `docs/DATABASE.md`
- `docs/SECURITY.md`
- `docs/MODULE_SPECS.md`
- `docs/PLATFORM_MODULES.md`
- `docs/MULTI_TENANCY.md`
- `docs/RBAC.md`
- `docs/CODING_STANDARDS.md`
- `docs/UI_GUIDELINES.md`
- `docs/TESTING.md`
- `docs/GIT_WORKFLOW.md`
- `docs/DEPLOYMENT.md`
- `docs/ROADMAP.md`

---

## 14. Working-Tree Notes

The current working tree contains uncommitted platform and workflow work, including:

- Platform hospital profile editing and supporting RPC.
- Sidebar-only platform shell.
- Prescription catalog and creation RPCs.
- Enterprise indexes, retention, archive RPCs, and archive wrappers.
- Dashboard summary refresh and patient keyset pagination.
- Real purchase-order modal work and related schema changes.
- Test and migration updates.

Nothing in this document should be treated as committed until the repository state is reviewed and the owner explicitly requests a commit.
