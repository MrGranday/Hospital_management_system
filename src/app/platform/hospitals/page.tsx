import Link from "next/link";
import type { Metadata } from "next";

import { listHospitals, type HospitalStatus } from "@/server/platform/hospitals";

export const metadata: Metadata = {
  title: "Hospitals",
};

const STATUS_STYLES: Record<HospitalStatus, string> = {
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  suspended: "bg-amber-50 text-amber-700 border-amber-200",
};

export default async function HospitalsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q : "";
  const statusParam = typeof params.status === "string" ? params.status : "all";
  const status: HospitalStatus | "all" =
    statusParam === "active" || statusParam === "suspended" ? statusParam : "all";

  const hospitals = await listHospitals({ search, status });

  const filterHref = (nextStatus: string) => {
    const sp = new URLSearchParams();
    if (search) sp.set("q", search);
    if (nextStatus !== "all") sp.set("status", nextStatus);
    const qs = sp.toString();
    return qs ? `/platform/hospitals?${qs}` : "/platform/hospitals";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Hospitals & Clinics</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Register and manage isolated hospital and clinic tenants.
          </p>
        </div>
        <Link
          href="/platform/hospitals/new"
          className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Register Hospital
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-4">
        <form className="flex flex-1 gap-2">
          <input type="hidden" name="status" value={status} />
          <input
            name="q"
            defaultValue={search}
            placeholder="Search by hospital name or code..."
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          />
          <button
            type="submit"
            className="inline-flex h-10 items-center justify-center rounded-md border border-input bg-background px-4 text-sm font-medium hover:bg-accent"
          >
            Search
          </button>
        </form>

        <div className="flex gap-1.5">
          {(["all", "active", "suspended"] as const).map((s) => (
            <Link
              key={s}
              href={filterHref(s)}
              className={`inline-flex h-10 items-center rounded-md border px-3 text-sm font-medium ${
                status === s
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input bg-background hover:bg-accent"
              }`}
            >
              {s === "all" ? "All" : s === "active" ? "Active" : "Suspended"}
            </Link>
          ))}
        </div>
      </div>

      {hospitals.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No hospitals found.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Hospital</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Users</th>
                <th className="px-4 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {hospitals.map((h) => (
                <tr key={h.id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <div className="font-medium">{h.nameEn}</div>
                    <div className="text-xs text-muted-foreground">
                      {h.code}
                      {h.nameLocal ? ` · ${h.nameLocal}` : ""}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {h.hasIpd ? "Hospital (with IPD)" : "Clinic (no IPD)"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[h.status]}`}
                    >
                      {h.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {h.users_count}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/platform/hospitals/${h.id}`}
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
    </div>
  );
}
