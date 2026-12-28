import "server-only";

import { dayRangeInTimeZone, todayInTimeZone } from "@/lib/time/hospital-time";
import { getAuthContext } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type RoleDashboardData = {
  role: string;
  hospitalName: string;
  hasIpd: boolean;
  todayPatientsCount: number;
  todayIncomeMinor: number;
  occupiedBedsCount: number;
  totalBedsCount: number;
  outstandingMinor: number;
  unpaidBillsCount: number;
  pendingLabCount: number;
  pendingRxCount: number;
  myQueueCount: number;
};

export async function getRoleDashboardData(): Promise<RoleDashboardData> {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.hospitalId) {
    return {
      role: ctx?.role ?? "",
      hospitalName: "Clinic",
      hasIpd: false,
      todayPatientsCount: 0,
      todayIncomeMinor: 0,
      occupiedBedsCount: 0,
      totalBedsCount: 0,
      outstandingMinor: 0,
      unpaidBillsCount: 0,
      pendingLabCount: 0,
      pendingRxCount: 0,
      myQueueCount: 0,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: hospital } = await supabase
    .from("hospitals")
    .select("name_en, has_ipd, timezone")
    .eq("id", ctx.hospitalId)
    .single();
  const todayRange = dayRangeInTimeZone(todayInTimeZone(hospital?.timezone ?? undefined));

  const [
    { count: todayVisits },
    { data: todayPayments },
    { data: beds },
    { data: openInvoices },
    { count: pendingLab },
    { count: pendingRx },
    { data: myAppts },
    { data: paidAppointmentInvoices },
  ] = await Promise.all([
    supabase
      .from("visits")
      .select("id", { count: "exact", head: true })
      .eq("hospital_id", ctx.hospitalId)
      .gte("opened_at", todayRange.startIso)
      .lt("opened_at", todayRange.endExclusiveIso),
    supabase
      .from("payments")
      .select("amount_minor")
      .eq("hospital_id", ctx.hospitalId)
      .gte("paid_at", todayRange.startIso)
      .lt("paid_at", todayRange.endExclusiveIso),
    ctx.hasIpd
      ? supabase.from("beds").select("status").eq("hospital_id", ctx.hospitalId)
      : Promise.resolve({ data: [] as Array<{ status: string }> }),
    supabase
      .from("invoices")
      .select("total_minor, discount_minor, paid_minor, status")
      .eq("hospital_id", ctx.hospitalId)
      .in("status", ["unpaid", "partial"]),
    supabase
      .from("lab_orders")
      .select("id", { count: "exact", head: true })
      .eq("hospital_id", ctx.hospitalId)
      .in("status", ["new", "waiting_payment", "in_progress"]),
    supabase
      .from("prescriptions")
      .select("id", { count: "exact", head: true })
      .eq("hospital_id", ctx.hospitalId)
      .in("status", ["new", "waiting_payment", "ready"]),
    ctx.role === "doctor"
      ? supabase
          .from("appointments")
          .select("visit_id")
          .eq("hospital_id", ctx.hospitalId)
          .eq("doctor_id", ctx.userId)
          .in("status", ["present", "in_consultation"])
      : Promise.resolve({ data: [] as Array<{ visit_id: string }> }),
    ctx.role === "doctor"
      ? supabase
          .from("invoices")
          .select("visit_id")
          .eq("hospital_id", ctx.hospitalId)
          .eq("category", "appointment")
          .eq("status", "paid")
      : Promise.resolve({ data: [] as Array<{ visit_id: string }> }),
  ]);

  const todayIncomeMinor = (todayPayments ?? []).reduce((s, p) => s + p.amount_minor, 0);
  const outstandingMinor = (openInvoices ?? []).reduce(
    (s, i) => s + Math.max(0, i.total_minor - i.discount_minor - i.paid_minor),
    0,
  );
  const occupiedBedsCount = (beds ?? []).filter((b) => b.status === "occupied").length;
  const paidVisitIds = new Set((paidAppointmentInvoices ?? []).map((i) => i.visit_id));
  const myQueueCount = (myAppts ?? []).filter((a) => paidVisitIds.has(a.visit_id)).length;

  return {
    role: ctx.role,
    hospitalName: hospital?.name_en ?? "Clinic",
    hasIpd: hospital?.has_ipd ?? false,
    todayPatientsCount: todayVisits ?? 0,
    todayIncomeMinor,
    occupiedBedsCount,
    totalBedsCount: (beds ?? []).length,
    outstandingMinor,
    unpaidBillsCount: (openInvoices ?? []).length,
    pendingLabCount: pendingLab ?? 0,
    pendingRxCount: pendingRx ?? 0,
    myQueueCount,
  };
}
