# Instructions for the AI agent

## Product
A **simple** hospital and clinic management system for Afghanistan. Multi-tenant: a super admin registers hospitals; each hospital's data is fully separate. Users are non-technical staff.

## The one rule
If a feature, field, page, table or role is not described in `docs/`, it is a candidate for removal. If it is described but missing, add it. When unsure, ask the owner. Never guess.

## Read before working
| File | Content |
|---|---|
| docs/01_WORKFLOWS.md | How patients and money move |
| docs/02_ROLES_AND_DASHBOARDS.md | Who sees and does what |
| docs/03_ARCHITECTURE.md | Modular monolith, tenancy, security |
| docs/04_DATA_MODEL.md | The only tables needed |
| docs/05_BILLING_AND_FINANCE.md | Money rules |
| docs/06_PRINT_TEMPLATES.md | Prescription, lab, receipts |
| docs/07_CODING_STANDARDS.md | How to write code |
| docs/08_UI_RULES.md | Screen rules |
| docs/09_CLEANUP_PLAN.md | How to change the existing system safely |
| docs/10_DEMO_GUIDE.md | Acceptance test and demo script |
| docs/11_CURRENT_SYSTEM_DECISIONS.md | Keep, change, add, remove in the existing code |
| docs/12_DATABASE_RESET_AND_TEST_DATA.md | New database and test accounts |

Old repository docs (SCOPE, ARCHITECTURE, DATABASE, RBAC, ROADMAP and others) describe the complex system. Do not follow them. After audit approval move them to `docs/_old/`. Do not edit `info.md`.

## Branch rule
Always work on the `HMS-update` branch (created from `develop`). Read all MD files in `docs/` before starting. Every AI agent works on `HMS-update`, merges into `HMS-update`, and never commits directly to `develop` or `main`.

## Hard rules
1. Follow docs/09 in order. Delete nothing before the owner approves the audit.
2. Keep the existing language, framework and database. Do not rewrite from zero.
3. No dropdown menus anywhere (see docs/08).
4. Every hospital-owned query is filtered by `hospital_id` on the server.
5. All money goes through the cashier module.
6. Never reset or delete the old Supabase project. Follow docs/12.
7. After each module: run tests, then report what changed, what was removed, and how to check it.
