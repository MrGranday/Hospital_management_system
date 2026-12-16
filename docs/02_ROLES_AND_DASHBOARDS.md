# Roles and dashboards
Creating a user with a role gives them that dashboard automatically. A user sees only their own menu. Enforce permissions on the server, not only by hiding buttons.

| Role | Dashboard shows | Can do | Cannot |
|---|---|---|---|
| Super Admin | Hospitals list, active/suspended | Register hospital with its first admin; edit; suspend; reset admin password | See patient medical data |
| Hospital Admin | Today's patients, income, occupied beds, outstanding money | Everything in own hospital; users (fixed roles only), departments, doctors, prices, wards, settings, reports; approve discounts, refunds, unpaid checkout | See other hospitals |
| Receptionist | Today's appointments, doctor queues | Register and edit patients; create, move, cancel appointments; check in; print token | Collect money, see medical notes |
| Doctor | "My patients" and "All present patients" (not checked out) | Checkup form, history, prescription, test orders, admission request, discharge note; own prescription settings | Collect money |
| Cashier | Unpaid bills, today's collection | Search by patient or bill; full or partial payment; receipt; checkout; end-of-day total | Change prices, edit medical data |
| Pharmacist | New prescriptions, waiting for payment, ready to give | Dispense; walk-in sale; add medicines and stock; low-stock and expiry lists | Collect money |
| Lab Technician | New orders, waiting for payment, in progress, done | Enter and print results; walk-in test order; maintain test list and prices | Collect money |
| Ward Staff | Bed board (free/occupied) | Admit, assign or transfer bed, release bed, simple daily note | Collect money |
| Finance Manager | Income by source, expenses, net, outstanding | Reports with date range; record expenses; export | Change medical data |
