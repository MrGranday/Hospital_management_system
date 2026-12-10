"use server";

import type { NotificationFeedItem } from "@/lib/notifications";
import { formatMoney } from "@/lib/money";
import {
  hasPermission,
  requireAuthenticatedUser,
} from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

const DEFAULTS = {
  criticalPatientAlerts: true,
  lowStockWarnings: true,
  newAppointments: true,
  paymentReceipts: true,
  labResultsReady: true,
  staffScheduleChanges: true,
};

type Preferences = typeof DEFAULTS;

export type NotificationFeedResult =
  | { ok: true; notifications: NotificationFeedItem[] }
  | { ok: false; error: string };

function parsePreferences(value: unknown): Preferences {
  if (!value || typeof value !== "object" || Array.isArray(value)) return DEFAULTS;
  const record = value as Record<string, unknown>;
  return {
    criticalPatientAlerts:
      typeof record.criticalPatientAlerts === "boolean"
        ? record.criticalPatientAlerts
        : DEFAULTS.criticalPatientAlerts,
    lowStockWarnings:
      typeof record.lowStockWarnings === "boolean"
        ? record.lowStockWarnings
        : DEFAULTS.lowStockWarnings,
    newAppointments:
      typeof record.newAppointments === "boolean"
        ? record.newAppointments
        : DEFAULTS.newAppointments,
    paymentReceipts:
      typeof record.paymentReceipts === "boolean"
        ? record.paymentReceipts
        : DEFAULTS.paymentReceipts,
    labResultsReady:
      typeof record.labResultsReady === "boolean"
        ? record.labResultsReady
        : DEFAULTS.labResultsReady,
    staffScheduleChanges:
      typeof record.staffScheduleChanges === "boolean"
        ? record.staffScheduleChanges
        : DEFAULTS.staffScheduleChanges,
  };
}

function toDate(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function latest(values: Array<string | null>): string {
  let result = 0;
  for (const value of values) {
    const date = toDate(value);
    if (date) result = Math.max(result, date.getTime());
  }
  return result > 0 ? new Date(result).toISOString() : new Date().toISOString();
}

export async function getNotificationFeedAction(): Promise<NotificationFeedResult> {
  try {
    const context = await requireAuthenticatedUser();
    if (!context.hospitalId) {
      return { ok: true, notifications: [] };
    }

    const hospitalId = context.hospitalId;
    const supabase = await createSupabaseServerClient();
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000);
    const threeDaysAgo = new Date(now.getTime() - 3 * 86_400_000);

    const [
      settingsResult,
      hospitalResult,
      itemsResult,
      batchesResult,
      movementsResult,
      labResult,
      emergencyResult,
      appointmentsResult,
      paymentsResult,
      shiftsResult,
    ] = await Promise.all([
      supabase
        .from("hospital_settings")
        .select("notification_preferences")
        .eq("hospital_id", hospitalId)
        .maybeSingle(),
      supabase.from("hospitals").select("currency").eq("id", hospitalId).maybeSingle(),
      supabase
        .from("items")
        .select("id, name, reorder_level, updated_at")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .eq("is_active", true)
        .gt("reorder_level", 0)
        .limit(2000),
      supabase
        .from("item_batches")
        .select("id, item_id")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .limit(5000),
      supabase
        .from("stock_movements")
        .select("batch_id, quantity")
        .eq("hospital_id", hospitalId)
        .not("batch_id", "is", null)
        .limit(20000),
      supabase
        .from("lab_orders")
        .select("id, completed_at")
        .eq("hospital_id", hospitalId)
        .in("status", ["completed", "verified"])
        .gte("completed_at", sevenDaysAgo.toISOString())
        .limit(500),
      supabase
        .from("emergency_cases")
        .select("id, arrived_at")
        .eq("hospital_id", hospitalId)
        .lte("triage_level", 2)
        .in("status", ["waiting", "in_treatment"])
        .limit(200),
      supabase
        .from("appointments")
        .select("id, created_at")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .gte("created_at", threeDaysAgo.toISOString())
        .limit(500),
      supabase
        .from("payments")
        .select("amount_minor, paid_at")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .gte("paid_at", threeDaysAgo.toISOString())
        .limit(500),
      supabase
        .from("shifts")
        .select("id, updated_at")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .gte("updated_at", threeDaysAgo.toISOString())
        .limit(500),
    ]);

    if (
      itemsResult.error ||
      batchesResult.error ||
      movementsResult.error ||
      labResult.error ||
      emergencyResult.error ||
      appointmentsResult.error ||
      paymentsResult.error ||
      shiftsResult.error
    ) {
      return { ok: false, error: "Could not load notifications." };
    }

    const preferences = parsePreferences(settingsResult.data?.notification_preferences);
    const currency = (hospitalResult.data?.currency ?? "AFN").trim() || "AFN";
    const notifications: NotificationFeedItem[] = [];

    if (preferences.lowStockWarnings && hasPermission(context, "inventory:item:read")) {
      const batchItem = new Map(
        (batchesResult.data ?? []).map((batch) => [batch.id, batch.item_id]),
      );
      const stockByItem = new Map<string, number>();
      for (const movement of movementsResult.data ?? []) {
        if (!movement.batch_id) continue;
        const itemId = batchItem.get(movement.batch_id);
        if (!itemId) continue;
        stockByItem.set(itemId, (stockByItem.get(itemId) ?? 0) + movement.quantity);
      }
      const lowStock = (itemsResult.data ?? []).filter(
        (item) => (stockByItem.get(item.id) ?? 0) <= item.reorder_level,
      );
      if (lowStock.length > 0) {
        const names = lowStock.slice(0, 2).map((item) => item.name).join(", ");
        const more = lowStock.length > 2 ? ` and ${lowStock.length - 2} more` : "";
        notifications.push({
          id: "low-stock",
          type: "warning",
          title: "Low stock warning",
          message: `${lowStock.length} item${lowStock.length === 1 ? "" : "s"} at or below reorder level: ${names}${more}.`,
          createdAt: latest(lowStock.map((item) => item.updated_at)),
          route: "inventory",
        });
      }
    }

    if (
      preferences.criticalPatientAlerts &&
      hasPermission(context, "inpatient:emergency:read")
    ) {
      const critical = emergencyResult.data ?? [];
      if (critical.length > 0) {
        notifications.push({
          id: "critical-emergency",
          type: "critical",
          title: "Critical emergency cases",
          message: `${critical.length} critical or emergent patient${critical.length === 1 ? "" : "s"} awaiting care.`,
          createdAt: latest(critical.map((row) => row.arrived_at)),
          route: "emergency",
        });
      }
    }

    if (preferences.labResultsReady && hasPermission(context, "lab:order:read")) {
      const ready = labResult.data ?? [];
      if (ready.length > 0) {
        notifications.push({
          id: "lab-results-ready",
          type: "success",
          title: "Lab results ready",
          message: `${ready.length} lab order${ready.length === 1 ? "" : "s"} completed in the last 7 days.`,
          createdAt: latest(ready.map((row) => row.completed_at)),
          route: "lab",
        });
      }
    }

    if (preferences.newAppointments && hasPermission(context, "reception:appointment:read")) {
      const recent = appointmentsResult.data ?? [];
      if (recent.length > 0) {
        notifications.push({
          id: "new-appointments",
          type: "info",
          title: "New appointments",
          message: `${recent.length} appointment${recent.length === 1 ? "" : "s"} booked in the last 3 days.`,
          createdAt: latest(recent.map((row) => row.created_at)),
          route: "appointments",
        });
      }
    }

    if (preferences.paymentReceipts && hasPermission(context, "finance:invoice:read")) {
      const recent = paymentsResult.data ?? [];
      if (recent.length > 0) {
        const total = recent.reduce((sum, row) => sum + Number(row.amount_minor), 0);
        notifications.push({
          id: "payments-received",
          type: "success",
          title: "Payments received",
          message: `${recent.length} payment${recent.length === 1 ? "" : "s"} totalling ${formatMoney({ amountMinor: total, currency })} in the last 3 days.`,
          createdAt: latest(recent.map((row) => row.paid_at)),
          route: "billing",
        });
      }
    }

    if (preferences.staffScheduleChanges && hasPermission(context, "hr:staff:read")) {
      const changes = shiftsResult.data ?? [];
      if (changes.length > 0) {
        notifications.push({
          id: "shift-changes",
          type: "warning",
          title: "Roster updates",
          message: `${changes.length} shift${changes.length === 1 ? "" : "s"} changed in the last 3 days.`,
          createdAt: latest(changes.map((row) => row.updated_at)),
          route: "hr",
        });
      }
    }

    notifications.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    return { ok: true, notifications: notifications.slice(0, 20) };
  } catch {
    return { ok: false, error: "Could not load notifications." };
  }
}
