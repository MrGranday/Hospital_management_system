"use client";

import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Boxes,
  CalendarPlus,
  Clock,
  FlaskConical,
  Pill,
  Radio,
  Receipt,
  RefreshCw,
  Stethoscope,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { KpiCard } from "@/components/shared/ui-bits";
import type { DashboardOverview } from "@/server/dashboard/overview";
import { useAppStore, type PageKey } from "@/store/app-store";

function formatMoney(minor: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(minor / 100);
}

function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${hours} hr` : `${hours} hr ${remainder} min`;
}

export default function Dashboard({ data }: { data: DashboardOverview | null }) {
  const router = useRouter();
  const { setPage, user } = useAppStore();
  const dateLine = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  if (!data) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Hospital dashboard
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Good day, {user?.name?.split(" ").slice(-1)[0] || "there"}.
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{dateLine}</p>
        </div>
        <Card className="rounded-xl border-dashed border-border p-10 text-center">
          <p className="text-sm font-medium text-foreground">Dashboard data is unavailable</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Your role may not include dashboard access, or the hospital has no enabled modules.
          </p>
        </Card>
      </div>
    );
  }

  const currency = data.hospital.currency;
  const money = (value: number) => formatMoney(value, currency);

  const kpis: Array<{
    label: string;
    value: number;
    format?: (value: number) => string;
    icon: React.ElementType;
    accent: "brand" | "emerald" | "rose" | "amber" | "violet" | "blue";
    sub?: string;
    page?: PageKey;
  }> = [];

  if (data.reception) {
    kpis.push({
      label: "Patients today",
      value: data.reception.patientsToday,
      icon: Users,
      accent: "violet",
      sub: `${data.reception.patientsTotal.toLocaleString()} total patients`,
      page: "patients",
    });
    kpis.push({
      label: "Appointments today",
      value: data.reception.appointmentsToday,
      icon: CalendarPlus,
      accent: "brand",
      sub: `${data.reception.queueLength} in queue`,
      page: "appointments",
    });
  }

  if (data.opd) {
    kpis.push({
      label: "OPD visits today",
      value: data.opd.visitsToday,
      icon: Stethoscope,
      accent: "blue",
      sub: `${data.opd.waitingNow} waiting`,
      page: "opd",
    });
  }

  if (data.lab) {
    kpis.push({
      label: "Lab pending",
      value: data.lab.pending,
      icon: FlaskConical,
      accent: "amber",
      sub: `${data.lab.inProgress} in progress`,
      page: "lab",
    });
  }

  if (data.radiology) {
    kpis.push({
      label: "Imaging pending",
      value: data.radiology.pending,
      icon: Radio,
      accent: "blue",
      sub: `${data.radiology.inProgress} in progress`,
      page: "radiology",
    });
  }

  if (data.pharmacy) {
    kpis.push({
      label: "Prescriptions waiting",
      value: data.pharmacy.prescriptionsWaiting,
      icon: Pill,
      accent: "rose",
      sub: `${data.pharmacy.outOfStockCount} items out of stock`,
      page: "pharmacy",
    });
  }

  if (data.finance) {
    kpis.push({
      label: "Revenue today",
      value: data.finance.revenueTodayMinor,
      format: money,
      icon: Wallet,
      accent: "emerald",
      sub: `${money(data.finance.revenueMonthMinor)} this month`,
      page: "finance",
    });
  }

  if (data.inventory) {
    kpis.push({
      label: "Open purchase orders",
      value: data.inventory.openPurchaseOrders,
      icon: Boxes,
      accent: "amber",
      sub: `${data.inventory.outOfStockItems} items out of stock`,
      page: "inventory",
    });
  }

  if (data.hr) {
    kpis.push({
      label: "Staff on record",
      value: data.hr.staffCount,
      icon: UserCog,
      accent: "brand",
      sub: `${data.hr.onLeaveToday} on leave today`,
      page: "hr",
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Hospital dashboard
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Good day, {user?.name?.split(" ").slice(-1)[0] || "there"}.
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {dateLine} · {data.hospital.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-9" onClick={() => router.refresh()}>
            <RefreshCw className="mr-1.5 h-4 w-4" />
            Refresh
          </Button>
          {data.opd ? (
            <Button
              size="sm"
              className="h-9 bg-brand-600 shadow-blue-glow hover:bg-brand-700"
              onClick={() => setPage("opd")}
            >
              <Stethoscope className="mr-1.5 h-4 w-4" />
              Open OPD queue
            </Button>
          ) : null}
        </div>
      </div>

      {kpis.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((kpi, index) => (
            <button
              key={kpi.label}
              type="button"
              onClick={() => {
                if (kpi.page) setPage(kpi.page);
              }}
              className="text-left"
            >
              <KpiCard
                label={kpi.label}
                value={kpi.value}
                format={kpi.format}
                icon={kpi.icon}
                accent={kpi.accent}
                sub={kpi.sub}
                delay={index * 0.04}
              />
            </button>
          ))}
        </div>
      ) : (
        <Card className="rounded-xl border-dashed border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">
            No dashboard widgets are available for your role in the enabled modules.
          </p>
        </Card>
      )}

      {(() => {
        const taskQueues: Array<{
          label: string;
          count: number | string;
          page: PageKey;
          urgent?: boolean;
          actionLabel: string;
        }> = [];
        if (data.reception && data.reception.queueLength > 0) {
          taskQueues.push({
            label: "Patients in reception / check-in queue",
            count: data.reception.queueLength,
            page: "appointments",
            actionLabel: "Open Queue",
          });
        }
        if (data.opd && data.opd.waitingNow > 0) {
          taskQueues.push({
            label: "OPD patients waiting for consultation",
            count: data.opd.waitingNow,
            page: "opd",
            urgent: data.opd.waitingNow >= 5,
            actionLabel: "Start Consultations",
          });
        }
        if (data.lab && (data.lab.pending > 0 || data.lab.criticalAlerts > 0)) {
          taskQueues.push({
            label:
              data.lab.criticalAlerts > 0
                ? `Lab worklist (${data.lab.criticalAlerts} critical alerts)`
                : "Lab orders pending specimen / result",
            count: data.lab.pending + data.lab.inProgress,
            page: "lab",
            urgent: data.lab.criticalAlerts > 0,
            actionLabel: "Open Lab",
          });
        }
        if (data.radiology && (data.radiology.pending > 0 || data.radiology.statPending > 0)) {
          taskQueues.push({
            label:
              data.radiology.statPending > 0
                ? `Radiology worklist (${data.radiology.statPending} STAT)`
                : "Imaging studies awaiting scan / report",
            count: data.radiology.pending + data.radiology.inProgress,
            page: "radiology",
            urgent: data.radiology.statPending > 0,
            actionLabel: "Open Radiology",
          });
        }
        if (data.pharmacy && data.pharmacy.prescriptionsWaiting > 0) {
          taskQueues.push({
            label: "Signed prescriptions waiting in pharmacy",
            count: data.pharmacy.prescriptionsWaiting,
            page: "pharmacy",
            actionLabel: "Open Pharmacy",
          });
        }
        if (data.inventory && (data.inventory.outOfStockItems > 0 || data.inventory.openPurchaseOrders > 0)) {
          taskQueues.push({
            label: "Inventory items out of stock / open POs",
            count: `${data.inventory.outOfStockItems} / ${data.inventory.openPurchaseOrders}`,
            page: "inventory",
            urgent: data.inventory.outOfStockItems > 0,
            actionLabel: "Open Inventory",
          });
        }
        if (data.finance && data.finance.outstandingTotalMinor > 0) {
          taskQueues.push({
            label: "Outstanding unpaid bills at cashier",
            count: money(data.finance.outstandingTotalMinor),
            page: "cashier",
            actionLabel: "Open Cashier",
          });
        }
        if (taskQueues.length === 0) return null;
        return (
          <Card className="rounded-xl border-border/60 p-5 shadow-soft">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Role Task Queue</h2>
                <p className="text-xs text-muted-foreground">
                  Actionable work items across your permitted modules
                </p>
              </div>
            </div>
            <div className="divide-y divide-border/60">
              {taskQueues.map((q) => (
                <div key={q.label} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`inline-flex min-w-[2.25rem] items-center justify-center rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                        q.urgent
                          ? "bg-rose-50 text-rose-700"
                          : "bg-brand-50 text-brand-700"
                      }`}
                    >
                      {q.count}
                    </span>
                    <span className="truncate text-sm text-foreground">{q.label}</span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 shrink-0 text-xs"
                    onClick={() => setPage(q.page)}
                  >
                    {q.actionLabel} <ArrowRight className="ml-1 h-3 w-3" />
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        );
      })()}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {data.reception ? (
          <ModuleCard
            title="Reception"
            subtitle="Patient registration and front desk"
            icon={Users}
            action={() => setPage("patients")}
          >
            <Metric label="Patients today" value={data.reception.patientsToday} />
            <Metric label="This month" value={data.reception.patientsMonth} />
            <Metric label="Appointments today" value={data.reception.appointmentsToday} />
            <Metric label="Queue length" value={data.reception.queueLength} />
            <Metric
              label="Average wait"
              value={formatMinutes(data.reception.averageWaitMinutes)}
            />
          </ModuleCard>
        ) : null}

        {data.opd ? (
          <ModuleCard
            title="OPD"
            subtitle="Outpatient visits and consultation flow"
            icon={Stethoscope}
            action={() => setPage("opd")}
          >
            <Metric label="Visits today" value={data.opd.visitsToday} />
            <Metric label="Waiting now" value={data.opd.waitingNow} />
            <Metric label="Completed today" value={data.opd.completedToday} />
            {data.opd.topDiagnoses.length > 0 ? (
              <div className="col-span-2 mt-2">
                <p className="text-xs font-medium text-muted-foreground">Top diagnoses, last 30 days</p>
                <div className="mt-2 space-y-2">
                  {data.opd.topDiagnoses.map((diagnosis) => (
                    <div key={diagnosis.description} className="flex items-center justify-between gap-3">
                      <span className="truncate text-xs text-foreground">{diagnosis.description}</span>
                      <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                        {diagnosis.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </ModuleCard>
        ) : null}

        {data.lab ? (
          <ModuleCard
            title="Laboratory"
            subtitle="Worklist and result turnaround"
            icon={FlaskConical}
            action={() => setPage("lab")}
          >
            <Metric label="Pending" value={data.lab.pending} />
            <Metric label="In progress" value={data.lab.inProgress} />
            <Metric label="Completed today" value={data.lab.completedToday} />
            <Metric
              label="Critical alerts"
              value={data.lab.criticalAlerts}
              tone={data.lab.criticalAlerts > 0 ? "danger" : "default"}
            />
            <Metric
              label="Average turnaround"
              value={formatMinutes(data.lab.averageTurnaroundMinutes)}
            />
          </ModuleCard>
        ) : null}

        {data.radiology ? (
          <ModuleCard
            title="Radiology"
            subtitle="Imaging worklist and reporting"
            icon={Radio}
            action={() => setPage("radiology")}
          >
            <Metric label="Pending" value={data.radiology.pending} />
            <Metric label="In progress" value={data.radiology.inProgress} />
            <Metric label="Completed today" value={data.radiology.completedToday} />
            <Metric
              label="STAT pending"
              value={data.radiology.statPending}
              tone={data.radiology.statPending > 0 ? "danger" : "default"}
            />
          </ModuleCard>
        ) : null}

        {data.pharmacy ? (
          <ModuleCard
            title="Pharmacy"
            subtitle="Dispensing and stock health"
            icon={Pill}
            action={() => setPage("pharmacy")}
          >
            <Metric label="Prescriptions waiting" value={data.pharmacy.prescriptionsWaiting} />
            <Metric
              label="Out of stock"
              value={data.pharmacy.outOfStockCount}
              tone={data.pharmacy.outOfStockCount > 0 ? "warning" : "default"}
            />
            <Metric
              label="Expiring in 30 days"
              value={data.pharmacy.expiringSoonCount}
              tone={data.pharmacy.expiringSoonCount > 0 ? "warning" : "default"}
            />
            <Metric label="Stock value" value={money(data.pharmacy.stockValueMinor)} />
          </ModuleCard>
        ) : null}

        {data.inventory ? (
          <ModuleCard
            title="Inventory"
            subtitle="Stock availability and purchasing"
            icon={Boxes}
            action={() => setPage("inventory")}
          >
            <Metric label="Out of stock items" value={data.inventory.outOfStockItems} />
            <Metric label="Open purchase orders" value={data.inventory.openPurchaseOrders} />
            <Metric label="Receipts, last 7 days" value={data.inventory.recentReceipts} />
          </ModuleCard>
        ) : null}

        {data.finance ? (
          <ModuleCard
            title="Finance"
            subtitle="Collections and outstanding balances"
            icon={Receipt}
            action={() => setPage("finance")}
          >
            <Metric label="Revenue today" value={money(data.finance.revenueTodayMinor)} />
            <Metric label="Cash collected today" value={money(data.finance.cashCollectedTodayMinor)} />
            <Metric label="Revenue this month" value={money(data.finance.revenueMonthMinor)} />
            <Metric label="Outstanding" value={money(data.finance.outstandingTotalMinor)} />
          </ModuleCard>
        ) : null}

        {data.hr ? (
          <ModuleCard
            title="Human resources"
            subtitle="Staff presence and leave"
            icon={UserCog}
            action={() => setPage("hr")}
          >
            <Metric label="Active staff" value={data.hr.staffCount} />
            <Metric label="On leave today" value={data.hr.onLeaveToday} />
            <Metric label="Attendance today" value={`${data.hr.attendanceRate}%`} />
          </ModuleCard>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Clock className="h-4 w-4" />
          Snapshot generated{" "}
          {new Intl.DateTimeFormat("en-US", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: data.hospital.timezone,
          }).format(new Date(data.generatedAt))}
        </div>
        <p className="text-xs text-muted-foreground">
          Counts are limited to this hospital and the modules enabled for it.
        </p>
      </div>
    </div>
  );
}

function ModuleCard({
  title,
  subtitle,
  icon: Icon,
  action,
  children,
}: {
  title: string;
  subtitle: string;
  icon: React.ElementType;
  action: () => void;
  children: React.ReactNode;
}) {
  return (
    <Card className="rounded-xl border-border/60 p-5 shadow-soft">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">{title}</h2>
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 text-xs text-brand-600 hover:text-brand-700"
          onClick={action}
        >
          Open <ArrowRight className="ml-1 h-3 w-3" />
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3">{children}</div>
    </Card>
  );
}

function Metric({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: number | string;
  tone?: "default" | "warning" | "danger";
}) {
  const toneClass =
    tone === "danger"
      ? "text-rose-600"
      : tone === "warning"
        ? "text-amber-600"
        : "text-foreground";

  return (
    <div className="rounded-lg border border-border/60 bg-accent/20 p-3">
      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className={`mt-1 text-lg font-bold tabular-nums ${toneClass}`}>
        {typeof value === "number" ? value.toLocaleString() : value}
      </p>
    </div>
  );
}
