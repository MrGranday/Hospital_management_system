"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { RoleDashboardData } from "@/server/hospital/dashboard";

const SOURCE_LABELS: Record<string, string> = {
  appointment: "Appointments",
  pharmacy_patient: "Pharmacy (patient)",
  pharmacy_walkin: "Pharmacy (walk-in)",
  lab_patient: "Lab (patient)",
  lab_walkin: "Lab (walk-in)",
  bed_stay: "Bed Stay",
  other: "Other",
};

function StatCard({
  label,
  value,
  tone = "primary",
}: {
  label: string;
  value: React.ReactNode;
  tone?: "primary" | "green" | "amber";
}) {
  const border =
    tone === "green"
      ? "border-t-[#15803D]"
      : tone === "amber"
        ? "border-t-[#B45309]"
        : "border-t-primary";
  const valueTone =
    tone === "green" ? "text-[#15623A]" : tone === "amber" ? "text-[#9A4206]" : "";
  return (
    <Card className={`border-t-2 ${border}`}>
      <CardHeader className="pb-1">
        <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent className={`text-3xl font-bold tabular-nums ${valueTone}`}>{value}</CardContent>
    </Card>
  );
}

function Money({ amountMinor }: { amountMinor: number }) {
  return (
    <>
      {amountMinor.toLocaleString()}{" "}
      <span className="text-base font-semibold">AFN</span>
    </>
  );
}

function QuickLink({
  href,
  label,
  primary = false,
}: {
  href: string;
  label: string;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={
        primary
          ? "inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-[#0B3A47]"
          : "inline-flex h-11 items-center gap-2 rounded-md border border-input bg-card px-5 text-sm font-medium hover:bg-secondary"
      }
    >
      {label}
      <ArrowRight className="h-4 w-4" />
    </Link>
  );
}

export function DashboardView({ data }: { data: RoleDashboardData }) {
  const isAdmin = data.role === "hospital_admin";

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {data.hospitalName}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Today&apos;s summary and quick actions for your desk.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isAdmin && (
          <>
            <StatCard label="Today's Patients" value={data.todayPatientsCount} />
            <StatCard
              label="Today's Income"
              value={<Money amountMinor={data.todayIncomeMinor} />}
              tone="green"
            />
            {data.hasIpd && (
              <StatCard
                label="Occupied Beds"
                value={
                  <>
                    {data.occupiedBedsCount}{" "}
                    <span className="text-base font-normal text-muted-foreground">
                      / {data.totalBedsCount}
                    </span>
                  </>
                }
              />
            )}
            <StatCard
              label="Outstanding Money"
              value={<Money amountMinor={data.outstandingMinor} />}
              tone="amber"
            />
          </>
        )}

        {data.role === "receptionist" && (
          <>
            <StatCard label="Today's Appointments" value={data.todayAppointmentsCount} />
            <StatCard
              label="Doctor Queues"
              value={data.doctorQueues.reduce((sum, queue) => sum + queue.queueCount, 0)}
            />
          </>
        )}

        {data.role === "cashier" && (
          <>
            <StatCard
              label="Today's Collection"
              value={<Money amountMinor={data.todayIncomeMinor} />}
              tone="green"
            />
            <StatCard
              label="Outstanding Balance"
              value={<Money amountMinor={data.outstandingMinor} />}
              tone="amber"
            />
            <StatCard label="Unpaid Bills" value={data.unpaidBillsCount} />
          </>
        )}

        {data.role === "doctor" && (
          <>
            <StatCard label="My Present Patients" value={data.myQueueCount} />
            <StatCard label="All Present Patients" value={data.allPresentCount} />
          </>
        )}

        {data.role === "pharmacist" && (
          <>
            <StatCard label="New Prescriptions" value={data.rxNewCount} />
            <StatCard
              label="Waiting for Payment"
              value={data.rxWaitingPaymentCount}
              tone="amber"
            />
            <StatCard
              label="Ready to Give"
              value={data.rxReadyCount}
              tone="green"
            />
          </>
        )}

        {data.role === "lab_technician" && (
          <>
            <StatCard label="New Orders" value={data.labNewCount} />
            <StatCard
              label="Waiting for Payment"
              value={data.labWaitingPaymentCount}
              tone="amber"
            />
            <StatCard label="In Progress" value={data.labInProgressCount} />
            <StatCard label="Done" value={data.labDoneCount} tone="green" />
          </>
        )}

        {data.role === "ward_staff" && data.hasIpd && (
          <>
            <StatCard
              label="Occupied Beds"
              value={
                <>
                  {data.occupiedBedsCount}{" "}
                  <span className="text-base font-normal text-muted-foreground">
                    / {data.totalBedsCount}
                  </span>
                </>
              }
            />
            <StatCard label="Free Beds" value={data.freeBedsCount} tone="green" />
          </>
        )}

        {data.role === "finance_manager" && data.financeToday && (
          <>
            <StatCard
              label="Today's Income"
              value={<Money amountMinor={data.financeToday.totalIncomeMinor} />}
              tone="green"
            />
            <StatCard
              label="Today's Expenses"
              value={<Money amountMinor={data.financeToday.totalExpensesMinor} />}
              tone="amber"
            />
            <StatCard
              label="Net Today"
              value={<Money amountMinor={data.financeToday.netMinor} />}
              tone={data.financeToday.netMinor >= 0 ? "green" : "amber"}
            />
            <StatCard
              label="Outstanding Balance"
              value={<Money amountMinor={data.financeToday.outstandingMinor} />}
              tone="amber"
            />
          </>
        )}
      </div>

      {data.role === "receptionist" && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Doctor Queues</CardTitle>
          </CardHeader>
          <CardContent>
            {data.doctorQueues.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No checked-in patients are waiting for a doctor today.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {data.doctorQueues.map((queue) => (
                  <div
                    key={queue.doctorId}
                    className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2"
                  >
                    <span className="text-sm font-medium">{queue.doctorName}</span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums">
                      {queue.queueCount} waiting
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {data.role === "finance_manager" && data.financeToday && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Today&apos;s Income by Source</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(data.financeToday.incomeBySource).map(([source, amount]) => (
                <div key={source} className="rounded-md border border-border bg-card px-3 py-2">
                  <div className="text-xs text-muted-foreground">
                    {SOURCE_LABELS[source] ?? source}
                  </div>
                  <div className="mt-1 font-semibold tabular-nums">
                    <Money amountMinor={amount} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Medicine purchases today:{" "}
              {data.financeToday.totalMedicinePurchasesMinor.toLocaleString()} AFN · Refunds today:{" "}
              {data.financeToday.totalRefundsMinor.toLocaleString()} AFN
            </p>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-3">
        {data.role === "receptionist" && (
          <>
            <QuickLink href="/app/patients" label="Search / Register Patient" primary />
            <QuickLink href="/app/appointments" label="Book Appointment" />
          </>
        )}
        {data.role === "doctor" && <QuickLink href="/app/opd" label="Open Doctor OPD" primary />}
        {data.role === "cashier" && (
          <QuickLink href="/app/cashier" label="Open Cashier Desk" primary />
        )}
        {data.role === "pharmacist" && (
          <QuickLink href="/app/pharmacy" label="Open Pharmacy" primary />
        )}
        {data.role === "lab_technician" && (
          <QuickLink href="/app/lab" label="Open Lab & Radiology" primary />
        )}
        {data.role === "ward_staff" && data.hasIpd && (
          <QuickLink href="/app/ipd" label="Open Bed Board" primary />
        )}
        {data.role === "finance_manager" && (
          <QuickLink href="/app/finance" label="Open Finance Report" primary />
        )}
      </div>

      {isAdmin && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold">All Modules</h2>
          <div className="flex flex-wrap gap-3">
            <QuickLink href="/app/patients" label="Patients" />
            <QuickLink href="/app/appointments" label="Appointments" />
            <QuickLink href="/app/opd" label="Doctor OPD" />
            <QuickLink href="/app/cashier" label="Cashier & Approvals" />
            <QuickLink href="/app/pharmacy" label="Pharmacy" />
            <QuickLink href="/app/lab" label="Lab & Radiology" />
            {data.hasIpd && <QuickLink href="/app/ipd" label="Wards & Beds" />}
            <QuickLink href="/app/finance" label="Finance" />
            <QuickLink href="/app/settings" label="Hospital Setup" />
            <QuickLink href="/app/staff" label="Staff" />
            <QuickLink href="/app/activity-log" label="Activity Log" />
          </div>
        </div>
      )}
    </div>
  );
}
