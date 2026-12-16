# Architecture

## Modular monolith
One application, one database, one deployment. No microservices, message brokers or event sourcing.

Modules: `tenancy`, `auth`, `patients`, `appointments`, `clinical`, `pharmacy`, `lab`, `ipd`, `billing`, `finance`, `printing`.

- A module owns its tables. Other modules call its service functions, never write its tables.
- Only `billing` creates and changes bills and payments.
- "Send to pharmacy/lab/cashier" is a normal function call that saves a record with a status. The receiving dashboard lists records by status and refreshes by polling.

## Stack
Keep Next.js and Supabase. Enforce tenancy with RLS as well as server checks. A clinic is a hospital with IPD switched off.

## Tenancy
- Shared database; every hospital-owned table has `hospital_id NOT NULL`, indexed.
- `hospital_id` comes from the logged-in session only, never from the request body or URL.
- Apply the filter in one central place (middleware, global scope or row-level security).
- Uploaded files (logos) are separated by hospital.
- Required test: a user of hospital A gets "not found" for every record of hospital B.
- A suspended hospital cannot log in; its data is kept.

## Security and safety
Hashed passwords, role checks on every endpoint, input validation. Never hard-delete patients, clinical records, bills or payments; cancel or void with user, time and reason. Keep a simple audit log for those actions. Daily automatic database backup.

## Weak internet
Serve fonts and assets from the app itself, no required third-party services, and never lose a form when saving fails.
