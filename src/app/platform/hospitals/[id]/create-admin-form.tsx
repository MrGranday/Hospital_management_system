"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toLoginUsername } from "@/lib/auth/identifier";
import { createHospitalAdminAction } from "../actions";

export default function CreateAdminForm({ hospitalId }: { hospitalId: string }) {
  const [state, formAction, pending] = useActionState(createHospitalAdminAction, undefined);

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <h3 className="text-sm font-semibold">Add hospital administrator</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        Creates an additional administrator for this hospital. The account must change its
        temporary password at first sign-in.
      </p>

      <form action={formAction} className="mt-4 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="hospitalId" value={hospitalId} />
        <div className="space-y-1.5">
          <Label htmlFor="admin-username">Username</Label>
          <Input
            id="admin-username"
            name="username"
            autoComplete="off"
            required
            minLength={3}
            maxLength={32}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="admin-full-name">Full name</Label>
          <Input id="admin-full-name" name="fullName" autoComplete="name" required minLength={2} />
        </div>
        <div className="sm:col-span-2">
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Creating..." : "Create administrator"}
          </Button>
        </div>
      </form>

      {state && "error" in state ? (
        <p role="alert" className="mt-3 text-xs text-destructive">
          {state.error}
        </p>
      ) : null}

      {state && "created" in state ? (
        <div className="mt-3 rounded-lg border border-border bg-muted/40 p-3 text-xs">
          <p className="text-muted-foreground">
            Temporary password for{" "}
            <span className="font-mono">{toLoginUsername(state.created.username)}</span>{" "}
            (shown once):
          </p>
          <p className="mt-1 font-mono">{state.created.tempPassword}</p>
        </div>
      ) : null}
    </div>
  );
}
