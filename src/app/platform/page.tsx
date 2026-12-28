import Link from "next/link";
import type { Metadata } from "next";

import {
  getPlatformDashboardMetrics,
  listPlatformAuditEvents,
  type HospitalStatus,
} from "@/server/platform/hospitals";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Platform Dashboard",
};

const STATUS_STYLES: Record<HospitalStatus, string> = {
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  suspended: "bg-amber-50 text-amber-700 border-amber-200",
};

function formatTimestamp(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default async function PlatformDashboardPage() {
  const [metrics, events] = await Promise.all([
    getPlatformDashboardMetrics(),
    listPlatformAuditEvents(),
  ]);
  const recentEvents = events.slice(0, 8);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Platform Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Registered hospitals and clinic tenants. No patient medical data is visible here.
          </p>
        </div>
        <Link
          href="/platform/hospitals/new"
          className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Register Hospital / Clinic
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Total Tenants</CardDescription>
            <CardTitle className="text-3xl font-bold">{metrics.totalHospitals}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Hospitals & clinics</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Active</CardDescription>
            <CardTitle className="text-3xl font-bold text-emerald-600">
              {metrics.activeHospitals}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Operational</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Suspended</CardDescription>
            <CardTitle className="text-3xl font-bold text-amber-600">
              {metrics.suspendedHospitals}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Logins blocked, data kept</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Staff Accounts</CardDescription>
            <CardTitle className="text-3xl font-bold">{metrics.totalUsers}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Across all tenants</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Hospitals</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {metrics.recentHospitals.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hospitals registered yet.</p>
            ) : (
              metrics.recentHospitals.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-md border border-border p-3"
                >
                  <div>
                    <Link
                      href={`/platform/hospitals/${h.id}`}
                      className="font-medium hover:underline"
                    >
                      {h.nameEn}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {h.code} · {h.hasIpd ? "Hospital (with IPD)" : "Clinic (no IPD)"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[h.status]}`}
                  >
                    {h.status}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Platform Events</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {recentEvents.length === 0 ? (
              <p className="text-sm text-muted-foreground">No platform events yet.</p>
            ) : (
              recentEvents.map((ev) => (
                <div
                  key={`${ev.occurred_at}-${ev.id}`}
                  className="flex items-center justify-between border-b border-border pb-2 text-sm last:border-0"
                >
                  <span className="font-medium">{ev.action}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatTimestamp(ev.occurred_at)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
