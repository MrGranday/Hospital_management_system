import Link from "next/link";
import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/PageHeader";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  getPlatformDashboardMetrics,
  listPlatformAuditEvents,
  type HospitalStatus,
} from "@/server/platform/hospitals";

export const metadata: Metadata = {
  title: "Platform Dashboard",
};

const STATUS_STYLES: Record<HospitalStatus, string> = {
  active: "border-[#c8dfcd] bg-[#e3f0e5] text-[#17613b]",
  suspended: "border-[#edd8af] bg-[#fbf0da] text-[#8a4409]",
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
      <PageHeader
        title="Platform Dashboard"
        description="Registered hospitals and clinic tenants. No patient medical data is visible here."
        actions={
          <Link
            href="/platform/hospitals/new"
            className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold tracking-[-0.01em] text-primary-foreground transition-colors hover:bg-[#0b3845]"
          >
            Register Hospital / Clinic
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="stat-card">
          <span className="stat-label">Total tenants</span>
          <span className="stat-value">{metrics.totalHospitals}</span>
          <p className="mt-2 text-xs text-muted-foreground">Hospitals &amp; clinics</p>
        </div>
        <div className="stat-card">
          <span className="stat-label">Active</span>
          <span className="stat-value text-[#17613b]">{metrics.activeHospitals}</span>
          <p className="mt-2 text-xs text-muted-foreground">Operational</p>
        </div>
        <div className="stat-card">
          <span className="stat-label">Suspended</span>
          <span className="stat-value text-[#8a4409]">{metrics.suspendedHospitals}</span>
          <p className="mt-2 text-xs text-muted-foreground">Logins blocked, data kept</p>
        </div>
        <div className="stat-card">
          <span className="stat-label">Staff accounts</span>
          <span className="stat-value">{metrics.totalUsers}</span>
          <p className="mt-2 text-xs text-muted-foreground">Across all tenants</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardDescription className="font-mono text-[10px] uppercase tracking-[0.14em]">
              Tenants
            </CardDescription>
            <CardTitle>Recent hospitals</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {metrics.recentHospitals.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hospitals registered yet.</p>
            ) : (
              metrics.recentHospitals.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/platform/hospitals/${h.id}`}
                      className="text-sm font-semibold hover:underline"
                    >
                      {h.nameEn}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {h.code} · {h.hasIpd ? "Hospital (with IPD)" : "Clinic (no IPD)"}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded border px-2 py-0.5 text-[11px] font-semibold capitalize ${STATUS_STYLES[h.status]}`}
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
            <CardDescription className="font-mono text-[10px] uppercase tracking-[0.14em]">
              Audit
            </CardDescription>
            <CardTitle>Recent platform events</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {recentEvents.length === 0 ? (
              <p className="text-sm text-muted-foreground">No platform events yet.</p>
            ) : (
              recentEvents.map((ev) => (
                <div
                  key={`${ev.occurred_at}-${ev.id}`}
                  className="flex items-center justify-between gap-3 border-b border-border pb-2 text-sm last:border-0"
                >
                  <span className="font-medium">{ev.action}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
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
