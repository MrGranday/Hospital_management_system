import "server-only";

import { dayRangeInTimeZone, todayInTimeZone } from "@/lib/time/hospital-time";
import { getAuthContext } from "@/server/auth/session";
import { getFinanceReport } from "@/server/hospital/finance";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type FinanceTodaySummary = {
  incomeBySource: Record<string, number>;
  totalIncomeMinor: number;
  totalExpensesMinor: number;
  totalMedicinePurchasesMinor: number;
  totalRefundsMinor: number;
  netMinor: number;
  outstandingMinor: number;
};

export type DoctorQueueSummary = {
  doctorId: string;
  doctorName: string;
  queueCount: number;
};

export type RoleDashboardData = {
  role: string;
  hospitalName: string;
  hasIpd: boolean;
  todayPatientsCount: number;
  todayIncomeMinor: number;
  occupiedBedsCount: number;
  totalBedsCount: number;
  freeBedsCount: number;
  outstandingMinor: number;
  unpaidBillsCount: number;
  pendingLabCount: number;
  pendingRxCount: number;
  myQueueCount: number;
  allPresentCount: number;
  todayAppointmentsCount: number;
  doctorQueues: DoctorQueueSummary[];
  rxNewCount: number;
  rxWaitingPaymentCount: number;
  rxReadyCount: number;
  labNewCount: number;
  labWaitingPaymentCount: number;
  labInProgressCount: number;
  labDoneCount: number;
  financeToday: FinanceTodaySummary | null;
};

function emptyDashboard(role: string, hospitalName = "Clinic"): RoleDashboardData {
  return {
    role,
    hospitalName,
    hasIpd: false,
    todayPatientsCount: 0,
    todayIncomeMinor: 0,
    occupiedBedsCount: 0,
    totalBedsCount: 0,
    freeBedsCount: 0,
    outstandingMinor: 0,
    unpaidBillsCount: 0,
    pendingLabCount: 0,
    pendingRxCount: 0,
    myQueueCount: 0,
    allPresentCount: 0,
    todayAppointmentsCount: 0,
    doctorQueues: [],
    rxNewCount: 0,
    rxWaitingPaymentCount: 0,
    rxReadyCount: 0,
    labNewCount: 0,
    labWaitingPaymentCount: 0,
    labInProgressCount: 0,
    labDoneCount: 0,
    financeToday: null,
  };
}

export async function getRoleDashboardData(): Promise<RoleDashboardData> {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.hospitalId) return emptyDashboard(ctx?.role ?? "");

  const supabase = await createSupabaseServerClient();
  const { data: hospital } = await supabase
    .from("hospitals")
    .select("name_en, has_ipd, timezone")
    .eq("id", ctx.hospitalId)
    .single();
  const timeZone = hospital?.timezone ?? undefined;
  const today = todayInTimeZone(timeZone);
  const todayRange = dayRangeInTimeZone(today, timeZone);
  const isReceptionist = ctx.role === "receptionist";
  const isDoctor = ctx.role === "doctor";
  const isPharmacist = ctx.role === "pharmacist";
  const isLab = ctx.role === "lab_technician";
  const isFinance = ctx.role === "finance_manager";

  const [
    { count: todayVisits },
    { data: todayPayments },
    { data: beds },
    { data: openInvoices },
    { data: rxRows },
    { data: labRows },
    { data: todayApptRows },
    { data: openVisits },
    { data: presentAppts },
    { data: allPresentAppts },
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
    isPharmacist
      ? supabase
          .from("prescriptions")
          .select("status")
          .eq("hospital_id", ctx.hospitalId)
          .in("status", ["new", "waiting_payment", "ready"])
      : Promise.resolve({ data: [] as Array<{ status: string }> }),
    isLab
      ? supabase
          .from("lab_orders")
          .select("status")
          .eq("hospital_id", ctx.hospitalId)
          .in("status", ["new", "waiting_payment", "in_progress", "done"])
      : Promise.resolve({ data: [] as Array<{ status: string }> }),
    isReceptionist
      ? supabase
          .from("appointments")
          .select("doctor_id, status")
          .eq("hospital_id", ctx.hospitalId)
          .eq("appointment_date", today)
          .neq("status", "cancelled")
      : Promise.resolve({ data: [] as Array<{ doctor_id: string; status: string }> }),
    isDoctor
      ? supabase
          .from("visits")
          .select("id")
          .eq("hospital_id", ctx.hospitalId)
          .eq("status", "open")
      : Promise.resolve({ data: [] as Array<{ id: string }> }),
    isDoctor
      ? supabase
          .from("appointments")
          .select("visit_id")
          .eq("hospital_id", ctx.hospitalId)
          .eq("doctor_id", ctx.userId)
          .in("status", ["present", "in_consultation"])
      : Promise.resolve({ data: [] as Array<{ visit_id: string }> }),
    isDoctor
      ? supabase
          .from("appointments")
          .select("visit_id")
          .eq("hospital_id", ctx.hospitalId)
          .in("status", ["present", "in_consultation"])
      : Promise.resolve({ data: [] as Array<{ visit_id: string }> }),
    isDoctor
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
  const totalBedsCount = (beds ?? []).length;
  const freeBedsCount = (beds ?? []).filter((b) => b.status === "free").length;

  const rxNewCount = (rxRows ?? []).filter((r) => r.status === "new").length;
  const rxWaitingPaymentCount = (rxRows ?? []).filter(
    (r) => r.status === "waiting_payment",
  ).length;
  const rxReadyCount = (rxRows ?? []).filter((r) => r.status === "ready").length;
  const pendingRxCount = rxNewCount + rxWaitingPaymentCount + rxReadyCount;

  const labNewCount = (labRows ?? []).filter((r) => r.status === "new").length;
  const labWaitingPaymentCount = (labRows ?? []).filter(
    (r) => r.status === "waiting_payment",
  ).length;
  const labInProgressCount = (labRows ?? []).filter((r) => r.status === "in_progress").length;
  const labDoneCount = (labRows ?? []).filter((r) => r.status === "done").length;
  const pendingLabCount = labNewCount + labWaitingPaymentCount + labInProgressCount;

  const openVisitIds = new Set((openVisits ?? []).map((v) => v.id));
  const paidVisitIds = new Set((paidAppointmentInvoices ?? []).map((i) => i.visit_id));
  const myQueueCount = (presentAppts ?? []).filter(
    (a) => openVisitIds.has(a.visit_id) && paidVisitIds.has(a.visit_id),
  ).length;
  const allPresentCount = (allPresentAppts ?? []).filter(
    (a) => openVisitIds.has(a.visit_id) && paidVisitIds.has(a.visit_id),
  ).length;

  const todayAppointmentsCount = (todayApptRows ?? []).length;
  const queueByDoctor = new Map<string, number>();
  for (const appointment of todayApptRows ?? []) {
    if (appointment.status !== "present" && appointment.status !== "in_consultation") continue;
    queueByDoctor.set(
      appointment.doctor_id,
      (queueByDoctor.get(appointment.doctor_id) ?? 0) + 1,
    );
  }
  let doctorQueues: DoctorQueueSummary[] = [];
  if (queueByDoctor.size > 0) {
    const admin = createSupabaseAdminClient(ctx.userId);
    const { data: doctorProfiles } = await admin
      .from("profiles")
      .select("user_id, full_name")
      .eq("hospital_id", ctx.hospitalId)
      .in("user_id", [...queueByDoctor.keys()]);
    const nameMap = new Map(
      (doctorProfiles ?? []).map((profile) => [profile.user_id, profile.full_name]),
    );
    doctorQueues = [...queueByDoctor.entries()]
      .map(([doctorId, queueCount]) => ({
        doctorId,
        doctorName: nameMap.get(doctorId) ?? "Doctor",
        queueCount,
      }))
      .sort((a, b) => a.doctorName.localeCompare(b.doctorName));
  }

  let financeToday: FinanceTodaySummary | null = null;
  if (isFinance) {
    const report = await getFinanceReport(today, today);
    financeToday = {
      incomeBySource: report.incomeBySource,
      totalIncomeMinor: report.totalIncomeMinor,
      totalExpensesMinor: report.totalExpensesMinor,
      totalMedicinePurchasesMinor: report.totalMedicinePurchasesMinor,
      totalRefundsMinor: report.totalRefundsMinor,
      netMinor: report.netMinor,
      outstandingMinor: report.outstandingMinor,
    };
  }

  return {
    role: ctx.role,
    hospitalName: hospital?.name_en ?? "Clinic",
    hasIpd: hospital?.has_ipd ?? false,
    todayPatientsCount: todayVisits ?? 0,
    todayIncomeMinor,
    occupiedBedsCount,
    totalBedsCount,
    freeBedsCount,
    outstandingMinor,
    unpaidBillsCount: (openInvoices ?? []).length,
    pendingLabCount,
    pendingRxCount,
    myQueueCount,
    allPresentCount,
    todayAppointmentsCount,
    doctorQueues,
    rxNewCount,
    rxWaitingPaymentCount,
    rxReadyCount,
    labNewCount,
    labWaitingPaymentCount,
    labInProgressCount,
    labDoneCount,
    financeToday,
  };
}
