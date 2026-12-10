# MediCore --- Master Product, Architecture & Redesign Blueprint

> **Purpose:** This is the canonical working brief for an AI coding
> agent, software architect, product engineer, or development team
> tasked with understanding, evaluating, redesigning, and improving
> MediCore Hospital Management System (HMS).
>
> **Important:** This document combines (1) the product requirements and
> decisions discussed with the owner, (2) architecture and workflow
> recommendations, and (3) a dated implementation snapshot from the
> system report generated on **7 December 2026**. The implementation
> snapshot is historical evidence, not proof of the current repository
> state. The codebase may have changed since then. Always inspect the
> current branch and working tree before acting.

------------------------------------------------------------------------

## 0. Instructions to the AI receiving this document

You are working on **MediCore**, a multi-tenant hospital and clinic
operating platform built by BinaryCode.tech. Your task is to make the
product coherent, operationally complete, maintainable, and suitable for
real clinics and hospitals.

### 0.1 First, understand. Do not immediately rewrite.

Before changing code:

1.  Read the repository's `AGENTS.md` and all relevant project
    documentation.
2.  Inspect the current branch, working tree, recent commits,
    migrations, tests, routes, module registry, permission catalogue,
    server actions, database RPCs, RLS policies, and actual screens.
3.  Identify changes made after the 7 December 2026 system report. Treat
    the report's gaps as **items to verify**, not automatically as
    current defects.
4.  Map each user-facing workflow to its real database-backed
    implementation. A button, modal, route, or Zustand state is not
    proof that a workflow is implemented.
5.  Distinguish clearly between:
    -   Implemented and verified
    -   Implemented but incomplete
    -   UI-only or mock
    -   Designed in schema/docs but not usable
    -   Missing
    -   Unknown / not yet inspected
6.  Produce a current-state gap analysis before making large
    architectural changes.

### 0.2 Do not rebuild from scratch without evidence

The existing product has a substantial multi-tenant database,
authentication, RLS, platform provisioning, module configuration,
billing, lab, pharmacy, inventory, inpatient, HR, and audit foundation.
The recommended direction is **targeted refactoring and workflow
completion**, not a ground-up rewrite.

Do not introduce microservices just to make the architecture look
enterprise-grade. Keep a **modular monolith** unless measured scale,
team boundaries, deployment needs, or reliability requirements justify a
service extraction.

### 0.3 Preserve the owner's product intent

The product must support different facility sizes through configuration:

-   A small clinic may enable Reception, Pharmacy, and Finance.
-   Another clinic may use only Pharmacy and Finance, while still having
    the shared patient and order infrastructure needed for walk-in
    operations.
-   A diagnostic centre may use Laboratory and/or Radiology with a
    shared patient registry and billing.
-   A full hospital may enable OPD, Emergency, IPD, Nursing, Lab,
    Radiology, Pharmacy, Inventory, Finance, HR, Blood Bank, and other
    capabilities.

The same product should be capable of serving small outpatient clinics
and full hospitals. Design the shared foundation for both now; release
and stabilize outpatient workflows first if delivery must be staged. Do
not force the first release to implement every inpatient capability.

### 0.4 Do not silently change scope or business rules

When a requirement is unclear, document the decision needed. Do not
invent clinical, legal, financial, or country-specific rules. Use
configurable policies where appropriate and clearly label assumptions.

### 0.5 Definition of quality

A feature is not complete merely because its page renders. It is
complete only when:

-   A user with the correct role and scope can perform the intended
    task.
-   The server validates the request and permission.
-   Data is persisted correctly and tenant-isolated.
-   The workflow state changes correctly.
-   Downstream departments receive the right work item or notification.
-   Financial, stock, clinical, and audit effects are correct.
-   Errors, cancellation, partial completion, and recovery are handled.
-   The UI communicates the real state and does not show fake success.
-   Tests cover the happy path, important exceptions, and authorization
    boundaries.

------------------------------------------------------------------------

# Part I --- Product Definition

## 1. Product vision

MediCore is a **configurable hospital operating platform** with shared
patient, encounter, order, and billing services, and independently
enabled department workspaces.

It should not be treated as a collection of unrelated CRUD pages. It is
the operational system connecting patients, clinical staff, diagnostics,
pharmacy, cashiering, inventory, finance, and hospital administration.

### 1.1 Core product principles

1.  **One patient identity across the hospital.** A patient should not
    be re-created because they visit another department.
2.  **One coherent care journey.** Registration, consultation,
    diagnostics, pharmacy, billing, admission, and follow-up should
    connect.
3.  **Shared services, configurable workspaces.** Modules may be enabled
    or disabled, but shared patient/order/billing foundations must not
    be duplicated.
4.  **Departments own their work.** The department that performs a
    service manages its operational workflow; shared platform services
    connect the work.
5.  **Centralized financial collection.** Departments create charges;
    authorized cashier users collect payments through a shared
    billing/payment service.
6.  **Role templates are starting points, not rigid job titles.**
    Hospitals can use a full template, restrict it, or customize it.
7.  **Individual accounts.** Every employee/user has their own login.
    Users may share a role template, never credentials.
8.  **Search-first interaction.** Find patients, doctors, medicines,
    tests, suppliers, invoices, and other large datasets by searching.
9.  **Real data, not mock success.** No production-facing workflow may
    rely on transient mock state.
10. **Progressive delivery.** Build a reliable outpatient core, then
    expand inpatient and advanced capabilities without redesigning the
    foundation.

## 2. Product boundaries and terminology

Use these terms consistently throughout code, UI, documentation, and
database design.

### 2.1 Patient, visit, encounter, order

-   **Patient:** The long-lived identity/person record. It persists
    across multiple visits.
-   **Visit:** A patient's attendance or episode at the facility, such
    as an outpatient visit or an emergency attendance.
-   **Encounter:** A specific interaction or service event within a
    visit, such as reception registration, triage, doctor consultation,
    lab collection, imaging, or nursing assessment.
-   **Order:** A request for another service or action, such as a
    laboratory test, imaging study, prescription, procedure, or
    referral.
-   **Charge:** A billable item or service obligation created from a
    service, order, procedure, or product.
-   **Invoice:** A financial document grouping one or more charges/lines
    for payment.
-   **Payment:** A collection transaction against an invoice or account
    balance.
-   **Admission:** A formal inpatient stay with ward/bed allocation and
    admission/discharge lifecycle.

A patient can have many visits. A visit can have multiple encounters. A
clinical encounter can generate multiple orders. An order may be
fulfilled later by another department. An order and a sample are not the
same thing.

### 2.2 Staff, user, provider, role

-   **Employee/staff record:** The HR identity and employment record.
-   **User account:** Authentication identity that allows a person to
    sign in.
-   **Provider profile:** Clinical/scheduling identity for a doctor or
    other provider.
-   **Role template:** A reusable starting set of permissions.
-   **Effective role:** The actual permission set assigned to a user
    after restrictions/customization.
-   **Scope:** The records, departments, queues, locations, providers,
    or operations a user is allowed to access.

A doctor is an employee (where employed by the facility) and a provider
for clinical workflows. A staff record does not have to imply a login. A
user account may exist for an external auditor or temporary authorized
user without being a hospital employee.

------------------------------------------------------------------------

# Part II --- Target Architecture

## 3. Architecture direction: modular monolith

Keep the existing Next.js + Supabase/Postgres architecture unless
current evidence demonstrates a concrete reason to change it.

Recommended logical layers:

1.  **Presentation:** department workspaces, forms, tables, dashboards,
    shared search components.
2.  **Application actions/use cases:** server actions or route handlers
    that coordinate a specific business operation.
3.  **Domain services:** patient, encounter, order, billing, pharmacy,
    lab, inventory, HR, etc.
4.  **Data access/repositories:** typed queries and database
    interaction.
5.  **Database:** Postgres tables, constraints, transactions, RPCs, RLS,
    triggers, audit.
6.  **External integrations:** SMS/email, payment gateways, insurance,
    external lab devices, government/partner APIs when actually
    required.

Prefer a clear UI → action/use case → service → repository/database
boundary. Existing code may combine some layers; improve incrementally
rather than creating empty abstractions.

### 3.1 Shared platform capabilities

These are cross-module capabilities and should not be owned exclusively
by one department UI:

-   Tenant and facility configuration
-   Patient registry and patient identity resolution
-   Visit and encounter management
-   Provider/staff directory integration
-   Appointment and queue infrastructure
-   Service catalogue and pricing
-   Order management and routing
-   Billing, invoices, payments, refunds, credit notes, and cashiering
-   Notifications and work queues
-   Document management
-   Audit and reporting foundations
-   Permission evaluation and scope enforcement
-   Search infrastructure
-   Configurable facility policies

A module being disabled should not create a second copy of a shared
capability.

### 3.2 Department workspaces

Potential workspaces/modules:

-   Reception and registration
-   Appointments and scheduling
-   OPD / outpatient
-   EMR / clinical chart
-   Emergency
-   IPD / inpatient
-   Nursing
-   Laboratory
-   Radiology
-   Pharmacy
-   Inventory and stores
-   Purchasing and suppliers
-   Billing / cashier
-   Finance
-   HR
-   Blood Bank
-   Insurance
-   Reports and analytics
-   Hospital administration / settings
-   Platform administration (separate super-admin console)

A facility may activate only the modules it needs. Do not make every
module mandatory.

### 3.3 Module activation versus shared capability

Avoid a brittle design in which Pharmacy, Lab, Radiology, Inventory, or
Finance can function only if the OPD module is enabled.

Examples:

-   A standalone pharmacy must be able to register/find a customer or
    patient, create a walk-in sale, collect payment through shared
    cashiering, and dispense.
-   A standalone lab must be able to find/register a patient, create a
    walk-in service request, collect payment/authorize credit, collect
    samples, process, verify, and publish results.
-   Finance must be able to access financial records and perform its
    authorized tasks without requiring the Reception UI.
-   The shared patient registry must remain available to authorized
    workflows even if a Reception workspace is disabled.

Represent hard dependencies only where technically and operationally
necessary. Use soft dependencies or "works best with" guidance where
modules can function independently in a reduced mode.

### 3.4 Example module presets

Keep configurable presets as starting points, not permanent constraints:

-   **Small clinic:** OPD, Reception, Pharmacy, Finance (optional Lab).
-   **Clinic with diagnostics:** OPD, Reception, Pharmacy, Lab, Finance.
-   **Diagnostic centre:** Patient Registry, Lab, Radiology (as
    selected), Billing/Cashier.
-   **General hospital:** OPD, Emergency, IPD, Nursing, Lab, Radiology,
    Pharmacy, Inventory, Finance.
-   **Full facility:** All required modules including HR, Blood Bank,
    Insurance, Reports, etc.

Do not hardcode a preset as the only valid module combination.

## 4. Multi-tenancy and platform boundary

The product is multi-tenant. Each hospital/facility is a tenant with its
own configuration, users, roles, patients, clinical records, invoices,
stock, staff, and audit events.

Non-negotiable rules:

-   Every tenant-owned business record must be tenant-scoped.
-   Tenant identity must come from the authenticated server session,
    never a client-supplied `hospital_id`.
-   RLS and server-side authorization must both enforce access.
-   A super-admin must not casually browse clinical or business data.
    Any support access must be explicit, time-limited, reason-bound, and
    audited.
-   Platform operations and hospital operations must remain separate.
-   Tenant configuration includes locale, currency, timezone, tax
    configuration, contact details, enabled modules, and other
    facility-specific settings.
-   Do not assume all facilities use the same currency, tax rules, time
    zone, date format, or price list.

The existing report describes strong tenant/RLS foundations. Verify the
current implementation and preserve working protections.

------------------------------------------------------------------------

# Part III --- Roles, Permissions, and Workspaces

## 5. Role design

The owner wants broad, usable job templates rather than a fragmented
collection of tiny roles.

Example role templates:

-   Hospital Administrator
-   Hospital Director / Manager
-   Finance Manager
-   Cashier
-   Accountant (if the hospital distinguishes it from Finance Manager)
-   Receptionist
-   Doctor
-   Nurse
-   Lab Technician
-   Lab Supervisor / Verifier
-   Radiology Technician
-   Radiologist
-   Pharmacist
-   Inventory Manager
-   Purchasing Manager
-   HR Manager
-   Auditor (read-only)
-   Emergency staff
-   Ward / IPD staff

### 5.1 Templates are starting points

Example: the **Finance Manager** template should contain the complete
normal set of finance-related capabilities. A hospital administrator
can:

1.  Assign the full template.
2.  Restrict it by removing permissions.
3.  Create a customized role from it.
4.  Add appropriate scope restrictions.

A narrow cashier profile may remain useful. Do not remove it merely
because Finance Manager is a broader template. A cashier is an
operational function; Finance Manager is a job role.

### 5.2 Individual accounts

Every staff member must have their own account if they need system
access. Two pharmacists can use the same role template but must have
separate accounts, audit attribution, and session history. Never design
shared departmental credentials.

### 5.3 Permission model: action plus scope

Permissions should represent actions, not just page visibility.

Examples of action-oriented permissions:

-   `patient.read`, `patient.create`, `patient.update`, `patient.merge`,
    `patient.archive`
-   `appointment.read`, `appointment.create`, `appointment.update`,
    `appointment.cancel`, `appointment.check_in`
-   `visit.read`, `visit.create`, `visit.close`
-   `encounter.read`, `encounter.create`, `encounter.update`,
    `encounter.sign`
-   `clinical_note.read`, `clinical_note.create`, `clinical_note.sign`,
    `clinical_note.amend`
-   `diagnosis.read`, `diagnosis.create`, `diagnosis.update`
-   `prescription.read`, `prescription.create`, `prescription.sign`,
    `prescription.cancel`
-   `lab_order.read`, `lab_order.create`, `lab_order.update`,
    `lab_order.collect`, `lab_result.enter`, `lab_result.verify`,
    `lab_result.publish`
-   `imaging_order.read`, `imaging_order.create`,
    `imaging_order.update`, `imaging_report.create`,
    `imaging_report.verify`
-   `pharmacy.read`, `pharmacy.dispense`, `pharmacy.sell`,
    `pharmacy.return`
-   `inventory.read`, `inventory.create`, `inventory.receive`,
    `inventory.transfer`, `inventory.adjust`
-   `purchase_order.read`, `purchase_order.create`,
    `purchase_order.approve`, `purchase_order.receive`,
    `purchase_order.cancel`
-   `invoice.read`, `invoice.create`, `invoice.issue`, `invoice.void`
-   `payment.read`, `payment.collect`, `payment.refund`
-   `discount.apply`, `discount.approve`
-   `expense.read`, `expense.create`, `expense.approve`, `expense.pay`
-   `hr.staff.read`, `hr.staff.create`, `hr.staff.update`
-   `hr.attendance.manage`, `hr.leave.approve`, `hr.payroll.manage`
-   `report.read`, `report.export`
-   `user.create`, `user.disable`, `user.reset_password`
-   `role.read`, `role.create`, `role.update`, `role.assign`
-   `settings.read`, `settings.update`
-   `audit.read`

These are examples of the desired semantic vocabulary, not a demand to
rename every existing key blindly. First inspect the current permission
catalogue, RLS policies, server actions, navigation gates, tests, and
migrations. Create a canonical permission registry and migrate safely.

### 5.4 Fix permission vocabulary fragmentation

The 7 December 2026 report identified a split between module-config
permission names and runtime/RLS permission names. This caused
role-editor permissions, sidebar visibility, and server-action
authorization to disagree.

Required work:

1.  Inventory every permission key in migrations, role templates, module
    registry, UI, server actions, and RLS.
2.  Define one canonical permission catalogue.
3.  Add a mapping/migration plan for old keys.
4.  Update role templates and custom-role editing.
5.  Ensure navigation gates use the same permission semantics as server
    actions.
6.  Ensure server actions and RLS remain authoritative; client-side
    filtering is not security.
7.  Add tests proving that a user granted a permission can use the
    intended operation and a user without it cannot.
8.  Include missing action permissions such as purchase-order approval
    if that action remains supported.

Do not add more roles until the permission model is coherent.

### 5.5 Scope is separate from permission

A user may have permission to read patient records but only within a
defined operational scope.

Possible scope dimensions:

-   Own patients / own provider schedule
-   Assigned department
-   Assigned ward
-   Assigned location or branch
-   Assigned queue
-   Specific facility
-   All hospital records (only where authorized)

Examples:

-   A doctor sees their own appointments and assigned patients by
    default. They may search for another hospital patient only if
    authorized by policy.
-   A lab technician sees lab work queues and patient information needed
    to perform assigned tests, not unrestricted access to all clinical
    notes.
-   A cashier can see charges and payment information required for
    collection, not unrestricted clinical details.
-   A Finance Manager may see financial records across the facility but
    does not automatically need full clinical-note access.
-   An auditor may have read-only access to authorized records and audit
    trails.

Confidential clinical notes may need separate access controls beyond
ordinary EMR read permission.

### 5.6 Role assignment workflow

Hospital admin flow:

1.  Create or select the staff/employee record.
2.  Create or select the individual login account.
3.  Choose a role template.
4.  Review the template's permissions.
5.  Keep the full template, restrict it, or customize it.
6.  Set operational scope (department, provider, ward, location, queue,
    etc.).
7.  Review the effective permission summary.
8.  Assign and audit the change.

Role-template updates must not silently alter existing users' effective
permissions. Use template versioning or snapshot semantics and an
explicit migration/review process.

### 5.7 Department workspaces

Each employee should land in a workspace relevant to their role and
permissions. A workspace is not a separate application or separate
database. It is a focused view of the same shared operational platform.

Examples:

-   Doctor: My Schedule, Waiting Queue, In Consultation, My Patients,
    Patient Search (authorized), Clinical History.
-   Receptionist: Patient Search/Register, Appointments, Check-in,
    Queue, service routing.
-   Pharmacist: Prescription Queue, Walk-in Sales, Dispensing, Medicine
    Catalogue, Stock/Batches, Returns.
-   Lab Technician: Work Queue, Sample Collection, Processing, Result
    Entry, Verification (if authorized).
-   Cashier: Unpaid Charges, Invoices, Collect Payment, Receipts,
    Refunds (if authorized), Shift Reconciliation.
-   Finance Manager: Revenue, receivables, expenses, financial reports,
    reconciliation, accounting functions that are actually implemented.
-   HR Manager: Staff, departments, contracts, shifts, attendance,
    leave, payroll (when implemented).
-   Hospital Admin: users, roles, modules, settings, operational
    overview.

Do not show empty or inaccessible navigation items as if they were
usable.

------------------------------------------------------------------------

# Part IV --- Shared Patient and Service Workflows

## 6. Patient registration and identity search

The primary reception action should be **Find or register patient**.

Search by appropriate identifiers:

-   Medical record number (MRN)
-   Patient name
-   Phone number
-   Other facility-configured identifiers

Search results must distinguish people with similar names by showing
safe identifying context such as MRN and phone suffix where permitted.
Do not use giant dropdowns for large patient lists.

Expected flow:

1.  Search for the patient.
2.  If found, open the existing patient record.
3.  If not found, register a new patient.
4.  Confirm identity and required demographics.
5.  Select the service requested (appointment, walk-in consultation,
    lab, pharmacy, etc.).
6.  If applicable, select department and preferred doctor/provider.
7.  Book an appointment or create a walk-in visit/queue entry.
8.  Route the patient to the correct workspace.

Reception may record the patient's requested doctor or service.
Reception must not make a clinical diagnosis. Clinical triage and
urgency decisions belong to authorized clinical staff.

### 6.1 Patient data quality

The current implementation report identified possible inaccuracies in
patient status, sex/gender mapping, and statistics based on only the
currently loaded subset. Verify and correct these carefully:

-   Use consistent domain enums and explicit database/UI mappings.
-   Do not derive global statistics from a paginated subset.
-   Make patient archive/deactivation semantics clear.
-   Preserve merge history and auditability when duplicate patient
    records are merged.
-   Avoid destructive duplicate handling.

## 7. Appointments and check-in

Reception should be able to:

-   Search/select patient.
-   Choose department/service.
-   Search/select doctor/provider.
-   View provider availability.
-   Book for today, tomorrow, or a future date.
-   Record patient preference where appropriate.
-   Set appointment type and priority.
-   Reschedule or cancel with reason where required.
-   Check the patient in when they arrive.
-   Convert a walk-in to a visit/queue entry.

Appointment status and visit status are separate concepts. Do not treat
an appointment as a visit automatically unless the workflow explicitly
creates the visit at booking or check-in. Define the lifecycle and test
it.

The dated report identified a broken week view, incorrect day-scoped
summary, and incomplete status actions. Verify current state.

## 8. Visit and encounter lifecycle

A visit is the episode; encounters are the individual service
interactions.

A typical outpatient flow:

1.  Patient checks in.
2.  A visit is opened or activated.
3.  Patient enters the appropriate queue.
4.  Triage/vitals are recorded if applicable.
5.  Doctor consultation occurs.
6.  Doctor creates clinical documentation and orders.
7.  Other departments fulfill the orders.
8.  Doctor reviews results and updates the plan.
9.  Visit is completed/closed according to policy.
10. Follow-up is scheduled if needed.

Do not create disconnected visit records for each department if they
belong to the same episode. At the same time, support separate walk-in
service episodes when that is the real operational model.

## 9. Doctor / OPD / EMR workspace

Doctor workspace should make the next clinical action obvious.

### 9.1 Main views

-   My Appointments
-   Waiting Queue
-   In Consultation
-   My Patients / recent patients
-   Authorized patient search
-   Follow-up list
-   Pending results / orders requiring review

### 9.2 Consultation workspace

Provide an organized clinical view:

-   Patient summary and identity
-   Allergies and alerts
-   Relevant medical history
-   Current medications
-   Previous diagnoses and problems
-   Vitals
-   Chief complaint
-   History of present illness
-   Examination
-   Assessment and diagnosis
-   Plan
-   Prescription
-   Lab orders
-   Radiology/imaging orders
-   Procedures/referrals where supported
-   Clinical notes
-   Follow-up plan
-   Print/export where permitted

The UI should not force a doctor to finish every part of a note before
placing an urgent order. Allow safe draft/save/sign workflows.

### 9.3 EMR capabilities

The dated system report said the chart and notes were real but the UI
lacked usable CRUD for diagnosis, allergy, problem, and some
prescription functions. Verify and complete:

-   Diagnosis list and encounter diagnoses
-   Problem list
-   Allergy list and reactions/severity
-   Medication history
-   Prescription creation and lifecycle
-   Clinical note creation, editing before signature, signing, and
    amendment
-   Relevant history and vitals
-   Result review and acknowledgement

Signed clinical records should not be silently overwritten. Use
amendment/correction history appropriate to the record type.

### 9.4 Prescription lifecycle

Recommended lifecycle:

`draft → signed/active → partially_dispensed → dispensed`

Other terminal or exceptional states may include `cancelled`,
`discontinued`, `expired`, or `on_hold`, according to the actual data
model and policies.

Prescription item information should support, where applicable:

-   Medicine
-   Strength and dosage form
-   Dose
-   Route
-   Frequency
-   Duration
-   Quantity
-   Refills
-   Instructions
-   Start/end dates
-   Prescribing provider
-   Status

Support prescription templates/favorites at personal, department, and
hospital level where useful. The pharmacist must record actual quantity
dispensed, not merely the prescribed quantity. Partial dispensing must
be supported.

------------------------------------------------------------------------

# Part V --- Diagnostics and Pharmacy

## 10. Laboratory workflow

The lab must support both doctor-ordered tests and walk-in requests.

### 10.1 Doctor-ordered workflow

1.  Doctor creates a lab order linked to the patient, visit, and
    clinical encounter.
2.  The order appears in the lab work queue.
3.  Lab staff identify the patient and requested tests.
4.  Sample collection is recorded.
5.  Sample is processed.
6.  Results are entered per test.
7.  Authorized staff verify results.
8.  Results are published to the patient record.
9.  Ordering provider is notified or sees the result in a
    pending-results queue.
10. Doctor reviews the result and updates the care plan.

### 10.2 Walk-in laboratory workflow

1.  Find or register the patient.
2.  Select tests from the lab catalogue.
3.  Create a walk-in service request/order.
4.  Create the appropriate charge.
5.  Cashier collects payment or records authorized credit/exemption.
6.  Lab collects the sample.
7.  Process and enter results.
8.  Verify and publish the result.

Do **not** create a fake doctor prescription or fake clinical order
merely to support a walk-in lab customer.

### 10.3 Lab data model and state

An order is not a sample. One order can contain multiple tests;
different tests may require different samples. Model these relationships
correctly.

Possible work queue states:

-   New / pending
-   Awaiting sample
-   Sample collected
-   Rejected / recollection required
-   In progress
-   Results entered / awaiting verification
-   Verified
-   Published / completed
-   Cancelled

Use the database's canonical enum values and map them consistently in
the UI. Do not display statuses that cannot be reached or omit valid
transitions.

### 10.4 Lab permissions and quality

Separate result entry from result verification where policy requires it.
Record who collected, entered, verified, and published results. Support
reference ranges, units, flags, timestamps, comments, and attachments as
required by test type. Do not claim clinical validation that the system
does not perform.

The dated report noted missing UI transitions for `in_progress` and
`cancelled`, and a lab tab whose "Radiology" label was based on name
classification rather than the actual radiology module. Verify and
resolve.

## 11. Radiology workflow

Radiology should be its own workflow, not a confusing tab inside
Laboratory.

Suggested lifecycle:

`ordered → scheduled/ready → in_progress → report_pending → completed`

Cancellation should be supported where safe and auditable.

Features:

-   Patient and order search
-   Accession number
-   Exam catalogue
-   Modality (e.g. X-ray, CT, MRI, ultrasound, etc.)
-   Body part
-   Priority
-   Clinical indication/note
-   Scheduling and work queue
-   Technician workflow
-   Image/study attachment or external imaging reference where supported
-   Radiologist findings and impression
-   Report verification/signature
-   Result publication to patient record and ordering provider
-   Print/download report

Distinguish the **radiology technician** (performs/acquires the study)
from the **radiologist** (interprets and reports). Small facilities may
assign both responsibilities to one appropriately authorized person.

Do not show a successful print action if the system only displays a
toast. Do not claim DICOM/PACS integration unless it exists.

## 12. Pharmacy workflow

Pharmacy needs two operational paths: prescriptions and walk-in sales.

### 12.1 Prescription dispensing

1.  Doctor signs prescription.
2.  Prescription appears in pharmacy queue.
3.  Pharmacist opens patient and prescription.
4.  Pharmacist checks medicine availability, batch, expiry, and
    quantity.
5.  Pharmacy creates/updates the appropriate charge or invoice line.
6.  Patient pays through central cashiering, or an authorized
    credit/exemption applies.
7.  Electronic payment clearance becomes visible to pharmacy.
8.  Pharmacist dispenses medicine.
9.  Stock movements and batch balances update.
10. Dispensed quantities and medication history are recorded.
11. Partial dispensing, substitutions (if policy allows), and
    unavailable items are handled explicitly.

### 12.2 Walk-in sale

A customer/patient may purchase eligible medicines without a doctor
prescription where legally and clinically permitted.

1.  Find/register customer/patient as required by facility policy.
2.  Search medicine catalogue.
3.  Add items and quantities.
4.  Validate stock, batch, expiry, and any prescription restrictions.
5.  Create sale/charge.
6.  Cashier collects payment or applies authorized account terms.
7.  Pharmacist releases the items.
8.  Stock and sales records update.

Restricted or prescription-only products must not be made available
through an unrestricted walk-in flow. Do not invent country-specific
medication rules; support configurable restrictions and require local
policy/legal review.

### 12.3 Medicine catalogue and inventory distinction

Use a layered model:

-   **Global medicine master:** generic/active ingredient, brand,
    strength, form, route, and standardized descriptors.
-   **Hospital formulary:** medicines activated/approved by a specific
    hospital.
-   **Hospital stock:** actual stock, locations, batches, expiry, cost,
    sale price, and movements.

Activating a medicine in a formulary does not mean the hospital has
stock.

------------------------------------------------------------------------

# Part VI --- Billing, Cashier, Finance

## 13. Centralized billing and cashiering

The owner's goal is one central point for payment rather than separate
payment collection desks in Pharmacy, Lab, and other departments. This
is the correct direction, but do not hardcode Reception as the only
place or role allowed to collect payment.

Build a **shared Billing/Cashier service** that can be surfaced in the
Reception workspace, Finance workspace, or a dedicated cashier
workspace.

### 13.1 Ownership model

-   Departments create services, orders, and charges.
-   Shared billing groups charges into invoices/accounts.
-   Authorized cashier users collect payments.
-   Payment status is electronically visible to the department.
-   Departments fulfill work according to the payment/credit/exemption
    policy.
-   Finance reviews revenue, receivables, refunds, and reconciliation.

A paper receipt must never be the source of truth for payment clearance.

### 13.2 Unified patient invoice

A single patient invoice may contain multiple line items, for example:

-   Consultation
-   Laboratory tests
-   Radiology study
-   Pharmacy medicines
-   Procedure/service fees

Do not force every department to create a separate unrelated payment
record if the facility wants unified billing. At the same time, support
separate invoices or accounts where the business workflow requires it.

### 13.3 Payment lifecycle and exceptions

Support:

-   Unpaid
-   Partially paid
-   Paid
-   Overdue / outstanding
-   Refunded / partially refunded
-   Voided
-   Credit note / adjustment
-   Discount
-   Exemption
-   Insurance / institutional payer (when implemented)
-   Authorized credit / deferred payment

Do not block emergency care solely because payment has not been
collected. Support emergency proceed-before-payment, authorized credit,
exemptions, insurance, and partial payments according to facility
policy.

### 13.4 Cashier capabilities

-   Unpaid charges and invoices
-   Search by patient, MRN, invoice number, visit, or service
-   Collect full or partial payment
-   Select payment method
-   Issue receipt
-   View payment history
-   Handle authorized refunds/credit notes
-   Apply or approve discounts based on permission
-   Shift opening/closing
-   Daily collection summary
-   Reconciliation and discrepancy handling

### 13.5 Finance Manager versus cashier

Cashier is a function/operational permission set. Finance Manager is a
broader role. A receptionist may be assigned cashier duties; a finance
employee may also operate a cashier desk. Do not tie payment collection
exclusively to Reception.

### 13.6 Finance scope and accounting honesty

The 7 December 2026 report described Finance as having a real expense
workflow and dashboard, while invoice access was coupled to
`billing:read`. It did **not** establish a complete accounting/general
ledger.

Decouple finance invoice/financial reporting access from the Billing
workspace's UI permission while preserving proper action-level
authorization.

Do not advertise "full accounting" until the system actually implements
the necessary capabilities, such as:

-   Chart of accounts
-   General ledger
-   Journal entries
-   Posting rules
-   Trial balance
-   Financial statements
-   Bank/cash reconciliation
-   Accounting periods and close
-   Receivables/payables as applicable
-   Audit trail and correction controls

Until then, describe it accurately as financial operations/expense
management/revenue overview, as supported by the real feature set.

------------------------------------------------------------------------

# Part VII --- Inventory, Procurement, HR, Inpatient

## 14. Inventory and purchasing

Inventory and purchasing must be connected but not conflated.

### 14.1 Inventory

Capabilities:

-   Item catalogue
-   Categories and units
-   Stock locations (warehouse, pharmacy, ward, clinic, etc.)
-   Batch/lot tracking
-   Expiry dates
-   Stock receipts
-   Stock transfers
-   Stock issues/consumption
-   Adjustments with reason and approval policy
-   Reorder levels
-   Low-stock alerts
-   Stock valuation where supported
-   Stock movement history
-   Search and filters

Stock changes must be traceable to a transaction. Do not allow silent
direct quantity editing.

### 14.2 Procurement

Suggested purchasing lifecycle:

`draft → pending_approval → approved → sent → partially_received → received/closed`

Cancellation/rejection must be explicit.

Capabilities:

-   Supplier directory
-   Supplier terms and contact details
-   Purchase requisition (if required)
-   Purchase order creation
-   Approval workflow
-   Goods receipt
-   Batch/expiry capture
-   Supplier invoice/ledger integration where implemented
-   Purchase returns
-   Supplier balance and reconciliation

The dated report noted a required purchase approval permission missing
from the seeded catalogue and dead/duplicated Purchases/Suppliers
surfaces. Verify current state, establish one canonical route/workspace,
and remove or repair duplicate dead surfaces.

### 14.3 Pharmacy stock and general inventory

Decide whether pharmacy stock is a specialized view of the shared
inventory engine or a separate stock domain. Avoid duplicate stock
ledgers that can disagree. Medicine batches, expiry, dispensing, and
returns may require pharmacy-specific rules, but stock movement should
reconcile with the underlying inventory model.

## 15. Human Resources

HR should cover the employee lifecycle, not just a staff table.

Potential capabilities:

-   Employee directory
-   Employee ID
-   Personal/contact information (with access controls)
-   Job title and department
-   Employment type
-   Contract and hire dates
-   Salary/compensation data
-   Staff status
-   Shifts and rosters
-   Attendance
-   Leave requests and approval
-   Payroll (only when implemented)
-   Recruitment/onboarding (later phase)
-   HR reports

Doctors and nurses may have HR employee records plus operational
provider profiles. A login account is optional for an employee who does
not use the system. HR salary/contract data must not be exposed to
ordinary department users.

## 16. Emergency, IPD, wards, beds, nursing

Design the shared foundations for full hospital operations even if the
first release focuses on outpatient workflows.

### 16.1 Emergency

-   Patient identity lookup or emergency/unknown-patient registration
-   Triage and priority
-   Emergency case record
-   Initial assessment and vital signs
-   Orders and treatment
-   Disposition: discharge, transfer, observation, admission
-   Link to formal IPD admission when admitted

The dated report identified that emergency admission could show a
patient as admitted without creating a linked inpatient admission/bed
record. This must be resolved: an admission disposition must create or
link the real admission transaction, bed assignment, and relevant
billing/clinical records. Avoid two conflicting "admitted" states.

### 16.2 IPD

-   Ward and bed management
-   Bed availability
-   Admission
-   Bed assignment and transfer
-   Admission diagnosis and care plan
-   Daily progress
-   Nursing tasks
-   Medication administration where implemented
-   Procedures and investigations
-   Discharge planning
-   Discharge summary
-   Final billing/settlement
-   Bed turnover and cleaning status where required

### 16.3 Nursing

-   Assigned ward/patient list
-   Nursing assessment
-   Vitals
-   Nursing care plan
-   Tasks and observations
-   Medication administration (when supported)
-   Handover
-   Escalation/alerts
-   Task completion and audit

Do not allow a nursing task to be marked completed unless it is in a
valid state. Enforce the transition on the server, not only in the UI.

------------------------------------------------------------------------

# Part VIII --- Other Modules and Cross-Cutting UX

## 17. Blood Bank

The 7 December 2026 report described Blood Bank as mock Zustand-only
data that disappears on reload. It must either be made real or removed
from production navigation until it is.

If implemented, scope includes:

-   Donor records and eligibility/deferment
-   Donation records
-   Blood units/bags
-   Blood group and component
-   Collection and expiry
-   Storage location
-   Reservation
-   Crossmatch/compatibility workflow where in scope
-   Issue/transfusion records
-   Reactions/adverse events
-   Discard/expiry
-   Traceability from donor to recipient
-   Audit and stock reconciliation

Blood-bank workflows are clinically high risk. Do not invent medical
compatibility rules. Implement only against approved clinical policy and
validated requirements.

## 18. Insurance and institutional payers

The dated report described Insurance as a placeholder. Treat it as a
future capability unless current code has changed.

Potential scope:

-   Payer/insurer directory
-   Policy/member data
-   Eligibility/authorization
-   Coverage rules
-   Claims
-   Claim status and rejection reasons
-   Patient co-pay/deductible
-   Institutional/contract billing
-   Receivable tracking

Do not block the core cash/credit/exemption billing model on insurance
implementation.

## 19. Services catalogue

A shared service catalogue should define billable and operational
services, including:

-   Consultation types
-   Lab tests
-   Imaging exams
-   Procedures
-   Nursing/ward services
-   Pharmacy products
-   Other facility-specific services

Each service may have a price, department owner, duration, required
resources, module association, and configurable billing rules. Do not
duplicate service names and prices across department screens.

## 20. Search-first UX

Use searchable autocomplete for large or unbounded datasets:

-   Patients
-   Doctors/providers
-   Medicines
-   Lab tests
-   Radiology exams
-   Suppliers
-   Inventory items
-   Staff
-   Invoices
-   Prescriptions
-   Appointments
-   Departments where the list is large

Use ordinary dropdowns for small, bounded enumerations:

-   Gender/sex options as configured
-   Appointment type
-   Payment method
-   Priority
-   Status
-   Employment type
-   Currency
-   Other small enums

Search results should show enough context to disambiguate records.
Provide keyboard navigation, loading states, empty states, error states,
and permission-aware results. Do not preload huge datasets into the
browser.

## 21. Dashboards, reports, notifications

Dashboards must show only data the user is authorized to see and only
metrics supported by correct queries.

Examples:

-   Reception: patients waiting, today's appointments, check-ins.
-   Doctor: queue, appointments, pending results, follow-ups.
-   Lab: samples awaiting collection, in progress, results awaiting
    verification.
-   Pharmacy: pending prescriptions, low stock, expiring batches.
-   Cashier: unpaid invoices, collections today, open shift.
-   Finance: revenue, receivables, expenses, reconciliation.
-   HR: headcount, attendance, leave.
-   Hospital Admin: facility-level operational indicators.

Do not calculate facility-wide counts from only the current page or
paginated subset. Define metric semantics and test them.

Notifications may eventually use in-app, email, SMS, or push. Do not
imply email/SMS/push delivery if only in-app notifications exist.

------------------------------------------------------------------------

# Part IX --- Data and Financial Integrity

## 22. Data integrity rules

-   Use database constraints for essential invariants.
-   Use transactions for multi-step operations that must succeed or fail
    together.
-   Use server-side validation at every write boundary.
-   Use idempotency for operations that may be retried (payments, order
    creation, stock receipt, etc.).
-   Preserve who did what and when.
-   Do not silently overwrite signed clinical notes, finalized invoices,
    payments, or stock movements.
-   Corrections should use void/reversal/amendment/credit-note
    mechanisms appropriate to the domain.
-   Store money using integer minor units plus currency code, consistent
    with the existing architecture.
-   Do not assume all tenants share one currency or tax rate.
-   Store timestamps consistently and display in the hospital's
    configured timezone.
-   Use explicit state machines and legal transitions.
-   Prevent duplicate or double processing of the same
    order/payment/receipt.
-   Use immutable audit records for sensitive actions.

## 23. Billing and stock must reconcile

Every billable service or product should have a clear financial origin.
Every inventory change should have a clear operational origin.

Examples:

-   Lab order → charge → invoice line → payment/credit → lab
    fulfillment.
-   Prescription → dispense record → pharmacy charge/invoice line →
    payment/credit → stock movement.
-   Walk-in pharmacy sale → sale lines → invoice/charge → payment →
    stock movement.
-   Purchase order → approval → goods receipt → batch/stock movement →
    supplier balance/ledger where supported.
-   Purchase return → return approval/completion → negative stock
    movement → supplier credit where supported.

Do not allow the same sale to be counted twice in revenue. Do not allow
a pharmacy sale to bypass the shared invoice/payment model if the
product claims centralized billing.

------------------------------------------------------------------------

# Part X --- Historical Implementation Snapshot (7 December 2026)

## 24. What the system report said at that time

The owner supplied a "MediCore HMS - Complete System Information" report
generated on 7 December 2026. It described the local `develop` working
tree at that time, not necessarily the current code. Use it as a
checklist for re-verification.

### 24.1 Stack recorded in the report

-   Next.js 16 App Router
-   React 19
-   TypeScript strict
-   Tailwind v4 and shadcn/ui
-   Supabase Postgres 17
-   Supabase Auth and TOTP MFA
-   Supabase Storage
-   Zustand 5
-   TanStack Query 5
-   Zod 4
-   Vitest 3
-   Playwright
-   pgTAP
-   Vercel deployment target

### 24.2 Product surfaces recorded

-   Platform console for super-admin hospital provisioning, module
    control, lifecycle, administrators, audit, and support sessions.
-   Hospital SPA shell under `/app/*`.
-   Legacy/server-rendered routes duplicating parts of the SPA.
-   Auth screens for login, MFA, and forced password change.

The report identified duplicate route surfaces as a maintenance risk.
Verify whether a single canonical route architecture has since been
adopted.

### 24.3 Foundational capabilities reported as substantially implemented

-   Multi-tenant schema and RLS
-   Platform provisioning and hospital lifecycle
-   Authentication, MFA, forced password change
-   Patient registration/listing
-   Appointment and visit foundations
-   OPD queue and vitals
-   EMR chart and notes (partial)
-   Emergency triage and IPD admissions/discharge (partial integration)
-   Billing invoices/payments/void
-   Pharmacy catalogue, stock, prescriptions, and sales (partial
    integration)
-   Lab orders/results/verification (partial transitions)
-   Radiology orders/reports (partial)
-   Inventory, purchasing, suppliers, receipts, and returns (partial UI)
-   Finance expenses and overview
-   HR staff, attendance, shifts, and leave
-   Reports
-   Settings
-   Roles and staff accounts
-   Activity/audit log
-   Archive workflow (deployed but unscheduled)

### 24.4 Critical gaps reported then

1.  Permission vocabulary split between module configuration and
    runtime/RLS.
2.  Blood Bank mock-only and not persistent.
3.  Dead/mock clinical and financial modals, including
    POS/return/restock/stock adjustment/IPD admission and blood-bank
    dialogs.
4.  Emergency admission not linked to a formal IPD admission.
5.  Archive worker deployed but not scheduled.
6.  Navigation permission gates inconsistent with server-side
    permissions.

### 24.5 High-priority gaps reported then

1.  Purchases and Suppliers duplicate/dead surfaces; some links pointed
    to missing routes.
2.  Purchase approval permission required but not seeded.
3.  Appointment week view and day summary issues; status actions
    incomplete.
4.  OPD lab order lost visit linkage.
5.  Patient status/sex mapping/statistics inaccuracies.
6.  EMR UI missing diagnosis, allergy, problem, and prescription CRUD.
7.  Confidential clinical notes lacked separate access restrictions.
8.  Inventory tables lacked search/filter.
9.  Finance invoice access depended on Billing read permission.
10. Report status labels could differ from database values.
11. Some `as any` usage remained in Blood Bank and selected modal
    handlers.
12. Some purchasing/HR routes were missing.

### 24.6 Medium gaps reported then

1.  Duplicate SPA and server-rendered routes could drift.
2.  Lab `in_progress` and `cancelled` transitions had no UI.
3.  Radiology print action only showed a toast; attachments absent.
4.  Nursing task completion did not enforce pending state.
5.  Emergency "Closed Today" metric used arrival time.
6.  Blood donor blocked status was unreachable; transfusion expiry
    filtering incomplete.
7.  Some modal types were dead.
8.  Platform module change reason validation needed server-side
    enforcement.
9.  Dashboard was count-only, with no charts.
10. Insurance and Services were placeholders.

### 24.7 Test and deployment state recorded then

The report recorded successful typecheck, lint, 258 Vitest tests, and
production build at its last verification. Local pgTAP was unavailable
in that environment. Vercel was the deployment target; Supabase
migrations through `20261206060000` were reported applied remotely. The
archive Edge Function was deployed but had no production schedule.

These are historical details. Re-run all relevant checks against the
current repository and environment. Never claim tests pass based only on
this report.

------------------------------------------------------------------------

# Part XI --- Prioritization and Delivery Plan

## 25. Recommended order of work

Do not attempt to perfect every module simultaneously. Work in
dependency order.

### Phase 0 --- Current-state audit and functional blueprint

Deliverables:

-   Current repository/working-tree assessment
-   Route and module inventory
-   Database entity/relationship review
-   Canonical permission inventory
-   Role-template matrix
-   Module dependency matrix
-   End-to-end workflow maps
-   Mock/dead/partial feature inventory
-   Data integrity and integration gap list
-   Prioritized backlog with acceptance criteria

No major rewrite before this is complete.

### Phase 1 --- Shared foundations

Prioritize:

1.  Canonical permission registry and migration.
2.  Permission + scope enforcement consistency across UI, server
    actions, and RLS.
3.  Patient identity and search.
4.  Visit/encounter linkage and lifecycle.
5.  Shared order and charge model.
6.  Shared billing/cashier service.
7.  Shared service catalogue and pricing rules.
8.  Consistent route architecture and module registry.
9.  Workflow/audit conventions.

This phase fixes the foundation that all modules depend on.

### Phase 2 --- Outpatient end-to-end journey

Deliver a fully working flow:

1.  Find/register patient.
2.  Book appointment or create walk-in visit.
3.  Check-in and queue.
4.  Triage/vitals where applicable.
5.  Doctor consultation.
6.  Diagnosis/clinical note/prescription.
7.  Lab/radiology order.
8.  Lab/radiology fulfilment and verification.
9.  Doctor reviews results.
10. Pharmacy dispenses prescription.
11. Central cashier collects payment.
12. Visit closure/follow-up.

Also support walk-in lab and pharmacy flows without requiring fake OPD
prescriptions.

### Phase 3 --- Inventory and procurement integration

-   Searchable item catalogue
-   Batch/expiry
-   Stock movements
-   Pharmacy stock reconciliation
-   Supplier and purchase order lifecycle
-   Approval permissions
-   Goods receipt and returns
-   Financial/supplier ledger integration where in scope

### Phase 4 --- Emergency and inpatient coherence

-   Emergency to admission linkage
-   Bed/ward management
-   IPD admission/transfer/discharge
-   Nursing workflows
-   Medication administration if in scope
-   Inpatient billing and discharge settlement

### Phase 5 --- HR, finance depth, and advanced modules

-   HR lifecycle completion
-   Finance/invoice decoupling
-   Accounting only if explicitly scoped
-   Blood Bank only with validated clinical requirements
-   Insurance and institutional payers
-   Advanced reports and integrations

### Phase 6 --- Operational hardening

-   Automated archive schedule and restore/retrieval verification
-   Observability and operational alerts
-   Performance/load testing
-   Backup/restore drills
-   Browser-authenticated QA
-   Tenant-isolation tests
-   Disaster recovery and deployment runbooks
-   Production support and data migration plans

## 26. Do not prioritize by number of screens

Prioritize by **complete business journeys**. A single complete patient
journey is more valuable than ten visually polished pages that do not
exchange data.

For every workflow, identify:

-   Trigger
-   Actor
-   Preconditions
-   Input data
-   Business rules
-   State transitions
-   Database writes
-   Downstream effects
-   Permissions and scope
-   Audit events
-   Failure/retry behavior
-   Completion criteria

------------------------------------------------------------------------

# Part XII --- Acceptance Criteria

## 27. Global acceptance criteria

A redesign is acceptable only if:

-   Existing tenant data is preserved.
-   Existing working features are not casually removed.
-   Each tenant's data remains isolated.
-   Permissions are consistent between navigation, server actions, and
    RLS.
-   Users have individual accounts and correct workspace/scope.
-   Module enablement does not break shared capabilities.
-   No production-facing feature uses mock-only data.
-   Patient/visit/encounter/order/charge/invoice relationships are
    coherent.
-   Department workflows are connected end-to-end.
-   Central cashiering is usable by authorized staff outside Reception.
-   Partial payments, credit, exemptions, and emergency exceptions are
    supported as configured.
-   Search is usable for large datasets.
-   State transitions are validated on the server.
-   Sensitive writes are audited.
-   Financial and stock corrections are traceable.
-   UI status labels match database states.
-   Tests cover success, failure, retries, authorization, and tenant
    boundaries.
-   Documentation reflects actual implementation, not aspirational
    features.

## 28. Example acceptance criteria: patient registration and routing

-   Given an existing patient, searching by MRN/name/phone returns the
    correct record without creating a duplicate.
-   Given no matching patient, an authorized receptionist can register a
    patient.
-   Given a patient requesting a specific doctor, the receptionist can
    search and select that provider if available.
-   Given a walk-in request, the system can create the appropriate
    visit/service queue without requiring an appointment.
-   The receptionist cannot create diagnoses or sign clinical notes.
-   Every new patient and visit is tenant-scoped and audited.

## 29. Example acceptance criteria: lab

-   A doctor order appears in the lab queue with patient, visit,
    ordering provider, tests, and priority.
-   Lab staff can record collection separately from order creation.
-   Multiple tests and samples are represented correctly.
-   Result entry and verification are distinct where configured.
-   A walk-in lab request can be created without a doctor prescription.
-   The charge is visible to cashiering.
-   Payment/credit clearance is visible to lab staff.
-   Verified results are linked to the correct patient and visit and
    visible to authorized clinicians.
-   Invalid state transitions are rejected server-side.

## 30. Example acceptance criteria: pharmacy and cashier

-   A signed prescription appears in the pharmacy queue.
-   Pharmacist sees actual available stock and valid batches.
-   Pharmacist can partially dispense where permitted.
-   The pharmacy charge appears in shared billing.
-   Cashier can collect payment from the cashier workspace or Reception
    workspace.
-   Pharmacy sees electronic payment clearance.
-   Dispensing records actual quantities and stock movements.
-   Walk-in sale supports only eligible items under configured policy.
-   Sales, invoices, payments, and stock reconcile without double
    counting.

## 31. Example acceptance criteria: roles and permissions

-   Hospital admin can select a Finance Manager template.
-   Admin can assign the full template or create a restricted/custom
    effective role.
-   Each employee has a unique login.
-   A role update does not silently change all existing users unless an
    explicit migration is approved.
-   A user sees only permitted workspace navigation.
-   A direct server action call without permission is rejected.
-   RLS prevents unauthorized database reads/writes even if the UI is
    bypassed.
-   Scope rules restrict access to assigned departments/queues/records.

------------------------------------------------------------------------

# Part XIII --- Engineering Rules for AI Agents

## 32. Working rules

1.  Read project instructions before editing.
2.  Inspect the actual current code; never rely only on this document.
3.  Preserve uncommitted owner changes. Never reset, discard, overwrite,
    or stage unrelated work.
4.  Do not edit owner-maintained backlog files such as `info.md` unless
    explicitly requested.
5.  Do not apply production migrations or deploy without explicit
    authorization.
6.  Do not commit or push unless explicitly asked.
7.  Do not invent environment variables, credentials, APIs, external
    integrations, or production state.
8.  Do not place secrets or patient data in logs, local storage, URLs,
    or client-visible error messages.
9.  Avoid `any`; use generated database types and validated domain
    types.
10. Do not add mock data as a substitute for a real implementation.
11. Do not create duplicate routes or duplicate business logic.
12. Do not bypass RLS or use service-role credentials in ordinary
    request paths.
13. Use transactions for multi-record operations.
14. Use idempotency where retries can duplicate financial or stock
    effects.
15. Add or update tests with every meaningful behavior change.
16. Keep user-facing language understandable to hospital staff.
17. Do not expose technical implementation details to ordinary clinical
    users.
18. Document unresolved policy questions instead of inventing answers.

## 33. Required workflow for each engineering task

For each feature or redesign task:

1.  **Inspect:** Identify existing screens, actions, services, tables,
    RPCs, RLS, permissions, tests, and documentation.
2.  **State the gap:** Explain what is currently real, partial, mock,
    missing, or unknown.
3.  **Design:** Define the workflow, data relationships, state
    transitions, permissions, scope, audit, and exception handling.
4.  **Plan:** Break work into small, reviewable steps. Identify
    migrations and backward compatibility.
5.  **Implement:** Follow project architecture and conventions.
6.  **Test:** Add unit, integration/database, and E2E tests as
    appropriate.
7.  **Verify:** Run lint, typecheck, tests, and production build. Run DB
    tests when environment permits.
8.  **Review:** Check tenant isolation, permissions, financial/stock
    integrity, empty/error/loading states, accessibility, and
    regressions.
9.  **Document:** Update relevant docs and state what remains
    incomplete.
10. **Report:** Summarize changed files, migrations, tests run, test
    results, risks, and next work.

Do not claim completion if only the UI is implemented.

## 34. Required design artifacts

Maintain these artifacts as the redesign progresses:

-   Product scope and module catalogue
-   Shared domain model / ERD
-   Module dependency matrix
-   Role-template and permission matrix
-   Scope/access matrix
-   Patient lifecycle diagram
-   OPD workflow
-   Lab workflow
-   Radiology workflow
-   Pharmacy workflow
-   Billing/cashier workflow
-   Inventory/procurement workflow
-   Emergency/IPD workflow
-   HR workflow
-   State transition tables
-   Data migration and compatibility plan
-   Prioritized implementation backlog
-   Test strategy and acceptance criteria

------------------------------------------------------------------------

# Part XIV --- Key Product Decisions and Non-Decisions

## 35. Decisions already established

The following represent the direction agreed in the product discussion:

1.  MediCore should support both small outpatient clinics and full
    hospitals within one product.
2.  The shared foundation should be designed for both, while outpatient
    workflows can be stabilized and released first.
3.  Keep a modular monolith; do not introduce microservices without a
    measured reason.
4.  Keep shared patient, visit/encounter, order, and billing
    capabilities independent of a specific department UI.
5.  Departments should create and fulfil their own orders/services.
6.  Use central cashiering through a shared billing/payment service; do
    not force Reception to be the only cashier.
7.  Support walk-in lab and pharmacy workflows without fake doctor
    prescriptions.
8.  Use broad role templates that hospitals can restrict or customize.
9.  Every employee/user must have an individual account.
10. Permissions and scope must be separate.
11. Use search-first selection for large datasets and dropdowns for
    small fixed enums.
12. Do not rebuild the whole system from scratch without evidence.
13. Do not call the current Finance module full accounting unless the
    accounting engine is actually implemented.
14. Do not expose mock-only functionality as production-ready.
15. Build complete workflows rather than disconnected screens.

## 36. Decisions that still require owner or clinical/business confirmation

Do not assume answers to these without checking the owner or approved
facility policy:

-   Whether a visit is created at appointment booking or only at
    check-in.
-   Whether invoices are unified per visit, per service, per patient
    account, or configurable.
-   Which services require prepayment versus credit/exemption.
-   Which medicine categories can be sold without prescription in each
    deployment country.
-   Whether a single person may hold multiple roles and how effective
    permissions are combined.
-   Whether facilities need multiple branches/locations under one tenant
    in the first release.
-   Whether pharmacy inventory is a view of shared inventory or a
    distinct but reconciled stock domain.
-   Which clinical note types require extra confidentiality controls.
-   Which lab result types require a second verifier.
-   Whether Blood Bank is in the first commercial release.
-   Whether insurance, claims, and institutional billing are near-term
    requirements.
-   Whether a full general ledger/accounting module is in scope.
-   Which integrations (SMS, email, payment gateway, PACS/DICOM, lab
    devices, external APIs) are required and funded.
-   Country-specific privacy, retention, prescribing, billing, and
    clinical rules.

------------------------------------------------------------------------

# Part XV --- Final Direction

## 37. What MediCore should become

MediCore should become a configurable hospital operating platform where:

-   A patient has one reliable identity.
-   Visits and encounters describe the patient's journey.
-   Clinical staff document care and create orders.
-   Lab, Radiology, Pharmacy, Nursing, and other departments receive and
    fulfil their work.
-   Charges flow into shared billing.
-   Authorized cashier staff collect payment centrally.
-   Inventory and procurement reflect real stock movements.
-   Finance sees accurate financial activity.
-   HR manages employees and workforce operations.
-   Administrators configure modules, roles, and operational scope.
-   Every important action is permission-checked, tenant-isolated,
    traceable, and tested.

The biggest risk is not that the existing stack is wrong. The biggest
risk is **workflow fragmentation**: screens and modules that appear to
work but do not share complete, reliable business transactions.

The correct strategy is to preserve the sound foundations, standardize
permissions and shared domain services, connect the patient journey
end-to-end, and then expand module depth in a controlled order.

**Start with a current-state audit and a functional blueprint. Then
implement the shared foundations and one complete outpatient journey. Do
not begin by redesigning every page or rewriting the whole codebase.**
