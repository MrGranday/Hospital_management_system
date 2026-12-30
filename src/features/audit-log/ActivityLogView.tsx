"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { HospitalAuditEvent, HospitalAuditLogResult } from "@/server/hospital/admin-setup";

const FUNCTIONALITY_FILTERS = [
  { key: "", label: "All Areas" },
  { key: "patients", label: "Patients" },
  { key: "appointments", label: "Appointments" },
  { key: "opd", label: "Doctor OPD" },
  { key: "cashier", label: "Cashier" },
  { key: "pharmacy", label: "Pharmacy" },
  { key: "lab", label: "Lab & Radiology" },
  { key: "ipd", label: "IPD / Beds" },
  { key: "finance", label: "Finance" },
  { key: "settings", label: "Hospital Setup" },
  { key: "staff", label: "Staff" },
] as const;

function summarizeEvent(ev: HospitalAuditEvent): string {
  const afterObj =
    ev.after && typeof ev.after === "object" && !Array.isArray(ev.after)
      ? (ev.after as Record<string, unknown>)
      : null;
  const beforeObj =
    ev.before && typeof ev.before === "object" && !Array.isArray(ev.before)
      ? (ev.before as Record<string, unknown>)
      : null;
  const rec = afterObj ?? beforeObj ?? {};
  const label =
    (typeof rec.full_name === "string" && rec.full_name) ||
    (typeof rec.bill_no === "string" && `Bill ${rec.bill_no}`) ||
    (typeof rec.mrn === "string" && rec.mrn) ||
    (typeof rec.brand_name === "string" && rec.brand_name) ||
    (typeof rec.name === "string" && rec.name) ||
    (typeof rec.username === "string" && `@${rec.username}`) ||
    (typeof rec.bed_number === "string" && `Bed ${rec.bed_number}`) ||
    ev.tableName;

  const verb =
    ev.action === "INSERT" ? "Created" : ev.action === "DELETE" ? "Deleted" : "Updated";
  return `${verb} ${ev.tableName.replace("public.", "").replaceAll("_", " ")}: ${label}`;
}

export function ActivityLogView({ result }: { result: HospitalAuditLogResult }) {
  const router = useRouter();
  const [from, setFrom] = useState(result.filters.from);
  const [to, setTo] = useState(result.filters.to);
  const [username, setUsername] = useState(result.filters.username);
  const [functionality, setFunctionality] = useState(result.filters.functionality);
  const [action, setAction] = useState(result.filters.action);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));

  function applyFilters(overrides?: Partial<typeof result.filters> & { page?: number }) {
    const next = {
      from,
      to,
      username,
      functionality,
      action,
      ...overrides,
    };
    const sp = new URLSearchParams();
    if (next.from) sp.set("from", next.from);
    if (next.to) sp.set("to", next.to);
    if (next.username.trim()) sp.set("username", next.username.trim());
    if (next.functionality) sp.set("functionality", next.functionality);
    if (next.action) sp.set("action", next.action);
    if (overrides?.page && overrides.page > 1) sp.set("page", String(overrides.page));
    const qs = sp.toString();
    router.push(qs ? `/app/activity-log?${qs}` : "/app/activity-log");
  }

  const groupedByDate = useMemo(() => {
    const map = new Map<string, HospitalAuditEvent[]>();
    for (const ev of result.events) {
      const dateKey = ev.occurredAt.slice(0, 10);
      const list = map.get(dateKey) ?? [];
      list.push(ev);
      map.set(dateKey, list);
    }
    return [...map.entries()];
  }, [result.events]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Activity Log</h1>
        <p className="text-sm text-muted-foreground">
          Complete audit trail grouped by date ({result.total} matching events) — search by date,
          username, or functionality.
        </p>
      </div>

      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="audit-user-search">Username or Name</Label>
              <Input
                id="audit-user-search"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. test.reception, Ahmad..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-from">From Date</Label>
              <Input
                id="audit-from"
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-to">To Date</Label>
              <Input
                id="audit-to"
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Functionality / Area</Label>
            <div className="flex flex-wrap gap-1.5">
              {FUNCTIONALITY_FILTERS.map((fn) => (
                <Button
                  key={fn.key || "all"}
                  type="button"
                  size="sm"
                  variant={functionality === fn.key ? "default" : "outline"}
                  onClick={() => {
                    setFunctionality(fn.key);
                    applyFilters({ functionality: fn.key });
                  }}
                >
                  {fn.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["", "All Actions"],
                  ["INSERT", "Created"],
                  ["UPDATE", "Updated"],
                  ["DELETE", "Deleted"],
                ] as const
              ).map(([actKey, actLabel]) => (
                <Button
                  key={actKey || "all"}
                  type="button"
                  size="sm"
                  variant={action === actKey ? "default" : "outline"}
                  onClick={() => {
                    setAction(actKey);
                    applyFilters({ action: actKey });
                  }}
                >
                  {actLabel}
                </Button>
              ))}
            </div>

            <div className="flex gap-2">
              <Button type="button" size="sm" onClick={() => applyFilters()}>
                Apply Search
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setFrom("");
                  setTo("");
                  setUsername("");
                  setFunctionality("");
                  setAction("");
                  router.push("/app/activity-log");
                }}
              >
                Reset
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {groupedByDate.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No matching audit events found.
          </CardContent>
        </Card>
      ) : (
        groupedByDate.map(([dateKey, dayEvents]) => (
          <Card key={dateKey}>
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-base flex items-center justify-between">
                <span>{dateKey}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {dayEvents.length} {dayEvents.length === 1 ? "event" : "events"}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-2">
              {dayEvents.map((ev) => {
                const isExpanded = expandedId === ev.id;
                return (
                  <div key={ev.id} className="rounded-md border border-border p-3 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="font-medium text-foreground">{summarizeEvent(ev)}</div>
                        <div className="text-xs text-muted-foreground">
                          <span className="font-mono font-semibold text-foreground">
                            @{ev.actorUsername ?? "system"}
                          </span>{" "}
                          ({ev.actorFullName ?? "System"} · {ev.actorRole ?? "system"}) · Area:{" "}
                          <span className="font-medium text-foreground">
                            {ev.functionalityLabel}
                          </span>{" "}
                          · {new Date(ev.occurredAt).toLocaleTimeString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-border bg-muted px-2 py-0.5 text-xs font-mono">
                          {ev.action}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setExpandedId(isExpanded ? null : ev.id)}
                        >
                          {isExpanded ? "Hide Details" : "Details"}
                        </Button>
                      </div>
                    </div>

                    {isExpanded ? (
                      <div className="mt-3 grid gap-3 border-t border-border pt-3 text-xs sm:grid-cols-2">
                        <div>
                          <div className="font-semibold text-muted-foreground mb-1">
                            Before (Old Record)
                          </div>
                          <pre className="max-h-48 overflow-auto rounded bg-muted p-2 font-mono text-[11px]">
                            {ev.before ? JSON.stringify(ev.before, null, 2) : "—"}
                          </pre>
                        </div>
                        <div>
                          <div className="font-semibold text-muted-foreground mb-1">
                            After (New Record)
                          </div>
                          <pre className="max-h-48 overflow-auto rounded bg-muted p-2 font-mono text-[11px]">
                            {ev.after ? JSON.stringify(ev.after, null, 2) : "—"}
                          </pre>
                        </div>
                        {ev.reason ? (
                          <div className="sm:col-span-2 text-muted-foreground">
                            <strong>Reason:</strong> {ev.reason}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ))
      )}

      {result.total > 0 ? (
        <div className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3 text-sm">
          <span className="text-muted-foreground">
            Page <strong className="text-foreground">{result.page}</strong> of{" "}
            <strong className="text-foreground">{totalPages}</strong> ({result.total} total ·{" "}
            {result.pageSize} per page)
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={result.page <= 1}
              onClick={() => applyFilters({ page: result.page - 1 })}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={result.page >= totalPages}
              onClick={() => applyFilters({ page: result.page + 1 })}
              aria-label="Next page"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
