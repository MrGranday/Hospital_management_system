"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import CreateStaffForm from "@/app/staff/create-staff-form";
import StaffRowActions from "@/app/staff/staff-row-actions";
import {
  loadStaffDirectoryAction,
  type StaffDirectoryState,
} from "@/app/staff/actions";
import { toLoginUsername } from "@/lib/auth/identifier";
import { Button } from "@/components/ui/button";

export default function StaffAccounts({
  currentUserId,
  canCreate,
  canManage,
}: {
  currentUserId: string;
  canCreate: boolean;
  canManage: boolean;
}) {
  const [state, setState] = useState<StaffDirectoryState | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const result = await loadStaffDirectoryAction();
      setState(result);
    } catch {
      setState({ ok: false, error: "Could not load staff accounts. Try again." });
    } finally {
      setLoading(false);
    }
  }, []);

  const refresh = useCallback(() => {
    setLoading(true);
    void load();
  }, [load]);

  useEffect(() => {
    let active = true;
    void loadStaffDirectoryAction()
      .then((result) => {
        if (!active) return;
        setState(result);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setState({ ok: false, error: "Could not load staff accounts. Try again." });
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!state || (loading && !state.ok)) {
    return (
      <div className="space-y-8">
        <Header />
        <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          <Loader2 className="mx-auto mb-2 h-4 w-4 animate-spin" />
          Loading staff accounts...
        </div>
      </div>
    );
  }

  if (!state.ok) {
    return (
      <div className="space-y-8">
        <Header />
        <div className="rounded-lg border border-border bg-card p-8 text-center">
          <p className="text-sm text-destructive">{state.error}</p>
          <Button className="mt-4" variant="outline" onClick={refresh}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const { members, roles } = state;

  return (
    <div className="space-y-8">
      <Header />

      {canCreate ? <CreateStaffForm roles={roles} onCreated={refresh} /> : null}

      <section className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">Accounts</h2>
            <p className="text-xs text-muted-foreground">{members.length} staff account(s)</p>
          </div>
          {loading ? (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" /> Refreshing
            </span>
          ) : null}
        </div>

        {members.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            No staff accounts yet. Create the first one above.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">
                    Name
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    Username
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    Role
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.userId} className="border-t border-border align-top">
                    <td className="px-4 py-3">
                      <span className="font-medium">{member.fullName}</span>
                      {member.mustChangePassword ? (
                        <span className="ml-2 text-xs text-muted-foreground">
                          Password change pending
                        </span>
                      ) : null}
                    </td>
                    <td className="break-all px-4 py-3 font-mono text-xs">
                      {toLoginUsername(member.username)}
                    </td>
                    <td className="px-4 py-3">
                      {member.roleName ?? <span className="text-muted-foreground">No role</span>}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          member.isActive
                            ? "rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-900"
                            : "rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                        }
                      >
                        {member.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {canManage ? (
                        <StaffRowActions
                          member={member}
                          roles={roles}
                          isSelf={member.userId === currentUserId}
                          onChanged={refresh}
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">Read-only</span>
                      )}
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

function Header() {
  return (
    <div>
      <span className="text-xs font-medium uppercase tracking-wider text-brand-600">Security</span>
      <h1 className="text-2xl font-bold tracking-tight text-foreground">Staff &amp; access</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Manage staff accounts for your hospital. Every change is written to the audit log.
      </p>
    </div>
  );
}
