"use server";

import type {
  ReportCapabilities,
  ReportCountSlice,
  ReportMoneySlice,
  ReportProviderLoad,
  ReportSeriesPoint,
  ReportSnapshot,
  ReportSnapshotResult,
  ReportWardOccupancy,
  ReportWorkforce,
} from "@/features/reports/report-types";
import { hasPermission, requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

const NOT_AUTHORIZED = "You do not have permission to view reports.";

function monthStart(date: Date, offset = 0): Date {
  return new Date(date.getFullYear(), date.getMonth() + offset, 1);
}

function monthKey(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(value: Date): string {
  return value.toLocaleDateString("en", { month: "short", year: "2-digit" });
}

function dayStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function toDate(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function percent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

function ageGroup(dob: string | null): string {
  const date = toDate(dob);
  if (!date) return "Unknown";
  const now = new Date();
  let age = now.getFullYear() - date.getFullYear();
  const monthDiff = now.getMonth() - date.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < date.getDate())) age -= 1;
  if (age < 18) return "0-17";
  if (age < 35) return "18-34";
  if (age < 50) return "35-49";
  if (age < 65) return "50-64";
  return "65+";
}

const APPOINTMENT_LABELS: Record<string, string> = {
  scheduled: "Scheduled",
  confirmed: "Confirmed",
  checked_in: "Checked in",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No show",
};

const TRIAGE_LABELS: Record<number, string> = {
  1: "Level 1 - Critical",
  2: "Level 2 - Emergent",
  3: "Level 3 - Urgent",
  4: "Level 4 - Less urgent",
  5: "Level 5 - Non-urgent",
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Cash",
  card: "Card",
  transfer: "Bank transfer",
  cheque: "Cheque",
  other: "Other",
};

const EMPTY_WORKFORCE: ReportWorkforce = {
  headcount: 0,
  activeStaff: 0,
  presentToday: 0,
  onLeaveToday: 0,
  pendingLeave: 0,
  attendanceRate: 0,
};

export async function getReportSnapshotAction(): Promise<ReportSnapshotResult> {
  try {
    const context = await requirePermission("reports:read");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const hospitalId = context.hospitalId;
    const supabase = await createSupabaseServerClient();

    const canClinical = hasPermission(context, "reception:patient:read");
    const canOperational =
      hasPermission(context, "inpatient:admission:read") ||
      hasPermission(context, "inpatient:dashboard:read") ||
      hasPermission(context, "inpatient:ward:manage") ||
      hasPermission(context, "inpatient:emergency:read");
    const canBilling = hasPermission(context, "finance:invoice:read");
    const canFinance = hasPermission(context, "finance:report:read");
    const canWorkforce = hasPermission(context, "hr:staff:read");
    const canLab = hasPermission(context, "lab:order:read");
    const canImaging = hasPermission(context, "radiology:order:read");

    const capabilities: ReportCapabilities = {
      canClinical,
      canOperational,
      canFinancial: canBilling || canFinance,
      canWorkforce,
      canExport: hasPermission(context, "reports:export"),
      canPrint: hasPermission(context, "reports:print"),
    };

    const now = new Date();
    const today = dayStart(now);
    const currentMonth = monthStart(now);
    const lastThirtyDays = new Date(now.getTime() - 30 * 86_400_000);
    const windowStart = monthStart(now, -5);
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const todayKey = now.toISOString().slice(0, 10);

    const hospitalQuery = supabase
      .from("hospitals")
      .select("currency")
      .eq("id", hospitalId)
      .maybeSingle();

    const patientsQuery = supabase
      .from("patients")
      .select("id, date_of_birth, created_at")
      .eq("hospital_id", hospitalId)
      .is("deleted_at", null)
      .limit(5000);

    const appointmentsQuery = supabase
      .from("appointments")
      .select("id, status, starts_at, created_at, provider_id")
      .eq("hospital_id", hospitalId)
      .is("deleted_at", null)
      .gte("starts_at", windowStart.toISOString())
      .limit(5000);

    const visitsQuery = supabase
      .from("visits")
      .select("id, status, created_at, started_at, completed_at, provider_id")
      .eq("hospital_id", hospitalId)
      .is("deleted_at", null)
      .gte("created_at", windowStart.toISOString())
      .limit(5000);

    const diagnosesQuery = supabase
      .from("diagnoses")
      .select("description, diagnosed_at")
      .eq("hospital_id", hospitalId)
      .is("deleted_at", null)
      .gte("diagnosed_at", windowStart.toISOString())
      .limit(2000);

    const invoicesQuery = canBilling
      ? supabase.rpc("list_invoices", { p_limit: 1000 })
      : Promise.resolve({ data: [], error: null });

    const expensesQuery = supabase
      .from("expenses")
      .select("amount_minor, category, expense_date, status")
      .eq("hospital_id", hospitalId)
      .is("deleted_at", null)
      .gte("expense_date", windowStart.toISOString().slice(0, 10))
      .limit(2000);

    const paymentsQuery = supabase
      .from("payments")
      .select("amount_minor, payment_method, paid_at")
      .eq("hospital_id", hospitalId)
      .is("deleted_at", null)
      .gte("paid_at", lastThirtyDays.toISOString())
      .limit(2000);

    const wardsQuery = supabase
      .from("wards")
      .select("id, name, is_active")
      .eq("hospital_id", hospitalId)
      .order("name");

    const bedsQuery = supabase
      .from("beds")
      .select("id, ward_id, status")
      .eq("hospital_id", hospitalId);

    const admissionsQuery = supabase
      .from("admissions")
      .select("id, admitted_at, discharged_at, status")
      .eq("hospital_id", hospitalId)
      .gte("admitted_at", windowStart.toISOString())
      .limit(2000);

    const emergencyQuery = supabase
      .from("emergency_cases")
      .select("id, triage_level, status, arrived_at")
      .eq("hospital_id", hospitalId)
      .gte("arrived_at", lastThirtyDays.toISOString())
      .limit(1000);

    const labQuery = canLab
      ? supabase
          .from("lab_orders")
          .select("id, status, ordered_at")
          .eq("hospital_id", hospitalId)
          .gte("ordered_at", lastThirtyDays.toISOString())
          .limit(2000)
      : Promise.resolve({ data: [], error: null });

    const imagingQuery = canImaging
      ? supabase
          .from("orders")
          .select("id, status, created_at")
          .eq("hospital_id", hospitalId)
          .eq("kind", "radiology")
          .gte("created_at", lastThirtyDays.toISOString())
          .limit(2000)
      : Promise.resolve({ data: [], error: null });

    const staffQuery = supabase
      .from("staff")
      .select("id, is_active")
      .eq("hospital_id", hospitalId)
      .is("deleted_at", null)
      .limit(2000);

    const attendanceQuery = supabase
      .from("attendance")
      .select("staff_id, status")
      .eq("hospital_id", hospitalId)
      .eq("attendance_date", todayKey)
      .is("deleted_at", null)
      .limit(2000);

    const leaveQuery = supabase
      .from("leave_requests")
      .select("staff_id, status, start_date, end_date")
      .eq("hospital_id", hospitalId)
      .is("deleted_at", null)
      .limit(2000);

    const [
      hospitalResult,
      patientsResult,
      appointmentsResult,
      visitsResult,
      diagnosesResult,
      invoiceResult,
      expenseResult,
      paymentResult,
      wardsResult,
      bedsResult,
      admissionsResult,
      emergencyResult,
      labResult,
      imagingResult,
      staffResult,
      attendanceResult,
      leaveResult,
    ] = await Promise.all([
      hospitalQuery,
      patientsQuery,
      appointmentsQuery,
      visitsQuery,
      diagnosesQuery,
      invoicesQuery,
      expensesQuery,
      paymentsQuery,
      wardsQuery,
      bedsQuery,
      admissionsQuery,
      emergencyQuery,
      labQuery,
      imagingQuery,
      staffQuery,
      attendanceQuery,
      leaveQuery,
    ]);

    if (
      patientsResult.error ||
      appointmentsResult.error ||
      visitsResult.error ||
      diagnosesResult.error ||
      invoiceResult.error ||
      expenseResult.error ||
      paymentResult.error ||
      wardsResult.error ||
      bedsResult.error ||
      admissionsResult.error ||
      emergencyResult.error ||
      labResult.error ||
      imagingResult.error ||
      staffResult.error ||
      attendanceResult.error ||
      leaveResult.error
    ) {
      return { ok: false, error: "Could not load report data. Try again." };
    }

    const currency = (hospitalResult.data?.currency ?? "AFN").trim();
    const patients = patientsResult.data ?? [];
    const appointments = appointmentsResult.data ?? [];
    const visits = visitsResult.data ?? [];
    const diagnoses = diagnosesResult.data ?? [];
    const invoices = invoiceResult.data ?? [];
    const expenses = expenseResult.data ?? [];
    const payments = paymentResult.data ?? [];
    const wards = wardsResult.data ?? [];
    const beds = bedsResult.data ?? [];
    const admissions = admissionsResult.data ?? [];
    const emergency = emergencyResult.data ?? [];
    const labOrders = labResult.data ?? [];
    const imagingOrders = imagingResult.data ?? [];
    const staff = staffResult.data ?? [];
    const attendance = attendanceResult.data ?? [];
    const leaveRequests = leaveResult.data ?? [];

    const profilesResult = await supabase
      .from("profiles")
      .select("user_id, full_name")
      .eq("hospital_id", hospitalId)
      .limit(1000);
    if (profilesResult.error) {
      return { ok: false, error: "Could not load report data. Try again." };
    }
    const providerNames = new Map<string, string>();
    for (const profile of profilesResult.data ?? []) {
      providerNames.set(profile.user_id, profile.full_name);
    }

    const registrationTrend: ReportSeriesPoint[] = [];
    const revenueTrend: ReportSeriesPoint[] = [];
    const admissionTrend: ReportSeriesPoint[] = [];

    for (let offset = 5; offset >= 0; offset -= 1) {
      const start = monthStart(now, -offset);
      const key = monthKey(start);
      const label = monthLabel(start);

      const newPatients = patients.filter((row) => {
        const created = toDate(row.created_at);
        return created ? monthKey(created) === key : false;
      }).length;
      const monthAppointments = appointments.filter((row) => {
        const starts = toDate(row.starts_at);
        return starts ? monthKey(starts) === key : false;
      }).length;
      registrationTrend.push({ key, label, primary: newPatients, secondary: monthAppointments });

      const revenueMinor = invoices
        .filter((row) => row.status !== "draft" && row.status !== "voided")
        .filter((row) => {
          const issued = toDate(row.issued_at ?? row.created_at);
          return issued ? monthKey(issued) === key : false;
        })
        .reduce((sum, row) => sum + Number(row.total_minor), 0);
      const expenseMinor = expenses
        .filter((row) => row.status !== "void")
        .filter((row) => {
          const date = toDate(row.expense_date);
          return date ? monthKey(date) === key : false;
        })
        .reduce((sum, row) => sum + Number(row.amount_minor), 0);
      revenueTrend.push({ key, label, primary: revenueMinor, secondary: expenseMinor });

      const monthlyAdmissions = admissions.filter((row) => {
        const admitted = toDate(row.admitted_at);
        return admitted ? monthKey(admitted) === key : false;
      }).length;
      const monthlyDischarges = admissions.filter((row) => {
        const discharged = toDate(row.discharged_at);
        return discharged ? monthKey(discharged) === key : false;
      }).length;
      admissionTrend.push({
        key,
        label,
        primary: monthlyAdmissions,
        secondary: monthlyDischarges,
      });
    }

    const appointmentStatusTotals = new Map<string, number>();
    for (const appointment of appointments) {
      const starts = toDate(appointment.starts_at);
      if (!starts || starts < lastThirtyDays) continue;
      appointmentStatusTotals.set(
        appointment.status,
        (appointmentStatusTotals.get(appointment.status) ?? 0) + 1,
      );
    }
    const appointmentStatuses: ReportCountSlice[] = Array.from(
      appointmentStatusTotals.entries(),
    )
      .map(([status, count]) => ({
        key: status,
        label: APPOINTMENT_LABELS[status] ?? status,
        count,
      }))
      .sort((a, b) => b.count - a.count);

    const providerTotals = new Map<string, { visits: number; completed: number }>();
    for (const visit of visits) {
      const created = toDate(visit.created_at);
      if (!created || created < lastThirtyDays) continue;
      if (!visit.provider_id) continue;
      const entry = providerTotals.get(visit.provider_id) ?? { visits: 0, completed: 0 };
      entry.visits += 1;
      if (visit.status === "completed") entry.completed += 1;
      providerTotals.set(visit.provider_id, entry);
    }
    const providerLoad: ReportProviderLoad[] = Array.from(providerTotals.entries())
      .map(([id, entry]) => ({
        id,
        name: providerNames.get(id) ?? "Unassigned provider",
        visits: entry.visits,
        completed: entry.completed,
      }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 8);

    const diagnosisTotals = new Map<string, number>();
    for (const diagnosis of diagnoses) {
      const name = diagnosis.description.trim() || "Unspecified";
      diagnosisTotals.set(name, (diagnosisTotals.get(name) ?? 0) + 1);
    }
    const topDiagnoses: ReportCountSlice[] = Array.from(diagnosisTotals.entries())
      .map(([name, count]) => ({ key: name, label: name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const ageTotals = new Map<string, number>();
    for (const patient of patients) {
      const group = ageGroup(patient.date_of_birth);
      ageTotals.set(group, (ageTotals.get(group) ?? 0) + 1);
    }
    const ageOrder = ["0-17", "18-34", "35-49", "50-64", "65+", "Unknown"];
    const ageGroups: ReportCountSlice[] = ageOrder
      .filter((group) => (ageTotals.get(group) ?? 0) > 0)
      .map((group) => ({
        key: group,
        label: group === "Unknown" ? "Unknown" : `${group} yrs`,
        count: ageTotals.get(group) ?? 0,
      }));

    const wardNames = new Map(wards.map((ward) => [ward.id, ward.name]));
    const wardTotals = new Map<string, { total: number; occupied: number }>();
    for (const bed of beds) {
      const entry = wardTotals.get(bed.ward_id) ?? { total: 0, occupied: 0 };
      entry.total += 1;
      if (bed.status === "occupied") entry.occupied += 1;
      wardTotals.set(bed.ward_id, entry);
    }
    const bedOccupancy: ReportWardOccupancy[] = Array.from(wardTotals.entries())
      .map(([id, entry]) => ({
        id,
        name: wardNames.get(id) ?? "Unassigned ward",
        total: entry.total,
        occupied: entry.occupied,
      }))
      .sort((a, b) => b.total - a.total);

    const triageTotals = new Map<number, number>();
    for (const item of emergency) {
      triageTotals.set(item.triage_level, (triageTotals.get(item.triage_level) ?? 0) + 1);
    }
    const triageLevels: ReportCountSlice[] = [1, 2, 3, 4, 5]
      .map((level) => ({
        key: String(level),
        label: TRIAGE_LABELS[level] ?? `Level ${level}`,
        count: triageTotals.get(level) ?? 0,
      }))
      .filter((slice) => slice.count > 0);

    const expenseTotals = new Map<string, { amountMinor: number; count: number }>();
    for (const expense of expenses) {
      if (expense.status === "void") continue;
      const date = toDate(expense.expense_date);
      if (!date || date < currentMonth) continue;
      const entry = expenseTotals.get(expense.category) ?? { amountMinor: 0, count: 0 };
      entry.amountMinor += Number(expense.amount_minor);
      entry.count += 1;
      expenseTotals.set(expense.category, entry);
    }
    const expenseCategories: ReportMoneySlice[] = Array.from(expenseTotals.entries())
      .map(([category, entry]) => ({
        key: category,
        label: category,
        amountMinor: entry.amountMinor,
        count: entry.count,
      }))
      .sort((a, b) => b.amountMinor - a.amountMinor)
      .slice(0, 8);

    const agingBuckets = [
      { key: "0-30", label: "0-30 days", min: 0, max: 30 },
      { key: "31-60", label: "31-60 days", min: 31, max: 60 },
      { key: "61-90", label: "61-90 days", min: 61, max: 90 },
      { key: "90+", label: "90+ days", min: 91, max: Number.POSITIVE_INFINITY },
    ];
    const arAging: ReportMoneySlice[] = agingBuckets.map((bucket) => {
      let amountMinor = 0;
      let count = 0;
      for (const invoice of invoices) {
        if (invoice.status === "draft" || invoice.status === "voided") continue;
        const paid = Number(invoice.paid_minor);
        const credit = Number(invoice.credit_minor);
        const balance = Math.max(0, Number(invoice.total_minor) - paid - credit);
        if (balance <= 0) continue;
        const issued = toDate(invoice.issued_at ?? invoice.created_at);
        if (!issued) continue;
        const days = Math.floor((now.getTime() - issued.getTime()) / 86_400_000);
        if (days >= bucket.min && days <= bucket.max) {
          amountMinor += balance;
          count += 1;
        }
      }
      return {
        key: bucket.key,
        label: bucket.label,
        amountMinor,
        count,
      };
    });

    const methodTotals = new Map<string, { amountMinor: number; count: number }>();
    for (const payment of payments) {
      const paidAt = toDate(payment.paid_at);
      if (!paidAt || paidAt < lastThirtyDays) continue;
      const entry = methodTotals.get(payment.payment_method) ?? {
        amountMinor: 0,
        count: 0,
      };
      entry.amountMinor += Number(payment.amount_minor);
      entry.count += 1;
      methodTotals.set(payment.payment_method, entry);
    }
    const paymentMethods: ReportMoneySlice[] = Array.from(methodTotals.entries())
      .map(([method, entry]) => ({
        key: method,
        label: PAYMENT_METHOD_LABELS[method] ?? method,
        amountMinor: entry.amountMinor,
        count: entry.count,
      }))
      .sort((a, b) => b.amountMinor - a.amountMinor);

    const activeStaff = staff.filter((row) => row.is_active);
    const presentToday = attendance.filter(
      (row) => row.status === "present" || row.status === "late",
    ).length;
    const onLeaveToday = leaveRequests.filter(
      (row) =>
        row.status === "approved" &&
        row.start_date <= todayKey &&
        row.end_date >= todayKey,
    ).length;
    const pendingLeave = leaveRequests.filter((row) => row.status === "pending").length;
    const workforce: ReportWorkforce = canWorkforce
      ? {
          headcount: staff.length,
          activeStaff: activeStaff.length,
          presentToday,
          onLeaveToday,
          pendingLeave,
          attendanceRate: percent(presentToday, activeStaff.length),
        }
      : EMPTY_WORKFORCE;

    const totalPatients = patients.length;
    const newPatientsMonth = patients.filter((row) => {
      const created = toDate(row.created_at);
      return created ? created >= currentMonth : false;
    }).length;
    const appointmentsToday = appointments.filter((row) => {
      const starts = toDate(row.starts_at);
      return starts ? starts >= today && starts < new Date(today.getTime() + 86_400_000) : false;
    }).length;
    const appointmentsMonth = appointments.filter((row) => {
      const starts = toDate(row.starts_at);
      return starts ? starts >= currentMonth : false;
    }).length;
    const completedVisitsMonth = visits.filter((row) => {
      const completed = toDate(row.completed_at ?? row.created_at);
      return row.status === "completed" && completed ? completed >= currentMonth : false;
    }).length;

    const revenueMonthMinor = invoices
      .filter((row) => row.status !== "draft" && row.status !== "voided")
      .filter((row) => {
        const issued = toDate(row.issued_at ?? row.created_at);
        return issued ? issued >= currentMonth : false;
      })
      .reduce((sum, row) => sum + Number(row.total_minor), 0);
    const expensesMonthMinor = expenses
      .filter((row) => row.status !== "void")
      .filter((row) => {
        const date = toDate(row.expense_date);
        return date ? date >= currentMonth : false;
      })
      .reduce((sum, row) => sum + Number(row.amount_minor), 0);
    const outstandingMinor = invoices
      .filter((row) => row.status !== "draft" && row.status !== "voided")
      .reduce((sum, row) => {
        const paid = Number(row.paid_minor);
        const credit = Number(row.credit_minor);
        return sum + Math.max(0, Number(row.total_minor) - paid - credit);
      }, 0);

    const bedTotal = beds.length;
    const bedOccupied = beds.filter((row) => row.status === "occupied").length;

    const waitMinutes = visits
      .filter((row) => {
        const created = toDate(row.created_at);
        return created ? created >= lastThirtyDays : false;
      })
      .map((row) => {
        const created = toDate(row.created_at);
        const started = toDate(row.started_at);
        if (!created || !started) return null;
        const minutes = (started.getTime() - created.getTime()) / 60_000;
        return minutes >= 0 ? minutes : null;
      })
      .filter((value): value is number => value !== null);

    const stayDays = admissions
      .filter((row) => row.discharged_at)
      .map((row) => {
        const admitted = toDate(row.admitted_at);
        const discharged = toDate(row.discharged_at);
        if (!admitted || !discharged) return null;
        const days = (discharged.getTime() - admitted.getTime()) / 86_400_000;
        return days >= 0 ? days : null;
      })
      .filter((value): value is number => value !== null);

    const emergencyActive = emergency.filter(
      (row) => row.status === "waiting" || row.status === "in_treatment",
    ).length;
    const labPending = labOrders.filter(
      (row) =>
        row.status !== "completed" && row.status !== "verified" && row.status !== "cancelled",
    ).length;
    const imagingPending = imagingOrders.filter(
      (row) => row.status !== "completed" && row.status !== "cancelled",
    ).length;

    const snapshot: ReportSnapshot = {
      currency,
      generatedAt: now.toISOString(),
      stats: {
        totalPatients,
        newPatientsMonth,
        appointmentsToday,
        appointmentsMonth,
        completedVisitsMonth,
        revenueMonthMinor,
        expensesMonthMinor,
        outstandingMinor,
        bedTotal,
        bedOccupied,
        bedOccupancyPct: percent(bedOccupied, bedTotal),
        avgWaitMinutes: Math.round(average(waitMinutes)),
        avgStayDays: Math.round(average(stayDays) * 10) / 10,
        emergencyActive,
        labPending,
        imagingPending,
        headcount: workforce.headcount,
        presentToday: workforce.presentToday,
        onLeaveToday: workforce.onLeaveToday,
        pendingLeave: workforce.pendingLeave,
        attendanceRate: workforce.attendanceRate,
      },
      registrationTrend,
      revenueTrend,
      appointmentStatuses,
      providerLoad,
      topDiagnoses,
      ageGroups,
      bedOccupancy,
      admissionTrend,
      triageLevels,
      expenseCategories,
      arAging,
      paymentMethods,
      workforce,
      capabilities,
    };

    return { ok: true, snapshot };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}
