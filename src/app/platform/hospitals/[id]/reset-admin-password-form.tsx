"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { toLoginUsername } from "@/lib/auth/identifier";
import { resetAdminPasswordAction } from "../actions";

export default function ResetAdminPasswordForm({
  hospitalId,
  userId,
  label = "Reset administrator password",
}: {
  hospitalId: string;
  userId?: string;
  label?: string;
}) {
  const [state, formAction, pending] = useActionState(resetAdminPasswordAction, undefined);

  return (
    <div>
      <form action={formAction}>
        <input type="hidden" name="hospitalId" value={hospitalId} />
        {userId ? <input type="hidden" name="userId" value={userId} /> : null}
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {pending ? "Resetting..." : label}
        </Button>
      </form>

      {state && "error" in state ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {state.error}
        </p>
      ) : null}

      {state && "reset" in state ? (
        <div className="mt-2 rounded-lg border border-border bg-card p-3 text-xs">
          <p className="text-muted-foreground">
            New temporary password for{" "}
            <span className="font-mono">{toLoginUsername(state.reset.username)}</span>{" "}
            (shown once, must be changed at next sign-in):
          </p>
          <p className="mt-1 font-mono">{state.reset.tempPassword}</p>
        </div>
      ) : null}
    </div>
  );
}
