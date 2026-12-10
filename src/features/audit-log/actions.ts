"use server";

import { getAuthContext } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server";
import { permissionSatisfied } from "@/lib/permissions/catalog";
import type { ActivityCategory, ActivityEntry } from "@/store/app-store";

const ACTIVITY_LIMIT = 100;

export type ActivityLogEvent = ActivityEntry & {
  actionCode: string;
  tableName: string;
};

export type ActivityLogResult =
  | { events: ActivityLogEvent[]; total: number }
  | { error: string };

const TABLE_LABELS: Record<string, string> = {
  hospitals: "hospital",
  profiles: "staff profile",
  hospital_settings: "hospital settings",
  user_roles: "staff role",
  patients: "patient",
  patient_merges: "patient merge",
  patient_documents: "patient document",
  appointments: "appointment",
  visits: "visit",
  vitals: "vitals",
  diagnoses: "diagnosis",
  prescriptions: "prescription",
  orders: "order",
  charges: "charge",
  invoices: "invoice",
  invoice_lines: "invoice line",
  payments: "payment",
  items: "inventory item",
  item_batches: "inventory batch",
  stock_locations: "stock location",
  stock_movements: "stock movement",
  purchase_orders: "purchase order",
  po_lines: "purchase order line",
  goods_receipts: "goods receipt",
  grn_lines: "goods receipt line",
  purchase_returns: "purchase return",
  purchase_return_lines: "purchase return line",
  suppliers: "supplier",
  expenses: "expense",
  departments: "department",
  staff: "staff member",
  attendance: "attendance record",
  leave_requests: "leave request",
  shifts: "shift",
};

const CATEGORY_BY_TABLE: Record<string, ActivityCategory> = {
  hospitals: "settings",
  hospital_settings: "settings",
  profiles: "user",
  user_roles: "role",
  patients: "patient",
  patient_merges: "patient",
  patient_documents: "patient",
  appointments: "appointment",
  visits: "opd",
  vitals: "opd",
  diagnoses: "emr",
  prescriptions: "pharmacy",
  charges: "billing",
  invoices: "billing",
  invoice_lines: "billing",
  payments: "payment",
  items: "inventory",
  item_batches: "inventory",
  stock_locations: "inventory",
  stock_movements: "inventory",
  purchase_orders: "purchase",
  po_lines: "purchase",
  goods_receipts: "purchase",
  grn_lines: "purchase",
  purchase_returns: "purchase_return",
  purchase_return_lines: "purchase_return",
  suppliers: "supplier",
  expenses: "finance",
  departments: "hr",
  staff: "hr",
  attendance: "hr",
  leave_requests: "hr",
  shifts: "hr",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function shortTableName(tableName: string): string {
  return tableName.split(".").pop() ?? tableName;
}

function tableLabel(tableName: string): string {
  const short = shortTableName(tableName);
  return TABLE_LABELS[short] ?? short.replace(/_/g, " ");
}

function categoryFor(tableName: string, after: Record<string, unknown> | null): ActivityCategory {
  const short = shortTableName(tableName);
  if (short === "orders" && after?.kind === "radiology") return "radiology";
  if (short === "orders" && after?.kind === "lab") return "lab";
  return CATEGORY_BY_TABLE[short] ?? "system";
}

function changedFields(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): string[] {
  if (!before || !after) return [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys]
    .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .slice(0, 8);
}

function describeEvent(
  action: string,
  tableName: string,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  reason: string | null,
): string {
  const label = tableLabel(tableName);
  const fields = changedFields(before, after);
  const summary =
    action === "INSERT"
      ? `Created ${label}`
      : action === "DELETE"
        ? `Deleted ${label}`
        : fields.length > 0
          ? `Updated ${fields.join(", ")}`
          : `Updated ${label}`;
  return reason ? `${summary}. Reason: ${reason}` : summary;
}

function roleLabel(role: string | null): string {
  if (!role) return "System";
  return role
    .split(/[_-]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export async function getActivityLogAction(): Promise<ActivityLogResult> {
  const context = await getAuthContext();
  if (!context?.hospitalId) return { error: "You are not signed in to a hospital." };
  if (!permissionSatisfied(context.permissions, "audit:read")) {
    return { error: "You do not have permission to view the activity log." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("list_hospital_audit_events", {
    p_limit: ACTIVITY_LIMIT,
    p_offset: 0,
  });

  if (error) return { error: "Could not load the activity log." };

  const rows = data ?? [];
  const actorIds = [
    ...new Set(rows.map((row) => row.actor_id).filter((id): id is string => Boolean(id))),
  ];
  const actorNames = new Map<string, string>();

  if (actorIds.length > 0 && permissionSatisfied(context.permissions, "users:read")) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("user_id, full_name")
      .in("user_id", actorIds);
    for (const profile of profiles ?? []) actorNames.set(profile.user_id, profile.full_name);
  }

  const events: ActivityLogEvent[] = rows.map((row) => {
    const tableName = row.table_name ?? "";
    const before = isRecord(row.before) ? row.before : null;
    const after = isRecord(row.after) ? row.after : null;
    const actorRole = row.actor_role ?? null;
    const reason = typeof row.reason === "string" && row.reason.trim() ? row.reason.trim() : null;

    return {
      id: String(row.id),
      timestamp: row.occurred_at,
      user: row.actor_id ? (actorNames.get(row.actor_id) ?? "Staff member") : "System",
      role: roleLabel(actorRole),
      action: describeEvent(row.action, tableName, before, after, reason),
      actionCode: row.action,
      category: categoryFor(tableName, after),
      module: shortTableName(tableName),
      tableName,
      targetRecordId: row.record_id ?? undefined,
      targetRecordType: tableName || undefined,
      details: reason ?? (Object.keys(after ?? {}).length > 0 ? describeEvent(row.action, tableName, before, after, null) : "No additional details"),
      success: true,
    };
  });

  return { events, total: rows[0]?.total_count ?? events.length };
}
