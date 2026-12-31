"use client";

import { useActionState, useState, useTransition, type FocusEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";

import { AuthScaffold } from "@/components/auth/AuthScaffold";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  preloadHospitalAction,
  signInAction,
  type PreloadedHospital,
} from "@/server/auth/actions";

export default function LoginForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(signInAction, undefined);
  const [hospital, setHospital] = useState<PreloadedHospital | null>(null);
  const [hospitalError, setHospitalError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [preloading, startPreload] = useTransition();

  function handleHospitalBlur(event: FocusEvent<HTMLInputElement>) {
    const code = event.currentTarget.value.trim();
    if (!code) {
      setHospital(null);
      setHospitalError(null);
      return;
    }

    router.prefetch("/app/dashboard");

    startPreload(async () => {
      const result = await preloadHospitalAction(code);
      if (!result.ok) {
        setHospital(null);
        setHospitalError("Hospital code could not be verified.");
        return;
      }
      setHospital(result.hospital);
      setHospitalError(null);
    });
  }

  return (
    <AuthScaffold
      kicker="Staff access"
      title="Staff sign in"
      description="Enter your hospital code and the username issued by your administrator."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link
            href="/"
            className="inline-flex text-xs font-semibold text-primary underline-offset-4 hover:underline"
          >
            Back to the MediCore website
          </Link>
          <span className="text-[11px] text-muted-foreground">
            Access is managed by your hospital administrator.
          </span>
        </div>
      }
    >
      <form action={formAction} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="hospitalCode">Hospital code</Label>
          <Input
            id="hospitalCode"
            name="hospitalCode"
            autoComplete="organization"
            autoCapitalize="none"
            placeholder="e.g. test-hospital"
            spellCheck={false}
            onBlur={handleHospitalBlur}
            required
          />
          {preloading ? (
            <p className="text-xs text-muted-foreground">Verifying hospital code...</p>
          ) : null}
          {hospital ? (
            <div className="flex items-start gap-2 rounded-md border border-[#c8dfcd] bg-[#e3f0e5] px-2.5 py-1.5 text-xs text-[#17613b]">
              <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Signing in to <strong>{hospital.name}</strong>
              </span>
            </div>
          ) : null}
          {hospitalError ? (
            <p className="text-xs text-destructive" role="status">
              {hospitalError}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="username">Username</Label>
          <Input
            id="username"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            placeholder="e.g. test.reception"
            spellCheck={false}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              className="pr-10"
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 flex items-center rounded-r-md px-3 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide characters" : "Show characters"}
              aria-controls="password"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {state?.error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-[#f0c9c0] bg-[#fbe9e5] p-3 text-sm text-[#97391f]"
          >
            <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{state.error}</span>
          </div>
        ) : null}

        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? "Signing in..." : "Sign in"}
        </Button>
      </form>

      <div className="mt-5 flex items-start gap-2 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          Accounts are managed by your hospital administrator. Data is strictly isolated per
          facility.
        </span>
      </div>
    </AuthScaffold>
  );
}
