"use client";

import { useState, useTransition } from "react";

import {
  createStaffAction,
  resetStaffPasswordAction,
  toggleStaffActiveAction,
} from "@/app/app/admin-actions";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { HOSPITAL_ROLES, ROLE_LABELS, type HospitalRole } from "@/lib/auth/roles";
import { useErrorToast } from "@/lib/notify";
import type { StaffMember } from "@/server/hospital/admin-setup";

export function StaffView({
  initialStaff,
  hasIpd,
}: {
  initialStaff: StaffMember[];
  hasIpd: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [selectedRole, setSelectedRole] = useState<HospitalRole>("receptionist");
  const [error, setError] = useState<string | null>(null);
  useErrorToast(error);
  const [credentialBanner, setCredentialBanner] = useState<{
    username: string;
    tempPassword: string;
  } | null>(null);

  const availableRoles = HOSPITAL_ROLES.filter((r) => hasIpd || r !== "ward_staff");

  return (
    <div className="space-y-6">
      <section className="hero-section p-5 md:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="hero-badge">Staff Accounts</span>
            </div>
            <h1 className="hero-title">Staff Accounts</h1>
            <p className="hero-subtitle">Create staff with fixed roles. New users must change their temporary password on first login.</p>
          </div>
          <div className="hero-divider hidden md:block" />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline">
              Add Staff Member
            </Button>
          </div>
        </div>
      </section>
      {error ? (
        <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      {credentialBanner ? (
        <div className="rounded-md border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
          <div className="font-semibold">Temporary Password (shown once):</div>
          <div className="mt-1">
            Username: <span className="font-mono font-bold">{credentialBanner.username}</span> ·
            Password: <span className="font-mono font-bold">{credentialBanner.tempPassword}</span>
          </div>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Add Staff Member</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            action={(fd) => {
              setError(null);
              setCredentialBanner(null);
              startTransition(async () => {
                const res = await createStaffAction(fd);
                if (!res.ok) setError(res.error);
                else setCredentialBanner({ username: res.username, tempPassword: res.tempPassword });
              });
            }}
            className="space-y-4"
          >
            <input type="hidden" name="role" value={selectedRole} />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Full Name *</Label>
                <Input id="fullName" name="fullName" required placeholder="Dr. Karim" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="username">Username *</Label>
                <Input id="username" name="username" required placeholder="dr.karim" />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Role *</Label>
              <div className="flex flex-wrap gap-2">
                {availableRoles.map((r) => (
                  <Button
                    key={r}
                    type="button"
                    size="sm"
                    variant={selectedRole === r ? "default" : "outline"}
                    onClick={() => setSelectedRole(r)}
                  >
                    {ROLE_LABELS[r]}
                  </Button>
                ))}
              </div>
            </div>

            <Button type="submit" disabled={pending}>
              {pending ? "Creating..." : "Create Staff User"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Existing Staff ({initialStaff.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {initialStaff.map((u) => (
            <div
              key={u.user_id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3"
            >
              <div>
                <div className="font-medium flex items-center gap-2">
                  <span>{u.full_name}</span>
                  <StatusBadge status={u.is_active ? "active" : "inactive"} />
                </div>
                <div className="text-xs text-muted-foreground">
                  @{u.username} · {ROLE_LABELS[u.role as HospitalRole] ?? u.role}
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => {
                    setError(null);
                    setCredentialBanner(null);
                    startTransition(async () => {
                      const fd = new FormData();
                      fd.set("userId", u.user_id);
                      const res = await resetStaffPasswordAction(fd);
                      if (!res.ok) setError(res.error);
                      else
                        setCredentialBanner({
                          username: res.username,
                          tempPassword: res.tempPassword,
                        });
                    });
                  }}
                >
                  Reset Password
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant={u.is_active ? "destructive" : "default"}
                  disabled={pending}
                  onClick={() => {
                    setError(null);
                    startTransition(async () => {
                      const fd = new FormData();
                      fd.set("userId", u.user_id);
                      fd.set("nextActive", u.is_active ? "false" : "true");
                      const res = await toggleStaffActiveAction(fd);
                      if (!res.ok) setError(res.error);
                    });
                  }}
                >
                  {u.is_active ? "Deactivate" : "Activate"}
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
