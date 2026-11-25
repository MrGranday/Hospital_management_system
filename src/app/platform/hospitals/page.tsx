import Link from "next/link";
import type { Metadata } from "next";

import { listHospitals, type HospitalStatus } from "@/server/platform/hospitals";

export const metadata: Metadata = {
  title: "Hospitals",
};

const STATUS_STYLES: Record<HospitalStatus, string> = {
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  suspended: "bg-amber-50 text-amber-700 border-amber-200",
  archived: "bg-muted text-muted-foreground border-border",
};

function formatDate(value: string | null): string {
  if (!value) return "No activity";
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default async function HospitalsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q : "";
  const statusParam = typeof params.status === "string" ? params.status : "all";
  const status: HospitalStatus | "all" =
    statusParam === "active" || statusParam === "suspended" || statusParam === "archived"
      ? statusParam
      : "all";

  const hospitals = await listHospitals({ search, status });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Hospitals</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Provision and manage hospital tenants. Each hospital has isolated data and its own
            module selection.
          </p>
        </div>
        <Link
          href="/platform/hospitals/new"
          className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Create hospital
        </Link>
      </div>

      <form className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-2">
          <label htmlFor="q" className="text-xs font-medium text-muted-foreground">
            Search
          </label>
          <input
            id="q"
            name="q"
            defaultValue={search}
            placeholder="Hospital name or code"
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="status" className="text-xs font-medium text-muted-foreground">
            Status
          </label>
          <select
            id="status"
            name="status"
            defaultValue={status}
            className="flex h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex h-9 items-center justify-center rounded-md border border-input bg-background px-4 text-sm font-medium hover:bg-accent"
        >
          Filter
        </button>
      </form>

      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">
            {status === "all"
              ? "All hospitals"
              : `${status.charAt(0).toUpperCase()}${status.slice(1)} hospitals`}
          </h2>
          <p className="text-xs text-muted-foreground">
            {hospitals.length} {hospitals.length === 1 ? "hospital" : "hospitals"}
          </p>
        </div>

        {hospitals.length === 0 ? (
          <div className="mt-3 rounded-lg border border-dashed border-border p-8 text-center">
            <p className="text-sm text-muted-foreground">
              {search || status !== "all"
                ? "No hospitals match the current filters."
                : "No hospitals yet. Create the first tenant."}
            </p>
            {search || status !== "all" ? (
              <Link href="/platform/hospitals" className="mt-2 inline-block text-sm text-primary hover:underline">
                Clear filters
              </Link>
            ) : (
              <Link
                href="/platform/hospitals/new"
                className="mt-2 inline-block text-sm text-primary hover:underline"
              >
                Create hospital
              </Link>
            )}
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Hospital</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium">Modules</th>
                  <th className="px-4 py-2 font-medium">Users</th>
                  <th className="px-4 py-2 font-medium">Last activity</th>
                  <th className="px-4 py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {hospitals.map((hospital) => (
                  <tr key={hospital.id} className="border-t border-border">
                    <td className="px-4 py-3">
                      <p className="font-medium">{hospital.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">{hospital.code}</p>
                      <p className="text-xs text-muted-foreground">
                        {hospital.country} · {hospital.timezone} · {hospital.currency}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-xs capitalize ${STATUS_STYLES[hospital.status]}`}
                      >
                        {hospital.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex max-w-[220px] flex-wrap gap-1">
                        {hospital.modules.length === 0 ? (
                          <span className="text-xs text-muted-foreground">Core only</span>
                        ) : (
                          hospital.modules.map((moduleKey) => (
                            <span
                              key={moduleKey}
                              className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                            >
                              {moduleKey}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">{hospital.users_count}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {formatDate(hospital.last_activity_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/platform/hospitals/${hospital.id}`}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        Manage
                      </Link>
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
