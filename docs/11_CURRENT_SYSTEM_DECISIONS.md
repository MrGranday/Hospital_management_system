# Decisions for the existing system (MediCore, develop @ be1a4aa)
Stack stays: Next.js, React, TypeScript, Supabase, Zod, Vitest, Playwright.
Where this file and the old repository docs disagree, this file wins. "Implemented" in the old system report does not mean tested on a live database.

## Keep
Supabase Auth with hospital code + username; forced password change; login rate limit; RLS tenancy with `hospital_id` from the session; money as integer minor units; transactional RPCs; append-only money and stock records; simple audit log.

## Change
| Now | Target |
|---|---|
| Module registry, presets, per-module switches | One hospital setting: **Clinic** (no IPD) or **Hospital** (with IPD) |
| Custom roles, permission matrix, legacy bridge | Fixed roles with one permission key format |
| 13 roles | super_admin, hospital_admin, receptionist, doctor, cashier, pharmacist, lab_technician, ward_staff (from nurse), finance_manager (from accountant) |
| Billing + Cashier + Services pages | Cashier page; prices inside admin settings |
| OPD + EMR | One doctor screen: queue, checkup, history, prescription, tests |
| Lab + Radiology | One Lab module with category lab/radiology; written result, no file upload |
| Inventory + Purchasing + Suppliers + Pharmacy | Pharmacy: medicines, receive stock (supplier name as text), sales, expiry and low stock |
| Pharmacy takes payment; walk-in moves stock at sale | Only cashier takes payment; stock moves at handover after payment |
| Patient form: DOB, email, blood type; sex M/F | Name, father's name, phone, age or birth year, sex, address. Never silently map a sex value |
| Appointment does not create a visit | It creates the visit, fee bill and token |
| Generic module-card dashboard | One dashboard per role |
| MFA for 7 roles | Required for super_admin only |
| Defaults for other countries | AF, Asia/Kabul, AFN |

## Add (missing or incomplete)
Father's name; automatic appointment fee bill; doctor "all present patients"; bilingual doctor print settings; printable prescription and test slip; walk-in slip with bill number; OPD checkout and stamped clearance slip; automatic bills for doctor's prescriptions and lab orders (verify what exists); finance income by source; seed script.

## Remove (UI, routes, actions, RPCs, tables, tests, packages)
- Legacy routes `/patients`, `/lab`, `/staff`, `/appointments`, `/visits`, `/purchasing`, `/hr`
- HR: departments stay; staff records, shifts, attendance, leave, payroll go
- Purchase orders, goods receipts, purchase returns, supplier ledger and payments, stock locations, transfers, requisitions, stock counts
- Controlled drug register (ask the owner first: a customer may need it)
- Emergency triage board (keep "emergency" as a visit type set at reception)
- Nursing task board and medication administration records (keep a simple ward note)
- Support sessions, module adoption cards
- Credit notes, cash shifts, exchange rates, split tender, tax, insurance values (keep a simple admin-approved refund)
- Finance and report charts; clinical quality and workforce reports
- Notification preferences, dark mode, CSV exports except the finance report
- Patient merge, patient documents, radiology attachments, clinical certificates, confidential-note flag, patient "critical" status
- Audit partitioning, archive function and `cold-archives` bucket (keep a plain audit table with no auto-deletion)
- Blood bank leftovers, mock state in Zustand, dead code, `as any` shell code

Keep allergies and block dispensing of expired medicine: both protect patients.
