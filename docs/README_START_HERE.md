# Start here (for you, the project owner)

1. Copy `CLAUDE.md` and the `docs/` folder into the root of your project. If your AI tool reads `AGENTS.md` instead, rename or copy `CLAUDE.md`.
2. Make a copy of your project. Do not touch the old Supabase project; the AI builds on a new empty one (docs/12).
3. If an `AGENTS.md` already exists, replace it with the new one.
4. Give the AI these prompts, one at a time. Wait and check after each.

**Prompt 1 (look only)**
> Read CLAUDE.md and all files in docs/. Do Phase 1 of docs/09_CLEANUP_PLAN.md. Do not change or delete any code. Write docs/AUDIT.md.

**Prompt 2 (after you read AUDIT.md and agree)**
> I approve docs/AUDIT.md. Do Phase 2 of the cleanup plan.

**Prompt 3 (repeat for each module)**
> Do the next module in Phase 3. Stop when it works and tell me how to test it in the browser.

**Prompt 4**
> Do Phase 4. Run the full patient journey in docs/10_DEMO_GUIDE.md and fix what fails.

## Assumptions I made. Change them in the docs if wrong.
- Outpatients pay at the cashier **before** lab tests and before receiving medicine. Admitted (IPD) and emergency patients can pay later.
- The **cashier** does the financial checkout and stamps the clearance slip.
- One "Ward Staff" role runs IPD (wards, beds, admissions).
- Lab and radiology are one module and one role.
- The screen language is English first, ready for Dari and Pashto later. Printouts support Dari/Pashto now.
