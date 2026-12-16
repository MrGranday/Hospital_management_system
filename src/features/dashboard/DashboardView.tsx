"use client";

import Link from "next/link";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { RoleDashboardData } from "@/server/hospital/dashboard";

export function DashboardView({ data }: { data: RoleDashboardData }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{data.hospitalName}</h1>
        <p className="text-sm text-muted-foreground">Today&apos;s overview for your role.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(data.role === "hospital_admin" || data.role === "receptionist") && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Today&apos;s Visits</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold">{data.todayPatientsCount}</CardContent>
          </Card>
        )}

        {(data.role === "hospital_admin" ||
          data.role === "cashier" ||
          data.role === "finance_manager") && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Today&apos;s Collection</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold text-emerald-700">
              {data.todayIncomeMinor.toLocaleString()} AFN
            </CardContent>
          </Card>
        )}

        {(data.role === "hospital_admin" ||
          data.role === "cashier" ||
          data.role === "finance_manager") && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Outstanding Money</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold text-amber-700">
              {data.outstandingMinor.toLocaleString()} AFN
            </CardContent>
          </Card>
        )}

        {data.hasIpd &&
          (data.role === "hospital_admin" || data.role === "ward_staff") && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">Occupied Beds</CardTitle>
              </CardHeader>
              <CardContent className="text-3xl font-bold">
                {data.occupiedBedsCount} / {data.totalBedsCount}
              </CardContent>
            </Card>
          )}

        {data.role === "doctor" && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">My Present Patients</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold">{data.myQueueCount}</CardContent>
          </Card>
        )}

        {data.role === "cashier" && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Unpaid Bills</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold">{data.unpaidBillsCount}</CardContent>
          </Card>
        )}

        {data.role === "pharmacist" && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Pending Prescriptions</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold">{data.pendingRxCount}</CardContent>
          </Card>
        )}

        {data.role === "lab_technician" && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Active Lab Orders</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold">{data.pendingLabCount}</CardContent>
          </Card>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        {data.role === "receptionist" && (
          <>
            <Link
              href="/app/patients"
              className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
            >
              Search / Register Patient
            </Link>
            <Link
              href="/app/appointments"
              className="inline-flex h-10 items-center rounded-md border border-input px-4 text-sm font-medium"
            >
              Book Appointment
            </Link>
          </>
        )}
        {data.role === "doctor" && (
          <Link
            href="/app/opd"
            className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Open Doctor OPD
          </Link>
        )}
        {data.role === "cashier" && (
          <Link
            href="/app/cashier"
            className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Open Cashier Desk
          </Link>
        )}
        {data.role === "pharmacist" && (
          <Link
            href="/app/pharmacy"
            className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Open Pharmacy
          </Link>
        )}
        {data.role === "lab_technician" && (
          <Link
            href="/app/lab"
            className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Open Lab & Radiology
          </Link>
        )}
        {data.role === "ward_staff" && data.hasIpd && (
          <Link
            href="/app/ipd"
            className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Open Bed Board
          </Link>
        )}
        {(data.role === "finance_manager" || data.role === "hospital_admin") && (
          <Link
            href="/app/finance"
            className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Open Finance Report
          </Link>
        )}
      </div>
    </div>
  );
}
