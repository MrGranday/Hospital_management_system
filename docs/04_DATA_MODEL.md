# Data model (target)
These are logical names. Reuse existing table names where they fit (for example profiles for users, items and item_batches for medicines and stock).
Add a table only if a feature in these docs needs it. All except `hospitals` and the super admin user have `hospital_id`, `created_at`, `created_by`.

- hospitals: names (English, local), address, phones, logo, status, has_ipd
- users: name (English, local), username, password_hash, role, active
- departments: name
- doctor_profiles: user, department, qualification (English, local), license_no, phone, fee, print settings
- patients: patient_no, name, father_name, phone, age or birth year, sex, address
- visits: patient, type (opd/ipd/emergency), status (open/closed)
- appointments: visit, doctor, department, date, token_no, status
- checkups: visit, doctor, complaint, BP, pulse, temperature, weight, allergies, diagnosis, advice, follow_up_date
- prescriptions / prescription_items: medicine (or free text), dose, frequency, days, quantity, instruction, status
- medicines: brand_name, generic_name, form, strength, sale_price, low_stock_level
- stock_batches: medicine, quantity, expiry_date, purchase_price
- pharmacy_sales / items: patient OR walk-in name and phone, status
- lab_tests: name, category (lab/radiology), price, unit, normal_range
- lab_orders / items: patient OR walk-in name, age, sex, status, result
- wards, beds: ward, bed number, daily price, status
- admissions: visit, bed, admitted_at, discharged_at, discharge_note
- bills / bill_items: bill_no, patient or walk-in name, category, total, discount, paid, status
- payments: bill, amount, cashier, time, refund flag
- expenses: category, amount, date, note
- audit_logs

Patient ID and bill numbers are unique per hospital and short enough to say aloud.
