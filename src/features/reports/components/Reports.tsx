"use client";

import { useEffect, useMemo, useState, type ElementType } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  BedDouble,
  CalendarClock,
  Clock,
  Download,
  FlaskConical,
  Heart,
  ScanLine,
  Stethoscope,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Badge } from "@/components/ui/badge";
import { ModuleSkeleton } from "@/components/shared/module-skeleton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { KpiCard } from "@/components/shared/ui-bits";
import { getReportSnapshotAction } from "@/features/reports/actions";
import type { ReportSnapshot } from "@/features/reports/report-types";
import { formatMoney, minorUnitsPerMajor } from "@/lib/money";
import { printDoc } from "@/lib/print";
import { useAppStore } from "@/store/app-store";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "clinical", label: "Clinical Quality" },
  { key: "operational", label: "Operational" },
  { key: "financial", label: "Financial" },
  { key: "workforce", label: "Workforce" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const COLORS = [
  "oklch(0.535 0.195 245)",
  "oklch(0.62 0.150 155)",
  "oklch(0.72 0.160 75)",
  "oklch(0.58 0.150 290)",
  "oklch(0.65 0.200 15)",
  "oklch(0.62 0.150 240)",
];

const TOOLTIP_STYLE = {
  background: "white",
  border: "1px solid oklch(0.92 0.008 255)",
  borderRadius: "0.5rem",
  fontSize: "12px",
};

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex h-full min-h-[180px] items-center justify-center rounded-lg border border-dashed border-border">
      <p className="px-6 text-center text-xs text-muted-foreground">{message}</p>
    </div>
  );
}

function SectionHeader({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="mb-3">
      <h3 className="font-semibold text-foreground">{title}</h3>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

export default function Reports() {
  const [snapshot, setSnapshot] = useState<ReportSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const { pushToast } = useAppStore();

  useEffect(() => {
    let active = true;
    getReportSnapshotAction()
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
        setLoadError("Could not load report data. Try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currency = snapshot?.currency ?? "AFN";
  const unit = minorUnitsPerMajor(currency);
  const money = (amountMinor: number) => formatMoney({ amountMinor, currency });

  const tabs = useMemo(() => {
    if (!snapshot) return TABS.filter((tab) => tab.key === "overview");
    return TABS.filter((tab) => {
      if (tab.key === "clinical") return snapshot.capabilities.canClinical;
      if (tab.key === "operational") return snapshot.capabilities.canOperational;
      if (tab.key === "financial") return snapshot.capabilities.canFinancial;
      if (tab.key === "workforce") return snapshot.capabilities.canWorkforce;
      return true;
    });
  }, [snapshot]);

  const visibleTab: TabKey = tabs.some((tab) => tab.key === activeTab)
    ? activeTab
    : "overview";

  const registrationData = useMemo(
    () =>
      (snapshot?.registrationTrend ?? []).map((point) => ({
        label: point.label,
        patients: point.primary,
        appointments: point.secondary,
      })),
    [snapshot],
  );

  const revenueData = useMemo(
    () =>
      (snapshot?.revenueTrend ?? []).map((point) => ({
        label: point.label,
        revenue: point.primary / unit,
        expenses: point.secondary / unit,
        profit: (point.primary - point.secondary) / unit,
      })),
    [snapshot, unit],
  );

  const admissionData = useMemo(
    () =>
      (snapshot?.admissionTrend ?? []).map((point) => ({
        label: point.label,
        admissions: point.primary,
        discharges: point.secondary,
      })),
    [snapshot],
  );

  const appointmentData = useMemo(
    () =>
      (snapshot?.appointmentStatuses ?? []).map((slice) => ({
        name: slice.label,
        value: slice.count,
      })),
    [snapshot],
  );

  const providerData = useMemo(
    () =>
      (snapshot?.providerLoad ?? []).map((row) => ({
        name: row.name,
        visits: row.visits,
        completed: row.completed,
      })),
    [snapshot],
  );

  const diagnosisData = useMemo(
    () =>
      (snapshot?.topDiagnoses ?? []).map((slice) => ({
        name: slice.label,
        count: slice.count,
      })),
    [snapshot],
  );

  const ageData = useMemo(
    () =>
      (snapshot?.ageGroups ?? []).map((slice) => ({
        name: slice.label,
        value: slice.count,
      })),
    [snapshot],
  );

  const wardData = useMemo(
    () =>
      (snapshot?.bedOccupancy ?? []).map((ward) => ({
        name: ward.name,
        occupied: ward.occupied,
        available: Math.max(0, ward.total - ward.occupied),
      })),
    [snapshot],
  );

  const triageData = useMemo(
    () =>
      (snapshot?.triageLevels ?? []).map((slice) => ({
        name: slice.label,
        value: slice.count,
      })),
    [snapshot],
  );

  const expenseData = useMemo(
    () =>
      (snapshot?.expenseCategories ?? []).map((slice) => ({
        name: slice.label,
        amount: slice.amountMinor / unit,
      })),
    [snapshot, unit],
  );

  const agingData = useMemo(
    () =>
      (snapshot?.arAging ?? []).map((slice) => ({
        name: slice.label,
        amount: slice.amountMinor / unit,
        invoices: slice.count,
      })),
    [snapshot, unit],
  );

  const methodData = useMemo(
    () =>
      (snapshot?.paymentMethods ?? []).map((slice) => ({
        name: slice.label,
        value: slice.amountMinor / unit,
      })),
    [snapshot, unit],
  );

  const handleExport = () => {
    if (!snapshot) return;
    const stats = snapshot.stats;
    const rows = [
      ["Patients", String(stats.totalPatients)],
      ["New patients this month", String(stats.newPatientsMonth)],
      ["Appointments today", String(stats.appointmentsToday)],
      ["Appointments this month", String(stats.appointmentsMonth)],
      ["Completed visits this month", String(stats.completedVisitsMonth)],
      ["Revenue this month", money(stats.revenueMonthMinor)],
      ["Expenses this month", money(stats.expensesMonthMinor)],
      ["Outstanding balance", money(stats.outstandingMinor)],
      ["Bed occupancy", `${stats.bedOccupied}/${stats.bedTotal} (${stats.bedOccupancyPct}%)`],
      ["Average wait", `${stats.avgWaitMinutes} min`],
      ["Average length of stay", `${stats.avgStayDays} days`],
      ["Active emergency cases", String(stats.emergencyActive)],
      ["Pending lab orders", String(stats.labPending)],
      ["Pending imaging orders", String(stats.imagingPending)],
      ["Headcount", String(stats.headcount)],
      ["Present today", String(stats.presentToday)],
      ["On leave today", String(stats.onLeaveToday)],
    ]
      .map(
        ([label, value]) =>
          `<tr><td>${label}</td><td style="text-align:right">${value}</td></tr>`,
      )
      .join("");
    printDoc({
      title: "Hospital Performance Report",
      docType: "Report",
      docNum: `RPT-${Date.now()}`,
      patient: "Hospital",
      mrn: "N/A",
      date: new Date().toISOString(),
      body: `<h3>Hospital Performance Report</h3><p>Generated ${new Date().toLocaleString()}</p><table><thead><tr><th>Metric</th><th style="text-align:right">Value</th></tr></thead><tbody>${rows}</tbody></table>`,
    });
    pushToast({
      title: "Report ready",
      description: "Hospital performance report sent to print preview",
      variant: "success",
    });
  };

  if (loading && !snapshot) {
    return <ModuleSkeleton kind="reports" />;
  }

  if (loadError || !snapshot) {
    return (
      <Card className="p-10 text-center">
        <p className="text-sm text-muted-foreground">
          {loadError || "Report data is unavailable."}
        </p>
        <Button
          className="mt-4"
          variant="outline"
          onClick={() => {
            setLoading(true);
            getReportSnapshotAction()
              .then((result) => {
                if (result.ok) {
                  setSnapshot(result.snapshot);
                  setLoadError("");
                } else {
                  setLoadError(result.error);
                }
              })
              .catch(() => setLoadError("Could not load report data. Try again."))
              .finally(() => setLoading(false));
          }}
        >
          Try again
        </Button>
      </Card>
    );
  }

  const stats = snapshot.stats;
  const canExport = snapshot.capabilities.canExport || snapshot.capabilities.canPrint;
  const netMonthMinor = stats.revenueMonthMinor - stats.expensesMonthMinor;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold text-brand-600 uppercase tracking-wider">
              Reports & Analytics
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Reports</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Live KPIs, clinical quality and operational insights
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-9"
          onClick={handleExport}
          disabled={!canExport}
        >
          <Download className="h-4 w-4 mr-1.5" />
          Export Dashboard
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard
          label="Total Patients"
          value={stats.totalPatients}
          icon={Users}
          accent="brand"
          sub={`${stats.newPatientsMonth} new this month`}
          sparkline={registrationData.map((point) => point.patients)}
          delay={0}
        />
        <KpiCard
          label="Appointments Today"
          value={stats.appointmentsToday}
          icon={CalendarClock}
          accent="blue"
          sub={`${stats.appointmentsMonth} scheduled this month`}
          sparkline={registrationData.map((point) => point.appointments)}
          delay={0.05}
        />
        <KpiCard
          label="Revenue This Month"
          value={stats.revenueMonthMinor / unit}
          format={(value) => money(Math.round(value * unit))}
          icon={Wallet}
          accent="emerald"
          sub={`${money(stats.outstandingMinor)} outstanding`}
          sparkline={revenueData.map((point) => point.revenue)}
          delay={0.1}
        />
        <KpiCard
          label="Bed Occupancy"
          value={stats.bedOccupancyPct}
          format={(value) => `${Math.round(value)}%`}
          icon={BedDouble}
          accent="amber"
          sub={`${stats.bedOccupied}/${stats.bedTotal} beds occupied`}
          delay={0.15}
        />
      </div>

      <Card className="border-border/60 shadow-soft rounded-xl overflow-hidden">
        <div className="border-b border-border p-2 flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                visibleTab === tab.key
                  ? "bg-brand-50 text-brand-700 border border-brand-200"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-5 space-y-5">
          {visibleTab === "overview" && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div>
                  <SectionHeader
                    title="Patient Registrations"
                    hint="New patients and appointments per month"
                  />
                  <div className="h-[250px]">
                    {registrationData.length === 0 ? (
                      <EmptyChart message="No patient activity recorded yet." />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={registrationData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                          <defs>
                            <linearGradient id="regGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="oklch(0.535 0.195 245)" stopOpacity={0.35} />
                              <stop offset="100%" stopColor="oklch(0.535 0.195 245)" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.008 255)" vertical={false} />
                          <XAxis dataKey="label" stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} />
                          <YAxis stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                          <Tooltip contentStyle={TOOLTIP_STYLE} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Area type="monotone" dataKey="patients" name="New patients" stroke="oklch(0.535 0.195 245)" strokeWidth={2.5} fill="url(#regGrad)" />
                          <Line type="monotone" dataKey="appointments" name="Appointments" stroke="oklch(0.62 0.150 155)" strokeWidth={2} dot={false} />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div>
                  <SectionHeader
                    title="Appointment Outcomes"
                    hint="Last 30 days by status"
                  />
                  <div className="h-[250px]">
                    {appointmentData.length === 0 ? (
                      <EmptyChart message="No appointments in the last 30 days." />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={appointmentData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={55}
                            outerRadius={85}
                            paddingAngle={2}
                          >
                            {appointmentData.map((entry, index) => (
                              <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={TOOLTIP_STYLE} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Metric
                  label="Completed visits this month"
                  value={String(stats.completedVisitsMonth)}
                  icon={Stethoscope}
                />
                <Metric
                  label="Average wait time"
                  value={`${stats.avgWaitMinutes} min`}
                  icon={Clock}
                />
                <Metric
                  label="Emergency active cases"
                  value={String(stats.emergencyActive)}
                  icon={Activity}
                />
              </div>
            </>
          )}

          {visibleTab === "clinical" && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Metric label="Completed visits" value={String(stats.completedVisitsMonth)} icon={Stethoscope} />
                <Metric label="Average wait" value={`${stats.avgWaitMinutes} min`} icon={Clock} />
                <Metric label="Pending lab orders" value={String(stats.labPending)} icon={FlaskConical} />
                <Metric label="Pending imaging" value={String(stats.imagingPending)} icon={ScanLine} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div>
                  <SectionHeader title="Top Diagnoses" hint="Most recorded diagnoses in the last 6 months" />
                  <div className="h-[280px]">
                    {diagnosisData.length === 0 ? (
                      <EmptyChart message="No diagnoses recorded yet." />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={diagnosisData} layout="vertical" margin={{ top: 8, right: 12, left: 100, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.008 255)" horizontal={false} />
                          <XAxis type="number" stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                          <YAxis type="category" dataKey="name" stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} width={100} />
                          <Tooltip contentStyle={TOOLTIP_STYLE} />
                          <Bar dataKey="count" name="Diagnoses" fill="oklch(0.535 0.195 245)" radius={[0, 4, 4, 0]} barSize={18} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div>
                  <SectionHeader title="Provider Workload" hint="Visits handled in the last 30 days" />
                  <div className="h-[280px]">
                    {providerData.length === 0 ? (
                      <EmptyChart message="No visits recorded in the last 30 days." />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={providerData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.008 255)" vertical={false} />
                          <XAxis dataKey="name" stroke="oklch(0.55 0.02 260)" fontSize={10} tickLine={false} axisLine={false} interval={0} angle={-20} textAnchor="end" height={60} />
                          <YAxis stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                          <Tooltip contentStyle={TOOLTIP_STYLE} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Bar dataKey="visits" name="Visits" fill="oklch(0.535 0.195 245)" radius={[4, 4, 0, 0]} barSize={22} />
                          <Bar dataKey="completed" name="Completed" fill="oklch(0.62 0.150 155)" radius={[4, 4, 0, 0]} barSize={22} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <SectionHeader title="Patient Age Distribution" hint="Registered patients by age group" />
                <div className="h-[220px]">
                  {ageData.length === 0 ? (
                    <EmptyChart message="No patient records yet." />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={ageData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.008 255)" vertical={false} />
                        <XAxis dataKey="name" stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Bar dataKey="value" name="Patients" fill="oklch(0.62 0.150 155)" radius={[4, 4, 0, 0]} barSize={36} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </>
          )}

          {visibleTab === "operational" && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Metric label="Bed occupancy" value={`${stats.bedOccupancyPct}%`} icon={BedDouble} />
                <Metric label="Average length of stay" value={`${stats.avgStayDays} days`} icon={Clock} />
                <Metric label="Emergency active" value={String(stats.emergencyActive)} icon={AlertCircle} />
                <Metric label="Appointments today" value={String(stats.appointmentsToday)} icon={CalendarClock} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div>
                  <SectionHeader title="Bed Occupancy by Ward" hint="Occupied versus available beds" />
                  <div className="h-[280px]">
                    {wardData.length === 0 ? (
                      <EmptyChart message="No wards or beds configured yet." />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={wardData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.008 255)" vertical={false} />
                          <XAxis dataKey="name" stroke="oklch(0.55 0.02 260)" fontSize={10} tickLine={false} axisLine={false} interval={0} angle={-15} textAnchor="end" height={55} />
                          <YAxis stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                          <Tooltip contentStyle={TOOLTIP_STYLE} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Bar dataKey="occupied" name="Occupied" stackId="beds" fill="oklch(0.535 0.195 245)" barSize={26} />
                          <Bar dataKey="available" name="Available" stackId="beds" fill="oklch(0.85 0.04 245)" radius={[4, 4, 0, 0]} barSize={26} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div>
                  <SectionHeader title="Admissions and Discharges" hint="Monthly inpatient flow" />
                  <div className="h-[280px]">
                    {admissionData.length === 0 ? (
                      <EmptyChart message="No inpatient activity recorded yet." />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={admissionData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.008 255)" vertical={false} />
                          <XAxis dataKey="label" stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} />
                          <YAxis stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                          <Tooltip contentStyle={TOOLTIP_STYLE} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Line type="monotone" dataKey="admissions" name="Admissions" stroke="oklch(0.535 0.195 245)" strokeWidth={2.5} dot={{ r: 3 }} />
                          <Line type="monotone" dataKey="discharges" name="Discharges" stroke="oklch(0.62 0.150 155)" strokeWidth={2.5} dot={{ r: 3 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <SectionHeader title="Emergency Triage Mix" hint="Emergency cases in the last 30 days" />
                <div className="h-[220px]">
                  {triageData.length === 0 ? (
                    <EmptyChart message="No emergency cases in the last 30 days." />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={triageData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.008 255)" vertical={false} />
                        <XAxis dataKey="name" stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Bar dataKey="value" name="Cases" fill="oklch(0.65 0.200 15)" radius={[4, 4, 0, 0]} barSize={36} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </>
          )}

          {visibleTab === "financial" && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Metric label="Revenue this month" value={money(stats.revenueMonthMinor)} icon={TrendingUp} />
                <Metric label="Expenses this month" value={money(stats.expensesMonthMinor)} icon={Wallet} />
                <Metric label="Net this month" value={money(netMonthMinor)} icon={Activity} />
                <Metric label="Outstanding" value={money(stats.outstandingMinor)} icon={AlertCircle} />
              </div>

              <div>
                <SectionHeader title="Revenue and Expenses" hint="Last 6 months" />
                <div className="h-[300px]">
                  {revenueData.length === 0 ? (
                    <EmptyChart message="No financial activity recorded yet." />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={revenueData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="repRevGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="oklch(0.535 0.195 245)" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="oklch(0.535 0.195 245)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.008 255)" vertical={false} />
                        <XAxis dataKey="label" stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(value) => `${Math.round(value / 1000)}k`} />
                        <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: number) => money(Math.round(value * unit))} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Area type="monotone" dataKey="revenue" name="Revenue" stroke="oklch(0.535 0.195 245)" strokeWidth={2.5} fill="url(#repRevGrad)" />
                        <Area type="monotone" dataKey="expenses" name="Expenses" stroke="oklch(0.65 0.200 15)" strokeWidth={2} fillOpacity={0} />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div>
                  <SectionHeader title="Accounts Receivable Aging" hint="Outstanding balances by age" />
                  <div className="h-[260px]">
                    {agingData.every((row) => row.amount === 0) ? (
                      <EmptyChart message="No outstanding balances." />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={agingData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.008 255)" vertical={false} />
                          <XAxis dataKey="name" stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} />
                          <YAxis stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(value) => `${Math.round(value / 1000)}k`} />
                          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: number) => money(Math.round(value * unit))} />
                          <Bar dataKey="amount" name="Outstanding" fill="oklch(0.72 0.160 75)" radius={[4, 4, 0, 0]} barSize={36} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div>
                  <SectionHeader title="Collections by Method" hint="Payments in the last 30 days" />
                  <div className="h-[260px]">
                    {methodData.length === 0 ? (
                      <EmptyChart message="No payments recorded in the last 30 days." />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={methodData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={55}
                            outerRadius={85}
                            paddingAngle={2}
                          >
                            {methodData.map((entry, index) => (
                              <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: number) => money(Math.round(value * unit))} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <SectionHeader title="Expenses by Category" hint="Current month" />
                <div className="h-[240px]">
                  {expenseData.length === 0 ? (
                    <EmptyChart message="No expenses recorded this month." />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={expenseData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.92 0.008 255)" vertical={false} />
                        <XAxis dataKey="name" stroke="oklch(0.55 0.02 260)" fontSize={10} tickLine={false} axisLine={false} interval={0} angle={-15} textAnchor="end" height={55} />
                        <YAxis stroke="oklch(0.55 0.02 260)" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(value) => `${Math.round(value / 1000)}k`} />
                        <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: number) => money(Math.round(value * unit))} />
                        <Bar dataKey="amount" name="Expenses" fill="oklch(0.65 0.200 15)" radius={[4, 4, 0, 0]} barSize={30} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </>
          )}

          {visibleTab === "workforce" && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Metric label="Headcount" value={String(snapshot.workforce.headcount)} icon={Users} />
                <Metric label="Present today" value={String(snapshot.workforce.presentToday)} icon={Heart} />
                <Metric label="On leave today" value={String(snapshot.workforce.onLeaveToday)} icon={CalendarClock} />
                <Metric label="Pending leave" value={String(snapshot.workforce.pendingLeave)} icon={Clock} />
              </div>

              <Card className="border-border/60 shadow-soft rounded-xl p-5">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="font-semibold text-foreground">Attendance Rate</h3>
                    <p className="text-xs text-muted-foreground">
                      {snapshot.workforce.presentToday} of {snapshot.workforce.activeStaff} active staff
                      present today
                    </p>
                  </div>
                  <Badge variant="outline" className="text-xs">
                    {snapshot.workforce.attendanceRate}%
                  </Badge>
                </div>
                <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${snapshot.workforce.attendanceRate}%` }}
                    transition={{ duration: 0.6 }}
                    className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-500"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5">
                  <div className="rounded-lg border border-border/60 p-4">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">
                      Active staff
                    </p>
                    <p className="text-xl font-bold tabular-nums mt-1">
                      {snapshot.workforce.activeStaff}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 p-4">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">
                      Present today
                    </p>
                    <p className="text-xl font-bold tabular-nums mt-1">
                      {snapshot.workforce.presentToday}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 p-4">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">
                      On leave today
                    </p>
                    <p className="text-xl font-bold tabular-nums mt-1">
                      {snapshot.workforce.onLeaveToday}
                    </p>
                  </div>
                </div>
              </Card>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}

function Metric({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: ElementType;
}) {
  return (
    <Card className="border-border/60 shadow-soft rounded-xl p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
            {label}
          </p>
          <p className="text-2xl font-bold tabular-nums mt-1">{value}</p>
        </div>
        <div className="w-10 h-10 rounded-lg flex items-center justify-center text-brand-600 bg-brand-50">
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}

