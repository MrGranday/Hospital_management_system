"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Users,
  Clock,
  Calendar,
  TrendingUp,
  Download,
  Check,
  X,
  Building2,
  ClipboardList,
  Wallet,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { KpiCard, StatusPill, ColorAvatar } from "@/components/shared/ui-bits";
import type {
  HrLeave,
  HrProfileOption,
  HrSnapshot,
  HrStaff,
} from "@/features/hr/hr-types";
import {
  createAttendanceAction,
  createDepartmentAction,
  createLeaveRequestAction,
  createShiftAction,
  createStaffAction,
  decideLeaveRequestAction,
  getHrSnapshotAction,
} from "@/features/hr/workflow-actions";
import {
  ATTENDANCE_STATUS_VALUES,
  EMPLOYMENT_TYPE_VALUES,
  LEAVE_TYPE_VALUES,
  attendanceStatusLabel,
  leaveStatusLabel,
  shiftStatusLabel,
} from "@/lib/hr/schema";
import { formatMoney, moneyFromMajor } from "@/lib/money";
import { exportToCsv } from "@/lib/print";
import { useAppStore } from "@/store/app-store";

const TABS = [
  { key: "directory", label: "Staff Directory" },
  { key: "attendance", label: "Attendance" },
  { key: "shifts", label: "Shifts" },
  { key: "leave", label: "Leave" },
  { key: "reports", label: "Reports" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

type DialogKey = "department" | "staff" | "shift" | "attendance" | "leave";

const AVATAR_COLORS = [
  "oklch(0.535 0.195 245)",
  "oklch(0.62 0.150 155)",
  "oklch(0.72 0.160 75)",
  "oklch(0.58 0.150 290)",
  "oklch(0.65 0.200 15)",
  "oklch(0.55 0.120 200)",
];

function avatarColor(id: string): string {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length] ?? "oklch(0.535 0.195 245)";
}

function todayInput(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
}

function dateLabel(value: string): string {
  if (!value) return "-";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function moneyLabel(amountMinor: number, currency: string): string {
  return formatMoney({ amountMinor, currency });
}

function staffStatusPill(staff: HrStaff): { status: "success" | "neutral"; label: string } {
  return staff.isActive ? { status: "success", label: "Active" } : { status: "neutral", label: "Inactive" };
}

function leaveStatusPill(status: string): "success" | "warning" | "danger" | "neutral" {
  if (status === "approved") return "success";
  if (status === "pending") return "warning";
  if (status === "rejected") return "danger";
  return "neutral";
}

function attendanceStatusPill(status: string): "success" | "warning" | "danger" | "neutral" {
  if (status === "present") return "success";
  if (status === "late") return "warning";
  if (status === "absent") return "danger";
  if (status === "leave") return "warning";
  return "neutral";
}

export default function HR() {
  const [activeTab, setActiveTab] = useState<TabKey>("directory");
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("all");
  const [snapshot, setSnapshot] = useState<HrSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [dialog, setDialog] = useState<DialogKey | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const { pushToast } = useAppStore();

  useEffect(() => {
    let active = true;
    getHrSnapshotAction()
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setSnapshot(result.snapshot);
          setLoadError("");
        } else {
          setSnapshot(null);
          setLoadError(result.error);
        }
      })
      .catch(() => {
        if (!active) return;
        setSnapshot(null);
        setLoadError("Could not load HR data. Try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const reload = () => setRefreshKey((value) => value + 1);

  const departments = useMemo(
    () => ["all", ...(snapshot?.departments ?? []).map((department) => department.name)],
    [snapshot],
  );

  const filteredStaff = useMemo(() => {
    const rows = snapshot?.staff ?? [];
    const query = search.trim().toLowerCase();
    return rows.filter((member) => {
      const matchesSearch =
        !query ||
        member.name.toLowerCase().includes(query) ||
        (member.username ?? "").toLowerCase().includes(query) ||
        member.employeeId.toLowerCase().includes(query) ||
        member.jobTitle.toLowerCase().includes(query);
      const matchesDepartment =
        deptFilter === "all" || member.departmentName.toLowerCase() === deptFilter.toLowerCase();
      return matchesSearch && matchesDepartment;
    });
  }, [snapshot, search, deptFilter]);

  const handleExport = () => {
    if (!snapshot) return;
    const rows = snapshot.staff.map((member) => ({
      name: member.name,
      username: member.username ?? "",
      employeeId: member.employeeId,
      jobTitle: member.jobTitle,
      department: member.departmentName,
      employmentType: member.employmentType,
      hireDate: member.hireDate,
      active: member.isActive ? "Yes" : "No",
    }));
    exportToCsv("staff.csv", rows);
    pushToast({ title: "Export started", description: "staff.csv is downloading", variant: "success" });
  };

  const handleDecision = async (leave: HrLeave, decision: "approved" | "rejected") => {
    setDecidingId(leave.id);
    const result = await decideLeaveRequestAction(leave.id, decision);
    setDecidingId(null);
    if (!result.ok) {
      pushToast({ title: "Could not update leave", description: result.error, variant: "danger" });
      return;
    }
    pushToast({
      title: decision === "approved" ? "Leave approved" : "Leave rejected",
      description: `${leave.staffName} Ãƒâ€šÃ‚Â· ${dateLabel(leave.startDate)} to ${dateLabel(leave.endDate)}`,
      variant: "success",
    });
    reload();
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-9 w-64 rounded-md bg-muted animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="h-28 rounded-xl bg-muted animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-muted animate-pulse" />
      </div>
    );
  }

  if (loadError || !snapshot) {
    return (
      <Card className="border-border/60 shadow-soft rounded-xl p-6">
        <h1 className="text-lg font-semibold">Staff &amp; HR</h1>
        <p className="mt-2 text-sm text-muted-foreground">{loadError || "Could not load HR data."}</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={reload}>
          Try again
        </Button>
      </Card>
    );
  }

  const { stats, capabilities, currency } = snapshot;
  const money = (amountMinor: number) => moneyLabel(amountMinor, currency);
  const attendanceRate = stats.activeStaff
    ? Math.round((stats.presentToday / stats.activeStaff) * 100)
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold text-brand-600 uppercase tracking-wider">
              Human Resources
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Staff &amp; HR</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Directory, attendance, shifts, leave and workforce reporting
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-9" onClick={handleExport}>
            <Download className="h-4 w-4 mr-1.5" />
            Export
          </Button>
          {capabilities.canCreate ? (
            <Button
              size="sm"
              className="h-9 bg-brand-600 hover:bg-brand-700 shadow-blue-glow"
              onClick={() => setDialog("staff")}
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Add Staff
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard label="Total Staff" value={stats.totalStaff} icon={Users} accent="brand" delay={0} sub={`${stats.activeStaff} active`} />
        <KpiCard label="Present Today" value={stats.presentToday} icon={TrendingUp} accent="emerald" sub={`${attendanceRate}% of active staff`} delay={0.05} />
        <KpiCard label="On Leave Today" value={stats.onLeaveToday} icon={Calendar} accent="amber" sub={`${stats.pendingLeave} pending requests`} delay={0.1} />
        <KpiCard label="Monthly Payroll" value={stats.monthlyPayrollMinor} format={(value) => money(Math.round(value))} icon={Wallet} accent="violet" sub="annual salary / 12" delay={0.15} />
      </div>

      <Card className="border-border/60 shadow-soft rounded-xl overflow-hidden">
        <div className="border-b border-border p-2 flex items-center gap-1 overflow-x-auto">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                activeTab === tab.key
                  ? "bg-brand-50 text-brand-700 border border-brand-200"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-5">
          {activeTab === "directory" ? (
            <div className="space-y-4">
              <div className="flex flex-col md:flex-row gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search staff, employee ID or job title..."
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="pl-9 h-9"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 bg-muted/50 rounded-lg overflow-x-auto">
                  {departments.map((department) => (
                    <button
                      key={department}
                      onClick={() => setDeptFilter(department)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
                        deptFilter === department
                          ? "bg-card text-foreground shadow-soft"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {department === "all" ? "All" : department}
                    </button>
                  ))}
                  {capabilities.canCreate ? (
                    <button
                      onClick={() => setDialog("department")}
                      className="px-3 py-1.5 rounded-md text-xs font-medium text-brand-700 hover:bg-brand-50 whitespace-nowrap inline-flex items-center gap-1"
                    >
                      <Building2 className="h-3 w-3" /> Department
                    </button>
                  ) : null}
                </div>
              </div>

              {filteredStaff.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title={snapshot.staff.length === 0 ? "No staff records yet" : "No staff match your filters"}
                  description={
                    snapshot.staff.length === 0
                      ? "Add staff after creating their login account. Only accounts without an HR record appear."
                      : "Try a different search or department."
                  }
                  action={
                    capabilities.canCreate && snapshot.staff.length === 0
                      ? { label: "Add staff", onClick: () => setDialog("staff") }
                      : undefined
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-medium">Staff</th>
                        <th scope="col" className="px-3 py-2 font-medium">Employee ID</th>
                        <th scope="col" className="px-3 py-2 font-medium">Job title</th>
                        <th scope="col" className="px-3 py-2 font-medium">Department</th>
                        <th scope="col" className="px-3 py-2 font-medium">Type</th>
                        <th scope="col" className="px-3 py-2 font-medium">Hired</th>
                        <th scope="col" className="px-3 py-2 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStaff.map((member) => {
                        const status = staffStatusPill(member);
                        return (
                          <tr key={member.id} className="border-t border-border">
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-2.5">
                                <ColorAvatar name={member.name} color={avatarColor(member.id)} size="sm" />
                                <div className="min-w-0">
                                  <p className="font-medium truncate">{member.name}</p>
                                  <p className="text-[11px] text-muted-foreground truncate">
                                    {member.username ?? "No login username"}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3 font-mono text-xs">{member.employeeId}</td>
                            <td className="px-3 py-3">{member.jobTitle}</td>
                            <td className="px-3 py-3 text-xs">{member.departmentName}</td>
                            <td className="px-3 py-3 text-xs capitalize">{member.employmentType}</td>
                            <td className="px-3 py-3 text-xs">{dateLabel(member.hireDate)}</td>
                            <td className="px-3 py-3 text-right">
                              <StatusPill status={status.status}>{status.label}</StatusPill>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}

          {activeTab === "attendance" ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-foreground mb-1">Weekly Attendance Trend</h3>
                  <p className="text-xs text-muted-foreground">Daily present, absent and leave counts</p>
                </div>
                {capabilities.canCreate ? (
                  <Button size="sm" variant="outline" className="h-8" onClick={() => setDialog("attendance")}>
                    <Plus className="h-3.5 w-3.5 mr-1.5" /> Record attendance
                  </Button>
                ) : null}
              </div>

              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={snapshot.attendanceTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.008 255)" vertical={false} />
                    <XAxis dataKey="label" stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        background: "white",
                        border: "1px solid oklch(0.92 0.008 255)",
                        borderRadius: "0.75rem",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="present" stackId="a" fill="oklch(0.62 0.150 155)" name="Present" barSize={32} />
                    <Bar dataKey="absent" stackId="a" fill="oklch(0.65 0.200 15)" name="Absent" barSize={32} />
                    <Bar dataKey="leave" stackId="a" fill="oklch(0.72 0.160 75)" name="Leave" barSize={32} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {snapshot.attendance.length === 0 ? (
                <EmptyState
                  icon={ClipboardList}
                  title="No attendance records"
                  description="Attendance recorded for the last seven days appears here."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-medium">Staff</th>
                        <th scope="col" className="px-3 py-2 font-medium">Date</th>
                        <th scope="col" className="px-3 py-2 font-medium">Clock in</th>
                        <th scope="col" className="px-3 py-2 font-medium">Clock out</th>
                        <th scope="col" className="px-3 py-2 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {snapshot.attendance.slice(0, 20).map((record) => (
                        <tr key={record.id} className="border-t border-border">
                          <td className="px-3 py-2.5">{record.staffName}</td>
                          <td className="px-3 py-2.5 text-xs">{dateLabel(record.attendanceDate)}</td>
                          <td className="px-3 py-2.5 text-xs">{clockLabel(record.clockIn)}</td>
                          <td className="px-3 py-2.5 text-xs">{clockLabel(record.clockOut)}</td>
                          <td className="px-3 py-2.5 text-right">
                            <StatusPill status={attendanceStatusPill(record.status)}>
                              {attendanceStatusLabel(record.status)}
                            </StatusPill>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}

          {activeTab === "shifts" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-foreground mb-1">Shift Schedule</h3>
                  <p className="text-xs text-muted-foreground">Scheduled and completed staff shifts</p>
                </div>
                {capabilities.canCreate ? (
                  <Button size="sm" variant="outline" className="h-8" onClick={() => setDialog("shift")}>
                    <Plus className="h-3.5 w-3.5 mr-1.5" /> Schedule shift
                  </Button>
                ) : null}
              </div>

              {snapshot.shifts.length === 0 ? (
                <EmptyState
                  icon={Clock}
                  title="No shifts scheduled"
                  description="Schedule a shift to build the staff rota."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-medium">Staff</th>
                        <th scope="col" className="px-3 py-2 font-medium">Date</th>
                        <th scope="col" className="px-3 py-2 font-medium">Time</th>
                        <th scope="col" className="px-3 py-2 font-medium">Break</th>
                        <th scope="col" className="px-3 py-2 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {snapshot.shifts.slice(0, 20).map((shift) => (
                        <tr key={shift.id} className="border-t border-border">
                          <td className="px-3 py-2.5">{shift.staffName}</td>
                          <td className="px-3 py-2.5 text-xs">{dateLabel(shift.shiftDate)}</td>
                          <td className="px-3 py-2.5 text-xs">{shift.startTime.slice(0, 5)} - {shift.endTime.slice(0, 5)}</td>
                          <td className="px-3 py-2.5 text-xs">{shift.breakMinutes} min</td>
                          <td className="px-3 py-2.5 text-right">
                            <StatusPill status={shift.status === "completed" ? "success" : shift.status === "cancelled" ? "neutral" : "info"}>
                              {shiftStatusLabel(shift.status)}
                            </StatusPill>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}

          {activeTab === "leave" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-foreground mb-1">Leave Requests</h3>
                  <p className="text-xs text-muted-foreground">
                    {stats.pendingLeave} pending request{stats.pendingLeave === 1 ? "" : "s"}
                  </p>
                </div>
                {capabilities.canCreate ? (
                  <Button size="sm" variant="outline" className="h-8" onClick={() => setDialog("leave")}>
                    <Plus className="h-3.5 w-3.5 mr-1.5" /> Request leave
                  </Button>
                ) : null}
              </div>

              {snapshot.leaveRequests.length === 0 ? (
                <EmptyState
                  icon={Calendar}
                  title="No leave requests"
                  description="Submitted leave requests and their approval status appear here."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-medium">Staff</th>
                        <th scope="col" className="px-3 py-2 font-medium">Type</th>
                        <th scope="col" className="px-3 py-2 font-medium">Dates</th>
                        <th scope="col" className="px-3 py-2 font-medium">Days</th>
                        <th scope="col" className="px-3 py-2 font-medium">Status</th>
                        <th scope="col" className="px-3 py-2 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {snapshot.leaveRequests.slice(0, 20).map((leave) => (
                        <tr key={leave.id} className="border-t border-border">
                          <td className="px-3 py-2.5">
                            <p className="font-medium">{leave.staffName}</p>
                            <p className="text-[11px] text-muted-foreground truncate max-w-[220px]">{leave.reason}</p>
                          </td>
                          <td className="px-3 py-2.5 text-xs capitalize">{leave.leaveType}</td>
                          <td className="px-3 py-2.5 text-xs">
                            {dateLabel(leave.startDate)} - {dateLabel(leave.endDate)}
                          </td>
                          <td className="px-3 py-2.5 text-xs">{leave.days}</td>
                          <td className="px-3 py-2.5">
                            <StatusPill status={leaveStatusPill(leave.status)}>
                              {leaveStatusLabel(leave.status)}
                            </StatusPill>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {leave.status === "pending" && capabilities.canUpdate ? (
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-[11px] text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                                  disabled={decidingId === leave.id}
                                  onClick={() => handleDecision(leave, "approved")}
                                >
                                  <Check className="h-3 w-3 mr-1" /> Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-[11px] text-rose-700 border-rose-200 hover:bg-rose-50"
                                  disabled={decidingId === leave.id}
                                  onClick={() => handleDecision(leave, "rejected")}
                                >
                                  <X className="h-3 w-3 mr-1" /> Reject
                                </Button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}

          {activeTab === "reports" ? (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <MetricCard label="Attendance rate today" value={`${attendanceRate}%`} hint={`${stats.presentToday} of ${stats.activeStaff} active staff`} tone="emerald" />
                <MetricCard label="Monthly payroll" value={money(stats.monthlyPayrollMinor)} hint={`${stats.totalStaff} staff on payroll`} tone="violet" />
                <MetricCard label="Pending leave" value={String(stats.pendingLeave)} hint={`${stats.scheduledShifts} upcoming shifts`} tone="amber" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div>
                  <h3 className="font-semibold text-foreground mb-1">Headcount by Department</h3>
                  <p className="text-xs text-muted-foreground mb-3">Active staffing distribution</p>
                  {snapshot.departmentBreakdown.length === 0 ? (
                    <EmptyState icon={Building2} title="No departments yet" description="Add departments and staff to see headcount." />
                  ) : (
                    <div className="h-[280px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={snapshot.departmentBreakdown}
                          layout="vertical"
                          margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.008 255)" horizontal={false} />
                          <XAxis type="number" allowDecimals={false} stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} />
                          <YAxis type="category" dataKey="department" width={110} stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} />
                          <Tooltip
                            contentStyle={{
                              background: "white",
                              border: "1px solid oklch(0.92 0.008 255)",
                              borderRadius: "0.75rem",
                              fontSize: "12px",
                            }}
                          />
                          <Bar dataKey="staff" fill="oklch(0.535 0.195 245)" name="Staff" barSize={18} radius={[0, 4, 4, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="font-semibold text-foreground mb-1">Department Breakdown</h3>
                  <p className="text-xs text-muted-foreground mb-3">Staff counts and descriptions</p>
                  {snapshot.departments.length === 0 ? (
                    <EmptyState icon={Building2} title="No departments" description="Create a department to organise staff." />
                  ) : (
                    <div className="space-y-2">
                      {snapshot.departments.map((department) => (
                        <div key={department.id} className="flex items-center justify-between gap-3 rounded-lg border border-border/60 px-3 py-2.5">
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{department.name}</p>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {department.description ?? "No description"}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <StatusPill status={department.isActive ? "success" : "neutral"}>
                              {department.staffCount} staff
                            </StatusPill>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </Card>

      {dialog === "department" ? (
        <DepartmentDialog
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            pushToast({ title: "Department created", variant: "success" });
            reload();
          }}
          onError={(message) => pushToast({ title: "Could not create department", description: message, variant: "danger" })}
        />
      ) : null}

      {dialog === "staff" ? (
        <StaffDialog
          profiles={snapshot.unlinkedProfiles}
          departments={snapshot.departments}
          currency={currency}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            pushToast({ title: "Staff member added", variant: "success" });
            reload();
          }}
          onError={(message) => pushToast({ title: "Could not add staff", description: message, variant: "danger" })}
        />
      ) : null}

      {dialog === "shift" ? (
        <ShiftDialog
          staff={snapshot.staff}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            pushToast({ title: "Shift scheduled", variant: "success" });
            reload();
          }}
          onError={(message) => pushToast({ title: "Could not schedule shift", description: message, variant: "danger" })}
        />
      ) : null}

      {dialog === "attendance" ? (
        <AttendanceDialog
          staff={snapshot.staff}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            pushToast({ title: "Attendance recorded", variant: "success" });
            reload();
          }}
          onError={(message) => pushToast({ title: "Could not record attendance", description: message, variant: "danger" })}
        />
      ) : null}

      {dialog === "leave" ? (
        <LeaveDialog
          staff={snapshot.staff}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            pushToast({ title: "Leave request submitted", variant: "success" });
            reload();
          }}
          onError={(message) => pushToast({ title: "Could not submit leave", description: message, variant: "danger" })}
        />
      ) : null}
    </div>
  );
}

function clockLabel(value: string | null): string {
  if (!value) return "-";
  return new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10">
      <div className="h-11 w-11 rounded-full bg-muted flex items-center justify-center mb-3">
        <Icon className="h-5 w-5 text-muted-foreground" />
      </div>
      <p className="text-sm font-semibold">{title}</p>
      <p className="text-xs text-muted-foreground mt-1 max-w-sm">{description}</p>
      {action ? (
        <Button size="sm" variant="outline" className="mt-3" onClick={action.onClick}>
          <Plus className="h-3.5 w-3.5 mr-1.5" /> {action.label}
        </Button>
      ) : null}
    </div>
  );
}

function MetricCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone: "emerald" | "violet" | "amber";
}) {
  const tones = {
    emerald: "bg-emerald-50 border-emerald-200 text-emerald-700",
    violet: "bg-violet-50 border-violet-200 text-violet-700",
    amber: "bg-amber-50 border-amber-200 text-amber-700",
  };
  return (
    <div className={`rounded-xl border p-4 ${tones[tone]}`}>
      <p className="text-xs font-semibold uppercase tracking-wider opacity-80">{label}</p>
      <p className="text-2xl font-bold mt-1 tabular-nums">{value}</p>
      <p className="text-[11px] mt-1 opacity-80">{hint}</p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

function DialogShell({
  title,
  description,
  children,
  saving,
  submitLabel,
  onClose,
  onSubmit,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  saving: boolean;
  submitLabel: string;
  onClose: () => void;
  onSubmit: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">{children}</div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button className="bg-brand-600 hover:bg-brand-700" disabled={saving} onClick={onSubmit}>
            {saving ? "Saving..." : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DepartmentDialog({
  onClose,
  onSaved,
  onError,
}: {
  onClose: () => void;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    const result = await createDepartmentAction({ name, description, isActive: true });
    setSaving(false);
    if (!result.ok) return onError(result.error);
    onSaved();
  };

  return (
    <DialogShell
      title="Add Department"
      description="Create a department for grouping staff and reporting."
      saving={saving}
      submitLabel="Create department"
      onClose={onClose}
      onSubmit={submit}
    >
      <Field label="Department name *">
        <Input id="department-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Nursing" />
      </Field>
      <Field label="Description">
        <Textarea
          id="department-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Optional"
          rows={3}
        />
      </Field>
    </DialogShell>
  );
}

function StaffDialog({
  profiles,
  departments,
  currency,
  onClose,
  onSaved,
  onError,
}: {
  profiles: HrProfileOption[];
  departments: { id: string; name: string }[];
  currency: string;
  onClose: () => void;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [userId, setUserId] = useState(profiles[0]?.userId ?? "");
  const [employeeId, setEmployeeId] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [departmentId, setDepartmentId] = useState("none");
  const [employmentType, setEmploymentType] = useState("full-time");
  const [hireDate, setHireDate] = useState(todayInput());
  const [salary, setSalary] = useState("");
  const [currencyCode, setCurrencyCode] = useState(currency);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const salaryNumber = salary.trim() === "" ? undefined : Number(salary);
    if (salaryNumber !== undefined && (!Number.isFinite(salaryNumber) || salaryNumber < 0)) {
      return onError("Enter a valid annual salary.");
    }
    setSaving(true);
    const result = await createStaffAction({
      userId,
      employeeId,
      jobTitle,
      departmentId: departmentId === "none" ? undefined : departmentId,
      employmentType,
      hireDate,
      salaryAnnualMinor:
        salaryNumber === undefined ? undefined : moneyFromMajor(salaryNumber, currencyCode.toUpperCase()).amountMinor,
      currency: currencyCode.toUpperCase(),
      isActive,
    });
    setSaving(false);
    if (!result.ok) return onError(result.error);
    onSaved();
  };

  if (profiles.length === 0) {
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>No accounts available</DialogTitle>
            <DialogDescription>
              Every active login account already has an HR record. Create staff accounts first, then add their HR details.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <DialogShell
      title="Add Staff"
      description="Link an existing login account to an HR record."
      saving={saving}
      submitLabel="Add staff"
      onClose={onClose}
      onSubmit={submit}
    >
      <Field label="Login account *">
        <Select value={userId} onValueChange={setUserId}>
          <SelectTrigger id="staff-account"><SelectValue /></SelectTrigger>
          <SelectContent>
            {profiles.map((profile) => (
              <SelectItem key={profile.userId} value={profile.userId}>
                {profile.name}{profile.username ? ` (${profile.username})` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Employee ID *">
          <Input id="staff-employee-id" value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} placeholder="EMP-001" />
        </Field>
        <Field label="Job title *">
          <Input id="staff-job-title" value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} placeholder="Staff Nurse" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Department">
          <Select value={departmentId} onValueChange={setDepartmentId}>
            <SelectTrigger id="staff-department"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Unassigned</SelectItem>
              {departments.map((department) => (
                <SelectItem key={department.id} value={department.id}>{department.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Employment type *">
          <Select value={employmentType} onValueChange={setEmploymentType}>
            <SelectTrigger id="staff-employment-type"><SelectValue /></SelectTrigger>
            <SelectContent>
              {EMPLOYMENT_TYPE_VALUES.map((type) => (
                <SelectItem key={type} value={type} className="capitalize">{type}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Hire date *">
          <Input id="staff-hire-date" type="date" value={hireDate} onChange={(event) => setHireDate(event.target.value)} />
        </Field>
        <Field label={`Annual salary (${currencyCode.toUpperCase()})`}>
          <Input id="staff-salary" type="number" min="0" step="1" value={salary} onChange={(event) => setSalary(event.target.value)} placeholder="0" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Currency *">
          <Input
            value={currencyCode}
            onChange={(event) => setCurrencyCode(event.target.value.toUpperCase().slice(0, 3))}
            maxLength={3}
          />
        </Field>
        <label className="flex items-end gap-2 pb-2 text-xs text-muted-foreground">
          <input id="staff-active" type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
          Active staff member
        </label>
      </div>
    </DialogShell>
  );
}

function ShiftDialog({
  staff,
  onClose,
  onSaved,
  onError,
}: {
  staff: HrStaff[];
  onClose: () => void;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [staffId, setStaffId] = useState(staff[0]?.id ?? "");
  const [shiftDate, setShiftDate] = useState(todayInput());
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("16:00");
  const [breakMinutes, setBreakMinutes] = useState("30");
  const [status, setStatus] = useState("scheduled");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    const result = await createShiftAction({
      staffId,
      shiftDate,
      startTime,
      endTime,
      breakMinutes: Number(breakMinutes) || 0,
      status,
    });
    setSaving(false);
    if (!result.ok) return onError(result.error);
    onSaved();
  };

  return (
    <DialogShell
      title="Schedule Shift"
      description="Assign a shift to a staff member."
      saving={saving}
      submitLabel="Schedule shift"
      onClose={onClose}
      onSubmit={submit}
    >
      <Field label="Staff member *">
        <Select value={staffId} onValueChange={setStaffId}>
          <SelectTrigger id="shift-staff"><SelectValue /></SelectTrigger>
          <SelectContent>
            {staff.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                {member.name} Ãƒâ€šÃ‚Â· {member.employeeId}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Date *">
          <Input id="shift-date" type="date" value={shiftDate} onChange={(event) => setShiftDate(event.target.value)} />
        </Field>
        <Field label="Start *">
          <Input id="shift-start" type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
        </Field>
        <Field label="End *">
          <Input id="shift-end" type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Break minutes">
          <Input id="shift-break" type="number" min="0" value={breakMinutes} onChange={(event) => setBreakMinutes(event.target.value)} />
        </Field>
        <Field label="Status">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger id="shift-status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="scheduled">Scheduled</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>
    </DialogShell>
  );
}

function AttendanceDialog({
  staff,
  onClose,
  onSaved,
  onError,
}: {
  staff: HrStaff[];
  onClose: () => void;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [staffId, setStaffId] = useState(staff[0]?.id ?? "");
  const [attendanceDate, setAttendanceDate] = useState(todayInput());
  const [status, setStatus] = useState("present");
  const [clockIn, setClockIn] = useState("");
  const [clockOut, setClockOut] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    const result = await createAttendanceAction({
      staffId,
      attendanceDate,
      status,
      clockIn: clockIn ? new Date(`${attendanceDate}T${clockIn}:00`).toISOString() : undefined,
      clockOut: clockOut ? new Date(`${attendanceDate}T${clockOut}:00`).toISOString() : undefined,
    });
    setSaving(false);
    if (!result.ok) return onError(result.error);
    onSaved();
  };

  return (
    <DialogShell
      title="Record Attendance"
      description="Log a staff member's attendance for a day."
      saving={saving}
      submitLabel="Record attendance"
      onClose={onClose}
      onSubmit={submit}
    >
      <Field label="Staff member *">
        <Select value={staffId} onValueChange={setStaffId}>
          <SelectTrigger id="attendance-staff"><SelectValue /></SelectTrigger>
          <SelectContent>
            {staff.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                {member.name} Ãƒâ€šÃ‚Â· {member.employeeId}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date *">
          <Input id="attendance-date" type="date" value={attendanceDate} onChange={(event) => setAttendanceDate(event.target.value)} />
        </Field>
        <Field label="Status *">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger id="attendance-status"><SelectValue /></SelectTrigger>
            <SelectContent>
              {ATTENDANCE_STATUS_VALUES.map((value) => (
                <SelectItem key={value} value={value}>{attendanceStatusLabel(value)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Clock in">
          <Input id="attendance-clock-in" type="time" value={clockIn} onChange={(event) => setClockIn(event.target.value)} />
        </Field>
        <Field label="Clock out">
          <Input id="attendance-clock-out" type="time" value={clockOut} onChange={(event) => setClockOut(event.target.value)} />
        </Field>
      </div>
    </DialogShell>
  );
}

function LeaveDialog({
  staff,
  onClose,
  onSaved,
  onError,
}: {
  staff: HrStaff[];
  onClose: () => void;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [staffId, setStaffId] = useState(staff[0]?.id ?? "");
  const [leaveType, setLeaveType] = useState("vacation");
  const [startDate, setStartDate] = useState(todayInput());
  const [endDate, setEndDate] = useState(todayInput());
  const [days, setDays] = useState("1");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    const result = await createLeaveRequestAction({
      staffId,
      leaveType,
      startDate,
      endDate,
      days: Number(days) || 0.5,
      reason,
    });
    setSaving(false);
    if (!result.ok) return onError(result.error);
    onSaved();
  };

  return (
    <DialogShell
      title="Request Leave"
      description="Submit a leave request for approval."
      saving={saving}
      submitLabel="Submit request"
      onClose={onClose}
      onSubmit={submit}
    >
      <Field label="Staff member *">
        <Select value={staffId} onValueChange={setStaffId}>
          <SelectTrigger id="leave-staff"><SelectValue /></SelectTrigger>
          <SelectContent>
            {staff.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                {member.name} Ãƒâ€šÃ‚Â· {member.employeeId}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Leave type *">
          <Select value={leaveType} onValueChange={setLeaveType}>
            <SelectTrigger id="leave-type"><SelectValue /></SelectTrigger>
            <SelectContent>
              {LEAVE_TYPE_VALUES.map((value) => (
                <SelectItem key={value} value={value} className="capitalize">{value}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Start date *">
          <Input id="leave-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
        </Field>
        <Field label="End date *">
          <Input id="leave-end" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
        </Field>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Days *">
          <Input id="leave-days" type="number" min="0.5" step="0.5" value={days} onChange={(event) => setDays(event.target.value)} />
        </Field>
        <div className="col-span-2">
          <Field label="Reason *">
            <Input id="leave-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Short reason for the request" />
          </Field>
        </div>
      </div>
    </DialogShell>
  );
}
