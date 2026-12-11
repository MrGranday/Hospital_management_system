"use server";

import { revalidatePath } from "next/cache";

import type {
  HrAttendance,
  HrAttendancePoint,
  HrCapabilities,
  HrDepartment,
  HrDepartmentSlice,
  HrLeave,
  HrProfileOption,
  HrShift,
  HrSnapshotResult,
  HrStaff,
} from "@/features/hr/hr-types";
import {
  attendanceCreateSchema,
  departmentCreateSchema,
  leaveRequestCreateSchema,
  shiftCreateSchema,
  staffCreateSchema,
} from "@/lib/hr/schema";
import { hasPermission, requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

type ActionResult = { ok: true } | { ok: false; error: string };

const NOT_AUTHORIZED = "You do not have permission to perform this action.";

function revalidateHr() {
  revalidatePath("/app/hr");
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function attendanceBucket(status: string): "present" | "absent" | "leave" {
  if (status === "present" || status === "late") return "present";
  if (status === "leave" || status === "holiday") return "leave";
  return "absent";
}

export async function getHrSnapshotAction(): Promise<HrSnapshotResult> {
  try {
    const context = await requirePermission("hr:staff:read");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const hospitalId = context.hospitalId;
    const supabase = await createSupabaseServerClient();
    const today = startOfToday();
    const todayKey = dateKey(today);
    const trendStart = new Date(today.getTime() - 6 * 86_400_000);

    const [
      hospitalResult,
      departmentResult,
      staffResult,
      profileResult,
      attendanceResult,
      shiftResult,
      leaveResult,
    ] = await Promise.all([
      supabase.from("hospitals").select("currency").eq("id", hospitalId).maybeSingle(),
      supabase
        .from("departments")
        .select("id, name, description, is_active")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .order("name", { ascending: true }),
      supabase
        .from("staff")
        .select(
          "id, user_id, employee_id, job_title, department_id, employment_type, hire_date, salary_annual_minor, currency, is_active",
        )
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .order("employee_id", { ascending: true }),
      supabase
        .from("profiles")
        .select("user_id, full_name, username")
        .eq("hospital_id", hospitalId)
        .eq("is_active", true),
      supabase
        .from("attendance")
        .select("id, staff_id, attendance_date, clock_in, clock_out, status")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .gte("attendance_date", dateKey(trendStart))
        .order("attendance_date", { ascending: false }),
      supabase
        .from("shifts")
        .select("id, staff_id, shift_date, start_time, end_time, break_minutes, status")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .order("shift_date", { ascending: false })
        .limit(200),
      supabase
        .from("leave_requests")
        .select("id, staff_id, leave_type, start_date, end_date, days, status, reason, created_at")
        .eq("hospital_id", hospitalId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(200),
    ]);

    if (departmentResult.error) return { ok: false, error: "Could not load departments." };
    if (staffResult.error) return { ok: false, error: "Could not load staff." };
    if (profileResult.error) return { ok: false, error: "Could not load staff profiles." };
    if (attendanceResult.error) return { ok: false, error: "Could not load attendance." };
    if (shiftResult.error) return { ok: false, error: "Could not load shifts." };
    if (leaveResult.error) return { ok: false, error: "Could not load leave requests." };

    const currency = (hospitalResult.data?.currency ?? "AFN").trim();
    const profileMap = new Map(
      (profileResult.data ?? []).map((profile) => [
        profile.user_id,
        {
          name: profile.full_name,
          username: profile.username,
        },
      ]),
    );

    const departmentNameMap = new Map(
      (departmentResult.data ?? []).map((department) => [department.id, department.name]),
    );

    const staff: HrStaff[] = (staffResult.data ?? []).map((row) => {
      const profile = profileMap.get(row.user_id);
      return {
        id: row.id,
        userId: row.user_id,
        name: profile?.name ?? "Unnamed staff",
        username: profile?.username ?? null,
        employeeId: row.employee_id,
        jobTitle: row.job_title,
        departmentId: row.department_id,
        departmentName: row.department_id
          ? (departmentNameMap.get(row.department_id) ?? "Unassigned")
          : "Unassigned",
        employmentType: row.employment_type,
        hireDate: row.hire_date,
        salaryAnnualMinor: row.salary_annual_minor,
        currency: row.currency.trim(),
        isActive: row.is_active,
      };
    });

    const staffNameMap = new Map(staff.map((member) => [member.id, member.name]));

    const departments: HrDepartment[] = (departmentResult.data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      isActive: row.is_active,
      staffCount: staff.filter((member) => member.departmentId === row.id).length,
    }));

    const attendanceRows = attendanceResult.data ?? [];

    const attendance: HrAttendance[] = attendanceRows.map((row) => ({
      id: row.id,
      staffId: row.staff_id,
      staffName: staffNameMap.get(row.staff_id) ?? "Unknown staff",
      attendanceDate: row.attendance_date,
      clockIn: row.clock_in,
      clockOut: row.clock_out,
      status: row.status,
    }));

    const shifts: HrShift[] = (shiftResult.data ?? []).map((row) => ({
      id: row.id,
      staffId: row.staff_id,
      staffName: staffNameMap.get(row.staff_id) ?? "Unknown staff",
      shiftDate: row.shift_date,
      startTime: row.start_time,
      endTime: row.end_time,
      breakMinutes: row.break_minutes,
      status: row.status,
    }));

    const leaveRequests: HrLeave[] = (leaveResult.data ?? []).map((row) => ({
      id: row.id,
      staffId: row.staff_id,
      staffName: staffNameMap.get(row.staff_id) ?? "Unknown staff",
      leaveType: row.leave_type,
      startDate: row.start_date,
      endDate: row.end_date,
      days: Number(row.days),
      status: row.status,
      reason: row.reason,
      createdAt: row.created_at,
    }));

    const attendanceTrend: HrAttendancePoint[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = new Date(today.getTime() - offset * 86_400_000);
      const key = dateKey(day);
      const point: HrAttendancePoint = {
        date: key,
        label: day.toLocaleDateString("en", { weekday: "short" }),
        present: 0,
        absent: 0,
        leave: 0,
      };
      for (const row of attendanceRows) {
        if (row.attendance_date !== key) continue;
        point[attendanceBucket(row.status)] += 1;
      }
      attendanceTrend.push(point);
    }

    const departmentCounts = new Map<string, number>();
    for (const member of staff) {
      const name = member.departmentName;
      departmentCounts.set(name, (departmentCounts.get(name) ?? 0) + 1);
    }
    const departmentBreakdown: HrDepartmentSlice[] = Array.from(departmentCounts.entries())
      .map(([department, count]) => ({ department, staff: count }))
      .sort((a, b) => b.staff - a.staff);

    const linkedUserIds = new Set(staff.map((member) => member.userId));
    const unlinkedProfiles: HrProfileOption[] = (profileResult.data ?? [])
      .filter((profile) => !linkedUserIds.has(profile.user_id))
      .map((profile) => ({
        userId: profile.user_id,
        name: profile.full_name,
        username: profile.username,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const presentToday = attendanceRows.filter(
      (row) => row.attendance_date === todayKey && attendanceBucket(row.status) === "present",
    ).length;

    const onLeaveToday = leaveRequests.filter(
      (request) =>
        request.status === "approved" &&
        request.startDate <= todayKey &&
        request.endDate >= todayKey,
    ).length;

    const monthlyPayrollMinor = Math.round(
      staff.reduce((sum, member) => sum + (member.salaryAnnualMinor ?? 0), 0) / 12,
    );

    return {
      ok: true,
      snapshot: {
        currency,
        staff,
        departments,
        attendance,
        shifts,
        leaveRequests,
        attendanceTrend,
        departmentBreakdown,
        unlinkedProfiles,
        stats: {
          totalStaff: staff.length,
          activeStaff: staff.filter((member) => member.isActive).length,
          presentToday,
          onLeaveToday,
          pendingLeave: leaveRequests.filter((request) => request.status === "pending").length,
          scheduledShifts: shifts.filter(
            (shift) =>
              (shift.status === "scheduled" || shift.status === "confirmed") &&
              shift.shiftDate >= todayKey,
          ).length,
          monthlyPayrollMinor,
        },
        capabilities: {
          canRead: true,
          canCreate: hasPermission(context, "hr:staff:create"),
          canUpdate: hasPermission(context, "hr:staff:update"),
        } satisfies HrCapabilities,
      },
    };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createDepartmentAction(input: unknown): Promise<ActionResult> {
  try {
    const context = await requirePermission("hr:department:manage");
    if (!context.hospitalId) return { ok: false, error: "No hospital is associated with this account." };
    const parsed = departmentCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the department details." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("departments").insert({
      hospital_id: context.hospitalId,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      is_active: parsed.data.isActive,
    });
    if (error) return { ok: false, error: error.message || "Could not create the department." };
    revalidateHr();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createStaffAction(input: unknown): Promise<ActionResult> {
  try {
    const context = await requirePermission("hr:staff:create");
    if (!context.hospitalId) return { ok: false, error: "No hospital is associated with this account." };
    const parsed = staffCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the staff details." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("staff").insert({
      hospital_id: context.hospitalId,
      user_id: parsed.data.userId,
      employee_id: parsed.data.employeeId,
      job_title: parsed.data.jobTitle,
      department_id: parsed.data.departmentId ?? null,
      employment_type: parsed.data.employmentType,
      hire_date: parsed.data.hireDate,
      termination_date: parsed.data.terminationDate ?? null,
      salary_annual_minor: parsed.data.salaryAnnualMinor ?? null,
      currency: parsed.data.currency.toUpperCase(),
      is_active: parsed.data.isActive,
    });
    if (error) return { ok: false, error: error.message || "Could not add the staff member." };
    revalidateHr();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createShiftAction(input: unknown): Promise<ActionResult> {
  try {
    const context = await requirePermission("hr:shift:manage");
    if (!context.hospitalId) return { ok: false, error: "No hospital is associated with this account." };
    const parsed = shiftCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the shift details." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("shifts").insert({
      hospital_id: context.hospitalId,
      staff_id: parsed.data.staffId,
      shift_date: parsed.data.shiftDate,
      start_time: parsed.data.startTime,
      end_time: parsed.data.endTime,
      break_minutes: parsed.data.breakMinutes,
      status: parsed.data.status,
      notes: parsed.data.notes ?? null,
    });
    if (error) return { ok: false, error: error.message || "Could not schedule the shift." };
    revalidateHr();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createAttendanceAction(input: unknown): Promise<ActionResult> {
  try {
    const context = await requirePermission("hr:attendance:record");
    if (!context.hospitalId) return { ok: false, error: "No hospital is associated with this account." };
    const parsed = attendanceCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the attendance details." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("attendance").insert({
      hospital_id: context.hospitalId,
      staff_id: parsed.data.staffId,
      shift_id: parsed.data.shiftId ?? null,
      attendance_date: parsed.data.attendanceDate,
      clock_in: parsed.data.clockIn ?? null,
      clock_out: parsed.data.clockOut ?? null,
      status: parsed.data.status,
      notes: parsed.data.notes ?? null,
    });
    if (error) return { ok: false, error: error.message || "Could not record attendance." };
    revalidateHr();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createLeaveRequestAction(input: unknown): Promise<ActionResult> {
  try {
    const context = await requirePermission("hr:leave:request");
    if (!context.hospitalId) return { ok: false, error: "No hospital is associated with this account." };
    const parsed = leaveRequestCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the leave request." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("leave_requests").insert({
      hospital_id: context.hospitalId,
      staff_id: parsed.data.staffId,
      leave_type: parsed.data.leaveType,
      start_date: parsed.data.startDate,
      end_date: parsed.data.endDate,
      days: parsed.data.days,
      reason: parsed.data.reason,
      status: "pending",
    });
    if (error) return { ok: false, error: error.message || "Could not submit the leave request." };
    revalidateHr();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function decideLeaveRequestAction(
  leaveId: string,
  decision: "approved" | "rejected",
  rejectionReason?: string,
): Promise<ActionResult> {
  try {
    const context = await requirePermission("hr:leave:approve");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("leave_requests")
      .update({
        status: decision,
        approved_by: context.userId,
        approved_at: new Date().toISOString(),
        rejection_reason: decision === "rejected" ? (rejectionReason?.trim() || "Rejected by HR") : null,
      })
      .eq("id", leaveId);
    if (error) return { ok: false, error: error.message || "Could not update the leave request." };
    revalidateHr();
    return { ok: true };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}
