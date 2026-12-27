"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type AuditRow = {
  id: number;
  occurred_at: string;
  action: string;
  table_name: string;
  actor_role: string | null;
  record_id: string | null;
  reason: string | null;
};

export function ActivityLogView({ events }: { events: AuditRow[] }) {
  const [actionFilter, setActionFilter] = useState<string>("ALL");

  const filtered =
    actionFilter === "ALL" ? events : events.filter((e) => e.action === actionFilter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Activity Log</h1>
        <p className="text-sm text-muted-foreground">
          Append-only hospital audit log.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(["ALL", "INSERT", "UPDATE", "DELETE"] as const).map((act) => (
          <Button
            key={act}
            type="button"
            size="sm"
            variant={actionFilter === act ? "default" : "outline"}
            onClick={() => setActionFilter(act)}
          >
            {act === "ALL" ? "All Actions" : act}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Events ({filtered.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground">No audit events recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-4">When</th>
                    <th className="py-2 pr-4">Action</th>
                    <th className="py-2 pr-4">Table</th>
                    <th className="py-2 pr-4">Role</th>
                    <th className="py-2 pr-4">Record</th>
                    <th className="py-2">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((ev) => (
                    <tr key={ev.id} className="border-b border-border last:border-0">
                      <td className="py-2 pr-4 text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(ev.occurred_at).toLocaleString()}
                      </td>
                      <td className="py-2 pr-4 font-medium">{ev.action}</td>
                      <td className="py-2 pr-4 font-mono text-xs">{ev.table_name}</td>
                      <td className="py-2 pr-4 text-xs">{ev.actor_role ?? "—"}</td>
                      <td className="py-2 pr-4 font-mono text-xs text-muted-foreground">
                        {ev.record_id ?? "—"}
                      </td>
                      <td className="py-2 text-xs">{ev.reason ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
