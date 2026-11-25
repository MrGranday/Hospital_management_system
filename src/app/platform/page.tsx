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
  archived: "bg-muted text-muted-foreground border-border",
};

function formatTimestamp(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default async function PlatformDashboardPage() {
  const metrics = await getPlatformDashboardMetrics();
  const recentEvents = await listPlatformAuditEvents(5);
  const maxAdoption = Math.max(1, ...metrics.moduleAdoption.map((mod) => mod.enabled_hospitals));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Platform Dashboard</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Platform-level hospital status, module adoption and recent lifecycle actions. No patient
          data is shown here.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Total hospitals</CardDescription>
            <CardTitle className="text-3xl font-bold tracking-tight">{metrics.totalHospitals}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">All provisioned tenants</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Active</CardDescription>
            <CardTitle className="text-3xl font-bold tracking-tight text-emerald-600">
              {metrics.activeHospitals}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Live and operational</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Suspended</CardDescription>
            <CardTitle className="text-3xl font-bold tracking-tight text-amber-600">
              {metrics.suspendedHospitals}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Logins blocked, data kept</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Archived</CardDescription>
            <CardTitle className="text-3xl font-bold tracking-tight text-muted-foreground">
              {metrics.archivedHospitals}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Read-only tenants</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Staff accounts</CardDescription>
            <CardTitle className="text-3xl font-bold tracking-tight">{metrics.totalUsers}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Across all hospitals</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-border bg-card p-5">
          <h3 className="text-sm font-semibold">Hospital management</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Search tenants, provision a hospital, choose modules, suspend, archive or reset
            administrator credentials.
          </p>
          <Link
            href="/platform/hospitals"
            className="mt-4 inline-flex items-center text-xs font-medium text-primary hover:underline"
          >
            Go to hospitals &rarr;
          </Link>
        </div>

        <div className="rounded-lg border border-border bg-card p-5">
          <h3 className="text-sm font-semibold">Platform audit log</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Review immutable records for provisioning, module changes and hospital lifecycle
            actions.
          </p>
          <Link
            href="/platform/audit"
            className="mt-4 inline-flex items-center text-xs font-medium text-primary hover:underline"
          >
            View platform audit &rarr;
          </Link>
        </div>

        <div className="rounded-lg border border-border bg-card p-5">
          <h3 className="text-sm font-semibold">Recent hospitals</h3>
          {metrics.recentHospitals.length === 0 ? (
            <p className="mt-1 text-xs text-muted-foreground">No hospitals provisioned yet.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {metrics.recentHospitals.map((hospital) => (
                <li key={hospital.id} className="flex items-center justify-between gap-2">
                  <Link
                    href={`/platform/hospitals/${hospital.id}`}
                    className="truncate text-xs font-medium hover:underline"
                  >
                    {hospital.name}
                  </Link>
                  <span
                    className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] capitalize ${STATUS_STYLES[hospital.status]}`}
                  >
                    {hospital.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Module adoption</h2>
          <p className="text-xs text-muted-foreground">
            Number of hospitals with each module enabled. Core modules are enabled for every
            hospital.
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <ul className="space-y-3">
            {metrics.moduleAdoption.map((mod) => (
              <li key={mod.key} className="grid gap-2 sm:grid-cols-[140px_1fr_40px] sm:items-center">
                <span className="text-sm font-medium">{mod.name}</span>
                <span className="h-2 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full rounded-full bg-indigo-500"
                    style={{ width: `${Math.round((mod.enabled_hospitals / maxAdoption) * 100)}%` }}
                  />
                </span>
                <span className="text-right text-xs text-muted-foreground">
                  {mod.enabled_hospitals}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-tight">Recent platform actions</h2>
            <p className="text-xs text-muted-foreground">
              Latest hospital provisioning, module and lifecycle events
            </p>
          </div>
          <Link href="/platform/audit" className="text-xs font-medium text-primary hover:underline">
            View full log
          </Link>
        </div>

        {recentEvents.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
            No recent platform audit records.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">When</th>
                  <th className="px-4 py-2 font-medium">Action</th>
                  <th className="px-4 py-2 font-medium">Target table</th>
                  <th className="px-4 py-2 font-medium">Actor role</th>
                </tr>
              </thead>
              <tbody>
                {recentEvents.map((event) => (
                  <tr key={`${event.occurred_at}-${event.id}`} className="border-t border-border">
                    <td className="whitespace-nowrap px-4 py-2 text-xs text-muted-foreground">
                      {formatTimestamp(event.occurred_at)}
                    </td>
                    <td className="px-4 py-2 text-xs font-medium">{event.action}</td>
                    <td className="px-4 py-2 font-mono text-xs text-muted-foreground">
                      {event.table_name}
                    </td>
                    <td className="px-4 py-2 text-xs text-muted-foreground">
                      {event.actor_role ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
