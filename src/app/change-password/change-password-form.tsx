"use client";

import { useActionState } from "react";

import { AuthScaffold } from "@/components/auth/AuthScaffold";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changePasswordAction, signOutAction } from "@/server/auth/actions";

export default function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState(changePasswordAction, undefined);

  return (
    <AuthScaffold
      kicker="Account security"
      title="Choose a new password"
      description="This account uses a temporary password. Set your own password to continue."
    >
      <form action={formAction} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            required
          />
          <p className="text-xs text-muted-foreground">At least 12 characters.</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">Confirm new password</Label>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            minLength={12}
            required
          />
        </div>

        {state?.error ? (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        ) : null}

        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? "Saving..." : "Set password and continue"}
        </Button>

        <Button
          type="submit"
          variant="ghost"
          className="w-full"
          formAction={signOutAction}
          formNoValidate
        >
          Sign out
        </Button>
      </form>
    </AuthScaffold>
  );
}
