# Cleanup plan
Inputs: docs/11 (what to change) and docs/12 (database).

## Phase 1: Audit (change nothing)
Write `docs/AUDIT.md`: for every page, route, action, RPC and table mark KEEP, CHANGE, REMOVE or ADD, what depends on it, and anything that disagrees with docs/11. Ask the docs/12 questions. Stop for approval.

## Phase 2: Foundation
Branch and tag; new database; clean baseline; login, fixed roles, tenancy; seed script. Test that hospital A cannot read or write hospital B.

## Phase 3: One module at a time
Super admin, admin setup, reception, cashier, doctor, lab, pharmacy, IPD, finance, printing. For each: build or simplify, delete the replaced UI and code, run typecheck, lint, tests and build, check in the browser with test accounts, then stop for the owner.

## Phase 4: Verify
Run docs/10 from a fresh seed, plus: walk-in pharmacy and lab; partial payment; refund; double-click on payment; two admissions to one bed; expired medicine; each role opening another role's URL.

## Do not add
Anything not in docs/.
