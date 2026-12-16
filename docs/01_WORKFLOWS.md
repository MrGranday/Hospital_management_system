# Workflows

## Core idea
One patient has one record and one **Patient ID**. Every department works on that record. Each stay or visit is a **Visit** (OPD, IPD, or emergency) that stays open until checkout.

## Patient search (same everywhere)
One search box. Finds by name, phone number, or Patient ID. Shows name, father's name, age, sex, phone, ID, so staff can tell similar names apart.

## OPD
1. Reception searches first, then registers only if not found.
2. Reception creates an appointment: department, then doctor. An appointment fee bill is created automatically.
3. Cashier collects the fee. Patient enters the doctor's queue.
4. Doctor fills the checkup form, writes the prescription and/or orders tests.
5. Tests go to the lab automatically, medicines to the pharmacy automatically, both with bills.
6. Cashier collects. Lab performs tests; pharmacy gives medicine.
7. Lab enters results; the doctor sees them.
8. Checkout.

Walk-in appointment: same day, same screen. Future appointment: pick date; patient becomes "present" when reception checks them in.

## Walk-in customer (no registration)
**Pharmacy:** pharmacist enters customer name (phone optional), adds medicines, presses "Send to cashier". System prints a slip with bill number. Cashier searches name or bill number and collects. Pharmacist sees "Paid" and hands over medicine. Stock reduces at handover.

**Lab:** same, with name, age and sex (needed on the report).

Walk-ins are not saved as patients.

## IPD
1. Doctor requests admission, or emergency arrives.
2. Ward staff assign ward and bed. A bed holds one patient at a time.
3. Orders for tests and medicine go to lab and pharmacy as usual; bills may stay unpaid until discharge.
4. Bed charges accumulate per day.
5. Doctor writes discharge note, cashier settles, ward staff release the bed.

## Checkout
Cashier opens the visit and sees every bill: paid, partial, unpaid. Collects the balance, prints a stamped **clearance slip**, closes the visit. Closing with money still owed needs hospital admin approval and a written reason.
