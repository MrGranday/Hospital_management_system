# Phase 1 Audit - Existing System vs Target Docs

Status: **audit only**. No code, migration, route, table, action, or RPC is deleted or changed before the owner approves this audit.

- Branch: `HMS-update` (from `develop` at `be1a4aa`); rollback tag `before-simplify` exists at `develop`.
- Source of truth: `docs/01` through `docs/12`. Old repository docs (`SCOPE`, `ARCHITECTURE`, `DATABASE`, `RBAC`, `ROADMAP`, etc.) are ignored and should be moved to `docs/_old/` after approval.
- Rules applied: keep Next.js/React/TypeScript/Supabase/Zod/Vitest/Playwright; no dropdowns; every hospital query filtered by `hospital_id` from the session plus RLS; all money through cashier; stock moves at handover after payment; never hard-delete patients, clinical records, bills, or payments; never reset or delete the old Supabase project.
- `info.md` must not be edited.

## 1. Blocking owner questions (asked before any Phase 2 work)

1. Does the old database (`ptzkkbqxjampmukdmkfx`) hold any real patient or money data? If yes or unsure, stop: a data migration plan is needed first.
2. Is any customer using the current deployment? If yes, leave that deployment untouched.
3. Controlled drug register: `docs/11` says ask the owner first. The current system has `controlled_drug_register` and controlled-drug RPCs. Recommendation: remove unless the owner confirms a legal/customer need. **Owner answer required.**
4. New empty Supabase project ref/key and which project to use before linking/pushing. `docs/12` requires printing the target project ref first and stopping if it is the old ref. **Owner action required.**
5. Approval of the REMOVE list in this audit before Phase 2 begins.
6. Small schema clarifications to confirm while building the baseline:
   - `users`: keep Supabase Auth (`profiles` + `auth.users`) with a fixed `role` column; do not store passwords in `profiles`. `docs/04`'s `password_hash` is logical only.
   - Patient number: keep existing `patients.mrn` as `patient_no`, or add `patient_no` and migrate? (No real data expected on the new project; choose one name.)
   - Refund path: simple `refunds` table with admin approval, or refund-flagged `payments` row (as `docs/04` suggests)? Keep exactly one path.
   - Appointment token policy: daily per doctor, global daily, or per doctor reset; define before writing RPC.
   - Sex values: never silently map; decide allowed values (`male`/`female` or `M`/`F`) and enforce validation.

## 2. Target shape in one page

- Tenancy: super admin registers hospitals; each hospital is fully separate. Hospital has English/local names, address, phones, logo, status, and one setting: **Clinic** (no IPD) or **Hospital** (with IPD). No module registry, no presets, no per-module switches.
- Fixed roles (9): `super_admin`, `hospital_admin`, `receptionist`, `doctor`, `cashier`, `pharmacist`, `lab_technician`, `ward_staff`, `finance_manager`. No custom roles/permissions.
- MFA: required for `super_admin` only.
- Login: Supabase Auth with hospital code + username; forced password change for normal users; login rate limit; session carries `hospital_id`.
- Defaults: country `AF`, timezone `Asia/Kabul`, currency `AFN`; date display supports Gregorian, Solar Hijri, Lunar Hijri; print is bilingual Dari/Pashto RTL with bundled font.
- Money: integer minor units. All payments happen in cashier. Pharmacy dispenses after payment; stock reduces at handover. Prescriptions and lab orders generate bills automatically (verify existing automatic billing and wire it atomically). Full or partial payment; one admin-approved refund path; one discount path with reason/approval.
- Patient flow: one patient form (name, father_name, phone, age or birth year, sex, address). Appointment creates visit + fee bill + token. Walk-in pharmacy/lab gets a slip with bill number and no patient registration. One doctor OPD screen: queue/all present patients, checkup, history, prescription, tests, checkout. Labs have category `lab` or `radiology` with written results only.
- Pharmacy: medicines, receive stock with supplier name as text, batches/expiry/low stock, prescription handover, walk-in sale. No purchase orders, GRNs, supplier ledger, stock locations/transfers/requests/counts.
- Inpatient (only when hospital `has_ipd`): wards/beds, admit/transfer/discharge, simple ward notes, bed charges; discharge requires cashier clearance.
- Finance: income by source, expenses, net, outstanding, collection by cashier/date; CSV only for finance report. No charts elsewhere, no credit notes/deposits/shifts/exchange/split tender/tax/insurance/suppliers.
- Audit: plain append-only audit table with no automatic deletion, partitioning, archive, or cold storage.
- Print: prescription, lab/radiology request and result slip, walk-in slip, payment receipt, stamped OPD clearance, discharge summary; bilingual and calendar-aware.

## 3. Pages, routes, and layouts

### 3.1 Auth and shell

| Route / file | Decision | Reason |
|---|---|---|
| `/`, `src/app/page.tsx`, `home-client.tsx` | CHANGE | Entry redirects by session/role. |
| `/login` | KEEP/CHANGE | Hospital code + username; rate limit; local labels. |
| `/mfa` | CHANGE | Required only for `super_admin`. |
| `/change-password` | KEEP | Forced first-login password change. |
| `/app/[[...slug]]`, `/app/layout` | CHANGE | Single shell; replace generic module-card dashboard with role dashboard; remove module registry/nav config; flat sidebar; no dropdown menus. |
| `not-found`, error/loading pages | KEEP/CHANGE | Keep basic states; simplify. |

### 3.2 Super-admin platform

| Route / component / action | Decision | Reason |
|---|---|---|
| `/platform`, `/platform/layout` | CHANGE | Simple hospital list, add hospital, status, open hospital admin. |
| `/platform/hospitals` | CHANGE | List/search hospitals and status; no modules column. |
| `/platform/hospitals/new`, `create-hospital-wizard.tsx` | CHANGE | Replace wizard/preset steps with one form: names, address, phones, logo, status, Clinic/Hospital (`has_ipd`); defaults AF/Kabul/AFN. |
| `/platform/hospitals/[id]` | CHANGE | Edit hospital, reset admin password, create admin; remove tabs for modules/support sessions. |
| `/platform/audit` | KEEP/CHANGE | Plain platform audit list; remove CSV/select filters and module/support entries. |
| `modules-tab.tsx`, `module-actions.ts` (`toggleModuleAction`) | REMOVE | Module registry/switches removed. |
| `support-sessions-tab.tsx`, `support-session-actions.ts` (`startSupportSessionAction`, `endSupportSessionAction`) | REMOVE | Support sessions removed. |
| `presets.ts`, `modules` navigation config, `/api` module routes if any | REMOVE | Presets/module registry removed. |
| `create-admin-form.tsx`, `reset-admin-password-form.tsx`, platform hospital actions | KEEP/CHANGE | Keep admin creation/password reset/hospital status; adapt to fixed roles and `has_ipd`. |

### 3.3 Legacy routes (REMOVE; optional redirects to `/app/...`)

All of the following are legacy non-shell routes and must be removed, with optional redirects to the target page:

- `/patients`, `/patients/new`, `/patients/[id]`, `/patients/[id]/edit`, `/patients/[id]/merge`, `/patients/[id]/documents/[docId]/route.ts`
- `/appointments` + `layout.tsx`, `new`, `[id]`, `[id]/edit`
- `/visits` + `layout.tsx`, `new`, `[id]`, `[id]/edit`
- `/lab` + `layout.tsx`, `new`, `[id]`, `[id]/edit`
- `/staff`, `/staff/roles`
- `/hr` and child pages: staff, departments, shifts, attendance, leave-requests
- `/purchasing`, `/purchasing/suppliers`, `/purchasing/[...slug]`
- `/audit` (legacy audit page; target activity log lives in `/app/activity-log`)

Their supporting `actions.ts` files are classified in section 4.

### 3.4 App pages (24 current `PageKey`s)

| PageKey | Decision | Target / reason |
|---|---|---|
| `dashboard` | CHANGE | One dashboard per role, not generic module cards. |
| `patients` | CHANGE | Simple registration/search/profile; fields per docs/04; no merge/documents/critical/confidential/email/blood type. |
| `appointments` | CHANGE | Create appointment atomically with visit + fee bill + token; same-day walk-in and future dates. |
| `opd` | CHANGE | One doctor screen: queue/all present, checkup, history, prescription, lab/radiology orders, checkout. |
| `ipd` | CHANGE | Wards/beds, admit/transfer/discharge, ward notes, bed charges; hidden when `has_ipd` is false. |
| `cashier` | CHANGE | All payments, discounts with approval, refunds, pending charges, walk-ins; merge Billing page here. |
| `pharmacy` | CHANGE | Medicines, batches/expiry/low stock, receive stock with supplier text, handover after payment, walk-in sale. |
| `lab` | CHANGE | One Lab module with category lab/radiology; written results; no attachments; payment-gated. |
| `finance` | CHANGE | Income by source, expenses, net, outstanding, collection; CSV export here only. |
| `settings` | CHANGE | Admin setup: hospital profile/local names/logo/`has_ipd`/phones/calendar/print, prices, departments, doctors, wards/beds, fixed-role staff. |
| `activity-log` | KEEP/CHANGE | Plain append-only audit list with filters; no CSV, partitions, archive. |
| `staff` | CHANGE | Fixed-role users only: create user, reset password, activate/deactivate, reset username; no custom roles. |
| `emergency` | REMOVE | Keep `emergency` as a visit type selected at reception. |
| `emr` | REMOVE | Merge into `opd` (allergies remain; problems/diagnoses/clinical notes become checkup fields). |
| `nursing` | REMOVE | No task board/MAR/handovers/inpatient vitals; add simple ward note. |
| `billing` | REMOVE | Merge into `cashier`; prices move to admin settings. |
| `radiology` | REMOVE | Merge into `lab` as category; no separate page/attachments. |
| `inventory` | REMOVE | Merge into `pharmacy`; no stock locations/transfers/PO/GRN/returns/counts. |
| `hr` | REMOVE | Departments stay in admin setup; staff/shifts/attendance/leave removed. |
| `reports` | REMOVE | Charts/clinical/workforce reports removed; finance CSV only. |
| `services` | REMOVE | Prices in admin settings; cashier reads priced services. |
| `roles` | REMOVE | Fixed roles only. |
| `purchases` | REMOVE | No purchase orders/receiving workflow. |
| `suppliers` | REMOVE | Supplier is free text on pharmacy receiving. |

## 4. Actions (server actions and UI actions)

Decision key: KEEP = keep with target hardening; CHANGE = keep/rewrite for target rules; REMOVE = delete action and callers; ADD = missing action needed by docs.

### 4.1 App and platform actions

| File | Action(s) | Decision | Notes |
|---|---|---|---|
| `src/app/patients/actions.ts` | `createPatientAction`, `updatePatientAction`, `archivePatientAction` | CHANGE | Align fields/validation; never hard delete; hospital_id from session. |
| `src/app/patients/actions.ts` | `mergePatientAction`, `uploadPatientDocumentAction`, `deletePatientDocumentAction` | REMOVE | Patient merge and documents removed. |
| `src/app/platform/hospitals/actions.ts` | `createHospitalAction`, `updateHospitalAction` | CHANGE | New form fields; AF/Kabul/AFN defaults; local names, logo, `has_ipd`; no presets/modules. |
| `src/app/platform/hospitals/actions.ts` | `setHospitalStatusAction`, `resetAdminPasswordAction`, `createHospitalAdminAction` | KEEP/CHANGE | Platform-only checks; fixed admin role; no module/support state. |
| `src/app/platform/hospitals/module-actions.ts` | `toggleModuleAction` | REMOVE | Module registry removed. |
| `src/app/platform/hospitals/support-session-actions.ts` | `startSupportSessionAction`, `endSupportSessionAction` | REMOVE | Support sessions removed. |
| `src/app/staff/actions.ts` | `loadStaffDirectoryAction` | CHANGE | Fixed hospital staff list; no roles catalog. |
| `src/app/staff/actions.ts` | `createStaffAction`, `updateStaffRoleAction`, `updateStaffStatusAction`, `resetStaffPasswordAction` | CHANGE | Fixed roles only; admin-created users; no custom role assignment. |

### 4.2 Features: appointments through inventory

| File | Action(s) | Decision | Notes |
|---|---|---|---|
| `src/features/appointments/actions.ts` | `createAppointmentAction`, `updateAppointmentAction`, `updateAppointmentStatusAction`, `cancelAppointmentAction` | CHANGE | Create atomically creates visit + fee bill + token; future and same-day allowed; cancel keeps history. |
| `src/features/appointments/actions.ts` | `archiveAppointmentAction` | REMOVE | No archive/hard-delete workflow. |
| `src/features/appointments/ui-actions.ts` | `listAppointmentsForUi`, `listProvidersForUi`, `createAppointmentForUi`, `checkInAppointmentForUi`, `setAppointmentStatusForUi` | CHANGE | UI wrappers for new RPCs; check-in ties to visit/token. |
| `src/features/audit-log/actions.ts` | `getActivityLogAction` | CHANGE | Plain append-only hospital audit, filters; no CSV/partitions/archive. |
| `src/features/billing/actions.ts` | `createServiceAction`, `updateServiceAction` | CHANGE | Move to admin setup; maintain price history only if kept simple (remove `service_price_history` unless owner wants audit trail via audit log). |
| `src/features/billing/actions.ts` | `createInvoiceAction`, `updateInvoiceAction`, `voidInvoiceAction`, `createPaymentAction` | CHANGE | Cashier-owned money; integer minor units; audit; no insurance/tax/credit. |
| `src/features/billing/actions.ts` | `createInvoiceLineAction` | REMOVE | Replace with bill-items calculation in unified invoice RPC; no ad hoc server action. |
| `src/features/billing/actions.ts` | `createCreditNoteAction` | REMOVE | Credit notes removed. |
| `src/features/billing/ui-actions.ts` | `listInvoicesForUi`, `createInvoiceForUi`, `recordPaymentForUi`, `voidInvoiceForUi` | CHANGE | Cashier page; full/partial payment; audit; unified bill flow. |
| `src/features/billing/ui-actions.ts` | `listServicesForUi`, `createServiceForUi`, `updateServiceForUi` | CHANGE | Prices move to admin settings; cashier only reads. |
| `src/features/billing/ui-actions.ts` | `listCashierInvoicesForUi`, `getCashierInvoiceForUi`, `applyInvoiceDiscountForUi` | CHANGE | Cashier view; discount requires reason/approval; no split tender. |
| `src/features/billing/ui-actions.ts` | `recordSplitPaymentForUi` | REMOVE | Split tender removed. |
| `src/features/billing/ui-actions.ts` | `createWalkInCustomerForUi`, `searchWalkInCustomersForUi`, `createWalkInInvoiceForUi` | CHANGE | Walk-in slip/bill number; no patient registration; cashier payment first. |
| `src/features/billing/ui-actions.ts` | `createInvoiceFromChargesForUi`, `createChargeForUi`, `listPendingChargesForUi` | CHANGE | Prescriptions/lab charges flow to cashier; atomic and hospital-scoped. |
| `src/features/billing/ui-actions.ts` | `listServicePriceHistoryForUi` | REMOVE | Price history page not described by docs. |
| `src/features/emr/actions.ts` | `createAllergyAction`, `updateAllergyAction` | KEEP/CHANGE | Allergies stay; link to patient; hospital-scoped. |
| `src/features/emr/actions.ts` | `createPrescriptionAction`, `updatePrescriptionAction`, `createPrescriptionItemAction`, `updatePrescriptionItemAction` | CHANGE | Prescription + items linked to visit/doctor; auto bill; status lifecycle. |
| `src/features/emr/actions.ts` | `createClinicalNoteAction`, `updateClinicalNoteAction`, `createDiagnosisAction`, `updateDiagnosisAction`, `createProblemAction`, `updateProblemAction`, `createEmrNoteAction` | REMOVE | Replaced by `checkups`; no separate notes/diagnoses/problems. |
| `src/features/emr/chart-actions.ts` | `getPatientChartAction` | CHANGE | Patient history from visits/checkups/prescriptions/labs. |
| `src/features/emr/record-actions.ts` | `createClinicalRecordAction`, `updateDiagnosisForUiAction`, `setClinicalRecordActiveAction` | REMOVE | Legacy EMR record model removed. |
| `src/features/emr/ui-actions.ts` | `listPrescriptionMedicationsForUi`, `listPatientAllergiesForUi`, `getPrescriptionPrintDataAction`, `createPrescriptionForUi` | CHANGE | OPD screen; bilingual print data. |
| `src/features/finance/actions.ts` | `getFinanceSnapshotAction` | CHANGE | Income by source, expenses, net, outstanding, collection by cashier/date. |
| `src/features/finance/actions.ts` | `createExpenseAction`, `payExpenseAction` | CHANGE | Simple expense with category/amount/date/note; paid state only; no supplier payable. |
| `src/features/finance/completion-actions.ts` | `getFinanceCompletionSnapshotAction`, `createExpenseCategoryAction` | CHANGE | Simple finance/expense categories only. |
| `src/features/finance/completion-actions.ts` | `createCreditNoteAction`, `decideCreditNoteAction`, `createPatientDepositAction`, `openCashShiftAction`, `closeCashShiftAction`, `createExchangeRateAction`, `createSupplierPaymentAction` | REMOVE | Credit notes, deposits, cash shifts, exchange rates, supplier payments removed. |
| `src/features/hr/actions.ts` | `createDepartmentAction`, `updateDepartmentAction` | CHANGE | Departments stay; manage in admin setup; remove duplicate copy in `hr/workflow-actions.ts`. |
| `src/features/hr/actions.ts` | `createStaffAction`, `updateStaffAction`, `createShiftAction`, `updateShiftAction`, `createAttendanceAction`, `updateAttendanceAction`, `createLeaveRequestAction`, `updateLeaveRequestAction` | REMOVE | HR staff/shifts/attendance/leave removed; duplicate legacy action file. |
| `src/features/hr/workflow-actions.ts` | `getHrSnapshotAction`, `createDepartmentAction`, `createStaffAction`, `createShiftAction`, `createAttendanceAction`, `createLeaveRequestAction`, `decideLeaveRequestAction` | CHANGE/REMOVE | Keep only department snapshot/create; remove staff/shift/attendance/leave actions. |
| `src/features/inpatient/actions.ts` | `getInpatientSnapshotAction`, `createWardAction`, `createBedAction`, `admitPatientAction`, `transferAdmissionAction`, `dischargePatientAction` | CHANGE | Gate by `has_ipd`; bed board; transfer updates admission; discharge requires clearance and simple note. |
| `src/features/inpatient/actions.ts` | `createEmergencyCaseAction`, `disposeEmergencyCaseAction`, `admitEmergencyCaseAction` | REMOVE | Emergency triage removed; emergency is a visit type. |
| `src/features/inpatient/actions.ts` | `recordInpatientVitalsAction`, `scheduleMedicationAction`, `administerMedicationAction`, `createNursingHandoverAction`, `createNursingTaskAction`, `completeNursingTaskAction` | REMOVE | Nursing vitals/MAR/handovers/tasks removed; add simple ward note instead. |
| `src/features/inventory/requisition-actions.ts` | `listStockRequestsAndCountsAction`, `createStockRequestAction`, `decideStockRequestAction`, `createStockCountAction` | REMOVE | Stock requests and counts removed. |
| `src/features/inventory/workflow-actions.ts` | `getInventorySnapshotAction`, `createInventoryItemAction`, `createStockLocationAction`, `receiveInventoryStockAction`, `recordInventoryMovementAction`, `transferInventoryStockAction`, `createInventorySupplierAction`, `updateInventorySupplierAction`, `createPurchaseOrderAction`, `approvePurchaseOrderAction`, `cancelPurchaseOrderAction`, `receivePurchaseOrderAction`, `createPurchaseReturnAction`, `approvePurchaseReturnAction`, `completePurchaseReturnAction` | REMOVE | Inventory module merged into Pharmacy; supplier is free text; no stock locations/transfers/PO/GRN/returns. |

### 4.3 Features: lab through visits

| File | Action(s) | Decision | Notes |
|---|---|---|---|
| `src/features/lab/actions.ts` | `createLabOrderAction`, `updateLabOrderAction`, `createLabOrderItemAction`, `createLabResultAction`, `verifyLabResultAction` | CHANGE | One Lab module with category lab/radiology; written results only; simple verified status; payment gate. |
| `src/features/lab/ui-actions.ts` | `listLabOrdersForUi`, `listLabProvidersForUi`, `listLabTestsForUi`, `createLabTestForUi`, `createLabOrderForUi`, `searchWalkInCustomersForUi`, `createWalkInLabOrderForUi`, `startLabOrderForUi`, `cancelLabOrderForUi`, `saveLabResultsForUi`, `verifyLabOrderForUi` | CHANGE | Category filter (lab/radiology); admin manages tests; walk-in slip; no specimen workflow, inbox, or critical alerts. |
| `src/features/lab/ui-actions.ts` | `collectLabSpecimenForUi`, `receiveLabSpecimenForUi`, `rejectLabSpecimenForUi`, `listLabResultsInboxForUi`, `acknowledgeLabResultForUi` | REMOVE | Specimen chain, critical inbox, and acknowledgment not in target docs. |
| `src/features/opd/actions.ts` | `createClinicalDocumentAction`, `markClinicalDocumentPrintedAction` | REMOVE | Clinical certificates/referrals removed; keep only clearance slip workflow. |
| `src/features/opd/ui-actions.ts` | `listClinicalDocumentsForUi`, `getClinicalDocumentPrintDataAction` | REMOVE | Same as above. |
| `src/features/patients/ui-actions.ts` | `listPatientsForUi`, `createPatientForUi` | CHANGE | New patient fields; strict validation; hospital-scoped. |
| `src/features/patients/ui-actions.ts` | `listPatientsPageForUi` | CHANGE | Fix silent sex mapping: `row.sex === "female" ? "F" : "M"` must be removed; never guess sex. |
| `src/features/pharmacy/actions.ts` | `createItemAction`, `updateItemAction`, `createItemBatchAction`, `updateItemBatchAction`, `createStockMovementAction`, `createDispensationAction` | CHANGE | Consolidate into pharmacy workflow; expired medicine blocked; stock moves at handover after payment; no direct payment. |
| `src/features/pharmacy/actions.ts` | `createStockLocationAction`, `updateStockLocationAction`, `createStockAdjustmentAction` | REMOVE | Stock locations and adjustments removed. |
| `src/features/pharmacy/workflow-actions.ts` | `getPharmacySnapshotAction`, `listPharmacyPatientsAction`, `createPharmacyItemAction`, `receivePharmacyStockAction`, `preparePrescriptionAction`, `dispensePrescriptionItemAction`, `createPharmacySaleAction`, `searchPharmacyCustomersAction` | CHANGE | Receive stock with supplier text; low stock/expiry; handover after cashier payment; walk-in sale bills via cashier. |
| `src/features/radiology/actions.ts` | `getRadiologySnapshotAction`, `listRadiologyPatientsAction`, `listImagingExamsAction`, `createImagingExamAction`, `updateImagingExamAction`, `createRadiologyOrderAction`, `startRadiologyStudyAction`, `saveRadiologyReportAction`, `updateRadiologyOrderAction`, `uploadRadiologyAttachmentAction`, `listRadiologyAttachmentsAction`, `getRadiologyAttachmentUrlAction`, `deleteRadiologyAttachmentAction` | REMOVE | Separate Radiology module and file uploads removed; radiology becomes a Lab order/test category with written result. |
| `src/features/reception/actions.ts` | `createPatientAction`, `listPatientsAction`, `searchPatientsAction`, `getPatientAction`, `archivePatientAction` | REMOVE | Stub/dead duplicate; contains `PatientsRepo("")` (no hospital filter) and returns empty lists; replace with canonical patient actions. |
| `src/features/reports/actions.ts` | `getReportSnapshotAction` | REMOVE | Reports/charts removed; finance snapshot provides the one CSV report. |
| `src/features/settings/actions.ts` | `getSettingsSnapshotAction`, `updateHospitalProfileAction` | CHANGE | Admin setup for profile/local names/logo/phones/`has_ipd`/calendar/print; no tax or module settings. |
| `src/features/settings/actions.ts` | `updateNotificationPreferencesAction` | REMOVE | Notification preferences removed. |
| `src/features/users-roles/actions.ts` | `loadRoleCatalogAction`, `createRoleAction`, `createRoleFromTemplateAction` | REMOVE | Fixed roles only; remove custom role catalog/templates. |
| `src/features/visits/actions.ts` | `createVisitAction`, `updateVisitAction`, `updateVisitStatusAction`, `cancelVisitAction` | CHANGE | Visit types opd/ipd/emergency; status open/closed; token/fee linkage. |
| `src/features/visits/actions.ts` | `archiveVisitAction` | REMOVE | No archive/hard-delete workflow. |
| `src/features/visits/actions.ts` | `recordVitalsAction` | CHANGE | Fold into checkup fields or keep as checkup update; remove separate generic vitals model. |
| `src/features/visits/ui-actions.ts` | `listOpdQueueForUi`, `updateVisitStatusForUi`, `cancelVisitForUi`, `finalizeVisitForUi` | CHANGE | Doctor OPD queue/all present; checkout creates clearance; finalize closes visit and generates bills. |

### 4.4 Server and auth actions

| File | Action(s) | Decision | Notes |
|---|---|---|---|
| `src/server/auth/actions.ts` | `preloadHospitalAction`, `signInAction`, `signOutAction`, `changePasswordAction` | KEEP/CHANGE | Hospital code + username login; rate limit; forced password change; session hospital_id. |
| `src/server/auth/mfa-actions.ts` | `startMfaEnrolmentAction`, `verifyMfaAction` | CHANGE | Only `super_admin` requires MFA. |
| `src/server/notifications/actions.ts` | `getNotificationFeedAction` | REMOVE | Notifications removed. |
| `src/server/search/actions.ts` | `searchPatientsAction` | CHANGE | Server-side hospital filter; strict patient fields. |
| `src/server/search/actions.ts` | `searchMedicinesAction`, `searchServicesAction`, `searchProvidersAction` | CHANGE | Pharmacy medicines, priced services, doctors/providers; all hospital-scoped. |
| `src/server/search/actions.ts` | `searchSuppliersAction` | REMOVE | Suppliers removed; use free-text supplier name. |

### 4.5 Actions to ADD

- `createCheckupAction`, `updateCheckupAction`, `listCheckupsForUi` (or fold into one OPD save action) for the single doctor screen.
- `createWardNoteAction`, `listWardNotesForUi` for simple ward notes.
- `saveDoctorProfileAction`, `listDoctorProfilesAction` (doctor profile + bilingual print settings).
- `createAppointment` atomic action wrapper that returns visit, bill, and token.
- Clearance slip data/print action and update `printDischargeSummary` wrapper.
- Admin setup actions for services/prices, departments, doctors, wards/beds, fixed-role staff, and hospital settings.
- Print data actions for bilingual prescription, lab/radiology request and result, walk-in slip, payment receipt, OPD clearance, discharge summary.
- Seed script (`npm run seed`) with explicit allow flag and old-project-ref guard; creates Test Hospital (IPD) and Test Clinic (no IPD). Not a server action.

## 5. RPCs and database functions

Decision key as above. Function names are listed exactly as found in `supabase/migrations/`.

### 5.1 Identity, access, and platform

- **KEEP/CHANGE:** `platform.create_hospital`, `platform.create_hospital_admin`, `platform.set_hospital_status`, `platform.update_hospital`, `public.current_user_access`, `public.custom_access_token_hook`, `public.preload_hospital`, `public.list_hospitals`, `public.list_platform_audit_events`, `public.record_platform_audit_event`, `private.current_hospital_id`, `private.current_role` (fixed role), `private.has_permission` (one permission-key format), `private.is_super_admin`, `private.touch_updated_at`, `private.prepare_department_row`.
- **REMOVE:** `platform.set_hospital_modules`, `platform.set_medicines_updated_at`, `public.set_hospital_modules`, duplicate public `public.create_hospital`, `public.create_hospital_admin`, `public.set_hospital_status`, `public.update_hospital` (use the `platform.*` versions), `private.effective_permissions`, `private.module_enabled`, `private.permission_equivalents` (table), `private.guard_patient_archive`, `private.guard_patient_document`, `private.prepare_patient_document_row`, `private.prepare_clinical_document_row`, `private.prepare_clinical_note_row`, `private.prepare_diagnosis_row`, `private.prepare_problem_row`, `private.prepare_vitals_row`, `private.prepare_staff_row`, `private.prepare_shift_row`, `private.prepare_attendance_row`, `private.prepare_leave_request_row`.

### 5.2 Patients, appointments, and visits

- **KEEP/CHANGE:** `public.register_patient`, `public.archive_patient`, `public.list_patients`, `public.list_visits`, `public.create_visit`, `public.cancel_visit`, `public.finalize_visit`, `public.list_opd_queue`, `public.record_vitals` (fold into checkup), `public.list_providers`, `public.create_appointment` (also creates visit, fee bill, token), `public.list_appointments`, `public.set_appointment_status`, `public.check_in_appointment`, `private.prepare_patient_row`, `private.prepare_appointment_row`, `private.prepare_visit_row`, `private.prepare_allergy_row`, `private.set_visit_finalized_at`.
- **REMOVE:** `public.merge_patients`, `public.er_quick_register_patient`, `public.log_patient_document_access`, `public.delete_patient_document`, `public.create_clinical_document`, `public.list_clinical_documents`, `public.mark_clinical_document_printed`, plus the clinical note/diagnosis/problem/vitals helpers above.

### 5.3 Billing, cashier, finance, and walk-ins

- **KEEP/CHANGE:** `public.create_invoice`, `public.create_invoice_v2` (consolidate to one unified invoice RPC), `public.create_invoice_from_charges`, `public.list_invoices`, `public.list_cashier_invoices`, `public.get_cashier_invoice`, `public.list_pending_charges_for_visit`, `public.apply_invoice_discount` (reason + approval), `public.record_invoice_payment`, `public.void_invoice`, `public.create_refund`, `public.process_refund` (choose one refund path), `public.create_expense`, `public.pay_expense`, `public.list_services`, `public.create_walk_in_customer`, `public.search_walk_in_customers`, `public.create_walk_in_invoice`, `private.prepare_invoice_row`, `private.prepare_invoice_line_row`, `private.prepare_payment_row`, `private.prepare_expense_row`, `private.prepare_charge_row`, `private.prepare_service_row`, `private.prepare_walk_in_customer_row`, `private.set_refunds_updated_at`, `private.record_service_price_change`.
- **REMOVE:** `public.create_credit_note`, `public.apply_credit_note`, `public.process_credit_note`, `public.record_split_payment`, `public.process_refund_payment` (duplicate until unified), `private.prepare_credit_note_row`, `private.set_credit_notes_updated_at`.
- **ADD:** income-by-source summary function (or use direct finance queries); atomic appointment fee/visit/token RPC; one unified bill RPC if `create_invoice`/`create_invoice_v2` remain duplicated.

### 5.4 Lab and radiology

- **KEEP/CHANGE:** `public.create_lab_order`, `public.create_lab_order_catalog`, `public.create_lab_test`, `public.update_lab_test`, `public.list_lab_tests`, `public.list_lab_orders`, `public.start_lab_order`, `public.cancel_lab_order`, `public.save_lab_result_by_test`, `public.verify_lab_result`, `public.list_lab_providers`, `public.create_walk_in_lab_order`, `public.create_walk_in_radiology_order` (merge into Lab category), `private.prepare_lab_order_row`, `private.prepare_lab_order_item_row`, `private.prepare_lab_result_row`, `private.prepare_lab_test_row`.
- **REMOVE:** `public.verify_lab_order_with_policy`, `public.list_lab_results_inbox`, `public.acknowledge_critical_result`, `public.acknowledge_lab_item`, `public.get_lab_test_reference_range`, `public.calculate_lab_auto_flag`, `public.create_lab_panel`, `public.collect_lab_specimen`, `public.receive_lab_specimen`, `public.reject_lab_specimen`, `private.create_lab_result_version`, `private.prepare_lab_panel_row`, `private.prepare_specimen_row`, `private.set_lab_result_auto_flag`, `private.set_lab_report_template_updated_at`, `private.set_lab_test_reference_ranges_updated_at`, `private.sync_lab_result_to_item`, `private.notify_critical_lab_result`.
- **REMOVE (separate radiology RPCs; keep only Lab category):** `public.create_imaging_exam`, `public.update_imaging_exam`, `public.list_imaging_exams`, `public.hospital_radiology_overview`, `public.save_radiology_report`, `public.delete_radiology_attachment`, `public.list_radiology_orders`, `public.start_radiology_study`, `public.create_radiology_order_catalog`, `private.prepare_imaging_exam_row`.

### 5.5 Pharmacy, stock, and prescribing

- **KEEP/CHANGE:** `public.create_pharmacy_item`, `public.receive_pharmacy_stock` (supplier text), `public.prepare_prescription`, `public.dispense_prescription_item` (after cashier payment), `public.create_pharmacy_sale` (cashier payment, stock at handover), `public.list_pharmacy_inventory`, `public.list_pharmacy_prescription_items`, `public.list_pharmacy_prescriptions`, `public.list_pharmacy_sales`, `public.check_expiring_items`, `public.create_prescription_with_items`, `public.list_prescription_medications`, `private.check_low_stock_alerts`, `private.prepare_item_row`, `private.prepare_item_batch_row`, `private.prepare_dispensation_row`, `private.prepare_stock_movement_row`, `private.prepare_prescription_row`, `private.prepare_prescription_item_row`, `private.set_doctor_print_profile_updated_at` (to `doctor_profiles`).
- **REMOVE:** `public.create_inventory_item` (duplicate of pharmacy item), `public.receive_inventory_stock`, `public.record_inventory_movement`, `public.transfer_inventory_stock`, `public.create_purchase_order`, `public.approve_purchase_order`, `public.cancel_purchase_order`, `public.receive_purchase_order`, `public.create_purchase_return`, `public.approve_purchase_return`, `public.complete_purchase_return`, `public.create_stock_request`, `public.process_stock_request`, `public.issue_stock_request`, `public.list_pharmacy_suppliers`, `public.create_prescription_with_item` (duplicate), `private.prepare_stock_location_row`, `private.prepare_stock_adjustment_row`, `private.prepare_purchase_order_row`, `private.prepare_po_line_row`, `private.prepare_goods_receipt_row`, `private.prepare_purchase_return_row`, `private.prepare_supplier_row`, `private.prepare_supplier_ledger_row`, `private.prepare_order_row`, `private.record_order_status_change`, `private.set_pharmacy_return_updated_at`, `private.set_stock_count_sheets_updated_at`, `private.set_stock_requests_updated_at`, `private.set_prescription_template_updated_at`, `private.set_prescription_version`.
- **REMOVE (controlled drug - ask owner first):** `private.get_controlled_drug_balance`, `private.log_controlled_drug_dispense`, `private.set_controlled_drug_register_updated_at`.

### 5.6 Inpatient, emergency, and nursing

- **KEEP/CHANGE:** `public.admit_patient`, `public.transfer_admission`, `public.discharge_admission`, `public.discharge_patient` (consolidate with discharge admission), `public.check_billing_clearance_for_discharge`, `public.generate_daily_bed_charges`, `public.post_inpatient_bed_charges`, `public.print_discharge_summary`, `private.prepare_inpatient_row`.
- **REMOVE (emergency triage):** `public.admit_emergency_case`, `public.admit_er_patient_to_ward`, `public.re_triage_emergency_case`, `public.start_er_treatment`.
- **REMOVE (nursing/MAR/inpatient vitals):** `public.alert_overdue_nursing_tasks`, `public.administer_medication`, `public.schedule_medication_administration`, `public.create_mar_from_dispensed_prescription`, `public.complete_nursing_task`, `public.create_nursing_handover`, `public.record_inpatient_vitals`, `private.set_inpatient_intake_output_updated_at`, `private.set_inpatient_vital_signs_updated_at`.

### 5.7 Dashboard, audit, notifications, and retention

- **KEEP/CHANGE:** `public.hospital_dashboard_overview` (role-aware), `public.list_hospital_audit_events`, `public.list_platform_audit_events`, `public.record_platform_audit_event`, `private.write_audit_event` (plain append-only audit).
- **REMOVE:** `public.refresh_all_dashboard_summaries`, `public.refresh_hospital_dashboard_summary`, `public.get_my_task_queue`, `public.create_notification`, `public.mark_notification_read`, `private.set_notifications_updated_at`, `private.set_outbox_events_updated_at`, `public.archive_partition_rows`, `public.finalize_archive_partition`, `public.list_archivable_partitions`, `audit.archive_partition_rows`, `audit.ensure_monthly_partitions`, `audit.finalize_archive_partition`, `audit.list_archivable_partitions`.

## 6. Tables, views, storage buckets, and schema rules

### 6.1 Tables to KEEP/CHANGE

Existing names are reused where they fit (`items` = medicines, `item_batches` = stock batches, `invoices` = bills, `invoice_lines` = bill items, `profiles` = users).

| Table | Decision | Changes |
|---|---|---|
| `platform.audit_events` | CHANGE | Plain append-only platform audit; no support-session/module events. |
| `audit.events` | CHANGE | Plain append-only hospital audit; no partitions/archive/auto-delete; no confidential/problem fields. |
| `public.hospitals` | CHANGE | Names EN/local, address, phones, logo, status, `has_ipd`; AF/Kabul/AFN defaults. |
| `public.profiles` | CHANGE | Fixed `role`; active; username; forced password change; no `password_hash`; no custom role linkage. |
| `public.hospital_settings` | CHANGE | Logo, calendar/print language, local names/phones; remove tax, notification prefs, lab verifier, module settings. |
| `public.hospital_counters` | CHANGE | Hospital-scoped patient/bill/appointment token counters; short speakable numbers. |
| `public.departments` | CHANGE | Simple department name; managed in admin setup. |
| `public.patients` | CHANGE | `patient_no`/`mrn`, name, father_name, phone, age or birth year, strict sex, address; remove email/blood type/merge/critical/confidential fields. |
| `public.allergies` | KEEP/CHANGE | Keep allergies; link to patient; include in checkup safety display. |
| `public.visits` | CHANGE | Patient, type `opd`/`ipd`/`emergency`, status `open`/`closed`; simple checkout/clearance ordering. |
| `public.appointments` | CHANGE | Visit, doctor, department, date, token_no, status; creation links visit/bill/token. |
| `public.walk_in_customers` | CHANGE | Name and phone for pharmacy/lab walk-in slips; no full patient record. |
| `public.charges` | CHANGE | Pending charges from prescriptions/lab orders routed to cashier; hospital-scoped. |
| `public.services` | CHANGE | Service name/price; prices managed in admin settings and read by cashier. |
| `public.invoices` | CHANGE | Logical bills: bill_no, patient or walk-in, category, total/discount/paid, status; integer minor units. |
| `public.invoice_lines` | CHANGE | Logical bill items; category, description, quantity, price, total; no insurance/tax fields. |
| `public.payments` | CHANGE | Bill, amount, cashier, time, refund flag; one partial/full payment path; no split-tender metadata. |
| `public.refunds` | CHANGE (confirm) | Keep exactly one simple admin-approved refund path; either this table or refund-flagged payments, not both. |
| `public.expenses` | CHANGE | Category, amount, date, note; simple paid state. |
| `public.expense_categories` | KEEP/CHANGE | Simple category names. |
| `public.prescriptions` | CHANGE | Visit/doctor/patient; status lifecycle; no template/versioning fields. |
| `public.prescription_items` | CHANGE | Medicine or free text, dose, frequency, days, quantity, instruction, status; auto-bill linkage. |
| `public.items` | CHANGE | Logical medicines: brand_name, generic_name, form, strength, sale_price, low_stock_level. |
| `public.item_batches` | CHANGE | Logical stock batches: medicine, quantity, expiry_date, purchase_price; block expired dispensing. |
| `public.stock_movements` | CHANGE | Simple stock in/out/handover ledger; no locations/transfers/requisitions. |
| `public.pharmacy_sales` | CHANGE | Patient or walk-in name/phone, status; payment through cashier, stock at handover. |
| `public.pharmacy_sale_items` | CHANGE | Sale lines; link medicine/batch/quantity/price. |
| `public.dispensations` | CHANGE | Prescription handover record; no MAR/controlled-drug fields. |
| `public.lab_tests` | CHANGE | Name, category `lab`/`radiology`, price, unit, normal_range; admin setup. |
| `public.lab_orders` | CHANGE | Patient or walk-in name/age/sex, status, category/referral; written result only; no specimen/attachment. |
| `public.lab_order_items` | CHANGE | Test, status, result; radiology uses same item/category and written result. |
| `public.lab_results` | CHANGE | Written result text/value, verified state; no versions/critical inbox/attachments. |
| `public.wards` | CHANGE | Ward name; admin setup; hidden when `has_ipd` is false. |
| `public.beds` | CHANGE | Ward, bed number, daily price, status. |
| `public.admissions` | CHANGE | Visit, bed, admitted_at, discharged_at, discharge_note; discharge requires cashier clearance; no bed_transfers table. |
| `public.doctor_print_profiles` | CHANGE | Reuse/replace as `doctor_profiles` (user, department, qualification EN/local, license_no, phone, fee, print settings). |

### 6.2 Tables to ADD

- `public.checkups`: visit, doctor, complaint, BP, pulse, temperature, weight, allergies, diagnosis, advice, follow_up_date. Replaces separate clinical notes/diagnoses/problems/vitals.
- `public.doctor_profiles`: user, department, qualification EN/local, license_no, phone, fee, bilingual print settings. Replaces `doctor_print_profiles` unless that name is retained.
- `public.ward_notes`: simple ward note per admission/patient/date/author; replaces nursing task/handover/MAR stack.
- No new roles/permissions/module tables. `users` in `docs/04` maps to `profiles` + Supabase Auth.
- Consider indexes/constraints required by docs: unique `(hospital_id, patient_no)`, `(hospital_id, bill_no)`, `(hospital_id, appointment/doctor/date/token_no)`, and hospital-scoped foreign keys.

### 6.3 Tables to REMOVE

All of the following are removed from migrations and code after approval (preserving them only in Git history / old database backup):

- **Audit/retention:** `audit.archive_manifest`, `audit.events_default`, `audit.retention_policies`.
- **Platform/module/security leftovers:** `platform.medicines`, `private.permission_equivalents`, `public.hospital_modules`, `public.modules`, `public.permissions`, `public.role_permissions`, `public.roles`, `public.user_roles`, `public.support_sessions`, `public.dashboard_summaries`.
- **Patient extras:** `public.patient_merges`, `public.patient_documents`, `public.clinical_documents`, `public.clinical_notes`, `public.diagnoses`, `public.problems`, `public.vitals`.
- **Prescription/EMR extras:** `public.prescription_templates`, `public.prescription_print_log`.
- **Billing/finance extras:** `public.credit_notes`, `public.cash_shifts`, `public.exchange_rates`, `public.patient_deposits`, `public.service_price_history`, `public.receipts`, `public.orders`, `public.order_status_history`.
- **Lab/Radiology extras:** `public.lab_result_versions`, `public.lab_test_panels`, `public.lab_test_panel_items`, `public.lab_test_reference_ranges`, `public.lab_report_templates`, `public.specimens`, `public.imaging_exams`, `public.radiology_reports`, `public.radiology_report_templates`, `public.radiology_attachments`.
- **Pharmacy/Inventory/Purchasing/Suppliers extras:** `public.pharmacy_dispense_batches`, `public.pharmacy_returns`, `public.pharmacy_return_lines`, `public.stock_adjustments`, `public.stock_locations`, `public.suppliers`, `public.supplier_ledger`, `public.supplier_payments`, `public.purchase_orders`, `public.po_lines`, `public.goods_receipts`, `public.grn_lines`, `public.purchase_returns`, `public.purchase_return_lines`, `public.stock_requests`, `public.stock_request_lines`, `public.stock_counts`, `public.stock_count_lines`, `public.stock_count_sheets`.
- **Controlled drugs (ask owner first):** `public.controlled_drug_register`.
- **Inpatient/emergency/nursing extras:** `public.admission_bed_stays`, `public.bed_transfers`, `public.emergency_cases`, `public.nursing_tasks`, `public.nursing_handovers`, `public.nursing_medication_administrations`, `public.inpatient_vital_signs`, `public.inpatient_intake_output`.
- **HR and notifications:** `public.staff`, `public.shifts`, `public.attendance`, `public.leave_requests`, `public.notifications`, `public.outbox_events`.

### 6.4 Views

- **REMOVE:** `public.admin_task_queue`, `public.cashier_task_queue`, `public.doctor_critical_results_inbox`, `public.doctor_task_queue`, `public.nurse_task_queue`, `public.pharmacist_task_queue`.
- **CHANGE:** `public.pharmacy_dispense_queue` becomes a simple pending-prescription/handover query if retained; otherwise remove and query directly in pharmacy code.

### 6.5 Storage buckets

- **REMOVE:** `patient-documents`, `radiology-attachments`, `cold-archives` (and all attachment/document actions, RPCs, tables, and UI).
- **ADD:** `hospital-logos` (hospital logo for print/UI; choose public vs signed URL with size/type limits when building baseline).

### 6.6 Schema/trigger/RLS rules after approval

- Follow `docs/12`: do not reset/delete old project `ptzkkbqxjampmukdmkfx`; create/confirm a new empty project; print target ref and stop if old; move old migrations out of `supabase/migrations/` and write one clean baseline from `docs/04`; apply; regenerate `src/types/database.ts`; run database tests.
- Every hospital-owned table has `hospital_id`, `created_at`, `created_by` (except `hospitals` and super-admin platform table as appropriate); RLS uses session `hospital_id`; server queries also filter by session `hospital_id`.
- Keep RLS on all hospital tables; platform tables/functions restricted to `super_admin`; never expose service-role key to client/Git.
- Remove triggers/helpers belonging only to removed tables (audit triggers for removed tables, `prepare_*` helpers, partition/archive functions, notification/outbox triggers, task-queue refresh, controlled-drug triggers unless owner keeps controlled drugs). Replace trigger helpers only for kept tables; add helpers for `checkups`, `doctor_profiles`, `ward_notes`.
- Money/stock records remain append-only where required; never hard-delete patient, clinical, bill, payment, or stock history. Cancellations/voids/refunds are state changes with audit.

## 7. Current system vs docs/11 - disagreements, gaps, and code risks

1. **Modules vs one setting.** Code has module registry, presets, `hospital_modules`, module cards, `set_hospital_modules`, module adoption/support tabs. Target: only `hospitals.has_ipd` (Clinic vs Hospital). Remove module code and tables.
2. **Roles/RBAC.** `src/lib/rbac.ts` has 13 roles; `src/lib/permissions/catalog.ts` has custom permissions and a `LEGACY_PERMISSION_MAP`; custom role UI/actions exist. Target: 9 fixed roles, one permission-key format, no custom roles. `src/lib/auth/mfa.ts` requires MFA for 7 roles; target only `super_admin`.
3. **Users/password field.** `docs/04` lists `users.password_hash`; `docs/11` keeps Supabase Auth. Do not add client-side password storage; use `profiles` + `auth.users` and fixed `role`. Clarify/record in baseline.
4. **Country/timezone/currency defaults.** `hospitalCreateSchema`, the create-hospital wizard, and DB defaults still assume other countries/UTC/USD in places. Target: `AF`, `Asia/Kabul`, `AFN`; no tax field. Audit and replace all defaults.
5. **Billing/Cashier/Services split.** Code has separate Billing, Cashier, Services pages and overlapping invoice/service actions; `createServiceAction`/`updateServiceAction` exist outside admin setup. Target: one Cashier page; prices in admin settings; one invoice/payment flow.
6. **Money extras.** Credit notes, cash shifts, exchange rates, split tender, tax, insurance, deposits, supplier payments, service price history exist. Target removes all of them except one simple admin-approved refund and one discount-with-approval path.
7. **OPD/EMR split.** Code has separate OPD and EMR pages plus clinical notes, diagnoses, problems, vitals, clinical documents/certificates/referrals, and patient critical/confidential flags. Target: one doctor OPD screen with queue/all present, checkup (`checkups`), history, prescription, tests, checkout; keep allergies only. `father_name`, `token_no`, `fee_minor` are not found in current `src` and must be added.
8. **Lab/Radiology.** Code has separate Lab and Radiology modules, specimen collection/receive/reject, verification policy, critical inbox/acknowledgment, reference ranges, panels, templates, imaging exams, attachments and storage. Target: one Lab module with `lab`/`radiology` category; written result only; no uploads/attachments/specimen chain/critical inbox.
9. **Pharmacy/Inventory/Purchasing/Suppliers.** Code has four modules with stock locations, transfers, requisitions, counts, adjustments, purchase orders, GRN, purchase returns, supplier ledger/payments, and payments at pharmacy. Target: one Pharmacy module; supplier is text; handover after cashier payment; stock reduces at handover; keep expiry/low-stock warnings and expired-dispense block.
10. **Controlled drugs.** Existing `controlled_drug_register` and related RPCs/triggers remain in schema. `docs/11` says ask owner first. Do not decide silently; audit marks REMOVE pending owner answer.
11. **Patient form/identity.** Current form uses DOB/email/blood type and maps sex silently (`listPatientsPageForUi`: `row.sex === "female" ? "F" : "M"`). Target has name, father_name, phone, age or birth year, sex, address; no silent mapping; no merge/documents/critical/confidential. `mrn` is used as patient number; decide `patient_no` naming. Stub `src/features/reception/actions.ts` uses `PatientsRepo("")` and returns empty lists; remove.
12. **Appointments.** Current appointment does not create visit, fee bill, or token; it has separate status/archiving flows. Target creation is atomic: visit + fee bill + token; supports same-day walk-in and future dates; no archive action. Token reset policy needs owner confirmation.
13. **Emergency.** Separate emergency triage case board and RPCs exist. Target removes triage board; "emergency" is only a visit type at reception.
14. **Inpatient/nursing.** Code has bed transfers, admission bed stays, emergency admission paths, nursing tasks/handovers/MAR, inpatient vitals/intake-output. Target keeps bed board/admit/transfer/discharge with `has_ipd`, simple ward notes, bed charges, and cashier clearance before discharge. `check_billing_clearance_for_discharge` exists but discharge paths are duplicated; unify. OPD checkout/stamped clearance is missing.
15. **Finance/reports.** Reports page has charts/clinical/workforce reports; finance has credit/deposit/shift/exchange/supplier actions; CSV export exists broadly. Target: finance income by source, expenses, net, outstanding, collection; no charts; CSV only for finance report. Income-by-source is missing/incomplete.
16. **Notifications/audit.** Notification feed/preferences, outbox, audit partitions/archive/cold storage, audit CSV/select filters exist. Target: no notifications/outbox; plain append-only audit with no auto-deletion/partition/archive. Keep simple audit event writes and filters.
17. **Dropdowns/no-select rule.** Current code uses `<select>` and Radix Select/DropdownMenu in `AppShell`, `ModalHost` (18 selects), legacy routes, and feature components; `src/components/ui/select.tsx` and `dropdown-menu.tsx` exist. Target: no dropdown menus anywhere; replace with visible buttons/lists/search/radio-style controls per `docs/08`; remove Radix select/dropdown packages.
18. **Mock/dead code.** `src/store/app-store.ts` contains mock state including blood bank, purchasing, suppliers, RBAC; legacy route forms/actions and duplicate HR/pharmacy/billing action files have no current UI importers or conflict with target. Remove after approval; remove `as any` shell code and dead module configs. Do not touch `info.md`.
19. **Printing/CSV.** Existing print files (`src/lib/print.ts`, `prescription-print.ts`, `clinical-document-print.ts`, `src/server/pharmacy/prescription-pdf.ts`) export CSV/print but do not meet bilingual RTL font/calendar requirements or all target templates. Add prescription, lab/radiology request/result, walk-in slip, payment receipt, OPD clearance, discharge summary; remove clinical certificate/referral printing, prescription templates/logs.
20. **Schema/types/tests/seed.** `src/types/database.ts` is stale versus migrations; tests cover removed modules and old roles/routes; `package.json` lacks the required guarded `seed` script. After approval: clean baseline from `docs/04`, regenerate types, update Vitest/Playwright/database tests, add `npm run seed` refusing to run without explicit allow flag and old-project-ref guard, create Test Hospital (IPD), Test Clinic (no IPD), one user per fixed role, sample departments/doctors/medicines/tests/ward/beds/fake patients, password from env only.
21. **RLS/server tenancy.** Some dead code bypasses hospital scope (`PatientsRepo("")`) and many old tables/RPCs rely on removed permission/module helpers. Every kept hospital query/RPC must use `hospital_id` from session; RLS must match; platform code must check `super_admin`; never put service role key in client/Git.
22. **Versioning/naming duplicates.** Duplicate/overlapping RPCs (`create_invoice`/`create_invoice_v2`, `create_prescription_with_items`/`create_prescription_with_item`, `discharge_admission`/`discharge_patient`, `create_refund`/`process_refund`/`process_refund_payment`, platform/public hospital functions) must be consolidated to one path each in the clean baseline.

## 8. Approval and next step

- **This audit changes nothing.** Owner must answer section 1 questions, approve REMOVE/ADD decisions, and provide the new empty Supabase project ref/keys before any Phase 2 work.
- After approval, follow `docs/09` in order and `docs/12` for database reset/test data. Move old repository docs to `docs/_old/` only after approval; do not edit `info.md`.
- After each module: run tests, then report what changed, what was removed, and how the owner can check it.
- No database reset/push, no deletion of code/migrations, no seed run against the old project, and no customer deployment changes until the owner confirms.

## 9. Source files checked for this audit

- Rules/specs: `AGENTS.md`, `CLAUDE.md`, `docs/01`-`docs/12`, `docs/AGENTS.md`, `docs/CLAUDE.md`, `docs/README_START_HERE.md`, `info.md` (read only).
- Routes/shell/platform: `src/app/**`, `src/app/app/[[...slug]]/page.tsx`, `src/app/home-client.tsx`, `src/app/platform/**`, `src/lib/app-routes.ts`, `src/lib/prefetch/**`, `src/lib/platform/**`, `src/components/shared/**`, `src/store/app-store.ts`.
- Actions/features: `src/app/*/actions.ts`, `src/features/**/actions.ts`, `src/features/**/ui-actions.ts`, `src/features/**/workflow-actions.ts`, `src/features/**/record-actions.ts`, `src/features/**/completion-actions.ts`, `src/features/**/requisition-actions.ts`, `src/server/**/actions.ts`, `src/lib/auth/**`, `src/lib/rbac.ts`, `src/lib/permissions/**`.
- Database: `supabase/migrations/**` (tables, functions, views, triggers, RLS, storage buckets), `src/types/database.ts`.
- Outputs: `package.json`, `docs/AUDIT.md` (this file).

