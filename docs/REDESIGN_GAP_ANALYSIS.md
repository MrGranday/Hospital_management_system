# MediCore Redesign — Current-State Audit & Functional Blueprint

Governing document: `MediCore_Master_Redesign_Blueprint (1).md` (the canonical brief).
This document is the **Phase 0 deliverable** the blueprint asks for (§25 "Phase 0 — Current-state
audit and functional blueprint"; §34 "Required design artifacts"). It does not invent scope:
every section maps back to a blueprint section, and each gap is classified as the blueprint's
§0.1 requires: *implemented & verified / implemented but incomplete / UI-only or mock / designed
but not usable / missing / unknown*.

Audited against `develop` @ `60af301` (working tree: `info.md` modified, blueprint untracked).
Baseline verified this session: `tsc --noEmit` 0, `lint` 0, `vitest` 284 passing.

> Blueprint §0.1: develop the current-state gap analysis **before** large architectural changes.
> This document is that artifact. Phase 1 work starts only after the owner confirms the
> ambiguous decisions in §36 (listed at the end).

---

## 1. Repository / working-tree assessment (Phase 0 item)

- Stack matches §24.1: Next.js 16 App Router, React 19, TS strict, Tailwind v4 + shadcn/ui,
  Supabase (Postgres, Auth, Storage, Realtime), Zustand 5, Zod, Vitest, Playwright, pgTAP.
- No ground-up rewrite is justified (§0.2). The multi-tenant schema, RLS, provisioning,
  module registry, billing, lab, pharmacy, inventory, inpatient, HR, and audit foundations
  all exist.
- Already implemented since the 7 Dec 2026 snapshot: Phases A–F of prior migration work
  (permission additions, core engines, lab/radiology catalogues + specimens, stock requests,
  controlled-drug register, billing/finance completion). Migrations run through
  `20261210190000_phase_f1_*`.
- Blood Bank is no longer registered or routed (feature folder absent, not in
  `src/modules/registry.ts`, not in the sidebar) → satisfies §24.4.2 removal option.

---

## 2. Route inventory (Phase 0 item)

### 2.1 Canonical SPA (`/app/[[...slug]]`)

`src/app/app/[[...slug]]/page.tsx` renders `home-client.tsx`. Page keys
(`src/store/app-store.ts`): `dashboard, patients, appointments, opd, emergency, ipd, emr,
nursing, billing, cashier, services, pharmacy, lab, radiology, inventory, finance, hr, reports,
purchases, suppliers, activity-log, roles, staff, settings`.
This is the intended single route architecture (§24.2).

### 2.2 Legacy server-rendered routes still present (duplicate surfaces)

| Legacy route | Files |
|---|---|
| `/patients` | `page`, `new`, `[id]`, `[id]/edit`, `[id]/merge` |
| `/appointments` | `page`, `new`, `[id]`, `[id]/edit` |
| `/visits` | `page`, `new`, `[id]`, `[id]/edit` |
| `/lab` | `page`, `new`, `[id]`, `[id]/edit` |
| `/hr` | `page`, `staff`, `attendance`, `departments`, `leave-requests`, `shifts` |
| `/purchasing` | `page`, `suppliers` |
| `/staff` | `page`, `roles` |
| `/audit` | `page` |
| `/platform/*`, `/login`, `/mfa`, `/change-password` | platform + auth (intended, not duplicates) |

Status: **UI-only duplication / maintenance risk** (§24.2, §24.6.1). These must become
redirects before deletion (§25 Phase 1.8).

---

## 3. Module inventory (Phase 0 item)

Registry: `src/modules/registry.ts` imports 9 `module.config.ts` files. All 9 declare
`requires: []`; soft dependencies exist and are the real integration graph.

| Module | Permissions | Nav | Widgets | Hard requires | Soft requires | Deferred |
|---|---:|---:|---:|---|---|---|
| reception | 17 | 5 | 4 | — | — | no |
| opd | 16 | 8 | 3 | — | lab, radiology, pharmacy, finance | no |
| lab | 12 | 6 | 4 | — | opd, finance | no |
| radiology | 10 | 4 | 2 | — | opd, finance | no |
| pharmacy | 13 | 9 | 5 | — | opd, finance, inventory | no |
| inventory | 20 | 9 | 4 | — | finance, pharmacy | no |
| finance | 25 | 9 | 6 | — | — | no |
| hr | 16 | 7 | 4 | — | finance | no |
| inpatient | 16 | 9 | 3 | — | opd, pharmacy, lab, finance | no |

- Total granular permissions in configs: **145**.
- Module dependency matrix: all hard `requires` empty; soft dependencies above. No module is
  currently blocked when OPD is disabled — good for §3.3, but needs explicit verification tests.
- Drift: page keys `emergency`, `nursing`, `ipd`, `emr`, `billing`, `cashier`, `services`,
  `patients`, `appointments`, `visits`, `purchasing`, `reports`, `settings`, `users-roles`,
  `dashboard`, `audit-log` exist as feature folders and routes but are not registered modules
  (by design for core capabilities; `emergency`/`nursing` are unregistered department
  workspaces). The registered module key is `inpatient` while the page key/loader is `ipd`.

---

## 4. Database entity/relationship review (Phase 0 item)

Confirmed present (from migrations): `patients`, `visits`, `orders`, `order_status_history`,
`services`, `walk_in_customers`, `specimens`, `lab_tests`, `imaging_exams`,
`prescription_items`, `cash_shifts`, `notifications`, `stock_requests`,
`controlled_drug_register`, `expense_categories`, `exchange_rates`, plus billing/invoice/
payment, inventory/purchasing/GRN/returns, HR, audit, and platform tables.

Names not found verbatim: `dispensation_items` (pharmacy dispensing exists under another
name), `doctor_profiles` (provider identity lives elsewhere), `invoice_discounts` (discounts
are handled by the F1 cashier migration). These are **naming/interface questions**, not proven
missing functionality — verify against `docs/MODULE_SPECS.md` before adding tables (§0.4).

Model status:
- Patient → visit → encounter → order → charge → invoice → payment exists (§2.1).
- Order ≠ sample is modelled via `orders` + `specimens` (§10.3): implemented.
- Append-only requirements (finalized invoices, payments, stock movements): enforced by
  triggers/RPCs in billing/inventory migrations — **must be re-verified per table** (§22).

---

## 5. Canonical permission inventory (Phase 0 item; blueprint §5.4)

There are **three vocabularies in play**, and they do not agree:

1. **DB `permissions` table** — seeded in `20261115090100_rbac.sql` with legacy two-part keys
   (`patients:read`, `billing:collect`, `lab:create`, `emr:create`, `imaging:read`, …).
   Later migrations add more legacy keys and a few granular ones.
2. **Module registry** — 145 granular `<module>:<resource>:<action>` keys in
   `src/features/*/module.config.ts` (used by the role editor, nav, widgets).
3. **Runtime code** — server actions gate on legacy keys, with only two granular exceptions
   (`opd:prescription:print`, `pharmacy:catalog:read`).

Concrete drift (evidence):
- `finance` nav/widgets require `finance:expense:create`, `finance:payment:create`,
  `finance:invoice:read`, `finance:discount:apply`, … but `finance/*` server actions require
  `finance:create`, `finance:read`, `finance:update`, `billing:collect`, `billing:approve`.
- `lab/*` UI actions require `lab:create`, `lab:read`, `lab:update`, `lab:verify`, while the
  module config defines `lab:order:create`, `lab:result:create`, `lab:result:verify`,
  `lab:catalog:manage`, …
- Navigation mixes both (`patients:read` legacy next to `reception:patient:read` granular).

`20261207000000_phase_a_permission_unification.sql` did **not** unify the vocabularies; it
added five legacy-named keys (`purchasing:approve`, `inpatient:task:create`,
`billing:release_unpaid`, `billing:discount`, `billing:collect`) and granted them to roles.
So a user can be granted a granular permission in the role editor that the server never
checks, and can be authorized server-side by a legacy key the editor never displays.

Status: **critical gap**, matches blueprint §5.4 and §24.4.1/§24.4.6. This is Phase 1, item 1.

---

## 6. Role-template matrix (Phase 0 item)

Base templates (`20261115090100_rbac.sql`), later renamed/consolidated by
`20261130160000_consolidate_general_roles.sql` (e.g. `accountant` → "Finance Manager"):

| Role key | Base grants | Permission style |
|---|---:|---|
| super_admin | 3 | legacy (`hospitals:*`) |
| hospital_admin | 22 | legacy + granular via provisioning |
| doctor | 20 | legacy |
| nurse | 11 | legacy |
| receptionist | 11 | legacy |
| cashier | 8 | legacy |
| pharmacist | 10 | legacy |
| lab_technician | 6 | legacy |
| radiology_technician | 5 | legacy |
| inventory_manager | 12 | legacy |
| accountant / Finance Manager | 12 | legacy |
| hr_manager | 6 | legacy |
| auditor | 19 | legacy |

Gaps vs blueprint §5:
- Templates are broad enough, but their grants are legacy keys, so the role editor (granular
  catalogue) cannot faithfully show or edit them.
- Scope (§5.5) is not modelled as a separate dimension in the matrix; only hospital tenancy.
- Template versioning/snapshot semantics (§5.6) to prevent silent permission changes are not
  evidenced.
- `purchasing:approve` was missing and is now seeded (Phase A), but still uses a legacy-shaped
  key rather than `inventory:po:approve`.

---

## 7. Module dependency matrix (Phase 0 item)

Hard dependencies: **none** (`requires: []` on all 9 modules).
Soft dependencies: see §3 table. Blueprint §3.3 wants standalone pharmacy/lab/finance to work
with the shared patient/order/billing foundation even without OPD. Current design supports
this in principle; **missing verification** = standalone walk-in flows are not covered by tests.

---

## 8. End-to-end workflow maps (Phase 0 item)

Classification uses the blueprint's six states.

### 8.1 Outpatient journey (§8, §25 Phase 2)

| Step | Status | Evidence / gap |
|---|---|---|
| Find/register patient | Implemented | `Patients.tsx`, `NewPatientModal`, `patients:read/create` |
| Book appointment / walk-in visit | Implemented | `NewAppointmentModal`, visits UI-actions |
| Check-in + queue | Implemented | OPD queue, `updateVisitStatusForUi` |
| Triage/vitals | Implemented | `recordVitalsAction`, vitals dialog; BMI/pain/abnormal flags (Phase 2) |
| Consultation | Implemented | OPD/EMR components |
| Certificates/referrals | Implemented | `ClinicalDocumentsDialog`, `clinical_documents` table, atomic numbering, printed tracking (Phase 2) |
| Diagnosis/note/prescription | Partial | note, diagnosis, problem and allergy creation, diagnosis editing and status reactivation wired; prescription review still legacy (§9.3) |
| Lab/radiology order | Implemented, live-DB verification pending | OPD lab orders forward `visitId` through the modal and server action (see §8.2) |
| Lab/radiology fulfilment + verify | Implemented, live-DB verification pending | lab entry/verify wired; `in_progress`/`cancelled` transitions now have server RPCs and UI, unverified against a live database (§24.6.2) |
| Doctor reviews results | Implemented | per-patient verified-result queue in EMR with acknowledge; DB queue behavior unverified |
| Pharmacy dispense | Implemented but incomplete | dispensing/sale paths exist; partial-dispense/clearance visibility unverified (§12.1) |
| Central cashier payment | Implemented | `CollectPaymentModal` → `recordPaymentForUi`; hardcoded currency bug (§8.4) |
| Visit closure / follow-up | Implemented | `finalizeVisitForUi` with follow-up appointment |
| Walk-in lab/pharmacy without fake Rx | Partial | lab walk-in order/charge flow wired; walk-in pharmacy sale now creates a real customer, cashier invoice/charges and stock movements; DB verification pending |

### 8.2 Lab visit linkage (Phase 0 evidence, resolved)

- OPD now opens `newLabOrder` with `{ patientId, visitId }` and `NewLabOrderModal` forwards
  `context.visitId` into `createLabOrderForUi`.
- Database verification that visit-linked lab orders persist `visit_id` remains outstanding.

### 8.3 Billing/cashier (§13) — implemented but verify
Invoices/payments/voids/refunds/credit notes/deposits/cash shifts exist. Gaps to verify:
finance/invoice access must not depend on `billing:read` (§13.6, §24.5.9); insurance option in
the live payment modal despite no insurance module (§18, §24.6.10).

### 8.4 Localization defect
`NewInvoiceModal` footer hardcodes `currency: "AFN"` while the rest of the modal uses the
session `currency` (§4): the UI prints one currency and creates the invoice in another.

### 8.5 Emergency / IPD / nursing (§16)
- Real actions exist (`createEmergencyCaseAction`, `admitEmergencyCaseAction`,
  `recordInpatientVitalsAction`, nursing task create/complete).
- UI present (`Emergency.tsx`, `IPD.tsx`, `Nursing.tsx`) and uses snapshot actions, not Zustand.
- §24.4.4 "emergency admission not linked to formal IPD": `admitEmergencyCaseAction` now exists;
  **verify it creates the real bed/admission and does not leave two "admitted" states.**
- §24.6.4 nursing task transitions must be server-enforced — verify.

---

## 9. Mock / dead / partial feature inventory (Phase 0 item)

### 9.1 Dead modals in `src/components/shared/ModalHost.tsx` — removed
Originally bound in the host but never opened anywhere in `src` (verified by grepping
`openModal(`): `pos`, `return`, `newPurchaseOrder`, `receiveGoods`, `newPurchaseReturn`,
`newSupplier`, `restock`, `adjustStock`, `newExpense`, `admitPatient`, `newStaff`.

Only 8 modal keys are opened: `newPatient`, `newAppointment`, `newInvoice`, `collectPayment`,
`newLabOrder`, `viewLabResult`, `newPrescription`, `newNote`.

The dead modals are the only consumers of mock store actions (`addSale`, `refundSale`,
`receiveGoods`, `restockMedicine`, `adjustMedicineStock`, `addExpense`, `admitPatient`,
`addStaff`) and of empty mock constants `MEDICINES`, `DOCTORS`, `SUPPLIERS`. Matches
§24.4.3 and §24.6.7.

### 9.2 Dead client-store slices (`src/store/app-store.ts`)
Unused mock slices: `hospital/setHospital`, `security/setSecurity`, `notifications`,
`users/*`, `liveLabOrders/addLabOrder/updateLabOrderStatus`, `livePrescriptions`,
`liveInvoices/payInvoice/cancelInvoice`, `liveAppointments`, `liveStaff`, `liveNotes`,
`liveExpenses`, `liveBeds/admitPatient/dischargeBed`, `suppliers/*`. Violates §1.1.9
("real data, not mock success") if left as production surface.

### 9.3 Other dead / placeholder
- `src/_legacy/mock-data/data.ts` (1187 lines): no imports → dead.
- `as any` remains in `ModalHost` shell/footer/Toast props and store → violates §32.9.
- Insurance: no module; DB enums still include it for historical rows.
- Services feature exists but §24.6.10 called it a placeholder — verify it is catalogue-backed.

---

## 10. Data integrity & integration gap list (Phase 0 item)

- Finalized invoices, payments, and stock movements must be append-only (§22). Triggers/RPCs
  exist in billing/inventory migrations; **re-verify each table** and test reversal paths.
- Idempotency for payment/order/GRN retries (§22, §1.1.9): RPCs should reject duplicates;
  verify and add tests.
- Audit events for PHI/money/stock/user/permission writes (§AGENTS §3.8): triggered in DB;
  verify coverage for the newly added finance/inventory functions.
- Inventory ↔ billing ↔ pharmacy reconciliation (§23): sale→invoice→payment→stock movement must
  not double-count; verify with a seeded tenant.
- Statistics must not be derived from paginated subsets (§6.1, §21): audit dashboard queries.
- Patient sex/gender/status mapping (§6.1): NewPatientModal maps to male/female; verify DB enum
  and list/detail display are consistent.

---

## 11. Prioritized backlog (Phase 0 output) — mapped to blueprint phases

Each row: blueprint gap → status → target phase → acceptance.

| # | Gap (blueprint ref) | Status | Phase | Acceptance |
|---|---|---|---|---|
| P1-1 | Permission vocabulary split (§5.4, §24.4.1) | critical | 1.1 | one canonical registry; server/nav/RLS agree; tests for grant/deny |
| P1-2 | Nav gates ≠ server permissions (§24.4.6) | critical | 1.2 | nav keys ⊆ enforced keys |
| P1-3 | Patient identity/search quality (§6) | verify | 1.3 | MRN/name/phone search, no dupes, sex/status correct |
| P1-4 | Visit/encounter linkage (§8, §10.1) | partial | 1.4 | orders carry `visitId`; OPD lab fixed |
| P1-5 | Shared order/charge model (§19, §23) | partial | 1.5 | order→charge→invoice chain testable |
| P1-6 | Shared billing/cashier (§13) | partial | 1.6 | collect from cashier & reception; currency from tenant |
| P1-7 | Service catalogue (§19) | partial | 1.7 | one catalogue, no duplicated prices |
| P1-8 | Route architecture (§24.2/24.6.1) | drift | 1.8 | legacy routes redirect; one canonical shell |
| P1-9 | Workflow/audit conventions (§22) | verify | 1.9 | audit trigger coverage test |
| P2-1 | Outpatient journey end-to-end (§25) | partial | 2 | 12-step journey passes E2E |
| P2-2 | Walk-in lab/pharmacy (§10.2/12.2) | partial | 2 | no fake Rx; charge→cashier→fulfil |
| P2-3 | Dead modals/mock store (§24.4.3) | mock | 2 (cleanup gate) | no mock production surface |
| P2-4 | OPD lab `visitId` (§24.5.4) | implemented, live-DB verification pending | 2 (first slice) | order linked to visit |
| P2-5 | Hardcoded currency / insurance (§4/§18) | defect | 2 (first slice) | tenant currency everywhere |
| P3-1 | Inventory search/filter/batches (§14, §24.5.8) | verify | 3 | searchable, batch/expiry, movements |
| P3-2 | Purchasing approval + dead surfaces (§14.2, §24.5.1/2) | implemented, live-DB verification pending | 3 | one inventory surface; canonical purchasing RPC guards |
| P4-1 | Emergency→IPD admission linkage (§16.1, §24.4.4) | implemented, live-DB verification pending | 4 | one admission record |
| P4-2 | Nursing state enforcement (§16.3, §24.6.4) | implemented, live-DB verification pending | 4 | server rejects invalid transitions |
| P5-1 | Finance/invoice decoupling (§13.6, §24.5.9) | implemented, live-DB verification pending | 5 | finance read without billing UI perm |
| P5-2 | EMR diagnosis/problem/allergy CRUD (§9.3, §24.5.6) | partial | 5 | full CRUD + signed-note rules |
| P5-3 | Confidential notes (§9.3, §24.5.7) | verify | 5 | separate access control |
| P5-4 | Accounting honesty (§13.6) | non-goal until scoped | 5 | no "full accounting" claims |
| P6-1 | Archive schedule (§24.4.5) | unknown | 6 | scheduled worker verified |
| P6-2 | Appointment week view/day summary (§7, §24.5.3) | implemented | 6 | correct day scope |
| P6-3 | Dashboard charts real data (§21, §24.6.9) | verify | 6 | charts react to real data |
| P6-4 | Labs in_progress/cancelled UI (§24.6.2) | implemented, live-DB verification pending | 6 | all valid transitions reachable |
| P6-5 | Radiology print/attachments (§11, §24.6.3) | implemented, live-DB verification pending | 6 | real report output and securely viewable attachments |

Unregistered-but-routed workspaces `emergency`/`nursing` and the `inpatient` vs `ipd` naming
drift are tracked under Phase 1.8/Phase 4, not as separate work.

---

## 12. Implementation plan (blueprint Part XI order)

### Phase 1 — Shared foundations (§25 Phase 1)

**1.1 Canonical permission registry and migration.** — compatibility layer done; callsite flip pending.
- [x] Create `src/lib/permissions/catalog.ts` with `LEGACY_PERMISSION_MAP`,
  `permissionSatisfied` and `anyPermissionSatisfied`; wire it into `require-permission.ts`,
  `module-permission.ts`, `AppShell`, `home-client` and the audit-log actions. A legacy grant now
  satisfies canonical checks; a 1:1 canonical grant satisfies legacy checks; coarse legacy keys
  do not widen in reverse.
- [x] Add `reception:visit:read`/`reception:visit:update` to the reception module config (its nav
  referenced an undeclared key) and a consistency test that every nav/widget permission is
  declared by its module.
- [x] Add a source guard test that every permission literal passed to `requirePermission`,
  `hasPermission`, `getActor`, `requireAnyPermission` and nav/module `permission:` is either a
  declared canonical key, a mapped legacy key, or a core platform key. It found and fixed three
  undeclared canonical keys: `reception:visit:read`, `reception:visit:update`,
  `inpatient:task:create` and `inpatient:emergency:read`. The same guard now scans every
  `has_permission('…')` literal in `supabase/migrations`; it found and mapped the missing
  `pharmacy:update` legacy key.
- [x] Add `supabase/migrations/20261210190100_phase1_permission_compatibility.sql`: seeds the two
  missing canonical keys and grants canonical equivalents derived from existing legacy grants
  (additive; legacy rows kept). Not yet applied to a live database.
- [x] Replace every `requirePermission("legacy")` in server actions with the canonical key.
  All app callsites (server actions, UI actions, page/layout gates) now use the canonical
  `<module>:<resource>:<action>` vocabulary. The runtime matcher and DB grants keep legacy role
  grants working until RLS is aligned.
- [ ] Grant/deny tests per role and verify the migration against a seeded tenant.

**1.2 Permission + scope consistency.** Make nav/prefetch use the same keys as actions. Add
server-enforced scope (department/ward/provider/queue) as a separate dimension (§5.5).
- [x] SPA sidebar `NAV_GROUPS` now uses canonical keys (`reception:*`, `opd:*`, `inpatient:*`,
  `finance:*`, `pharmacy:*`, `lab:*`, `radiology:*`, `inventory:*`, `hr:*`) instead of legacy
  keys; prefetch already runs only over the permission-filtered page list.
- [x] Flip the reception/visits server actions from legacy keys to canonical keys
  (`reception:patient:*`, `reception:appointment:*`, `reception:visit:create`,
  `opd:visit:read/update/complete`, `opd:vitals:create/update`), plus global search and patient
  document routes.
- [x] Flip the lab and radiology server actions, UI actions, layouts and pages from legacy keys
  to canonical keys (`lab:order:*`, `lab:sample:*`, `lab:result:*`, `lab:catalog:*`,
  `radiology:order:*`, `radiology:exam:*`, `radiology:report:*`, `radiology:attachment:*`).
- [x] Flip the HR server actions, workflow actions, layouts and pages from legacy keys to
  canonical keys (`hr:staff:*`, `hr:department:manage`, `hr:shift:manage`,
  `hr:attendance:*`, `hr:leave:*`).
- [x] Flip the pharmacy server actions and workflow actions to canonical keys
  (`pharmacy:prescription:read`, `pharmacy:catalog:manage`, `pharmacy:dispense:create`,
  `pharmacy:sale:create`, `pharmacy:stock:adjust`, `inventory:item:manage`,
  `inventory:stock:adjust`, `finance:waiver:apply`). The generic stock-movement action and
  `purchasing:read` stay on legacy keys pending the purchasing decision.
- [x] Flip the EMR actions, chart actions and UI actions to canonical keys
  (`opd:note:*`, `opd:diagnosis:create`, `opd:prescription:*`, `reception:allergy:*`,
  `opd:visit:read`).
- [x] Flip the legacy `/patients`, `/appointments` and `/visits` route gates (pages, layouts,
  detail/edit/new routes) and the patient/appointment UI actions to canonical keys.
- [x] Conservative 1:1 flips for finance/inventory: `billing:read`/invoice creation,
  `billing:collect`, `billing:discount`, invoice void, `finance:create` (expenses),
  `finance:export`, `inventory:create` (items), `inventory:adjust`, `suppliers:read`, and the
  reports billing capability.
- [x] Finish the remaining coarse keys: billing update/print and visit charging, finance
  read/create/update, inventory read/update and stock requests, `purchases:*`/`purchasing:*`,
  and supplier management now use their resource-specific canonical keys. A new migration
  (`20261211090000_phase1_remaining_permission_grants.sql`) grants the additional canonical
  equivalents derived from legacy grants and seeds stock-request creation for raising roles.
- [x] Make RLS permission resolution accept canonical keys
  (`20261211100000_phase1_rls_permission_bridge.sql`). Existing policy predicates and
  `SECURITY DEFINER` functions keep their legacy names, but `private.has_permission` now resolves
  a canonical requirement through `private.permission_equivalents` and only treats a legacy
  requirement as satisfied when the role holds *every* canonical target. Scoped JWT sessions
  (super admin, support) are unchanged. Roles can therefore run on canonical-only grants.
  `supabase/tests/002_permission_vocabulary.sql` enforces the same vocabulary at the database
  layer for both policy expressions and function bodies.
- [ ] Rewrite coarse policy predicates to canonical keys, then remove the compatibility map,
  `permission_equivalents` and legacy grants.
- [ ] Server-enforced scope (department/ward/provider/queue).

**1.3 Patient identity/search.** MRN/name/phone autocomplete, no giant dropdowns, correct
sex/status mapping, no stats from paginated subsets.

**1.4 Visit/encounter linkage.** Every clinical order carries `visitId`/`encounterId`; fix OPD
lab order; add a DB test that lab order → visit is non-null when created from a visit.

**1.5 Shared order/charge model.** Ensure invoice lines reference service/order IDs, not only
free text.

**1.6 Shared billing/cashier.** Cashier usable from its own workspace and reception; tenant
currency/tax everywhere; remove insurance until the module exists.

**1.7 Service catalogue.** One catalogue for consult/lab/imaging/procedure/pharmacy pricing.

**1.8 Route architecture.** After parity checks, redirect legacy `/patients`, `/appointments`,
`/visits`, `/lab`, `/hr`, `/purchasing`, `/staff`, `/audit` (+ subpaths) to `/app/...`, preserving
detail IDs; then delete legacy pages.

**1.9 Workflow/audit conventions.** Document state machines; confirm audit triggers.

### Phase 2 — Outpatient end-to-end journey (§25 Phase 2)

Deliver and test the 12-step journey in §8.1, plus walk-in lab/pharmacy without fake
prescriptions. Bundle the mock cleanup (§9) here as a gate: no production-facing mock state.

**First implementation slice (safe, verifiable, no migrations) — completed this change set:**
1. [x] Remove the 11 dead modals + `activeModal` branches + `MEDICINES/DOCTORS/SUPPLIERS`/`money`.
2. [x] Fix OPD lab `visitId` forwarding (OPD → modal → action).
3. [x] Replace hardcoded `"AFN"` with session `currency`; drop the insurance option from the live
   payment modal.
4. [x] Delete `src/_legacy/mock-data/data.ts`.
5. [x] Verify `tsc` 0, `lint` 0, `test` 292 passing (includes the Phase 1.1 permission catalog).

**Second implementation slice — OPD vitals completeness:**
1. [x] Add `pain_score` and a generated `bmi` to `public.vitals`; expose both through
   `record_vitals` and `list_opd_queue`.
2. [x] Capture pain score and auto-calculate BMI in the OPD vitals dialog.
3. [x] Flag abnormal BP, pulse, temperature, SpO2, pain and BMI in OPD; show pain/BMI in the
   EMR chart trend table.
4. [x] Verify `tsc` 0, `lint` 0, `test` 301 passing.
5. [ ] Apply `20261212100000_phase2_opd_vitals_pain_bmi.sql` to dev/staging before release; the
   migration is not run locally because no Docker/linked Supabase database is available.

**Third implementation slice - OPD certificates and referrals:**
1. [x] Add `public.clinical_documents` with medical certificate, sick leave and referral
   types, append-only clinical content, printed-at/count tracking, audit trigger and RLS.
2. [x] Add atomic per-tenant document numbering (`CERT`/`SL`/`REF`) and server RPCs
   (`create_clinical_document`, `list_clinical_documents`, `mark_clinical_document_printed`).
3. [x] Wire the OPD visit action, create/list dialog and print renderer; gate create and print
   on canonical `opd:certificate:create`/`opd:certificate:print` capabilities.
4. [x] Validate document content server-side (diagnosis or summary; referral target or
   specialty; sick-leave duration; valid date range) and escape all printed HTML.
5. [x] Verify `tsc` 0, `lint` 0, `test` 314 passing.
6. [ ] Apply `20261212110000_phase2_opd_certificates_referrals.sql` to dev/staging before
   release; the migration is not run locally because no Docker/linked Supabase database is
   available.
7. [ ] Doctor license is entered per document until a staff/profile license field exists.

**Fourth implementation slice - EMR clinical record entry:**
1. [x] Add SPA server actions for diagnosis, allergy and problem creation plus allergy/problem
   deactivation, validated with the shared EMR schemas and server-side permissions.
2. [x] Add the EMR "Add record" dialog and Resolve/Deactivate actions; refresh the chart
   in place instead of navigating to a legacy patient page.
3. [x] Gate the new controls with `opd:diagnosis:create`, `reception:allergy:create` and
   `reception:allergy:update`.
4. [x] Verify `tsc` 0, `lint` 0, `test` 314 passing.
5. [x] Show inactive problems/allergies with reactivation actions.
6. [x] Edit diagnoses in place from the chart.

**Fifth implementation slice - EMR lab-review queue:**
1. [x] Load verified, unacknowledged lab items for the selected patient when the viewer has
   `lab:order:read`; skip the query otherwise so the chart still opens.
2. [x] Add a "Lab Results" chart tab with flag, value, reference range, order number,
   priority and verification time.
3. [x] Acknowledge a result from the chart and refresh the queue in place.

**Sixth implementation slice - secure walk-in lab orders:**
1. [x] Replace the revoked Phase D.4 walk-in RPC with a tenant-safe
   `create_walk_in_lab_order` that derives the hospital from the session, validates the
   catalog/provider/customer, and enforces `lab:create`.
2. [x] Write `lab_orders`, `lab_order_items` and per-test `charges` with
   `walk_in_customer_id`; no fake patient or prescription is created.
3. [x] Add walk-in mode to `NewLabOrderModal` with optional customer search/creation and an
   optional referring provider.
4. [x] Include walk-in orders in the lab worklist and print output.
5. [ ] Verify migration, charge-to-invoice and tenant isolation against a live database.

**Seventh implementation slice - secure walk-in pharmacy sales:**
1. [x] Replace the free-text-only pharmacy sale RPC with a tenant-safe
   `create_pharmacy_sale` that enforces `pharmacy:sale:create`, rejects mixed
   patient/walk-in owners, and validates items, stock and payment.
2. [x] Create or reuse a real `walk_in_customers` row (name required, phone optional);
   no fake patient or prescription is created.
3. [x] Create an issued unpaid walk-in invoice with invoice lines and `charges` for the
   cashier, plus FEFO stock movements and sale lines, in one transaction.
4. [x] Link `pharmacy_sales.invoice_id` so the sales list can show paid vs awaiting
   cashier; walk-in sales record no payment method.
5. [x] Add walk-in customer search/creation to the pharmacy sale dialog and hide payment
   collection for walk-in sales.
6. [ ] Verify the migration, cashier collection/clearance, stock reconciliation and
   tenant isolation against a live database.

**Eighth implementation slice - secure lab order transitions:**
1. [x] Add tenant-safe `start_lab_order` and `cancel_lab_order` definer RPCs. Start requires
   `lab:sample:collect` and a sample-collected order; cancel requires `lab:order:cancel`,
   a reason, and no entered results, and stores `cancel_reason`/`cancelled_at`/`cancelled_by`.
2. [x] Map legacy `lab:create`/`lab:update` grants to the canonical `lab:order:cancel`
   permission so existing role holders can cancel without a data migration.
3. [x] Replace the unused direct-table `updateLabOrderStatusForUi` with
   `startLabOrderForUi`/`cancelLabOrderForUi` and surface `canStart`/`canCancel` in the
   lab snapshot.
4. [x] Add Start Processing and Cancel Order (with reason) to the lab detail drawer and
   refresh the worklist after each transition.
5. [ ] Verify the migration, permission bridge, RPC guards and tenant isolation against a
   live database.

**Ninth implementation slice - appointment week view and day scope:**
1. [x] Render a real seven-day week view (Monday start) with per-day appointment counts,
   compact cards showing time, duration, patient, doctor and next step, and click-through to
   the day view.
2. [x] Scope the day/week summaries, provider counts and appointment-type counts to the
   visible range instead of all loaded appointments.
3. [x] Extract and test the week-boundary helpers, including Sunday and year-boundary cases.
4. [x] Keep the hover detail card in the day view so appointments still expand with doctor,
   time and next-step context.

**Tenth implementation slice - radiology attachments repair:**
1. [x] Align upload/list/delete actions and generated types with the phase D4 table schema
   (`file_path`, `file_size`, `mime_type`, `attachment_type`) and extract tested MIME/filename
   helpers.
2. [x] Add a migration restoring the audit trigger, tenant-scoped permission RLS policies,
   explicit column grants and canonical `radiology:*` storage policies after the table rebuild.
3. [x] Add a server action that checks read permission and tenant ownership, then returns a
   short-lived signed URL for an attachment.
4. [x] Add View and Remove controls to the report dialog attachment list; Remove stays gated on
   `radiology:attachment:upload`.
5. [ ] Verify the migration, storage policies, signed URLs and attachment audit events against
   a live database.

**Eleventh implementation slice - purchasing approval and dead surface removal:**
1. [x] Replace the workflow RPC permission checks with canonical purchasing keys
   (`inventory:po:create`, `inventory:po:approve`, `inventory:po:cancel`,
   `inventory:grn:create`, `inventory:return:create`, `inventory:return:approve`) so
   canonical-only roles can create, approve, cancel, receive and return stock.
2. [x] Remove the dead server-rendered purchasing feature/actions and redirect `/purchasing`
   routes to the inventory SPA (`/app/purchases`, `/app/suppliers`).
3. [ ] Verify the canonical RPC guards, self-approval rejection and stock/ledger effects against
   a live database.

**Twelfth implementation slice - nursing task transition enforcement:**
1. [x] Replace direct nursing task completion updates with a server RPC that derives hospital and
   user identity, checks `inpatient:task:complete`, requires a pending task and optimistic
   version match, and only then records completion.
2. [x] Drop the unused legacy definer overload, remove direct client update RLS/grant access, and
   update the RPC execute-hardening pgTAP assertions.
3. [ ] Verify invalid/repeated completion transitions, version conflicts and tenant isolation
   against a live database.

**Thirteenth implementation slice - emergency-to-IPD admission linkage:**
1. [x] Close the server-action bypass that allowed emergency disposition to set `admitted`
   without creating the linked admission; only the atomic admission workflow can admit.
2. [x] Tighten emergency case insert/update RLS so clients cannot insert admitted cases, bypass
   the admission RPC, or reopen closed cases; add a schema regression test.
3. [ ] Verify admission creation, bed occupancy, emergency status update, duplicate-admission
   rejection and tenant isolation against a live database.

**Fourteenth implementation slice - finance canonical read access:**
1. [x] Switch invoice list/detail and payment/receipt/credit-note RLS reads from legacy
   `billing:read` to canonical `finance:invoice:read`; the bridge still admits legacy holders.
2. [x] Allow finance dashboard, expense and report readers to load the expense dataset, and
   align the Finance navigation gate with the dashboard snapshot permission.
3. [ ] Verify canonical-only finance roles and legacy billing roles against a live database.

### Phase 3 — Inventory & procurement (§25 Phase 3; §14)
Searchable catalogue, batches/expiry, movements, pharmacy reconciliation, PO lifecycle,
approval permission (`inventory:po:approve`), GRN, returns, supplier ledger where scoped.

### Phase 4 — Emergency & inpatient coherence (§25 Phase 4; §16)
Emergency→admission as one transaction; wards/beds; admission/transfer/discharge; nursing
workflows; medication administration if scoped; inpatient billing/settlement.

### Phase 5 — HR, finance depth, advanced modules (§25 Phase 5)
HR lifecycle; finance/invoice decoupling; accounting only if scoped; Blood Bank only with
validated requirements; insurance/institutional payers; advanced reports/integrations.

### Phase 6 — Operational hardening (§25 Phase 6)
Archive schedule + restore; observability/alerts; load tests; backup/restore drills;
browser-authenticated QA; tenant-isolation tests; DR/runbooks; data-migration plans.

---

## 13. Acceptance criteria (blueprint Part XII)

Global (§27), plus the blueprint's examples:
- Patient registration/routing (§28): search returns existing patient, no duplicate; walk-in
  creates visit/queue; receptionist cannot sign clinical notes; patient/visit audited.
- Lab (§29): order shows patient/visit/provider/tests/priority; collection separate from order;
  result entry vs verification; walk-in without fake Rx; charge visible to cashier; verified
  result linked to patient **and visit**; invalid transitions rejected server-side.
- Pharmacy/cashier (§30): signed Rx in queue; real stock/batches; partial dispense; shared
  invoice; cashier collects from cashier or reception; pharmacy sees clearance; stock movements
  reconcile without double counting.
- Roles/permissions (§31): template selection/restriction; unique logins; no silent permission
  change; only permitted nav; direct server call rejected; RLS blocks bypass; scope enforced.

---

## 14. Decisions that need owner confirmation before Phase 1 (blueprint §36)

1. Visit created at booking or at check-in?
2. Invoice unification: per visit, per service, per patient account, or configurable?
3. Which services require prepayment vs credit/exemption (incl. emergency policy)?
4. Which medicine categories are OTC in the deployment country?
5. Can one person hold multiple roles; how are effective permissions combined?
6. Multiple branches under one tenant in the first release?
7. Is pharmacy stock a view of shared inventory or a distinct reconciled domain?
8. Which note types need extra confidentiality?
9. Which lab result types need a second verifier?
10. Is Blood Bank in the first commercial release?
11. Are insurance/claims/institutional billing near-term?
12. Is a full general ledger/accounting module in scope?
13. Which integrations (SMS, email, payments, PACS/DICOM, lab devices) are funded?
14. Country-specific privacy/retention/prescribing/billing rules?

Do not invent answers to these (§0.4, §32.18).

---

## 15. Risks / non-goals

- **Permission rename lockout risk** → transitional map + additive migration granting both
  vocabularies; ship and verify against a seeded tenant before removing legacy keys.
- **Route deletion breaks bookmarks** → redirects first, delete after a release.
- **Non-goals:** microservices (§0.2); Phase G mobile/integrations; Blood Bank, insurance,
  accounting until scoped (§25 Phase 5); cosmetic redesigns before workflow completeness (§26).
- **Rule:** do not commit, do not run production migrations, do not edit `info.md` (§32).
