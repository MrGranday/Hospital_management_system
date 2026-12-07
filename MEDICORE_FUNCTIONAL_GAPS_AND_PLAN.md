# MediCore HMS: Functional Audit, Gaps and Plan

Basis: the system report dated 2026-12-07 (branch `develop`), the owner requirements, and how real hospital systems (Bahmni, OpenMRS, OpenEMR, GNU Health, HL7 FHIR concepts) structure the same workflows.

Scope of this document: workflow, data relationships and screen design. Security and infrastructure are out of scope here (owner is handling them). Full interface translation (Dari/Pashto screens) is deferred until the system is fully developed. One exception is in scope: printed prescriptions carry a second-language text block (Pashto or Dari) that the doctor and hospital admin type themselves, see 4.5, 4.6 and section 9.

Rules from `AGENTS.md` still apply to everything below: `hospital_id` on every table, RLS and audit in the same migration, money as integer minor units plus currency, append-only finalized financial and stock records, Zod at the server boundary, never edit a merged migration, check `docs/SCOPE.md` before adding features.

Verify before building: every item here should be checked against the code. Where this document says "verify", the report was not specific enough to be sure.

---

## 1. Verdict

### 1.1 What is genuinely good (keep, do not rebuild)

| Area | Why it is good |
|---|---|
| Multi-tenant schema, RLS, audit triggers, append-only rules | Strong base, RPC-only writes |
| Platform console (hospital wizard, module toggles with reason, support sessions, lifecycle) | More mature than most HMS products |
| Hospital code + username login, MFA, forced password change | Fits the no-email model |
| Roles and staff accounts with guardrails (cannot grant what you do not hold) | Correct design |
| IPD admit and discharge (transactional, bed locking) | Real and safe |
| Inventory and purchasing (PO, approval, receive, return, supplier ledger) | Complete flow, real RPCs |
| Pharmacy stock, batches, receive, sale, dispense RPCs | Real foundation |
| HR (staff, shifts, attendance, leave) | Good for finance-lite scope |
| Audit log viewer, audit archive | Good |
| Module registry with hospital toggles and "reason for change" | The right idea, but see 2.1 |

### 1.2 What is weak (fix next)

| Area | Problem |
|---|---|
| Module independence | Registry hard-requires OPD for Lab, Radiology, Pharmacy, Inventory, Finance and Inpatient. Contradicts the owner goal |
| Order backbone | Prescription, lab, radiology each work separately. No shared status or routing view |
| Prescription | One item per prescription, no lifecycle, no print, pharmacy matches by name text |
| Pharmacy to billing | A sale or dispense creates no invoice or charge |
| Billing | Free-text prices, hardcoded AFN in the modal, no service catalog (Services page is a placeholder) |
| Encounter lifecycle | Appointment does not create a visit; no check-in; ER admit does not create an IPD admission |
| Lab | No specimen tracking, manual flag dropdown, free-form results, no print |
| Permissions | Two vocabularies (module config vs runtime). Role editor hides keys the server needs |
| Dashboards | Count cards, not role task queues |
| Dead or mock code | Blood bank, many ModalHost modals, Purchases and Suppliers pages |

### 1.3 What is missing entirely

Service catalog and price list, prescription printing, medicine master catalog, walk-in customer, one bill per visit, credit note and refund screens, cashier shift close, cashier discount control, doctor profile (qualification, contact) for printing, controlled-drug register, specimen management, results inbox, patient timeline, print templates, department stock requests, in-app notifications.

---

## 2. Critical findings and the fix for each

### 2.1 Module registry breaks independence (highest priority)

Current hard requirements:

```
opd       requires reception
lab       requires opd
radiology requires opd
pharmacy  requires opd
inventory requires opd
finance   requires opd
inpatient requires opd
```

Result: a clinic with only Reception, Pharmacy and Finance cannot be created. A pharmacy kiosk or a diagnostic center cannot be created. Presets also reflect this ("Small clinic: OPD, pharmacy").

Fix:

1. Patients become a **core capability** (any module can search or create a patient or walk-in customer). Reception module becomes only the front desk: appointments, check-in, queue, registration fee.
2. Remove all hard module-to-module requirements except true engine requirements (for example Inpatient needs beds and encounters, which are core). Convert the rest to **soft dependencies** ("Works best with").
3. Add core: patients, walk-in customers, encounters, orders, charges, invoices, payments, stock engine (items, batches, movements), documents, print templates.
4. Every module declares a **standalone mode** and a **connected mode** (section 4).
5. Replace presets with real-world profiles:

| Preset | Modules |
|---|---|
| Pharmacy only | Pharmacy |
| Diagnostic center | Reception, Lab, Radiology, Finance |
| Small clinic | Reception, OPD, Pharmacy, Finance |
| Doctor clinic | Reception, OPD, Finance |
| General hospital | OPD, Inpatient, Lab, Radiology, Pharmacy, Inventory, Finance, Reception |
| Full suite | Everything including HR |

6. Add an automated test that creates a hospital with each preset and runs the main screens and actions (no "module missing" error, no dead links).

### 2.2 No unified order and task backbone

An `orders` table exists (radiology uses `orders.kind`). Use it as the backbone and extend it (verify columns first):

- Every clinical request (medication, lab, imaging, procedure, referral, nursing task, supply request) creates an `orders` row with: patient or walk-in customer, encounter, kind, ordered_by, origin and destination department, priority, status, status history, cancel reason.
- Type-specific detail stays in its own tables (prescription_items, lab_order_items, imaging detail).
- Routing rule: if the destination module is enabled, status becomes `routed` and the order appears in that queue. If not, status becomes `external` (printable request, result can be recorded manually).
- Doctor sees one "Orders" panel per visit with live status for every order.
- Status history is append-only.

### 2.3 Permission vocabulary split

Decision: **one catalog, one vocabulary.**

- The `permissions` table is the only source of truth.
- Canonical form is the short key already used by RLS and most actions (`visits:read`, `appointments:create`, `purchasing:create`, `prescriptions:read`). Migrate the granular keys used by inpatient (`inpatient:admission:read` and similar) to the same style or register them in the catalog, but never leave a key unregistered.
- Module configs are generated from the catalog, not hand-typed.
- Add a CI test: every key used in code, RLS and module configs exists in the catalog; every catalog key is used somewhere.
- Seed the missing `purchasing:approve`. Review `billing:approve`, `billing:void`, `billing:export` (unused) and wire them into real approval rules.
- Sidebar gates must use the same key the server action requires. Fix IPD, Emergency, Nursing, Blood Bank, Pharmacy (`prescriptions:read` vs `pharmacy:read`).
- Role editor shows keys grouped by module with plain-language descriptions and an "effective access preview" for the role being edited.

### 2.4 Billing is not connected to the work

- Pharmacy sale and dispense do not create a charge or invoice.
- Lab, radiology, OPD consultation and IPD bed days do not clearly create charges.
- A `charges` table exists. Use it: every billable action writes a charge against the encounter or customer account. The invoice gathers charges. No Finance module is required for this (core billing kernel).
- One invoice per encounter by default. Hospital setting decides if each department collects at its own counter or only the cashier does.
- Finance module reads invoices through its own permission, not `billing:read` (remove the cross-module coupling, finding 15).

### 2.5 Pharmacy matches prescriptions by name text

Dispense is enabled only when the catalog name matches the prescription item. This is fragile (spelling, strength, brand).

Fix: link by ID.

- `prescription_items.medicine_id` points to the medicine (generic, strength, form).
- Pharmacy `items.medicine_id` points to the same medicine.
- Any stock item with the same `medicine_id` can fill the prescription. A different `medicine_id` is a substitution and needs a logged reason and the doctor setting "substitution allowed".
- Free-text medicine is allowed only as a flagged fallback ("not in catalog"), and the pharmacist maps it to a catalog item at dispense time.

### 2.6 Encounter lifecycle gaps

| Gap | Fix |
|---|---|
| Appointment does not create a visit | Add Check-in action on the appointment: creates visit, timestamp, queue token, optionally collects registration fee |
| Appointment update, cancel, no-show, reschedule not wired | Add all four, with reason on cancel |
| Walk-in registration | Create patient (or find existing) and visit in one step |
| Visit has no clear end | Add Finalize consultation (sign note, close orders review, set follow-up) |
| Follow-up | Doctor sets a follow-up date, which creates an appointment |
| Emergency "Admit to ward" does not create an IPD admission | Single transaction: close ER case as `admitted`, create admission, assign bed |
| ER `in_treatment` unreachable | Add Start treatment action and triage re-assessment |
| OPD lab order loses visit | Pass visit id into the lab and radiology dialogs |

### 2.7 Duplicate and dead code

- Delete `Purchases.tsx`, `Suppliers.tsx` and their routes, or make them real tabs. Fix links to missing pages (`/purchasing/suppliers/[id]`, `/edit`, `/new`, `/hr/staff/new`).
- Decide one surface for patients, lab, staff, appointments, visits, HR: the SPA. Remove or redirect the legacy server-rendered routes.
- Remove dead ModalHost modals (Point of Sale, Process Return, Receive Goods, New Purchase Return, Restock Medicine, Adjust Stock, Admit Patient to IPD, Record Expense, Add Staff Member, and the three blood bank dialogs) once real screens cover them.
- Remove `as any` in blood bank and ModalHost.
- Blood bank: hide from navigation until it has tables, RLS, RPCs and real screens (Phase 3). Mock data in production navigation is a trust problem.
- Insurance: remove "insurance" as a payment method until the module exists.
- Hide the "Monthly Payroll" KPI in HR (payroll is deferred).

---

## 3. Target architecture

### 3.1 Layers

| Layer | Always on? | Contains |
|---|---|---|
| Core | Yes | Tenant, users, roles and permissions, audit, patients, walk-in customers, encounters, orders and tasks, charges, invoices, payments, stock engine, documents, print templates, notifications inbox, module registry |
| Modules | Per hospital | Reception, OPD, Lab, Radiology, Pharmacy, Inventory and Purchasing, Finance, HR, Inpatient (with Emergency and Nursing) |
| Integrations | Automatic | Routing, auto-charge, auto-stock, result return, in-app notifications when two modules are both on |

### 3.2 Rules

1. Modules depend on the core, never on each other.
2. Foreign keys from a module table point only to core tables (patient, encounter, order, invoice, item).
3. Modules publish events (`prescription.signed`, `lab_result.verified`, `dispensing.completed`) to a core outbox. Other modules subscribe only if enabled.
4. Code checks capabilities ("can this order be routed to lab?") rather than module names.
5. Role templates and workspaces only include permissions and widgets for enabled modules.
6. Turning a module off deletes nothing. Old records stay viewable. Turning it off is blocked while it has open work, unless the admin hands it over with a reason.
7. Turning a module on works from that moment. Old `external` orders are not rerouted.

### 3.3 Standalone and connected behavior

| Module | Standalone (core only) | Connected |
|---|---|---|
| Reception | Register, appointments, check-in, queue, fee collected into core invoice | With OPD: queue feeds doctor |
| OPD | Notes, diagnoses, prescription (print only), external lab and imaging requests | With Pharmacy, Lab, Radiology: orders route and results return |
| Pharmacy | Walk-in sales, outside prescription entry (marked external), receipts | With OPD: prescription queue by patient |
| Lab | Walk-in tests, specimen, result, verify, print, receipt | With OPD: doctor orders arrive |
| Radiology | Walk-in studies, report, print | With OPD: orders arrive |
| Finance | Invoices and payments from core, manual charges, expenses, reports | With others: auto charges |
| Inventory | Items, batches, adjustments, expiry, purchasing | With Pharmacy and Lab: department stock requests |
| HR | Staff, shifts, attendance, leave | Doctor schedule can read shifts |
| Inpatient | Needs encounters and beds (core). Admissions, nursing tasks, ER | With Finance: bed days auto-charge |

---

## 4. Prescription system (full design)

This is the biggest functional gap for the doctor and pharmacy roles.

### 4.1 Lifecycle

```
draft -> signed -> partially_dispensed -> dispensed
              \-> cancelled (before any dispensing, reason required)
              \-> amended (new version; old kept)
              \-> expired (optional validity period)
```

- Signing is the act that sends it to the pharmacy. Printing never does.
- Editing after signing creates a new version with a reason. After any dispensing the original is locked.
- Every transition is in an append-only status history and audit log.

### 4.2 Tables

`prescriptions`: id, hospital_id, encounter_id, patient_id, prescriber_id, status, version, replaces_id, signed_at, valid_until, notes.

`prescription_items` (many per prescription):

| Field | Control |
|---|---|
| medicine_id | Search combobox (generic name, strength, form), not a dropdown or free text |
| brand preference | Optional |
| dose amount and unit | Number plus dropdown (tablet, ml, mg, drop, puff) |
| route | Dropdown: oral, IV, IM, SC, topical, inhaled, rectal, eye, ear |
| frequency | Dropdown with presets (once daily, BID, TID, QID, every 6 or 8 or 12 hours, at night, PRN) plus custom |
| duration | Number plus days, weeks or months |
| total quantity | Auto-calculated from dose, frequency and duration, editable |
| timing | Before food, after food, with food, empty stomach |
| PRN reason and max per day | Shown only when PRN |
| instructions | Free text, short |
| substitution allowed | Checkbox |
| start and end date | Auto from duration |
| refills | Optional |

`dispensation_items` (many per prescription item): quantity, batch, dispensed_by, dispensed_at. Remaining quantity is computed.

### 4.3 Doctor screen

- Multi-item prescription table inside the consultation, with Add medicine row.
- Medicine search combobox with generic name first, shows strength and form, flags "in stock" when Pharmacy is enabled.
- Allergy check against the patient allergies (block with override reason), duplicate-drug warning, pregnancy and age warnings later.
- Actions: Save draft, Sign, Print, Repeat last prescription, Save as template, Apply template.
- Favorites per doctor.

### 4.4 Doctor workflow (decided by owner)

Doctor patient list:

1. **My patients** is the default view: patients assigned to this doctor (today queue, admitted patients under this doctor).
2. A second control, **Search all patients**, lets the doctor find any registered patient in the hospital. Opening a patient outside the assigned list is allowed for doctors, and every chart open is written to the audit log.
3. From any opened patient the doctor can add notes, add a prescription, order lab or imaging, and view history.

Sending to pharmacy and printing are separate:

- **Signing a prescription automatically sends it to the pharmacy queue** (when Pharmacy is enabled). Nobody has to print anything for the pharmacist to see it.
- **Printing is optional.** If the patient asks for a paper or PDF copy, the doctor or reception presses Print or Download PDF. A reprint is marked "Copy".
- Orders signed by the doctor (consultation, lab, imaging, medicines) become charges on one bill automatically, so the patient does not carry paper to prove what was ordered (see 4.7 and 6.11b).

### 4.5 Doctor print profile (one-time setup per doctor)

The first time, each doctor completes a print profile (the owner calls it creating the template). The doctor or the hospital admin can edit it later in Settings, My profile. Nothing is hardcoded or machine-translated: the second-language text is typed by the doctor.

| Field | English | Second language (Pashto or Dari, typed by the doctor) |
|---|---|---|
| Doctor name with title | Required | Optional |
| Specialty or department (gynecologist, orthopedic, general physician, and so on) | Required | Optional |
| Qualifications (degrees, certificates) | Optional | Optional |
| Contact phone | Required (number, one field) | Same number shown on both sides |
| Medical license number | Optional but recommended | Same |
| Signature image and stamp image | Optional upload | Same |
| Default prescription layout | Choose one of the layouts in 4.6 | Same |
| Blocks to show (vitals, allergies, advice, follow-up date) | Toggles | Same |

Rules: if the second-language fields are empty, that side of the header is simply hidden. The system never invents or translates doctor text. A live preview with real sample data is shown while the doctor edits.

### 4.6 Prescription layout and templates

Every prescription PDF has the same four parts.

```
+-------------------------------------------------------------+
| [LOGO]    HOSPITAL NAME (large, centered)                   |
|           optional second-language hospital name            |
+-------------------------------+-----------------------------+
| LEFT: Doctor name (English)   |  RIGHT: Doctor name         |
| Specialty, qualifications     |  (Pashto/Dari, right-to-    |
| Doctor phone, license no.     |  left, same fields)         |
+-------------------------------+-----------------------------+
| Patient name | Age / Sex | Patient ID | Date and time       |
| Diagnosis                                                   |
+-------------------------------------------------------------+
| Rx                                                          |
| 1. Medicine, strength, form, dose, route, frequency,        |
|    duration, quantity, instructions                         |
| Advice / follow-up date          Doctor signature and stamp |
+-------------------------------------------------------------+
| FOOTER: hospital phone numbers | email | address            |
+-------------------------------------------------------------+
```

Header: big hospital name with logo, then the doctor block (English on one side, Pashto or Dari on the other, right-to-left). Hospital phone numbers, email and address are in the footer, as the owner specified. Assumption: English on the left and second language on the right; the template setting can swap sides.

Minimum three templates at launch (the doctor picks one, or uses their default):

| Template | Use | Content |
|---|---|---|
| 1. Standard A4 | Normal consultation | Full header, patient block, diagnosis, medicine table, advice, signature, footer |
| 2. Compact A5 (half page) | Busy OPD, few medicines | Smaller header, one-line patient block, medicine list, footer |
| 3. Detailed A4 clinical | Specialist visit | Adds vitals, allergies, investigations ordered, follow-up date, larger advice area |
| 4. Plain (for pre-printed letterhead) | Hospitals with printed stationery | No header or footer, only patient block, medicine list and doctor signature |

Do not build a free-form drawing designer first. Use fixed layouts plus text fields and show/hide toggles. It is faster, consistent, and prints reliably.

Rendering requirements:

- Generate the PDF on the server from the signed record, so a reprint is identical and marked "Copy".
- Embed an Arabic-script font with correct shaping and right-to-left support (for example Noto Naskh Arabic or Noto Sans Arabic) and test with real Pashto letters (for example ټ ډ ړ ږ ښ ڼ ې ۍ) and Dari text. Verify the chosen PDF library handles shaping and mixed English and Arabic-script text in the same line (phone numbers and drug names stay left-to-right).
- Hospital data comes from the hospital profile (4.8 settings), patient data from the record, diagnosis from the consultation, medicines from the prescription items.

### 4.7 Pharmacy side, payment and release

Prescription states in the pharmacy:

```
queued (signed, appears in pharmacy)
  -> prepared (pharmacist checks stock, prices it, charges go to the bill)
  -> paid (cashier collected, visible to pharmacy automatically)
  -> dispensed (full or partial, stock and batches updated)
```

Owner flow: the doctor orders, the patient goes to the cashier or reception, says their patient ID, phone number or name, pays, and then receives the medicine. In the system this means:

- The pharmacist can see **Paid**, **Partly paid** or **Unpaid** as a colored badge (green for paid) on every prescription and on every walk-in sale. No paper receipt is needed for the pharmacist to know the bill is paid.
- If the patient has not paid, the bill is already waiting in the cashier unpaid queue, so no paper is required for that either.
- Dispense is blocked while the bill is unpaid (setting "Require payment before release", on by default for pharmacy, lab and radiology). Emergency and inpatient care are never blocked and are billed to the admission account.
- A user with `billing:release_unpaid` (for example the pharmacy manager) can release without payment for a stated reason (credit, trusted patient). The override is audited and shows in a report.
- Partial dispensing shows prescribed, dispensed, remaining. Each dispense creates a stock movement, earliest-expiry batch first, and updates the bill if quantities change before payment.
- Substitution only for the same medicine (same strength and form) or with the doctor "substitution allowed" flag, with a logged reason.

---

## 5. Medicine catalog

Three layers.

1. **Platform medicine master** (super admin managed, read-only to hospitals): generic name (INN), strength, dosage form, route, ATC code, controlled flag. Seed from the WHO Essential Medicines List and the current Afghan national essential medicines list. Verify the current list and registration rules before treating it as authoritative.
2. **Hospital catalog** (`items` linked to `medicine_id`): brand, manufacturer, pack size, barcode, sale price, reorder level, preferred supplier, location.
3. **Batches**: supplier, batch number, expiry, quantity, cost. Stock increases only through goods receipt or an authorized stock transaction.

Behavior:

- Doctors prescribe the generic. Pharmacy stocks and dispenses brands.
- Search first. Not found: pharmacist adds a custom item flagged `unverified` for admin review or merge into the master.
- Do not preload tens of thousands of products. Start with a clean list of common medicines.

---

## 6. Screen-by-screen changes

Legend: CHANGE = replace the control, ADD = new control or screen, REMOVE = take out, FIX = bug.

### 6.1 Cross-cutting UI rules

1. **Every patient picker becomes an async search combobox** (name, MRN, phone, father name), showing age, sex and MRN in each result. Applies to Appointments, Lab order, Radiology order, Invoice, EMR, ER, IPD admit, Prescription, Pharmacy sale. Plain dropdowns break at hundreds of patients.
2. **Every medicine, service, test and supplier picker is a search combobox** with keyboard support.
3. **Provider pickers** show doctor name and specialty, filtered by availability where relevant.
4. **Currency** always comes from hospital settings. Remove hardcoded AFN, `$` and 8% tax.
5. **Every list** gets search, filters, sort, and keyset pagination with a count. Remove "loaded rows only" statistics.
6. **Every status change** that is destructive (cancel, void, reject) requires a reason.
7. **Every table row** has a clear primary action and a detail view; no dead buttons (print toast, Reorder without action).
8. **Print** is a real template for each document (section 9).
9. **Empty, loading, error and forbidden** states on every screen.

### 6.2 Patients

| Current | Change |
|---|---|
| Gender: M/F only | CHANGE to Male, Female, Other, Unknown (fix mapping where non-female becomes M) |
| Age from date of birth only | ADD "approximate age" option when DOB is unknown |
| Fields: name, DOB, gender, phone, email, blood type, address | ADD father or husband name, national ID number (tazkira or other), next of kin name and phone, occupation optional |
| No duplicate check | ADD duplicate warning before save (name + father name + age + phone), with Open existing or Create anyway with reason; link to merge |
| Stats from loaded rows | FIX compute with a server count query |
| Status always active | FIX or REMOVE the column; Admitted comes from active admission, Critical from latest triage or condition |
| Export loaded rows | CHANGE to server-side export with permission and audit |
| Drawer | ADD patient timeline tab (visits, prescriptions, labs, imaging, invoices) and allergy banner |
| Missing | ADD quick registration for emergency or unidentified patient (minimal fields, complete later) |

### 6.3 Appointments and check-in

| Current | Change |
|---|---|
| Patient dropdown | CHANGE to search combobox |
| Doctor dropdown | CHANGE to search with specialty |
| Free time input, fixed 30 minutes | CHANGE to slot picker built from doctor schedule (HR shifts if enabled, otherwise doctor working hours setting); duration by appointment type |
| Types: New Visit, Follow-up, Emergency | OK, remove Emergency (emergency does not need an appointment) |
| Week toggle does nothing | FIX build the week grid or remove the toggle |
| Summary not day-scoped | FIX |
| No status actions | ADD Check-in (creates visit and queue token), Reschedule, Cancel (reason), Mark no-show |
| RPC cap of 100 | FIX paginate by date range |
| Missing | ADD conflict warning when doctor slot is taken; ADD follow-up created from doctor consultation |

### 6.4 OPD queue and consultation

| Current | Change |
|---|---|
| Walk-in Registration | Make it create patient (or find) and visit with a queue token in one step; print token |
| Queue today only | ADD date filter and cancelled and no-show views |
| Vitals do not advance status | FIX set status to ready for doctor after vitals; support triage priority |
| Queue shows reason | ADD wait time, priority, token number, assigned doctor, and a Call next action |
| Detail panel with Rx, Labs, Notes buttons | CHANGE to a single Consultation workspace (section 6.5) |
| Permission keys mismatch | FIX per 2.3 |

### 6.5 Consultation and EMR

Doctor entry point: My patients (assigned) by default, plus Search all patients (see 4.4). Make the consultation one screen with a persistent patient banner (name, age, sex, MRN, allergies, chronic conditions, alerts) and sections:

1. Chief complaint and history.
2. Vitals (shown, with trend from previous visits).
3. Examination.
4. Diagnosis: ICD-10 search combobox (primary and secondary).
5. Orders: Prescription (4.3), Lab (6.8), Imaging (6.9), Procedure, Referral, Follow-up date, each with live status.
6. Plan and advice.
7. Sign and finalize (locks note, creates amendment rule afterwards).

EMR page changes:

| Current | Change |
|---|---|
| Select patient dropdown | CHANGE to search combobox |
| Note form visit does not follow patient | FIX |
| Note types: Consultation, Progress, Discharge, Procedure | ADD structured SOAP fields, note templates per specialty |
| No diagnosis, allergy, problem CRUD UI | ADD all three with ICD-10 search for diagnosis and problem; allergy with substance, reaction, severity |
| Confidential notes | ADD separate permission and access log |
| Export | CHANGE to a printable clinical summary |
| Missing | ADD results inbox (new lab and imaging results with critical flags and acknowledge), referral letter, medical certificate, sick leave note |

### 6.6 Emergency

| Change |
|---|
| ADD "Admit to ward" creates the IPD admission with bed selection in the same transaction |
| ADD Start treatment (`in_treatment`) and Re-triage |
| FIX Closed Today to use closed time |
| ADD quick patient registration path from the Register arrival dialog |
| ADD charge for ER service to the encounter |

### 6.7 IPD

| Current | Change |
|---|---|
| Admit here does not preselect bed | FIX |
| All available beds listed | CHANGE to filter by ward and show ward type and daily price |
| No transfer | ADD bed transfer with history |
| No bed status UI | ADD cleaning, maintenance, blocked |
| Discharge is only a summary | ADD printable discharge summary; block discharge until bill is settled or approved |
| Missing | ADD daily bed charge generated automatically to the encounter invoice |
| Gate uses `visits:read` | FIX per 2.3 |

### 6.8 Laboratory

| Current | Change |
|---|---|
| Tests entered how? (free text) | CHANGE to test catalog search with panels (CBC, LFT, RFT, lipid) and a Test catalog admin screen |
| Statuses pending, sample collected, completed, verified | ADD specimen entity: specimen ID or barcode, type, collected by and time, received, accepted or rejected (reason, request recollection), then in progress, result entered, verified, published |
| Result entry: free text result, reference range typed, Flag dropdown | CHANGE reference range and unit come from the catalog (by age and sex); flag is calculated automatically (Normal, High, Low, Critical); technician can only override with a reason |
| Entry and verify | Lab technician or lab manager can collect the sample, enter results, add notes and verify. A second verifier is NOT required by default. Add a hospital setting "Require a second person to verify" (off by default) for hospitals that want it. Keep separate permissions (`lab:update`, `lab:verify`) so the hospital can give verify to the lab manager only if it wants |
| Doctor orders tests; lab sees them as soon as the order is routed | Lab worklist shows doctor-assigned tests with priority; lab user can also edit notes and update results until verified, after verification changes are corrections with history |
| Missing | ADD corrected result with version history, repeat test, critical result acknowledgment by doctor |
| "Radiology" tab by name matching | REMOVE; radiology is its own module |
| in_progress and cancelled have no UI | ADD |
| Print | CHANGE to lab report template with technician and verifier names |
| Missing | ADD walk-in lab order (walk-in customer or patient, test selection, invoice, receipt) |
| Missing | ADD reagent stock request to Inventory |
| Missing | ADD external lab referral (test sent out, result attached) |

### 6.9 Radiology

| Current | Change |
|---|---|
| Exam name free text, modality dropdown, body part | CHANGE to exam catalog: pick modality, then exam from a dependent list; body part and prep instructions come from the catalog |
| Statuses ordered, in progress, completed, cancelled | ADD scheduled date and time, patient prepared, performed by |
| Report: findings and impression | ADD report templates by exam type, radiologist name, finalize and amend with version |
| Print is a toast | CHANGE to real report print |
| No attachments | ADD upload of report PDF or image files to private storage (no PACS viewer) |
| Metrics from limited result | FIX server counts |
| Missing | ADD walk-in study with invoice, doctor notification when finalized |

### 6.10 Pharmacy

| Current | Change |
|---|---|
| Dispense only when name text matches and stock is enough | CHANGE per 2.5 (match by medicine_id, substitution flow) |
| Sale creates no invoice | FIX create charge and receipt through core billing |
| Add Medicine: SKU, name, generic, strength, dosage form, category, unit, reorder level, requires prescription, controlled | CHANGE name and generic come from medicine master search (or custom flagged unverified); strength and form read-only when taken from master; ADD brand, manufacturer, pack size, barcode, storage condition |
| Receive Stock: medicine dropdown, batch, expiry, qty, cost, sale price | CHANGE medicine search combobox; ADD supplier (search) and invoice number; expiry as month and year picker; warn on near-expiry (under 6 months) and on sale price below cost; barcode scan |
| New Sale: search, cart, optional patient, walk-in text, payment, note | CHANGE first choice is Dispense prescription or Walk-in sale; walk-in creates a lightweight walk-in customer (name and phone both required); the sale becomes a pending bill the cashier finds by name or phone, and the pharmacist sees it turn Paid; ADD discount with approval limit, barcode scan, receipt print, hold and resume cart |
| Payment method includes insurance | REMOVE until insurance exists |
| Prescriptions tab | CHANGE per 4.7 (queued, prepared, paid, dispensed, with payment badge) |
| Reorder button | CHANGE to create a purchase request (or hide when Inventory is off) |
| Missing | ADD returns (customer return with reason and restock decision), expired and damaged write-off, near-expiry list, controlled-drug register, stock count, daily sales close |
| Suppliers tab | Keep only when Inventory or Purchasing is enabled; otherwise supplier name free field on receipt |
| Sidebar gate | FIX per 2.3 |

### 6.11 Billing

| Current | Change |
|---|---|
| Create Invoice: service type grid, free description, quantity, unit price (AFN), tax | CHANGE one line per service selected from the **service catalog** (search combobox) with price auto-filled and editable only with permission; multiple lines; discount line with reason; currency from hospital |
| Service catalog is a placeholder page | ADD the Services page: name, code, category (consultation, lab, imaging, procedure, bed, other), price, taxable, department, active, price history |
| Invoices are manual | CHANGE invoices are generated from charges (orders, dispensing, bed days). Manual invoice only for services with no source |
| Statuses draft, issued, paid, voided, credited | ADD partial and refunded as real states; show payment history |
| Collect Payment: cash, card, insurance, transfer | REMOVE insurance; ADD split payment across methods, received amount and change, exchange rate when paying in another currency |
| Void | KEEP with reason and approval rule (`billing:approve`) |
| Credit notes not exposed | ADD credit note and refund screens with approval |
| Missing | ADD deposits and advance payments for admitted patients, patient statement, daily cash close with expected versus counted cash, receipt print template |
| Print is client-side | CHANGE to server-rendered template |
| Legacy FormData action layer | REMOVE after migrating |

### 6.11b Pricing, discounts and payment collection (decided by owner)

Who sets which price:

| Price | Who edits it |
|---|---|
| Service prices (consultation, bed per day, procedures, lab and imaging tests, any hospital service) | Hospital admin, from the Services screen. Platform provides no prices |
| Medicine selling price | Pharmacy manager or pharmacy users with the pharmacy price permission, on the pharmacy item and batch |
| Cashier | Cannot change any price |

Discounts:

- Only the cashier role (and Finance Manager) can discount, through a `billing:discount` permission. Doctors, pharmacists and lab staff cannot.
- The cashier enters a percentage or a fixed amount on the invoice (whole bill or a single line) plus a reason.
- The discount is stored as its own line, never by changing the price. The patient pays the reduced total, and the discounted amount is recorded and reported (discounts given per cashier, per day, per department).
- Optional hospital setting: maximum discount percentage a cashier can give without approval. Default: no limit, but everything is audited.

Payment collection (decided by owner):

- Default: **everything is paid at the cashier**. Departments (doctor, lab, radiology, pharmacy) only create charges on the visit bill. This also applies to walk-in pharmacy and lab customers: the department creates the sale or order, the customer goes to the cashier.
- The reception desk or any user granted `billing:collect` can use the same cashier desk, so a small hospital can let the receptionist collect.
- If a hospital has no Finance module or cashier, departments can collect directly (core billing kernel), so small clinics still work.

Cashier desk screen:

| Element | Behavior |
|---|---|
| Search box | One box that finds by patient ID (MRN), name, phone number or invoice number. Walk-in customers are found by their name or phone, which is why both are required |
| Unpaid queue | List of bills waiting for payment, newest first, with department and amount, so work "goes to the cashier" automatically |
| Bill view | All unpaid lines for the visit, grouped by department (consultation, lab, imaging, medicines, bed), one total |
| Discount | Percentage or amount, with reason, only with `billing:discount` (see above) |
| Collect | Cash, card, transfer, split across methods, received amount and change, exchange rate if another currency |
| Receipt | Printed with receipt number, date and time, cashier name, signature line and a **PAID** stamp; reprints marked "Copy". The bill slip also carries the invoice number (and QR) so it can be scanned, but searching by ID, name or phone is always enough |
| After payment | Status turns green and is shown immediately in the doctor, pharmacy, lab and radiology queues. Nobody needs to show a paper receipt |

Release rules per department (hospital settings, default on for pharmacy, lab and radiology): require payment before releasing medicine, taking a sample or starting a scan. Emergency and inpatient are never blocked. Authorized override with reason is audited.

### 6.12 Finance

| Current | Change |
|---|---|
| Expense category free text | CHANGE to managed category dropdown (admin can add categories) |
| Vendor free text | CHANGE to supplier search with option to type new |
| Payment method dropdown | OK; ADD attach receipt image or PDF |
| Missing | ADD expense approval above a threshold, supplier payables screen (from supplier ledger), cash shift open and close, revenue by department and by doctor, discounts given report, AFN and USD exchange rate table |
| Invoice access needs billing:read | FIX give Finance its own read permission path |
| Reports | Keep finance-lite. Do not build chart of accounts, general ledger, trial balance or balance sheet unless a hospital asks. Offer CSV export for accountants instead |

### 6.13 Inventory and purchasing

| Current | Change |
|---|---|
| No search or filters | ADD search, category, location, status filters and sort on every tab |
| Item category free text? | CHANGE to category dropdown managed by admin |
| Supplier "blocked" collapses to inactive | FIX |
| Add Stock Location | KEEP; ADD default location per department |
| PO approval permission unseeded | FIX seed `purchasing:approve`; enforce creator is not approver |
| Missing | ADD department stock requests (Lab, Pharmacy, Nursing ask Inventory; Inventory issues, transfers, rejects or creates purchase request), stock count and variance, expiry dashboard, reorder suggestions |
| Dead Purchases and Suppliers pages | REMOVE or merge into Inventory tabs; fix missing detail pages |

### 6.14 HR

| Current | Change |
|---|---|
| Add Staff: login account dropdown | CHANGE to optional link to an account, with a Create account shortcut |
| Annual salary field | Keep optional; hide Monthly Payroll KPI |
| Missing | ADD doctor working hours and schedule that Appointments reads when HR is on |
| Parallel `/hr` routes | REMOVE |
| Missing pages | Remove links to `/hr/staff/new` or build in the SPA |

### 6.15 Settings

| Current | Change |
|---|---|
| Notifications toggles (receipts, lab ready, etc.) | ADD an actual in-app notification inbox and make the toggles drive it, or REMOVE the toggles |
| Hospital Profile | ADD logo upload, hospital name and address in a second language (optional, typed by the admin), email, several phone numbers, registration number, footer text, available prescription templates and default, print settings, working hours, payment collection policy (default cashier), optional maximum cashier discount percentage, lab policy "require second verifier" (default off) |
| Doctor profile (Settings, My profile) | ADD the doctor print profile from 4.5 (English and second-language name, specialty, qualifications, phone, license number, signature and stamp images, default template, blocks to show). Doctor or admin edits it. Printed prescriptions read from here |
| System tab | Keep |
| Missing | ADD module-specific settings (lab: require second verifier; pharmacy: FEFO strictness, controlled-drug rules; billing: approval thresholds) |

### 6.16 Roles and staff

| Change |
|---|
| Role editor: show permissions grouped by module with plain descriptions, effective access preview, and a note showing which modules are off |
| ADD per-user permission overrides on top of the role template, audited |
| ADD approval policies (for example refund above X needs a second authorized user) |
| Staff form: ADD "Reset password" visibility, last login, disabled reason |
| Keep Finance Manager as one general role. Keep one account per person |

### 6.17 Dashboards and reports

| Change |
|---|
| Replace module count cards with **role task queues**: Doctor (waiting patients, results to review, unsigned notes), Receptionist (today queue, check-ins, no-shows), Pharmacist (pending prescriptions, low stock, near expiry), Lab (samples to collect, in progress, to verify, critical), Radiology (to scan, to report), Finance (unpaid, pending approvals, cash close), Inventory (stock requests, low stock, POs to receive), Nurse (due tasks), Hospital admin (revenue, occupancy, pending orders, workload) |
| Dashboard widgets are declared by each module, shown only when the module is on and the user has permission |
| Fix report label mismatches (`checked_in` vs `checked-in`, `no_show` vs `no-show`); make one enum source in code |
| Add charts to dashboard from `dashboard_summaries` |
| Radiology section must not vanish silently on permission failure; show a message |

### 6.18 Nursing

| Change |
|---|
| Add Medication administration record fed by dispensed medication for admitted patients (given, refused, withheld, omitted with reason) |
| Task completion only from pending, add cancel, add overdue alert |
| Vitals chart, intake and output, shift handover notes |
| Register `inpatient:task:create` in the catalog |

### 6.19 Platform console

| Change |
|---|
| Fix presets and dependencies per 2.1 |
| Module change reason minimum should match server rule |
| ADD per-module standalone health check ("this hospital has Pharmacy without OPD: prescriptions will be outside-entry only") shown on the Modules tab |
| ADD medicine master and service template management (platform level) |
| Country and timezone placeholders still show EG and Cairo: change to Afghanistan defaults (AF, Asia/Kabul, AFN) |

---

## 7. New and changed data relationships

```
patients 1--* encounters(visits) 1--* orders 1--* order_status_history
walk_in_customers 1--* orders (alternative owner when no patient)
orders 1--1 prescriptions | lab_orders | imaging_orders | ...
prescriptions 1--* prescription_items *--1 medicines (platform master)
prescription_items 1--* dispensation_items *--1 item_batches *--1 items *--1 medicines
orders 1--* charges *--1 services (service catalog)
encounters 1--1 invoices 1--* invoice_lines (from charges)
lab_order_items *--1 lab_tests (catalog) 1--* lab_test_reference_ranges
lab_orders 1--* specimens *--* lab_order_items
imaging_orders *--1 imaging_exams (catalog)
departments 1--* stock_requests 1--* stock_request_lines
```

New tables to add (each with RLS, audit, indexes, `hospital_id`): `walk_in_customers`, `order_status_history`, `medicines` (platform), `prescription_versions` or `replaces_id`, `dispensation_items`, `services` (extend) and `service_price_history`, `lab_tests`, `lab_test_panels`, `lab_test_reference_ranges`, `specimens`, `imaging_exams`, `report_templates`, `stock_requests`, `stock_request_lines`, `cash_shifts`, `exchange_rates`, `invoice_discounts`, `doctor_profiles`, `prescription_templates`, `notifications`, `print_templates`, `expense_categories`, `controlled_drug_register`, `outbox_events`.

---

## 8. Cleanup list

1. Standardize permission keys (2.3) and add the CI consistency test.
2. Remove hard module dependencies (2.1).
3. Hide blood bank and insurance from navigation until real.
4. Delete dead components, routes and ModalHost modals (2.7).
5. Remove legacy server-rendered routes and the FormData action layer after SPA parity.
6. Remove `as any`.
7. Fix appointment, report and status enum label mismatches with one shared enum source.
8. Schedule the archive edge function.

---

## 9. Print system

One template engine with hospital letterhead, used by: prescription, lab report, radiology report, receipt (A4 and thermal 80 mm), invoice, patient card, queue token, discharge summary, medical certificate, referral letter, sick leave note.

Rules: rendered server-side from the saved record, includes document number and print date, marks reprints as "Copy", logs each print in audit, and uses hospital settings for name, address, phone, logo, currency and timezone. Prescriptions support a second-language (Pashto or Dari) text block with right-to-left rendering and embedded Arabic-script fonts (see 4.5 and 4.6). The text is typed by users, never machine-translated or hardcoded. The same block can later be added to other printouts. Full interface translation is deferred.

---

## 10. Phased plan

Each phase: small PRs, server permission check, Zod schema, RLS and pgTAP tests, loading/empty/error/forbidden states, and an acceptance test.

### Phase A: Foundation fixes (do first)
1. Permission catalog unification and CI check.
2. Remove hard module dependencies, move patients to core, new presets, preset test matrix.
3. Hide mock and unfinished navigation, delete dead code.
4. Currency and tax from hospital settings everywhere.
5. Global search combobox components for patient, medicine, service, supplier, provider.

Acceptance: a hospital with only Pharmacy, and one with Reception + Pharmacy + Finance, can be created and used end to end.

### Phase B: Core engines
1. Service catalog and Services page.
2. Charges to invoices, one invoice per encounter, core billing kernel independent of Finance.
3. Orders extended with routing, status history, external fallback.
4. Walk-in customer.
5. Encounter lifecycle: check-in, cancel, no-show, finalize, follow-up.
6. Cashier desk: search by patient ID, name, phone or invoice number, unpaid queue, discount, collect, PAID receipt, live paid status in department queues, release rules.

Acceptance: appointment to check-in to visit to charge to invoice to payment works with Finance on and off.

### Phase C: Prescription and pharmacy
1. Medicine master and hospital catalog link.
2. Multi-item prescription with lifecycle, templates, allergy check.
3. Doctor print profile (bilingual fields), hospital profile (logo, email, phones, address), prescription PDF with four templates and Arabic-script rendering tests.
4. Pharmacy queue by medicine_id, partial dispensing, substitution, FEFO, charge on dispense.
5. Walk-in sale with receipt and returns.
6. Controlled-drug register.

Acceptance: doctor signs, pharmacist finds by patient name, partial dispense, stock and invoice update, reprint shows Copy.

### Phase D: Lab and radiology
1. Lab test catalog, panels, reference ranges, auto flags.
2. Specimen lifecycle and rejection.
3. Verification policy, corrections, critical acknowledgment, results inbox for doctors.
4. Lab and radiology printing, walk-in orders, radiology exam catalog, attachments.

### Phase E: Inpatient and hospital operations (inpatient care is in launch scope)
1. Emergency to IPD admission in one transaction with bed selection; Start treatment and Re-triage.
2. Bed transfer, bed status, printable discharge summary, daily bed charge to the encounter invoice, discharge billing rule (settled or approved).
3. Nursing medication administration record fed from dispensed medication, shift handover, vitals chart.
4. Department stock requests and stock counts.
5. Role task dashboards, in-app notifications, report label fixes.

### Phase F: Billing and finance completion
1. Cashier discount (percentage or amount) with reason and report, credit notes and refunds with approval.
2. Deposits and advance payments, cashier shift close, split payments, exchange rates.
3. Expense categories, expense approval, supplier payables.

### Phase G: Later
Doctor revenue share (not needed at launch), blood bank (real tables and RPCs), insurance, payroll, operating theatre, FHIR export, full interface translation (Dari/Pashto screens).

---

## 11. Acceptance tests

### 11.1 Fever patient (full hospital)

1. Reception searches (duplicate check), registers, books or walks in, checks in, collects consultation fee.
2. Nurse records vitals, status advances.
3. Doctor opens consultation: banner, history, diagnosis (ICD-10), orders one lab panel, one X-ray, two medicines, signs prescription.
4. Lab collects specimen, enters results (auto flags) and verifies (second verifier only if the hospital turned that setting on), doctor gets inbox alert.
5. Radiology scans, reports, finalizes.
6. Doctor amends prescription, prints it.
7. Pharmacist sees the signed prescription, prepares it (stock checked, priced), status shows Unpaid and the bill appears in the cashier unpaid queue.
8. Patient goes to the cashier, who searches by patient ID, name or phone, sees one bill with every department charge, applies a discount if permitted, collects (split payment), prints the receipt with the PAID stamp.
9. Pharmacist sees the green Paid badge with no paper, dispenses (partial allowed), stock drops by earliest expiry.
10. Follow-up appointment already exists.
11. Admin dashboard and audit log reflect everything.

### 11.2 Exceptions

Walk-in pharmacy sale paid at the cashier by phone search, unpaid patient blocked at pharmacy, release-without-payment override with reason, emergency patient not blocked, prescription printed in each of the four templates with Pashto or Dari text, walk-in lab test, rejected specimen, patient leaves before consultation, prescription cancelled before dispensing, expired batch blocked, controlled drug logged, refund needing second approver, ER admit creating a bed, module turned off mid-day.

### 11.3 Independence profiles

Run the relevant parts of 11.1 for each preset in 2.1 (pharmacy only, diagnostic center, small clinic, doctor clinic, general hospital, full suite) plus an empty hospital. For each: every enabled screen loads, no link points to a disabled module, orders fall back to external, billing works with and without Finance.

---

## 12. Decisions

### Decided by the owner

| Topic | Decision |
|---|---|
| Payment collection | Default at the cashier. Departments only create charges. Patient finds the cashier or reception, gives patient ID, phone or name, pays. Receptionist can collect if granted permission. No cashier or Finance module: departments can collect |
| Paid status | Pharmacy (and lab, radiology) see Paid in green automatically, no paper needed. Printed receipt carries a PAID stamp and cashier name. Unpaid bills appear in the cashier queue automatically |
| Walk-in customers | Name and phone both required, so the cashier can find them |
| Doctor revenue share | Not needed at launch. Phase G |
| Doctor workflow | Assigned patients first, search all patients, notes and prescriptions, choose a template, print PDF |
| Prescription to pharmacy | Signing sends it automatically. Printing is optional |
| Prescription layout | Header: big hospital name with logo, then doctor block in English and in Pashto or Dari. Third block: patient name, age, sex (and date, ID, diagnosis). Footer: hospital phone numbers, email, address |
| Doctor print profile | Doctor types English and second-language name, specialty, qualifications once; reused on every prescription. Nothing hardcoded or auto-translated |
| Templates | At least three. This plan provides four (Standard A4, Compact A5, Detailed A4, Plain for pre-printed letterhead) |
| Lab flow | Doctor orders. Lab technician or manager takes sample, enters results, notes, verifies. No second verifier by default (setting available) |
| Inpatient care | Required at launch (Phase E) |
| Service prices | Set by the hospital admin. Platform provides no prices |
| Medicine prices | Set by pharmacy manager or pharmacy users |
| Discounts | Cashier and Finance Manager only, percentage or amount, with reason. Cashier cannot change prices |

### Assumptions made (no further questions; change in settings or code if wrong)

1. **Controlled drugs:** the owner described prescription layout rather than legal rules. Default design: a controlled flag on the medicine, a controlled-drug register entry on every dispense (patient, medicine, quantity, batch, pharmacist, time), and a list of extra required prescription fields that the hospital admin can configure without code changes. Before launch, confirm the local legal requirements and set them in that configuration.
2. **Discount approval:** no maximum by default, everything audited, with an optional maximum percentage setting that requires approval above it.
3. **Pharmacy counter:** does not collect cash by default (owner flow is pay at the cashier or reception). A hospital setting can allow pharmacy collection for sites with no cashier.
4. **Header sides:** English on the left, second language on the right (right-to-left). The template setting can swap them.
5. **Release rule:** payment is required before medicine, sample collection or scan, except for emergency and inpatient. An authorized override with a reason is allowed.
6. **Language scope:** only typed second-language text blocks on printed documents are in scope now. Full interface translation is deferred.

---

## 13. Reference systems to study

Bahmni (registration, lab, pharmacy, stock), OpenMRS (encounters, clinical history), OpenEMR (prescriptions, billing), GNU Health (hospital administration), HL7 FHIR resources (MedicationRequest, MedicationDispense, MedicationAdministration, ServiceRequest, Specimen) for naming and structure.
