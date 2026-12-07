import type { PageKey } from "@/store/app-store";

// Shared dynamic import loaders so both next/dynamic and sidebar hover/focus
// prefetching reuse the exact same chunk loader without duplicating paths.
export const moduleLoaders = {
  dashboard: () => import("@/features/dashboard/components/Dashboard"),
  patients: () => import("@/features/patients/components/Patients"),
  opd: () => import("@/features/opd/components/OPD"),
  appointments: () => import("@/features/appointments/components/Appointments"),
  billing: () => import("@/features/billing/components/Billing"),
  cashier: () => import("@/features/billing/components/Cashier"),
  services: () => import("@/features/billing/components/Services"),
  pharmacy: () => import("@/features/pharmacy/components/Pharmacy"),
  lab: () => import("@/features/lab/components/Lab"),
  inventory: () => import("@/features/inventory/components/Inventory"),
  emergency: () => import("@/features/emergency/components/Emergency"),
  ipd: () => import("@/features/ipd/components/IPD"),
  emr: () => import("@/features/emr/components/EMR"),
  nursing: () => import("@/features/nursing/components/Nursing"),
  radiology: () => import("@/features/radiology/components/Radiology"),
  finance: () => import("@/features/finance/components/Finance"),
  hr: () => import("@/features/hr/components/HR"),
  reports: () => import("@/features/reports/components/Reports"),
  "blood-bank": () => import("@/features/blood-bank/components/BloodBank"),
  "activity-log": () => import("@/features/audit-log/components/ActivityLog"),
  roles: () => import("@/features/users-roles/components/Roles"),
  staff: () => import("@/features/users-roles/components/StaffAccounts"),
  settings: () => import("@/features/settings/components/Settings"),
} as const;

const prefetched = new Set<string>();

export function prefetchModuleChunk(page: PageKey): void {
  if (prefetched.has(page)) return;
  const key =
    page === "purchases" || page === "suppliers"
      ? "inventory"
      : page;
  if (key in moduleLoaders) {
    prefetched.add(page);
    const loader = moduleLoaders[key as keyof typeof moduleLoaders];
    void loader().catch(() => {
      prefetched.delete(page);
    });
  }
}

export function prefetchPermittedTabsIdle(
  permittedPages: readonly PageKey[],
  limit = 4,
): void {
  if (typeof window === "undefined") return;
  const targets = permittedPages.slice(0, limit);
  const run = () => {
    for (const page of targets) {
      prefetchModuleChunk(page);
    }
  };
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 2000 });
  } else {
    setTimeout(run, 300);
  }
}
