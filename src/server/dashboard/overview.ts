import "server-only";

import { z } from "zod";

import { createSupabaseServerClient } from "@/server/supabase/server";

const count = z.number().int().nonnegative();

const dashboardOverviewSchema = z.object({
  hospital: z.object({
    id: z.string().uuid(),
    name: z.string(),
    currency: z.string(),
    timezone: z.string(),
  }),
  generatedAt: z.string(),
  reception: z
    .object({
      patientsTotal: count,
      patientsToday: count,
      patientsMonth: count,
      appointmentsToday: count,
      queueLength: count,
      averageWaitMinutes: count,
    })
    .optional(),
  opd: z
    .object({
      visitsToday: count,
      waitingNow: count,
      completedToday: count,
      topDiagnoses: z.array(
        z.object({
          description: z.string(),
          count,
        }),
      ),
    })
    .optional(),
  lab: z
    .object({
      pending: count,
      inProgress: count,
      completedToday: count,
      criticalAlerts: count,
      averageTurnaroundMinutes: count,
    })
    .optional(),
  radiology: z
    .object({
      pending: count,
      inProgress: count,
      completedToday: count,
      statPending: count,
    })
    .optional(),
  pharmacy: z
    .object({
      prescriptionsWaiting: count,
      outOfStockCount: count,
      expiringSoonCount: count,
      stockValueMinor: count,
    })
    .optional(),
  inventory: z
    .object({
      outOfStockItems: count,
      openPurchaseOrders: count,
      recentReceipts: count,
    })
    .optional(),
  finance: z
    .object({
      revenueTodayMinor: count,
      revenueMonthMinor: count,
      cashCollectedTodayMinor: count,
      outstandingTotalMinor: count,
    })
    .optional(),
  hr: z
    .object({
      staffCount: count,
      onLeaveToday: count,
      attendanceRate: count,
    })
    .optional(),
});

export type DashboardOverview = z.infer<typeof dashboardOverviewSchema>;

export async function getDashboardOverview(): Promise<DashboardOverview | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const [overviewResult, radiologyResult, summaryResult] = await Promise.all([
      supabase.rpc("hospital_dashboard_overview"),
      supabase.rpc("hospital_radiology_overview"),
      supabase
        .from("dashboard_summaries")
        .select("module_key, metric_key, value")
        .eq("period", "today"),
    ]);

    if (overviewResult.error) return null;

    const base = overviewResult.data as Record<string, unknown> | null;
    if (!base) return null;

    const merged: Record<string, unknown> =
      radiologyResult.error || radiologyResult.data === null
        ? { ...base }
        : { ...base, radiology: radiologyResult.data };

    // Overlay pre-computed dashboard_summaries when available
    if (!summaryResult.error && Array.isArray(summaryResult.data)) {
      const receptionRow = summaryResult.data.find(
        (r) => r.module_key === "reception" && r.metric_key === "overview",
      );
      if (
        receptionRow &&
        typeof receptionRow.value === "object" &&
        receptionRow.value !== null &&
        typeof merged.reception === "object" &&
        merged.reception !== null
      ) {
        merged.reception = {
          ...(merged.reception as Record<string, unknown>),
          ...(receptionRow.value as Record<string, unknown>),
        };
      }
    }

    const parsed = dashboardOverviewSchema.safeParse(merged);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
