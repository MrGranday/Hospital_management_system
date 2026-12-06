# MediCore HMS — Enterprise Architecture, Security & Performance Audit Report

> **Scope:** Full-stack analysis of `clinic_system-` against `AGENTS.md`, `docs/*`, `info.md`, `SYSTEM_INFO.md`, and the current Next.js 16 / Supabase Postgres 17 codebase.
> **Purpose:** Identify architectural, security, scalability, and UX gaps, and define the exact enterprise patterns (zero-trust security, Netflix/Facebook-style predictive preloading, database indexing, data lifecycle/archiving, scalable search UI, and standalone modular monolith execution) to bring the platform to production-grade enterprise standards.

---

## Executive Summary

MediCore HMS has a strong foundational design: a **multi-tenant modular monolith** using Next.js 16 App Router, React 19, TypeScript (strict), and Supabase Postgres 17 with Row Level Security (RLS), `hospital_id` isolation, and a custom access-token hook. Recent migrations (`20261124000000_modules_catalog.sql`, `20261129120000_login_identity.sql`, `20261130190000_current_user_access.sql`, `20261203150000_performance_indexes.sql`) have moved key parts of the system from prototype to real database backing.

However, several **critical enterprise gaps** remain between the documented architecture and the live implementation:

| Domain | Current State (Observed) | Enterprise Risk / Bottleneck |
|---|---|---|
| **Login & Preloading** | `preloadHospitalAction` caches hospital metadata in a per-Lambda `Map`; `HomeClient` fetches up to 500 patients eagerly on mount (`useRealPatients`) into Zustand; other tabs fetch only after click. | **Security boundary risk** if user permissions/data were preloaded before password verification; **slow tab transitions** after login; **500-patient cap** breaks at hospital scale. |
| **Security Hardening** | `next.config.ts` has no `headers()` block (no CSP, HSTS, `X-Frame-Options`); `src/proxy.ts` has no rate limiting or security headers; `preloadHospitalAction` distinguishes `"Hospital code not found."` vs `"This hospital is not active."` | Vulnerable to XSS/clickjacking/MIME-sniffing without CSP/HSTS; brute-force & tenant enumeration risk at `/login`; serverless `Map` cache is not shared across edge/lambda instances. |
| **Client State & Mock Leakage** | `src/store/app-store.ts` still imports `PATIENTS`, `DOCTORS`, `MEDICINES`, `APPOINTMENTS`, `SUPPLIERS`, `BLOOD_DONORS`, `BLOOD_BAGS_SEED` from `@/_legacy/mock-data/data` and holds domain arrays in Zustand. | Violates `AGENTS.md` Rule #4 (no mock data in production paths) and `ARCHITECTURE.md` §6 (Zustand must never hold domain data as source of truth). |
| **Database Indexing & Dashboards** | `20261203150000_performance_indexes.sql` added basic `(hospital_id, created_at desc)` indexes, but `pg_trgm` is not enabled in migrations, and `hospital_dashboard_overview()` aggregates raw tables on every load instead of reading `dashboard_summaries`. | Dashboard queries degrade linearly as tables grow to millions of rows; `ILIKE '%name%'` patient/doctor searches will cause sequential scans. |
| **Data Lifecycle & Archiving** | Only `audit.events` is range-partitioned (`20261115090200_audit.sql`). `stock_movements`, `vitals`, `payments`, and `clinical_notes` are unpartitioned; no `pg_cron` archival or cold-storage pipeline exists. | Unbounded table bloat over 2–5 years slows backups, vacuuming, and index scans; no clear answer to "where does old data go?" |
| **Scalable Search UI** | `ModalHost.tsx` renders `<select>` dropdowns over `allPatients` (e.g., Blood Transfusion modal); `appointment-form.tsx` uses a plain `<Input>` for `patientId` / `providerId`. | `<select>` crashes or freezes the browser with 10,000+ patients; raw `<Input>` forces staff to know UUIDs. |
| **Tab Caching & Realtime** | No `@tanstack/react-query` in `package.json`; each tab component (`HR.tsx`, etc.) manages ad-hoc `useEffect` fetches without stale-while-revalidate or hover prefetching. | Navigating between tabs re-fetches from scratch and flashes `ModuleSkeleton` repeatedly instead of instant cached rendering + background refresh. |

---

## 1. Enterprise Preloading & Instant Navigation (Netflix / Facebook Pattern — Done Safely)

### 1.1 The Problem
1. **Before login:** You want the app to feel instant when a user enters their hospital code and username—knowing their hospital, role restrictions, and dashboard data before they finish logging in.
2. **The Security Trap (Critical):** In enterprise security (Zero Trust / OWASP), **you MUST NEVER send user permissions, role restrictions, dashboard KPIs, or any patient/financial data to the browser before the password (and MFA, if required) is verified.**
   - If entering `hospitalCode + username` returned that user's role, permissions, or dashboard preview to the browser *before* password verification, an unauthenticated attacker could enumerate every staff member's role (`hospital_admin`, `accountant`, `doctor`), discover hospital metrics, or harvest PHI without ever knowing a password.
3. **Current Codebase Behavior:**
   - `src/app/login/login-form.tsx` calls `preloadHospitalAction(code)` on `onBlur`, which invokes `public.preload_hospital(p_code)` (`supabase/migrations/20261129120000_login_identity.sql`) and returns `{ id, code, name, status, timezone, currency, modules }`.
   - `preloadHospitalAction` uses a local `const preloadCache = new Map(...)` in `src/server/auth/actions.ts`, which does not share state across Vercel serverless instances.
   - After login, `src/app/app/[[...slug]]/page.tsx` runs `getAuthContext()` + `getDashboardOverview()`, and `HomeClient` runs `useRealPatients(canReadPatients)` which fetches up to 500 patients into Zustand regardless of which tab the user is on. Other modules (`HR`, `Finance`, `Lab`, etc.) are not preloaded and fetch on-demand when clicked.

### 1.2 Enterprise Best Practice (How Netflix & Facebook Achieve "Instant" Loads)
Netflix and Facebook separate **Unauthenticated Shell Preparation** from **Authenticated Predictive Prefetching**:

1. **Pre-Auth Stage (Zero Sensitive Data):**
   - **Code & Asset Prefetching:** As soon as the user focuses the login form or types the hospital code, the browser calls `router.prefetch("/app/dashboard")` (Next.js App Router) to download the JS/CSS chunks for the authenticated shell in the background.
   - **Connection & Edge Warming:** Keep-alive TLS connections and DNS preconnect to Supabase are already warm.
   - **Hospital Lookup (Public-Safe Only):** Only return minimal display confirmation (`name`, `isActive` boolean—never internal UUIDs, module lists, or user existence).
   - **Server-Side Cache:** Replace the per-Lambda `Map` with Next.js `unstable_cache` (or Upstash Redis) keyed by `hospital_code` with a short TTL, invalidated when `super_admin` updates hospital status/modules.

2. **Login-Commit Stage (Single-Roundtrip Hydration — Zero Waterfall):**
   - When the user submits `hospitalCode + username + password`, **do not** redirect to `/` and wait for a second cold waterfall.
   - Instead, inside `signInAction` (or immediately on the authenticated redirect target `/app/dashboard`), the server executes **one parallel batch (`Promise.all`)**:
     1. `getAuthContext()` → resolves `userId`, `hospitalId`, `role`, `permissions[]`, `modules[]` (via `current_user_access()`).
     2. `getDashboardOverview()` → reads pre-computed `dashboard_summaries` for **only** `enabled_modules ∩ user.permissions`.
     3. **Primary Landing Tab Data:** Based on the user's primary role (e.g., Doctor → OPD queue; Pharmacist → pending prescriptions; Finance Manager → today's invoices/daily close summary; HR Manager → HR summary), preload the **first page (25–50 rows)** of that role's primary worklist on the server and pass it as `initialData` to the client!

3. **Post-Auth Stage (Netflix/Facebook Predictive Tab Prefetching):**
   - Once authenticated inside `AppShell`, install **`@tanstack/react-query`** (already specified in `ARCHITECTURE.md` §6 and `SYSTEM_INFO.md`, though missing from `package.json`).
   - **Hover / Intent Prefetching:** When the user hovers over a sidebar item (e.g., `HR`, `Finance`, `Lab`) for >80ms (`onMouseEnter` / `onFocus`), trigger `queryClient.prefetchQuery(...)` for that tab's initial snapshot. By the time the user clicks (~200–300ms human reaction time), the data is **already in memory** and renders with zero skeleton flash.
   - **Background Idle Prefetching:** Using `requestIdleCallback` right after the dashboard renders, silently prefetch the top 2–3 tabs that the user's role is permitted to access (e.g., for `doctor`: `opd`, `appointments`, `lab`).
   - **Stale-While-Revalidate + Realtime:** Switching between tabs shows cached data **instantly (0ms)** while silently revalidating in the background if `staleTime` (e.g., 30s) has expired. High-urgency clinical boards (OPD queue, Emergency triage, Lab worklist, Bed board) subscribe to **Supabase Realtime** filtered by `hospital_id` so updates appear live without polling.

### 1.3 How It Works End-to-End
- **T+0s (User types Hospital Code):** Client prefetches `/app/dashboard` JS bundle; server validates hospital is active (generic message if invalid/suspended).
- **T+2s (User types Username):** Client does **nothing** sensitive over the network (prevents username/role enumeration).
- **T+4s (User submits Password):** Server verifies credentials → sets HTTP-only session cookie → redirects to `/app/dashboard` → Server Component runs `Promise.all([getAuthContext(), getDashboardOverview(), getPrimaryRoleWorklist()])` in <80ms → Browser renders Dashboard + Role Worklist immediately.
- **T+5s (Idle):** Browser silently prefetches the user's permitted tabs into TanStack Query memory cache.
- **T+10s (User clicks HR / Finance / Lab):** Tab opens **instantly** with real data; `ModuleSkeleton` (`src/components/shared/module-skeleton.tsx`) only appears on cold deep-links or un-cached filter changes, matching the exact layout of that module.

---

## 2. Enterprise Security Hardening (Zero Leakage, Zero Attacker Leverage)

### 2.1 The Problem (Observed Gaps)
1. **Missing HTTP Security Headers:** `next.config.ts` has no `headers()` configuration, and `src/proxy.ts` does not attach security headers. Missing: `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `X-Frame-Options`.
2. **Pre-Login Enumeration:**
   - `LoginForm` (`src/app/login/login-form.tsx`) shows `"Hospital code not found."` vs `"This hospital is not active."`, allowing an attacker to map valid vs suspended hospital codes.
   - `preload_hospital` returns the hospital's internal `id` (UUID) and `modules` array to `anon` callers before authentication.
3. **No Edge/App Rate Limiting:** `src/proxy.ts` and `src/server/auth/actions.ts` have no rate-limiting layer on `/login`, `/mfa`, patient search, or export endpoints (relying solely on Supabase Auth defaults).
4. **Console & Error Hygiene:**
   - `src/app/error.tsx` only logs `console.error("Unhandled application error", error.digest ?? "unknown")` (good!), and no other `console.log` calls were found in `src/` right now. However, there is **no ESLint rule (`no-console`)** preventing future `console.log(patient)` or `console.error(error)` from leaking PHI or stack traces into browser consoles or Vercel logs.
5. **Legacy Mock & Client Storage Risk:**
   - `src/store/app-store.ts` still imports `PATIENTS`, `DOCTORS`, `MEDICINES`, etc. from `@/_legacy/mock-data/data` and holds `livePatients`, `realPatients`, `suppliers`, etc. in global client state.
   - `src/lib/storage.ts` provides generic `localStorage` helpers; while currently only `medicore-theme` uses it, having an unguarded `writeLS` helper risks accidental PHI storage.
6. **Supabase Config Drift:** `SYSTEM_INFO.md` notes `supabase/config.toml` had `enable_signup = true`, whereas `SECURITY.md` mandates signups disabled (`enable_signup = false`).

### 2.2 Enterprise Best Practice & Implementation Plan

| Control | Implementation Target | Details |
|---|---|---|
| **Security Headers** | `next.config.ts` & `src/proxy.ts` | Add `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Cross-Origin-Opener-Policy: same-origin`, and a nonce-based `Content-Security-Policy` (`default-src 'self'; frame-ancestors 'none'; object-src 'none'`). |
| **Zero-Leakage Login** | `src/server/auth/actions.ts` & `preload_hospital` RPC | Return only `{ name, active: boolean }` from `preload_hospital` (strip internal `id`, `timezone`, `currency`, `modules` until authenticated). Use uniform error messaging on invalid/inactive codes if strict stealth is desired, or rate-limit `preloadHospitalAction` per IP. |
| **Rate Limiting** | `src/proxy.ts` + Upstash Redis / Vercel WAF | Enforce sliding-window rate limits: `/login` & `/mfa` (5 attempts / 15 min per IP + username), `searchPatients` (60 req/min per user), exports (10 req/hour per user). |
| **Zero Console / PHI Scrubbing** | `eslint.config.mjs` + `src/server/logger.ts` | Enable ESLint `"no-console": "error"` (allowing only a structured server logger). Create `src/server/logger.ts` that outputs structured JSON (`{ level, requestId, hospitalId, userId, action, errorCode }`) and **explicitly strips** `password`, `token`, `mrn`, `phone`, `email`, `full_name`, `national_id`, and SQL error details. |
| **Purge Legacy Store Data** | `src/store/app-store.ts` & `src/_legacy/` | Remove all `@/_legacy/mock-data/data` imports from `app-store.ts`. Restrict Zustand strictly to UI state (`sidebarOpen`, `activeModal`, `toasts`, `commandPaletteOpen`). Delete `src/_legacy/` before production. |
| **Strict `localStorage` Guard** | `src/lib/storage.ts` | Replace generic `writeLS(key, value)` with an allowlisted `writeThemePreference()` only, so no developer can accidentally persist PHI/billing/HR data in `localStorage`. |
| **Input & Server Action Hardening** | All `actions.ts` | Enforce `.strict()` on all Zod schemas to reject unexpected fields (mass-assignment protection), verify `requirePermission()` + `isMfaSatisfied()` on every action, and never accept `hospital_id` from client input. |

---

## 3. Database Indexing, Query Optimization & Multi-Tenant Performance

### 3.1 The Problem (Observed Gaps)
1. **Partial Indexing Only:** `supabase/migrations/20261203150000_performance_indexes.sql` added 14 `(hospital_id, created_at desc)` indexes, which helps chronological listing, **but**:
   - **No `pg_trgm` GIN indexes** exist in any migration. Searching patients by name, MRN, or phone (`ILIKE '%query%'`) will perform full per-hospital table scans as patient counts reach 50,000–500,000+.
   - **No composite status/queue indexes** for hot clinical paths (e.g., `(hospital_id, status, scheduled_at)` on `appointments` or `(hospital_id, status, priority, created_at)` on `orders` / `lab_orders`).
2. **Raw Table Aggregation on Dashboard Load:**
   - `20261124000000_modules_catalog.sql` created `public.dashboard_summaries`, **but** `hospital_dashboard_overview()` in `20261124100600_hospital_dashboard_overview.sql` still runs live `COUNT(*)` / `SUM(...)` queries across raw `patients`, `appointments`, `visits`, `lab_orders`, `invoices`, `payments`, `prescriptions`, etc. on every dashboard load.
3. **Offset/Limit Loading:** `listPatientsForUi()` (`src/features/patients/ui-actions.ts`) fetches `.limit(500)` patients upfront. At 50,000 patients, 49,500 are invisible to the UI, while 500 full rows are needlessly transferred on every login.

### 3.2 Enterprise Best Practice & Implementation Plan

1. **Tenant-First Composite & Covering Indexes:**
   Every query in a multi-tenant Postgres database must be satisfied by an index where **`hospital_id` is the leading column**:
   ```sql
   -- Enable trigram search for fast autocomplete (patient & doctor search)
   create extension if not exists pg_trgm with schema extensions;

   -- Fast patient search by name, MRN, or phone (scoped to hospital_id)
   create index if not exists patients_hospital_name_trgm_idx
     on public.patients using gin (full_name extensions.gin_trgm_ops)
     where deleted_at is null and merged_into_id is null;

   create index if not exists patients_hospital_mrn_idx
     on public.patients (hospital_id, mrn text_pattern_ops)
     where deleted_at is null and merged_into_id is null;

   create index if not exists patients_hospital_phone_idx
     on public.patients (hospital_id, phone text_pattern_ops)
     where deleted_at is null and phone is not null;

   -- Keyset pagination index for main patient directory
   create index if not exists patients_hospital_keyset_idx
     on public.patients (hospital_id, created_at desc, id desc)
     where deleted_at is null and merged_into_id is null;

   -- Hot operational queues (OPD, Appointments, Lab, Pharmacy)
   create index if not exists appointments_hospital_status_start_idx
     on public.appointments (hospital_id, status, starts_at)
     where deleted_at is null;

   create index if not exists visits_hospital_status_arrived_idx
     on public.visits (hospital_id, status, created_at desc)
     where deleted_at is null;
   ```
2. **Keyset (Cursor) Pagination Everywhere:**
   Replace `.limit(500)` and `OFFSET` pagination with cursor pagination:
   `WHERE hospital_id = $1 AND (created_at, id) < ($cursor_ts, $cursor_id) ORDER BY created_at DESC, id DESC LIMIT 50`.
   This keeps page 1 and page 1,000 equally fast (constant **O(log N)** index lookup).
3. **Wire `dashboard_summaries` + `pg_cron`:**
   - Update `hospital_dashboard_overview()` to read pre-computed rows from `public.dashboard_summaries` (instant **O(1)** primary-key/index lookup, <5ms).
   - Schedule a `pg_cron` job every 2–5 minutes (plus lightweight incremental triggers or on-demand refresh after major writes like invoice posting) to keep `dashboard_summaries` fresh.
4. **Connection Pooling & `statement_timeout`:**
   - Ensure Vercel runtime uses Supabase **Supavisor (transaction mode, port 6543)** (`DATABASE_URL`), while migrations use `DIRECT_URL`.
   - Set a per-role `statement_timeout` (e.g., `5s` for `authenticated` web queries) so a runaway report query can never starve emergency/clinical operations of other hospitals.

---

## 4. Scalable UI: Searchable Comboboxes Instead of `<select>` Dropdowns

### 4.1 The Problem (Observed Gaps)
- In `src/components/shared/ModalHost.tsx` (e.g., line 1331 and other modals), patient and doctor selectors use native `<select>` elements populated from in-memory arrays (`allPatients.map(...)`). If a hospital has 20,000 patients or 300 doctors, rendering 20,000 `<option>` DOM nodes freezes the browser and makes finding a patient impossible.
- Conversely, in `src/app/appointments/appointment-form.tsx` and `src/app/lab/lab-order-form.tsx`, the form uses a plain `<Input id="patientId" placeholder="Select or search for a patient" />` with no autocomplete popup—forcing the user to know a UUID.

### 4.2 Enterprise Best Practice & Implementation Plan
Replace **all** patient, doctor/provider, medicine, and inventory item `<select>` dropdowns and raw ID inputs with a reusable **`<EntityCombobox />`** (`src/components/shared/entity-combobox.tsx`) built on Radix Popover + Command (cmdk) pattern:

1. **Behavior:**
   - User types **minimum 2 characters** (name, MRN, phone, or staff ID/username).
   - **250ms debounce** triggers a lightweight Server Action / Route Handler (`searchPatientsAction`, `searchProvidersAction`) backed by the `pg_trgm` / `text_pattern_ops` indexes.
   - Returns **top 15 matches** with unambiguous clinical identifiers:
     - **Patient:** `Full Name` · `MRN-00412` · `DOB / Age` · `Masked Phone (••••4821)` (prevents wrong-patient selection!).
     - **Doctor/Provider:** `Dr. Full Name` · `Department` · `Role`.
   - Stores the selected `uuid` in a hidden form input (`name="patientId"`) while displaying the human-readable label.
   - Supports **keyboard navigation** (`ArrowUp`, `ArrowDown`, `Enter`, `Escape`) and **ARIA `role="combobox"`** for WCAG 2.2 AA accessibility.
2. **Result:** Whether a hospital has 50 patients or 500,000 patients, selecting a patient or doctor takes **<100ms** and transfers **<2 KB** over the network.

---

## 5. Data Lifecycle & Archiving ("Where Does Old Data Go?")

### 5.1 The Problem
You asked: *"Where does the old data go? I don't know what should be done."*
Right now in the codebase:
- Clinical and master tables use soft-delete (`deleted_at timestamptz`), and `audit.events` is partitioned by month (`20261115090200_audit.sql`).
- However, **no partition creation cron exists** (if a new month arrives without pre-created partitions, `INSERT INTO audit.events` can fail unless a `DEFAULT` partition or `pg_cron` job creates them!).
- High-volume append-only tables (`stock_movements`, `vitals`, `payments`, `clinical_notes`) are **not partitioned**, and there is **no archival policy** separating Hot (active), Warm (historical read-only), and Cold (long-term compliance archive) data.

### 5.2 Enterprise Data Lifecycle Architecture (Hot → Warm → Cold)

In enterprise healthcare systems, **clinical and financial records are NEVER hard-deleted** (due to medico-legal retention laws, typically 7–10+ years, or until age 21+ for pediatric records, depending on jurisdiction). Instead, data moves through **3 tiers**:

```
┌─────────────────────────────────────────────────────────────────────────┐
│ TIER 1: HOT DATA (0 – 24 months)                                        │
│ • Active Postgres tables & current monthly partitions                   │
│ • NVMe SSD, full indexes, sub-50ms clinical & dashboard queries         │
├─────────────────────────────────────────────────────────────────────────┤
│ TIER 2: WARM DATA (2 – 7 years)                                         │
│ • Detached or older monthly Postgres partitions (read-only)             │
│ • Accessible in Patient History / Audit Viewer via explicit "Load       │
│   Archive" or date-range filter; excluded from default daily queries    │
├─────────────────────────────────────────────────────────────────────────┤
│ TIER 3: COLD ARCHIVE (7+ years / Post-Retention Window)                 │
│ • Automated pg_cron / Edge Job exports old partitions to encrypted      │
│   Parquet/JSONL files in private Supabase Storage / S3 Glacier          │
│ • SHA-256 checksum recorded in audit.archive_manifest before DETACH/DROP│
│ • Restorable on legal/audit request                                     │
└─────────────────────────────────────────────────────────────────────────┘
```

### 5.3 How It Will Be Implemented
1. **Partition High-Volume Tables:** Partition `audit.events`, `stock_movements`, `vitals`, and `payments` by month (`RANGE (created_at)` / `occurred_at`).
2. **Automate Partition Maintenance (`pg_cron`):** Run a monthly `pg_cron` job on the 1st of every month to pre-create partitions for the next 3 months (`ensure_monthly_partitions()`), guaranteeing zero write failures.
3. **Active vs. Archived Query Scoping:**
   - Operational views (OPD queue, Appointments, Billing, Lab worklist) default to active/recent windows (e.g., last 90 days or non-archived status), using partial indexes.
   - Closed/discharged/paid records remain in the database for full EMR history, but **soft-archived** patients (`deleted_at IS NOT NULL` via `patients:archive`) are hidden from active search unless an authorized user/auditor explicitly toggles `"Include archived"`.
4. **Retention & Cold Export Runbook:** Once the owner confirms jurisdiction (HIPAA/GDPR/local Ministry of Health), a scheduled job exports partitions older than `retention_years` (e.g., 7 years) to private, immutable Cold Storage with a cryptographic manifest, then detaches and drops the Postgres partition to keep the live database fast and lean.

---

## 6. Modular Monolith, Standalone Module Execution & Super Admin Behavior

### 6.1 How the Modular Monolith Works Today vs. Target
Your architecture (`PLATFORM_MODULES.md` §2) is a **Modular Monolith**: one Next.js app, one Postgres DB, where every module (`opd`, `lab`, `radiology`, `pharmacy`, `inventory`, `finance`, `hr`, `inpatient`) is declared in `module.config.ts` and registered in `src/modules/registry.ts`.

**Key Principle — Standalone Operation:**
A hospital should be able to buy and run **only Finance**, or **only Lab + Reception**, without needing OPD, Pharmacy, or HR enabled:
- **Core (`reception`, `orders`, `charges`, `stock_engine`, `users-roles`, `audit-log`, `settings`, `dashboard`)** is always on.
- **No Cross-Module Table Coupling:** Modules communicate **only** via the 4 core mechanisms (`patients`, `orders`, `charges`, `stock_movements`) or public `features/<module>/index.ts` exports.
- **Graceful Degradation (`PLATFORM_MODULES.md` §4.1):**
  - If **Finance** is ON and **OPD/Lab/Pharmacy** are OFF (standalone Finance Manager): Finance still creates invoices, records payments, manages expenses, runs daily close, and manages its service price list.
  - If **Finance** is OFF: Lab/Radiology/Pharmacy still function, print simple receipt slips, and write `charges` with `status = 'settled_slip'`.
  - If **OPD** is OFF: Lab and Radiology show **Walk-in Order** forms; Pharmacy shows **Walk-in Prescription** entry.

### 6.2 Gaps to Close for Strict Modularity
1. **Enforce ESLint Module Boundaries:** Add `no-restricted-imports` in `eslint.config.mjs` so `@/features/<A>/*` cannot import internals of `@/features/<B>/*` (must go through `@/features/<B>` barrel `index.ts` or core).
2. **Route & Action Module Guards:** Every Server Action and App Router segment must verify **both**:
   - `isModuleEnabled(context.modules, "<module>")` → if disabled for this hospital, return `404` (route) or `MODULE_DISABLED` (action).
   - `requirePermission(context, "<module>:<resource>:<action>")` → if unauthorized, return `403`.
3. **Separate Legacy Monolith Store:** Currently `HomeClient` (`src/app/home-client.tsx`) imports all 20+ module components statically (`import Finance from ...`, `import HR from ...`), bloating the initial JS bundle.
   - **Fix:** Use `next/dynamic` for each module tab in `PageRouter`, so a Finance Manager's browser **never downloads** the JS code for Inpatient, Blood Bank, or Radiology!

### 6.3 Super Admin Dashboard & Support Session Behavior
- **Zero PHI by Default:** `src/app/platform/` (`super_admin` only) sees **only** platform-level aggregates (hospitals count, active/suspended/archived status, module adoption, user counts, last activity). Because `super_admin` has `hospital_id = NULL`, Postgres RLS (`hospital_id = current_hospital_id()`) automatically returns **0 rows** on all domain tables.
- **Support Sessions (`PLATFORM_MODULES.md` §7):** When a hospital needs troubleshooting, `super_admin` initiates a time-limited (max 4h), MFA-verified (AAL2 within 15 min), reasoned (min 20 chars) **Support Session** (`view` mode by default; `act` mode requires hospital admin approval). Every action is logged with `support_session_id` and visible in a banner to the hospital admin.

---

## 7. Prioritized Implementation Roadmap & Status

| Priority | Initiative | Status | Key Files / Targets |
|---|---|---|---|
| **P0 (Critical Security)** | Add CSP, HSTS, `X-Frame-Options`, `Permissions-Policy` headers & rate limiting | **Implemented** | `next.config.ts`, `src/proxy.ts`, `src/lib/security/` |
| **P0 (Critical Security)** | Strip internal `id`/`modules` from pre-auth `preload_hospital`; add ESLint `no-console`; lock down `localStorage` | **Implemented** | `src/server/auth/actions.ts`, `eslint.config.mjs`, `src/lib/storage.ts`, `src/server/logger.ts` |
| **P0 (Data Integrity)** | Remove all `@/_legacy/mock-data/data` imports from `app-store.ts` & production code; add ESLint guard | **Implemented** | `src/types/domain.ts`, `src/store/app-store.ts`, `src/components/shared/ModalHost.tsx`, `eslint.config.mjs` |
| **P1 (Speed & Scale)** | Add `pg_trgm` GIN indexes + composite status indexes + keyset pagination; add `dashboard_summaries` refresh + `pg_cron` | **Implemented** | `supabase/migrations/20261203160000_enterprise_indexes_and_lifecycle.sql`, `supabase/migrations/20261206000000_dashboard_summaries_refresh_and_keyset.sql`, `src/features/patients/ui-actions.ts` |
| **P1 (Netflix/FB UX)** | Install `@tanstack/react-query`; add hover/idle tab prefetching and `next/dynamic` code-splitting | **Implemented** | `package.json`, `src/app/home-client.tsx`, `src/components/shared/AppShell.tsx`, `src/lib/prefetch/module-prefetch.ts` |
| **P1 (Clinical UX)** | Build `<EntityCombobox />` (debounced server search) to replace `<select>` patient/doctor dropdowns & raw UUID inputs | **Implemented** | `src/components/shared/entity-combobox.tsx`, `src/server/search/actions.ts`, `ModalHost.tsx`, `appointment-form.tsx`, `lab-order-form.tsx`, `visit-form.tsx` |
| **P2 (Lifecycle)** | Automated monthly partition creation (`audit.ensure_monthly_partitions`) & `audit.archive_manifest`; cold-storage export worker (when retention window is set) | **Schema + Cron Implemented** *(Cold-storage Edge worker pending jurisdiction policy)* | `supabase/migrations/20261203160000_enterprise_indexes_and_lifecycle.sql`, `supabase/migrations/20261206000000_dashboard_summaries_refresh_and_keyset.sql` |
| **P2 (Modularity)** | Add ESLint `no-restricted-imports` across `src/features/*` and block `@/_legacy/**` | **Implemented** | `eslint.config.mjs` |
