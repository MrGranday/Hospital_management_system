export const APP_BASE = "/app";

export type AppPageKey =
  | "dashboard"
  | "patients"
  | "appointments"
  | "opd"
  | "cashier"
  | "pharmacy"
  | "lab"
  | "ipd"
  | "finance"
  | "settings"
  | "staff"
  | "activity-log";

export const PAGE_PATHS: Record<AppPageKey, string> = {
  dashboard: `${APP_BASE}/dashboard`,
  patients: `${APP_BASE}/patients`,
  appointments: `${APP_BASE}/appointments`,
  opd: `${APP_BASE}/opd`,
  cashier: `${APP_BASE}/cashier`,
  pharmacy: `${APP_BASE}/pharmacy`,
  lab: `${APP_BASE}/lab`,
  ipd: `${APP_BASE}/ipd`,
  finance: `${APP_BASE}/finance`,
  settings: `${APP_BASE}/settings`,
  staff: `${APP_BASE}/staff`,
  "activity-log": `${APP_BASE}/activity-log`,
};

export function pagePath(page: AppPageKey): string {
  return PAGE_PATHS[page];
}

export function isPageKey(value: string): value is AppPageKey {
  return Object.prototype.hasOwnProperty.call(PAGE_PATHS, value);
}

export function pageFromSlug(slug: string[] | undefined): AppPageKey {
  const first = slug?.[0];
  return slug?.length === 1 && first && isPageKey(first) ? first : "dashboard";
}
