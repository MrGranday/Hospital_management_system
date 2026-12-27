"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { RoleDashboardData } from "@/server/hospital/dashboard";

export function DashboardView({ data }: { data: RoleDashboardData }) {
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
        {(data.role === "hospital_admin" || data.role === "receptionist") && (
          <Card className="border-t-2 border-t-primary">
            <CardHeader className="pb-1">
              <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Today&apos;s Visits
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold tabular-nums">
              {data.todayPatientsCount}
            </CardContent>
          </Card>
        )}

        {(data.role === "hospital_admin" ||
          data.role === "cashier" ||
          data.role === "finance_manager") && (
          <Card className="border-t-2 border-t-[#15803D]">
            <CardHeader className="pb-1">
              <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Today&apos;s Collection
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold tabular-nums text-[#15623A]">
              {data.todayIncomeMinor.toLocaleString()} <span className="text-base font-semibold">AFN</span>
            </CardContent>
          </Card>
        )}

        {(data.role === "hospital_admin" ||
          data.role === "cashier" ||
          data.role === "finance_manager") && (
          <Card className="border-t-2 border-t-[#B45309]">
            <CardHeader className="pb-1">
              <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Outstanding Balance
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold tabular-nums text-[#9A4206]">
              {data.outstandingMinor.toLocaleString()} <span className="text-base font-semibold">AFN</span>
            </CardContent>
          </Card>
        )}

        {data.hasIpd &&
          (data.role === "hospital_admin" || data.role === "ward_staff") && (
            <Card className="border-t-2 border-t-primary">
              <CardHeader className="pb-1">
                <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Occupied Beds
                </CardTitle>
              </CardHeader>
              <CardContent className="text-3xl font-bold tabular-nums">
                {data.occupiedBedsCount} <span className="text-base font-normal text-muted-foreground">/ {data.totalBedsCount}</span>
              </CardContent>
            </Card>
          )}

        {data.role === "doctor" && (
          <Card className="border-t-2 border-t-primary">
            <CardHeader className="pb-1">
              <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                My Present Patients
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold tabular-nums">
              {data.myQueueCount}
            </CardContent>
          </Card>
        )}

        {data.role === "cashier" && (
          <Card className="border-t-2 border-t-[#B45309]">
            <CardHeader className="pb-1">
              <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Unpaid Bills
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold tabular-nums">
              {data.unpaidBillsCount}
            </CardContent>
          </Card>
        )}

        {data.role === "pharmacist" && (
          <Card className="border-t-2 border-t-primary">
            <CardHeader className="pb-1">
              <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Pending Prescriptions
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold tabular-nums">
              {data.pendingRxCount}
            </CardContent>
          </Card>
        )}

        {data.role === "lab_technician" && (
          <Card className="border-t-2 border-t-primary">
            <CardHeader className="pb-1">
              <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Active Lab Orders
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold tabular-nums">
              {data.pendingLabCount}
            </CardContent>
          </Card>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        {data.role === "receptionist" && (
          <>
            <Link
              href="/app/patients"
              className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-[#0B3A47]"
            >
              Search / Register Patient
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/app/appointments"
              className="inline-flex h-11 items-center gap-2 rounded-md border border-input bg-card px-5 text-sm font-medium hover:bg-secondary"
            >
              Book Appointment
            </Link>
          </>
        )}
        {data.role === "doctor" && (
          <Link
            href="/app/opd"
            className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-[#0B3A47]"
          >
            Open Doctor OPD
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
        {data.role === "cashier" && (
          <Link
            href="/app/cashier"
            className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-[#0B3A47]"
          >
            Open Cashier Desk
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
        {data.role === "pharmacist" && (
          <Link
            href="/app/pharmacy"
            className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-[#0B3A47]"
          >
            Open Pharmacy
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
        {data.role === "lab_technician" && (
          <Link
            href="/app/lab"
            className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-[#0B3A47]"
          >
            Open Lab &amp; Radiology
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
        {data.role === "ward_staff" && data.hasIpd && (
          <Link
            href="/app/ipd"
            className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-[#0B3A47]"
          >
            Open Bed Board
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
        {data.role === "hospital_admin" && (
          <Link
            href="/app/cashier"
            className="inline-flex h-11 items-center gap-2 rounded-md border border-input bg-card px-5 text-sm font-medium hover:bg-secondary"
          >
            Cashier &amp; Approvals
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
        {(data.role === "finance_manager" || data.role === "hospital_admin") && (
          <Link
            href="/app/finance"
            className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-[#0B3A47]"
          >
            Open Finance Report
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
    </div>
  );
}
