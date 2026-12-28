# Database reset and test data

## Rule
**Do not reset, wipe or delete the existing Supabase project** (`ptzkkbqxjampmukdmkfx`). Build the new system on a new, empty project. The old one stays as the backup until the owner deletes it by hand.

## Before starting (owner answers)
1. Does the old database hold any real patient or money data? If yes or unsure, stop: a data migration plan is needed first.
2. Is any customer using the current deployment? If yes, leave that deployment untouched.

## Steps
1. Tag the repository (`before-simplify`) and work on a new branch.
2. Owner creates a new Supabase project (or a local one with Docker) and puts its keys in the local env file.
3. Before linking or pushing anything, print the target project ref. If it is the old one, stop.
4. Move old migrations out of `supabase/migrations/` (Git history keeps them). Write one clean baseline from docs/04: tables, indexes, constraints, RLS, RPCs.
5. Apply to the empty project, regenerate `src/types/database.ts`, run the database tests.
6. Never put the service role key in client code or Git.

## Test data
Write `npm run seed`. It must refuse to run unless an explicit allow flag is set and the project ref is not the old one. It creates:
- super admin
- "Test Hospital" (with IPD) and "Test Clinic" (without IPD)
- one user per role in the hospital, named like `test.reception`
- 2 departments, 2 doctors, 10 medicines (one expired, one low), 5 tests, 1 ward with 4 beds, fake patients

The password comes from an env variable, never from code. Seeded users skip forced password change. Old test accounts are not copied. Never seed a customer's system.
