import Link from "next/link";
import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listHospitals, type HospitalStatus } from "@/server/platform/hospitals";

export const metadata: Metadata = {
  title: "Hospitals",
};

const STATUS_STYLES: Record<HospitalStatus, string> = {
  active: "border-[#c8dfcd] bg-[#e3f0e5] text-[#17613b]",
  suspended: "border-[#edd8af] bg-[#fbf0da] text-[#8a4409]",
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
      <PageHeader
        title="Hospitals & Clinics"
        description="Register and manage isolated hospital and clinic tenants."
        actions={
          <Link
            href="/platform/hospitals/new"
            className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold tracking-[-0.01em] text-primary-foreground transition-colors hover:bg-[#0b3845]"
          >
            Register Hospital
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4">
        <form className="flex min-w-[260px] flex-1 gap-2">
          <input type="hidden" name="status" value={status} />
          <Input
            name="q"
            defaultValue={search}
            placeholder="Search by hospital name or code..."
          />
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>

        <div className="flex gap-1.5">
          {(["all", "active", "suspended"] as const).map((s) => (
            <Link
              key={s}
              href={filterHref(s)}
              className={`inline-flex h-10 items-center rounded-md border px-3 text-sm font-medium transition-colors ${
                status === s
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input bg-card hover:bg-secondary"
              }`}
            >
              {s === "all" ? "All" : s === "active" ? "Active" : "Suspended"}
            </Link>
          ))}
        </div>
      </div>

      {hospitals.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No hospitals found.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/55 text-left font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Hospital</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Users</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {hospitals.map((h) => (
                <tr key={h.id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <div className="font-semibold">{h.nameEn}</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {h.code}
                      {h.nameLocal ? ` · ${h.nameLocal}` : ""}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {h.hasIpd ? "Hospital (with IPD)" : "Clinic (no IPD)"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold capitalize ${STATUS_STYLES[h.status]}`}
                    >
                      {h.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums text-muted-foreground">
                    {h.users_count}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/platform/hospitals/${h.id}`}
                      className="text-sm font-semibold text-primary hover:underline"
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
