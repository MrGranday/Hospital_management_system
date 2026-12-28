# MediCore HMS - Complete System Information

> Generated: 2026-12-16  
> Repository: `D:\projects\clinic_system-`  
> Branch audited: `develop` @ `be1a4aa` (working tree: `info.md` modified)  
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

- The database schema, RLS, audit triggers, tenancy model, module catalogue, provisioning RPCs, billing/cashier RPCs, lab and radiology RPCs, pharmacy RPCs, purchasing RPCs, inpatient/emergency/nursing RPCs, HR RPCs, and archive RPCs are substantially implemented.
- Most hospital screens load real Supabase data. Core clinical, billing/cashier, lab, radiology, pharmacy, inventory/purchasing, finance, HR, settings, roles, and audit flows are real.
- Blood bank has been removed from the module registry, navigation, and feature folders; there is no `/app/blood-bank` route.
- Dead modal branches and mock store slices have been removed from `ModalHost`; only the eight live modal types remain.
- The separate `Purchases.tsx` and `Suppliers.tsx` pages are gone; the `purchases` and `suppliers` SPA routes render the unified Inventory workspace, and legacy `/purchasing` routes redirect.
- Permission callsites now use canonical `<module>:<resource>:<action>` keys with a runtime compatibility bridge for seeded legacy grants and DB RLS. Legacy grants and coarse policy predicates still need cleanup before the bridge can be removed.
- Navigation now uses canonical permission keys, and the sidebar gates are aligned with the actions they open. Server-enforced scope (department/ward/provider/queue) is still not modelled.
- Recent slices — OPD certificates, walk-in lab/pharmacy, lab transitions, appointment week view, radiology attachments, purchasing canonical workflow, nursing transitions, emergency admission linkage, and finance canonical reads — pass typecheck, lint, and 327 Vitest tests, but their database/RLS/storage behavior still needs live-Supabase verification.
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
| Purchasing | `/purchasing`, `/purchasing/suppliers` | Redirects to the unified Inventory SPA (`/app/purchases`, `/app/suppliers`) |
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
| cashier | `/app/cashier` |
| pharmacy | `/app/pharmacy` |
| lab | `/app/lab` |
| radiology | `/app/radiology` |
| inventory | `/app/inventory` |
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

`purchases` and `suppliers` both render the unified `Inventory` workspace. `services` is backed by the service catalogue; blood bank and insurance routes no longer exist in the SPA.

### 2.5 Sidebar navigation

`src/components/shared/AppShell.tsx` groups navigation as follows:

| Group | Items and gates |
|---|---|
| Clinical | Dashboard; Patients (`reception:patient:read`, reception); Appointments (`reception:appointment:read`, reception); OPD (`opd:visit:read`, opd); Emergency (`inpatient:emergency:read`, inpatient); IPD (`inpatient:admission:read`, inpatient); EMR (`opd:visit:read`, opd); Nursing (`inpatient:task:read`, inpatient) |
| Revenue & Supply | Billing (`finance:invoice:read`, finance); Cashier (`finance:payment:create`, finance); Services & Pricing (`finance:invoice:read`, finance); Pharmacy (`pharmacy:prescription:read`, pharmacy); Laboratory (`lab:order:read`, lab); Radiology (`radiology:order:read`, radiology); Inventory (`inventory:item:read`, inventory); Purchases & Returns (`inventory:dashboard:read`, inventory); Suppliers (`inventory:supplier:read`, inventory) |
| Operations | Finance (`finance:dashboard:read`, finance); Human Resources (`hr:staff:read`, hr); Reports (`reports:read`) |
| Administration | Staff accounts (`users:read`); Settings (`settings:read`); Roles & Permissions (`roles:read`); Activity Log (`audit:read`) |

The sidebar is filtered client-side. That is cosmetic; server actions and RLS remain authoritative. There is no Blood Bank navigation item.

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

| Module | Name | Hard requirements | Soft dependencies | Canonical permission namespace |
|---|---|---|---|---|
| `reception` | Reception | None | None | `reception:patient:*`, `reception:appointment:*`, `reception:visit:*`, `reception:allergy:*` |
| `opd` | Outpatient | None | lab, radiology, pharmacy, finance | `opd:visit:*`, `opd:note:*`, `opd:diagnosis:*`, `opd:prescription:*`, `opd:vitals:*`, `opd:certificate:*` |
| `lab` | Laboratory | None | opd, finance | `lab:order:*`, `lab:sample:*`, `lab:result:*`, `lab:catalog:*` |
| `radiology` | Radiology | None | opd, finance | `radiology:order:*`, `radiology:exam:*`, `radiology:report:*`, `radiology:attachment:*` |
| `pharmacy` | Pharmacy | None | opd, finance, inventory | `pharmacy:prescription:*`, `pharmacy:catalog:*`, `pharmacy:dispense:*`, `pharmacy:sale:*`, `pharmacy:stock:*` |
| `inventory` | Inventory and purchasing | None | finance, pharmacy | `inventory:item:*`, `inventory:stock:*`, `inventory:po:*`, `inventory:grn:*`, `inventory:return:*`, `inventory:supplier:*`, `inventory:requisition:*` |
| `finance` | Finance and billing | None | None | `finance:dashboard:*`, `finance:invoice:*`, `finance:payment:*`, `finance:discount:*`, `finance:price:*`, `finance:expense:*`, `finance:report:*`, `finance:waiver:*` |
| `hr` | Human resources | None | finance | `hr:staff:*`, `hr:department:*`, `hr:shift:*`, `hr:attendance:*`, `hr:leave:*` |
| `inpatient` | Inpatient, nursing, emergency | None | opd, pharmacy, lab, finance | `inpatient:admission:*`, `inpatient:ward:*`, `inpatient:task:*`, `inpatient:emergency:*`, `inpatient:discharge:*` |

There is **no** module config for reports, settings, audit, roles, staff, EMR, services, or insurance. Blood bank is removed and no longer registered.

### 4.3 Permission vocabulary transition

The project now uses canonical `<module>:<resource>:<action>` permissions for server actions, UI actions, sidebar gates, and role-editor declarations. Seeded database role grants are still largely legacy two-part keys (`visits:read`, `billing:read`, `lab:create`, etc.).

A compatibility layer bridges the two vocabularies:

- `src/lib/permissions/catalog.ts` maps legacy checks to canonical keys and provides `permissionSatisfied` / `anyPermissionSatisfied`.
- `requirePermission`, `hasPermission`, sidebar gates, and prefetch use the canonical keys.
- `20261211100000_phase1_rls_permission_bridge.sql` teaches `private.has_permission(...)` to resolve canonical requirements through `private.permission_equivalents`, so existing legacy grants still satisfy canonical checks.
- Additive migrations seed missing canonical keys and derive canonical grants from legacy grants; legacy rows are retained for backward compatibility.
- `supabase/tests/002_permission_vocabulary.sql` checks policy expressions and function bodies for canonical permission literals.

Remaining work:

- Rewrite coarse database policy predicates to canonical keys, then remove legacy grants, `permission_equivalents`, and the client compatibility map.
- Enforce scope (department/ward/provider/queue) as a separate authorization dimension.
- Some legacy-shaped permission names (`purchasing:*` in older objects) remain in migration history; new callsites and purchasing RPCs use `inventory:*` canonical keys.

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
Status: **Implemented** for day/week calendars, hover details, and scoped summaries; **Partial** for status changes.

- Header: Appointment Scheduling / Calendar.
- Actions: `New Appointment`.
- Controls: Day, Week, Previous day/week, Next day/week.
- Day view: fixed hour rows 08:00-16:00 with hover cards showing doctor, time, duration, type, and `Next: ...`.
- Week view: Monday-start seven-day grid with per-day counts, compact appointment cards (time, duration, patient, doctor, next step), and click-through to the day view.
- Side panels: Doctors on Schedule, Day/Week Summary (Total, Completed, In Progress, Scheduled), Appointment Types; counts are scoped to the visible day or week.
- Appointment detail: Patient, Doctor, Date, Time, Next step, Close, New Appointment.
- Create form: Patient, Doctor, Type (New Visit, Follow-up, Emergency), Date, Time, Reason.
- Duration is fixed at 30 minutes; reason defaults to `General consultation`.
- Server validation: patient/provider UUID, future start, end after start, type enum, reason 3-200, notes max 1000.
- Status enum: `scheduled`, `checked-in`, `in-progress`, `completed`, `cancelled`, `no-show`.
- Real RPCs: `list_appointments`, `list_providers`, `create_appointment`, `check_in_appointment`, `set_appointment_status`; week-boundary helpers are unit tested.
- Gaps: RPC caps at 100; update/cancel/archive actions are not wired in the appointment UI; creating an appointment does not create a visit.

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
- Real RPCs: `list_opd_queue`, `record_vitals`; direct versioned visit update; certificates use `create_clinical_document`, `list_clinical_documents`, and `mark_clinical_document_printed`.
- Permissions: canonical `opd:visit:read`, `opd:visit:update`, `opd:visit:complete`, `opd:vitals:create`, `opd:vitals:update`, `opd:certificate:create`, `opd:certificate:print` (legacy grants bridge through the compatibility layer).
- Gaps: vitals do not advance status; queue is today-only and excludes cancelled. OPD-lab visit linkage is wired (`visitId` forwarded to `createLabOrderForUi`) and awaits live-DB verification.

### 6.5 EMR

Route: `/app/emr`  
Status: **Implemented** for chart, notes, diagnosis/allergy/problem entry, and lab-result review; **Partial** for full EMR CRUD and confidentiality controls.

- Header: Electronic Medical Record / Patient Chart.
- Patient selector: `Select patient`.
- Actions: `Export`, `New Note`.
- Tabs: Overview, Timeline, Medications, Vitals, Clinical Notes, Lab Results.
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
- Chart reads: patient, allergies, problems, diagnoses, prescriptions and items, visits, notes, vitals, and verified unacknowledged lab results, all tenant-scoped and soft-delete aware.
- Real actions: `getPatientChartAction`, `createEmrNoteAction`, diagnosis/allergy/problem create and deactivate/reactivate actions, and lab-result acknowledgement; `create_prescription_with_item`. The chart refreshes in place rather than navigating to a legacy patient page.
- Lab Results tab: verified results not yet acknowledged, with flag, value, reference range, order number, priority, verification time, and an Acknowledge action; loaded only when the viewer holds `lab:order:read`.
- Permissions: canonical `opd:note:*`, `opd:diagnosis:create`, `opd:visit:read`, `opd:prescription:*`, `reception:allergy:*`, `lab:order:read` (legacy bridge still maps older grants).
- Gaps: prescription review still uses the legacy modal path; confidential notes lack a separate access gate; note form's visit does not update when patient changes; live-DB verification of the diagnosis/allergy/problem and lab-review queue behavior is pending.

### 6.6 Emergency

Route: `/app/emergency`  
Status: **Implemented** for triage, disposition, and emergency-to-IPD admission linkage; live-DB verification pending.

- Header: Emergency Department / Triage Board.
- Actions: Refresh, `Register Arrival`.
- KPIs: Active Cases, Critical, Waiting, Closed Today.
- Fields in register dialog: Patient, Arrival mode, Triage level 1-5, Chief complaint, Temp, HR, RR, BP systolic, BP diastolic, SpO2, Notes.
- Arrival modes: `walk_in`, `ambulance`, `referral`, `police`, `other`.
- Triage labels: Resuscitation, Emergent, Urgent, Less urgent, Non-urgent.
- Disposition dialog: Disposition (Admit to ward, Discharge home, Refer to another facility, Record death), required outcome note; `Admit to ward` also requires an available bed, admitting diagnosis, condition, expected stay, and optional admission notes.
- `Admit to ward` calls `admitEmergencyCaseAction` / `admit_emergency_case` and atomically creates the linked IPD admission. The generic disposition schema accepts only `discharged`, `referred`, and `died`.
- RLS on `emergency_cases` blocks direct client inserts into `admitted`, restricts updates to active cases, and prevents reopening closed cases; the admission RPC is the only path to `admitted`.
- Status enum: `waiting`, `in_treatment`, `admitted`, `discharged`, `referred`, `died`.
- Permissions: `inpatient:emergency:triage`, `inpatient:emergency:dispose`; `admitEmergencyCaseAction` and `admit_emergency_case` require `inpatient:admission:create`.
- Gaps: the emergency UI does not expose a post-triage `in_treatment` transition; Closed Today uses arrival time; admission creation, bed occupancy, duplicate-admission rejection, and tenant isolation still need live-DB verification.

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
- RPCs: `admit_patient`, `discharge_admission`, `transfer_admission`, `post_inpatient_bed_charges`, `generate_daily_bed_charges`, `discharge_patient`, `check_billing_clearance_for_discharge`, `print_discharge_summary`; bed is locked and status changes transactionally.
- Permissions: canonical `inpatient:admission:read`, `inpatient:admission:create`, `inpatient:discharge:create`, `inpatient:ward:manage` (plus the relevant admission/transfer RPC guards); AppShell gate is `inpatient:admission:read`.
- Gaps: `Admit here` does not preselect the bed; all available beds are listed; no transfer or bed-status UI in the SPA; live-DB verification of bed clocks, charge posting, and discharge clearance is pending.

### 6.8 Nursing

Route: `/app/nursing`  
Status: **Implemented** for tasks with server-enforced completion transitions; live-DB verification pending.

- Header: Nursing Station / Nursing Tasks.
- Actions: Refresh, `New Task`.
- KPIs: Pending, Overdue, Completed Today, Admitted Patients.
- Filters: pending, completed, all.
- Table: Patient, Task, Type, Due, Status, Action.
- New task: Admitted patient, Task, Type (Vitals, Medication, Care, Observation, Other), Due, Instructions.
- Complete action calls `completeNursingTaskAction` → `complete_nursing_task(p_task_id, p_version)`.
- Completion is a `SECURITY DEFINER` RPC: derives hospital and user from the session, checks `inpatient:task:complete`, locks the task, requires `status = 'pending'` and a matching optimistic `version`, then records `completed`, `completed_by`, and `completed_at`.
- Direct table update access is revoked: the legacy `complete_nursing_task(uuid, uuid, text)` overload and `nursing_tasks_update` policy were dropped, and `UPDATE` on `public.nursing_tasks` was revoked. `inpatient:task:*` permissions are declared in the `inpatient` module config and checked in `supabase/tests/003_rpc_execute_hardening.sql`.
- Permissions: `inpatient:task:read`, `inpatient:task:create`, `inpatient:task:complete`, `inpatient:admission:read`.
- Gaps: no cancel action; invalid/repeated completion, version conflicts, and tenant isolation need live-DB verification.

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
- RPCs: `list_invoices`, `create_invoice`, `create_invoice_v2`, `create_invoice_from_charges`, `record_invoice_payment`, `record_split_payment`, `void_invoice`, `create_credit_note`, `process_credit_note`, `apply_credit_note`, `create_refund`, `process_refund`, `process_refund_payment`; cashier detail reads use `list_cashier_invoices` / `get_cashier_invoice`.
- Cashier workspace `/app/cashier` lets permitted users collect payments, split tender, view/print receipts, and manage invoice clearance; Billing keeps invoice list/payment/void/print.
- Finance credit-note/refund approval and cash-shift/rate panels live under Finance's "Shifts, Credit & Rates" tab.
- Permissions: canonical `finance:invoice:read/create/issue/void/print`, `finance:payment:create/print`, `finance:discount:apply/approve`, `finance:price:manage`, and `finance:dashboard:read` where applicable; legacy `billing:*` grants bridge through the compatibility layer.
- Gaps: some credit-note/refund/cash-shift database behavior is unverified against a live DB; one legacy FormData action layer remains alongside SPA UI actions; print output is browser-based.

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
- New Sale: medicine search, cart quantity controls, optional patient, walk-in customer search/create, payment method cash/card/insurance/other for patient sales, note. Walk-in sales hide payment collection and create an issued unpaid cashier invoice.
- Dispense: quantity, optional instructions.
- RPCs: `list_pharmacy_inventory`, `list_pharmacy_prescriptions`, `list_pharmacy_prescription_items`, `list_pharmacy_sales`, `list_pharmacy_suppliers`, `create_pharmacy_item`, `receive_pharmacy_stock`, `create_pharmacy_sale`, `dispense_prescription_item`, `prepare_prescription`; walk-in `create_pharmacy_sale` creates a real `walk_in_customers` row, an issued unpaid walk-in invoice with lines/charges, and FEFO stock movements in one transaction.
- Permissions: canonical `pharmacy:prescription:read`, `pharmacy:catalog:manage`, `pharmacy:stock:adjust`, `pharmacy:dispense:create`, `pharmacy:sale:create`, `reception:patient:read`, `inventory:supplier:read`, `inventory:stock:adjust`; legacy grants bridge through the compatibility layer.
- Gaps: patient prescription sales and partial-dispense/clearance visibility remain unverified against a live DB; live-DB verification is pending for walk-in customer/charge/invoice/stock reconciliation; sidebar gate is `pharmacy:prescription:read`; there are no `/pharmacy/*` App Router routes.

### 6.11 Laboratory

Route: `/app/lab`  
Status: **Implemented** for orders, results, verify, and start/cancel transitions; live-DB verification pending.

- Header: Laboratory.
- Tabs: All Orders, Pathology, Radiology. The Radiology tab is a name-based classification, not the imaging module.
- KPIs: Pending Orders, Completed Today, STAT Orders, Verified Results.
- Search: patient, order number, MRN, or test.
- Order list shows order number, priority, result-ready flag, patient, tests, ordered by/time, status.
- Result dialog per test: Result, Reference range, Flag (Normal/High/Low).
- Actions: Collect Sample, Enter Result, Verify, Print.
- Workflow: pending -> sample_collected -> in_progress -> result entry -> verified; cancellation is allowed from active states when no results have been entered and a reason is supplied.
- Status enum: `pending`, `sample-collected`, `in-progress`, `completed`, `verified`, `cancelled`.
- Priority: routine, urgent, stat.
- RPCs: `list_lab_orders`, `list_lab_providers`, `create_lab_order`, `verify_lab_result`, `collect_lab_specimen`, `save_lab_result_by_test`, `verify_lab_order_with_policy`, `acknowledge_lab_item`, `list_lab_results_inbox`, `start_lab_order`, `cancel_lab_order`, walk-in `create_walk_in_lab_order`; result rows insert into `lab_results`.
- Start Processing requires `lab:sample:collect` and a `sample_collected` order; Cancel requires `lab:order:cancel`, a reason, and no entered results, storing `cancel_reason`, `cancelled_at`, and `cancelled_by`. Both are tenant-safe definer RPCs.
- Permissions: canonical `lab:order:read/create/cancel`, `lab:sample:collect`, `lab:result:create/verify`, `lab:catalog:*`; legacy grants bridge through the compatibility layer.
- Gaps: walk-in charge-to-invoice/reconciliation, permission bridge, RPC guards, and tenant isolation remain unverified against a live DB; lab result entry and verify UI paths still depend on the underlying definer RPC policies; the lab "Radiology" tab is unrelated to `orders.kind='radiology'`.

### 6.12 Radiology

Route: `/app/radiology`  
Status: **Implemented** for orders, reports, print, and attachments; live-DB verification pending.

- Header: Radiology.
- Tabs: All, Ordered, In Progress, Completed, Cancelled.
- KPIs: Total Studies, Waiting, In Progress, Completed.
- Search: patient, MRN, exam, modality, body part, accession.
- Table: Accession, Patient, Exam, Modality, Ordered By, Time, Priority, Status, Actions.
- Create dialog: Patient, Exam name, Modality, Body part, Priority, Clinical note.
- Modalities: X-Ray, CT, MRI, Ultrasound, Mammography, Fluoroscopy, Other.
- Report dialog: findings and impression; impression required; finalized reports can be printed through `printRadiologyReport`.
- Attachments: report dialog lists attachments with View and Remove controls; upload accepts supported image/PDF types and stores under `${hospitalId}/radiology/${orderId}/...` in the private `radiology-attachments` bucket. View requests a 120-second signed URL through `getRadiologyAttachmentUrlAction`; Remove calls `delete_radiology_attachment` and removes the storage object. Upload/remove are gated on `radiology:attachment:upload`, while listing/viewing require read access and tenant ownership.
- Workflow: ordered -> in_progress -> report -> completed; cancel from ordered/in_progress.
- Statuses: `ordered`, `in_progress`, `completed`, `cancelled`; priority routine/urgent/stat.
- Actions: `getRadiologySnapshotAction`, `listRadiologyPatientsAction`, `createRadiologyOrderAction`, `updateRadiologyOrderAction`, `uploadRadiologyAttachmentAction`, `listRadiologyAttachmentsAction`, `getRadiologyAttachmentUrlAction`, `deleteRadiologyAttachmentAction`.
- Permissions: canonical `radiology:order:read/create/update`, `radiology:report:print`, `radiology:attachment:upload`, and `radiology:exam:*`; legacy grants bridge through the compatibility layer.
- Gaps: metrics are computed from the limited RPC result; attachment table schema now matches the phase D4 table, but storage policies, signed URLs, audit events, and the repair migration remain unverified against a live DB; `newImagingOrder` has no live ModalHost branch.

### 6.13 Inventory, Purchasing, and Suppliers

Routes: `/app/inventory`, `/app/purchases`, `/app/suppliers`, legacy `/purchasing` redirects  
Status: **Implemented** for inventory and purchasing in the unified `Inventory.tsx`; the separate Purchases and Suppliers components and legacy purchasing server routes have been removed.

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
- RPCs: `create_inventory_item`, `receive_inventory_stock`, `record_inventory_movement`, `transfer_inventory_stock`, `create_stock_request`, `process_stock_request`, `issue_stock_request`, `create_purchase_order`, `approve_purchase_order`, `cancel_purchase_order`, `receive_purchase_order`, `create_purchase_return`, `approve_purchase_return`, `complete_purchase_return`.
- Purchasing workflow RPCs now authorize with canonical keys: `inventory:po:create`, `inventory:po:approve`, `inventory:po:cancel`, `inventory:grn:create`, `inventory:return:create`, and `inventory:return:approve`, so canonical-only roles can create, approve, cancel, receive, and return stock.
- Permissions: canonical `inventory:item:read/manage`, `inventory:stock:in/out/transfer/adjust`, `inventory:po:*`, `inventory:grn:create`, `inventory:return:*`, `inventory:supplier:read/manage`, `inventory:requisition:*`; legacy grants bridge through the compatibility layer.
- Gaps: no search/filter on inventory tables; `blocked` supplier status collapses to inactive; self-approval rejection, canonical RPC guards, and stock/ledger effects need live-DB verification; the old `purchasing:approve` legacy name remains only in historical migrations/grants.

### 6.14 Blood Bank

Status: **Removed**.

- The blood-bank feature folder is absent, the module is not in `src/modules/registry.ts`, there is no `/app/blood-bank` route, and there is no sidebar navigation entry.
- No Zustand blood-bank state or UI is reachable from the application. Adding it in future requires a real schema, RLS, RPCs, and scoped requirements.

### 6.15 Finance

Route: `/app/finance`  
Status: **Implemented** for the finance dashboard, expenses, reports, and cash-operations panel.

- Tabs: Overview, Expenses, Reports, Shifts, Credit & Rates.
- KPIs: Revenue This Month, Collected Today, Expenses This Month, Net This Month.
- Overview charts: revenue, expense, profit; collections; categories; receivables aging. Charts use the snapshot data returned by `getFinanceSnapshotAction`.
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
- Shifts, Credit & Rates panel: cash shifts, pending/recorded credit notes with approve/reject decisions, expense categories, and exchange rates.
- Actions: `getFinanceSnapshotAction`, `createExpenseAction`, `payExpenseAction`, `decideCreditNoteAction`, `createExpenseCategoryAction`, and finance completion actions for invoice void/discount/payment/price/payable operations.
- RPCs: `create_expense`, `pay_expense`, `list_invoices`, `create_credit_note`, `process_credit_note`, `apply_credit_note`, `create_refund`, `process_refund`, `process_refund_payment`.
- Permissions: snapshot requires `finance:dashboard:read`; invoice reads require `finance:invoice:read`; expense queries load for finance dashboard/expense/report readers. Actions check `finance:expense:create/approve`, `finance:report:export`, `finance:invoice:void`, `finance:discount:approve`, `finance:payment:create`, `finance:price:manage`, and `finance:payable:pay` as appropriate. `expenses_select` RLS allows `finance:dashboard:read`, `finance:expense:create`, or `finance:report:read`. Legacy grants bridge through the compatibility layer.
- Gaps: a dashboard-only finance role lacks `finance:invoice:read`, so invoice/payment metrics in the snapshot are intentionally gated and may show zeros; invoice creation remains in Billing/Cashier; some exports are client-side; live-DB verification of canonical-only finance roles and legacy billing roles is pending.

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
- Permissions: canonical `hr:staff:read/create/update/archive`, `hr:department:manage`, `hr:shift:manage`, `hr:attendance:read/record`, `hr:leave:read/request/approve`, `hr:document:read/upload`, `hr:report:read/export`, `hr:dashboard:read`; legacy grants bridge through the compatibility layer.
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

### 6.21 Services and Insurance

- `/app/services`: **Implemented** service catalogue and pricing workspace (`Services.tsx`) backed by `listServicesForUi`, `createServiceForUi`, `updateServiceForUi`, and service price history, gated on `finance:price:manage` for edits and `finance:invoice:read` for reads.
- Insurance: **Missing**. There is no insurance module or route; DB enums may retain historical insurance values for existing records. Do not claim insurance support.

---

## 7. Global Modal Host

`src/components/shared/ModalHost.tsx` now renders only eight live modal types. The removed dead/mock branches (POS, return, purchase order, receive goods, purchase return, supplier, restock, adjust stock, admit patient, expense, staff, blood bank, imaging/inventory stubs) and their mock constants/store consumers are no longer present.

| `activeModal` | Title / purpose | Real data path |
|---|---|---|
| `newPrescription` | New Prescription; opened from OPD | `createPrescriptionForUi` |
| `newPatient` | Register New Patient; opened from Patients/OPD | `createPatientForUi` |
| `newInvoice` | Create Invoice; opened from Patients/Billing | `createInvoiceForUi` |
| `newAppointment` | Book Appointment; opened from Appointments/Patients | `createAppointmentForUi` |
| `newLabOrder` | New Lab Order; opened from OPD/Lab, including walk-in mode | `createLabOrderForUi` / `create_walk_in_lab_order` |
| `newNote` | Write Clinical Note; opened from OPD | `createEmrNoteAction`; requires visit context |
| `collectPayment` | Collect Payment; opened from Billing | `recordPaymentForUi` |
| `viewLabResult` | Lab Results; opened from Lab | `saveLabResultsForUi`, `verifyLabOrderForUi` |

`newImagingOrder` and `newInventoryItem` are not present as live ModalHost branches.

---

## 8. Database and Backend

### 8.1 Table groups

| Domain | Tables |
|---|---|
| Tenancy and identity | `hospitals`, `hospital_settings`, `hospital_counters`, `profiles`, `roles`, `permissions`, `role_permissions`, `user_roles` |
| Platform | `modules`, `hospital_modules`, `support_sessions`, `platform.audit_events` |
| Patients | `patients`, `patient_documents`, `patient_merges` |
| Scheduling and visits | `appointments`, `visits`, `vitals`, `clinical_documents`, `notifications` |
| EMR | `allergies`, `problems`, `diagnoses`, `clinical_notes`, `prescriptions`, `prescription_items`, `prescription_templates`, `prescription_print_log` |
| Orders and charges | `orders`, `order_status_history`, `charges`, `services`, `service_price_history`, `walk_in_customers`, `specimens`, `dashboard_summaries`, `outbox_events` |
| Billing | `invoices`, `invoice_lines`, `payments`, `receipts`, `credit_notes`, `refunds`, `patient_deposits`, `cash_shifts` |
| Laboratory | `lab_orders`, `lab_order_items`, `lab_results`, `lab_tests`, `lab_test_reference_ranges`, `lab_result_versions`, `lab_report_templates` |
| Radiology | `imaging_exams`, `radiology_attachments`, `radiology_reports`, `radiology_report_templates`; imaging work also uses `orders` with radiology kind |
| Pharmacy and stock | `items`, `item_batches`, `stock_locations`, `stock_movements`, `stock_adjustments`, `stock_requests`, `stock_request_lines`, `stock_counts`, `stock_count_sheets`, `stock_count_lines`, `controlled_drug_register`, `dispensations`, `pharmacy_sales`, `pharmacy_sale_items`, `pharmacy_dispense_batches`, `pharmacy_returns`, `pharmacy_return_lines` |
| Purchasing | `suppliers`, `purchase_orders`, `po_lines`, `goods_receipts`, `grn_lines`, `purchase_returns`, `purchase_return_lines`, `supplier_ledger`, `supplier_payments` |
| Inpatient | `wards`, `beds`, `admissions`, `nursing_tasks`, `emergency_cases`, `inpatient_vital_signs`, `inpatient_intake_output`; Phase E MAR/inpatient-vitals RPCs operate on the inpatient tables |
| HR | `departments`, `staff`, `shifts`, `attendance`, `leave_requests` |
| Finance | `expenses`, `expense_categories`, `exchange_rates` |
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
| Patients and walk-ins | `register_patient`, `list_patients`, `archive_patient`, `merge_patients`, `create_walk_in_customer`, `search_walk_in_customers` |
| Appointments/visits | `list_appointments`, `create_appointment`, `list_providers`, `check_in_appointment`, `set_appointment_status`, `list_opd_queue`, `create_visit`, `record_vitals`, `cancel_visit`, `finalize_visit`, `list_pending_charges_for_visit` |
| EMR/documents | `create_prescription_with_item`, `create_prescription_with_items`, `list_prescription_medications`, `create_clinical_document`, `list_clinical_documents`, `mark_clinical_document_printed` |
| Billing/cashier | `list_invoices`, `create_invoice`, `create_invoice_v2`, `create_invoice_from_charges`, `create_walk_in_invoice`, `record_invoice_payment`, `record_split_payment`, `void_invoice`, `apply_invoice_discount`, `list_cashier_invoices`, `get_cashier_invoice`, `list_services`, `create_credit_note`, `process_credit_note`, `apply_credit_note`, `create_refund`, `process_refund`, `process_refund_payment` |
| Laboratory | `create_lab_order`, `list_lab_orders`, `list_lab_providers`, `verify_lab_result`, `start_lab_order`, `cancel_lab_order`, `create_walk_in_lab_order`, `collect_lab_specimen`, `receive_lab_specimen`, `reject_lab_specimen`, `save_lab_result_by_test`, `verify_lab_order_with_policy`, `list_lab_results_inbox`, `acknowledge_lab_item`, `list_lab_tests`, `create_lab_test`, `update_lab_test`, `create_lab_panel`, `create_lab_order_catalog`, `get_lab_test_reference_range`, `calculate_lab_auto_flag` |
| Radiology | `list_radiology_orders`, `hospital_radiology_overview`, `list_imaging_exams`, `create_imaging_exam`, `update_imaging_exam`, `create_radiology_order_catalog`, `start_radiology_study`, `save_radiology_report`, `create_walk_in_radiology_order`, `delete_radiology_attachment` |
| Pharmacy | `list_pharmacy_inventory`, `list_pharmacy_prescriptions`, `list_pharmacy_prescription_items`, `list_pharmacy_sales`, `list_pharmacy_suppliers`, `create_pharmacy_item`, `receive_pharmacy_stock`, `prepare_prescription`, `dispense_prescription_item`, `create_pharmacy_sale` |
| Inventory/purchasing | `create_inventory_item`, `receive_inventory_stock`, `record_inventory_movement`, `transfer_inventory_stock`, `create_stock_request`, `process_stock_request`, `issue_stock_request`, `create_purchase_order`, `approve_purchase_order`, `cancel_purchase_order`, `receive_purchase_order`, `create_purchase_return`, `approve_purchase_return`, `complete_purchase_return` |
| Inpatient/emergency/nursing | `admit_patient`, `discharge_admission`, `admit_emergency_case`, `admit_er_patient_to_ward`, `re_triage_emergency_case`, `start_er_treatment`, `er_quick_register_patient`, `post_inpatient_bed_charges`, `transfer_admission`, `generate_daily_bed_charges`, `discharge_patient`, `check_billing_clearance_for_discharge`, `print_discharge_summary`, `record_inpatient_vitals`, `schedule_medication_administration`, `administer_medication`, `create_nursing_handover`, `create_mar_from_dispensed_prescription`, `complete_nursing_task`, `alert_overdue_nursing_tasks` |
| Finance | `create_expense`, `pay_expense` |
| Dashboard/tasks | `hospital_dashboard_overview`, `refresh_hospital_dashboard_summary`, `refresh_all_dashboard_summaries`, `get_my_task_queue` |
| Audit/archive | `list_hospital_audit_events`, `list_archivable_partitions`, `archive_partition_rows`, `finalize_archive_partition` |

### 8.4 Security and data rules

- RLS is enabled on every domain table.
- Tenant isolation is enforced with `hospital_id` and RLS policies.
- Canonical `<module>:<resource>:<action>` permissions are checked in server actions and in DB RPC/RLS via `private.has_permission(...)`; legacy grants are bridged through `private.permission_equivalents` until the cleanup is complete.
- Recent workflow mutations are exposed as tenant-safe `SECURITY DEFINER` RPCs that derive hospital/user identity from the session and enforce state transitions (for example `complete_nursing_task`, `start_lab_order`, `cancel_lab_order`, `admit_emergency_case`).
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
- Radiology attachments use the private `radiology-attachments` bucket with tenant-prefixed paths, short-lived signed URLs, explicit storage policies, and attachment audit events (pending live-DB verification).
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
| Multi-tenant schema and RLS | Implemented | Strong baseline; pgTAP tests exist but no local/live DB verification for recent migrations |
| Platform provisioning and lifecycle | Implemented | Real RPCs, audit, support sessions |
| Auth and MFA | Implemented | Hospital code + username, TOTP, forced password change |
| SPA routing | Implemented | Dynamic `/app` shell; canonical nav keys; legacy server routes still duplicate surfaces |
| Permission model | Implemented/Partial | Canonical callsites and RLS compatibility bridge; legacy grants and coarse policies need cleanup; scope not enforced |
| Dashboard | Partial | Real counts and role task data; no full production dashboard chart surface |
| Patients | Implemented/Partial | Real list/create; status and loaded-subset export gaps |
| Appointments | Implemented | Real day/week views, hover cards, and visible-range summaries; status actions not wired in UI |
| OPD | Implemented/Partial | Queue, vitals, certificates, and visit-linked lab orders real; vitals do not advance status |
| EMR | Implemented/Partial | Chart, notes, diagnosis/allergy/problem entry, and lab-result review; prescription legacy path and confidentiality gap |
| Emergency | Implemented | Triage, disposition, and atomic emergency-to-IPD admission RPC/RLS; live-DB verification pending |
| IPD | Implemented | Admissions, bed clock, charge posting, transfer, discharge, and RPC guards |
| Nursing | Implemented | Real tasks; completion requires pending status + version via RPC; direct update revoked; live-DB verification pending |
| Billing/cashier | Implemented | Invoices, payments, split tender, receipts, voids, credit notes/refunds, cash shifts; live-DB verification pending |
| Pharmacy | Implemented/Partial | Catalog/stock/Rx/sales and walk-in invoice/charge creation; live-DB reconciliation pending |
| Laboratory | Implemented | Orders/results/verify plus start/cancel transitions and walk-in orders; live-DB verification pending |
| Radiology | Implemented | Orders/reports/print and signed-URL attachments; repair migration/storage policies pending live-DB verification |
| Inventory/purchasing | Implemented | Unified Inventory workspace, canonical purchasing RPC guards, no dead duplicate pages; no search/filter; live-DB verification pending |
| Blood bank | Removed | No module, route, nav, or Zustand feature surface |
| Finance | Implemented | Dashboard, expenses, reports, shifts/credit/rates; canonical reads; dashboard-only invoice metrics gated |
| HR | Implemented/Partial | Real staff/attendance/shifts/leave; legacy duplicate routes |
| Reports | Implemented | Real sections; label mismatches |
| Settings | Implemented | Real profile/preferences/security |
| Roles/staff | Implemented | Real RBAC management with guardrails |
| Activity log | Implemented | Real append-only audit reader |
| Services | Implemented | Real service catalogue and pricing workspace |
| Insurance | Missing | No module or route |
| Archive | Partial | Deployed and manually verified; not scheduled |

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
- `npm run test` (Vitest; 327 tests at the last verified run)
- `npm run build`
- `npm run test:e2e` (Playwright; environment-dependent)
- `npm run db:test` (pgTAP; requires local Docker/Supabase)

Last verified successful set at `develop` `be1a4aa`: `npm run typecheck`, `npm run lint`, and 327 Vitest tests. The production build was not re-run in the latest slices. `next-env.d.ts` must be reverted after builds/typecheck because Next may toggle its type path. pgTAP (`001`, `002`, `003`) is not executed locally because no Docker/linked Supabase database is available.

### 11.3 Environment and database access

- Public env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Server env includes a database connection string for migrations.
- Use the Supabase pooler connection on port 6543 for scripts; the direct URL is IPv6-only in this environment and fails DNS resolution.
- Temporary verification scripts use `C:\Users\DAGRAN~1\AppData\Local\Temp\opencode\` and `NODE_PATH` pointing to the project `node_modules`.

### 11.4 Deployment state

- Vercel is the deployment target.
- Supabase project ref: `ptzkkbqxjampmukdmkfx`.
- Migrations through `20261206060000` are known to be applied remotely.
- The repository now contains migrations through `20261215120000`; remote application of later migrations is not verified.
- Recent feature slices (OPD certificates, walk-in lab/pharmacy, lab transitions, radiology attachment repair, purchasing canonical guards, nursing transitions, emergency admission linkage, finance canonical reads) require live-Supabase verification after those migrations are applied.
- The archive edge function is deployed.
- No production schedule exists for the archive worker.
- Browser-authenticated QA still needs a controlled admin/TOTP session and cleanup.

---

## 12. Known Gaps and Risk Register

### Critical

1. **Live-database verification is outstanding** for migrations after `20261206060000`, including OPD certificates, walk-in lab/pharmacy, lab start/cancel, radiology attachment/storage policies and signed URLs, purchasing RPC guards, nursing transitions, emergency admission linkage, and finance canonical reads. CI Vitest/typecheck/lint passing does not prove the SQL behaves correctly in Supabase.
2. **Permission compatibility remains transitional**: canonical callsites are in place, but legacy role grants, `private.permission_equivalents`, and coarse RLS predicates remain. Removing the bridge requires the canonical RLS rewrite and a seeded-tenant grant/deny verification first.
3. **Scope is not enforced as a separate authorization dimension**: department/ward/provider/queue restrictions are not modelled in permissions or RLS.
4. **Archive is unscheduled**, so retention is not automatic.

### High

5. Legacy server-rendered duplicate routes still exist and can drift from the `/app` SPA.
6. Patient status mapping, sex mapping, and statistics derived from loaded/paginated rows remain inaccurate.
7. EMR prescription review still follows the legacy modal path; confidential notes have no separate access gate.
8. Inventory tables have no search/filter controls.
9. Finance snapshot invoice/payment metrics are gated on `finance:invoice:read`; dashboard-only finance roles can see zero metrics. Verify canonical-only and legacy billing roles against a live DB.
10. Reports status labels can disagree with database status values.
11. Appointment update/cancel/archive actions are still not wired in the SPA, and `list_appointments` caps at 100 rows.
12. Walk-in lab/pharmacy charge-to-invoice, cashier clearance, stock reconciliation, and FEFO stock effects need live-DB verification.
13. Emergency `in_treatment` is not exposed by the current board UI; Closed Today is based on arrival time rather than disposition time.
14. Some finance/billing exports and print output are browser-generated rather than server-verified documents.

### Medium

15. `as any` usage remains in selected ModalHost/store shell code.
16. The dashboard is primarily count/role-task oriented; verify production chart coverage for every role.
17. Insurance is missing; no module or route exists. Services is implemented.
18. Platform module changes require only a 3-character reason in the client; server-side validation must remain authoritative.
19. Some legacy `purchasing:*` names remain in migration history/grants even though new purchasing RPCs authorize with `inventory:*`.
20. `newImagingOrder` and `newInventoryItem` no longer have live ModalHost branches; keep modal types in sync with host usage.
21. Blood bank has been removed from the app; any future reintroduction requires real tables, RLS, RPCs, and requirements.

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
- `src/lib/permissions/catalog.ts`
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
- `src/features/reception/`
- `src/features/visits/`
- `src/features/opd/`
- `src/features/emr/`
- `src/features/emergency/`
- `src/features/ipd/`
- `src/features/inpatient/`
- `src/features/nursing/`
- `src/features/billing/` (includes Billing, Cashier, and Services components)
- `src/features/pharmacy/`
- `src/features/lab/`
- `src/features/radiology/`
- `src/features/inventory/` (unified inventory/purchasing/suppliers workspace)
- `src/features/finance/`
- `src/features/hr/`
- `src/features/reports/`
- `src/features/settings/`
- `src/features/users-roles/`
- `src/features/audit-log/`
- `src/modules/registry.ts` and `src/features/*/module.config.ts`

### Database

- `supabase/migrations/*.sql` (through `20261215120000_phase2_finance_canonical_read.sql`)
- `supabase/tests/001_enterprise_indexes_and_preload.sql`
- `supabase/tests/002_permission_vocabulary.sql`
- `supabase/tests/003_rpc_execute_hardening.sql`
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
- `docs/REDESIGN_GAP_ANALYSIS.md` (slice log and live-DB verification checklist)

---

## 14. Working-Tree Notes

As of the audit, `develop` is at `be1a4aa` and the only modified tracked file is `info.md` (owner-maintained backlog; never stage it). `next-env.d.ts` was restored after tooling touched it. Recent feature work is merged into `develop` and pushed; only documentation maintenance remains uncommitted at the time this file was refreshed.

A refresh of this document should be treated as committed only after the repository state is reviewed and the owner explicitly requests a commit.
