"use client";

import { useActionState, useState, useTransition, type FocusEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Eye, EyeOff, LockKeyhole, ShieldCheck, Stethoscope } from "lucide-react";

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
    <main className="min-h-screen bg-classic-grid flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="rounded-xl border border-border bg-card shadow-[0_6px_24px_rgba(19,34,41,0.08)] overflow-hidden">
          {/* Classic top institutional band (solid, zero gradient) */}
          <div className="bg-[#132229] px-7 py-6 text-white border-b border-[#243944]">
            <Link href="/" className="flex w-fit items-center gap-3.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#1F6B7E] text-white border border-white/15">
                <Stethoscope className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-lg font-semibold tracking-tight leading-tight">MediCore</p>
                <p className="text-xs text-[#B6C8D0]">Hospital &amp; Clinic Management</p>
              </div>
            </Link>
          </div>

          <div className="p-7">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Staff Sign In
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Enter your hospital code and the username issued by your administrator.
            </p>

            <form action={formAction} className="mt-6 space-y-4" noValidate>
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
                  <div className="flex items-center gap-2 rounded-md border border-[#CFE2D6] bg-[#EDF7F1] px-2.5 py-1.5 text-xs text-[#15623A]">
                    <Building2 className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Signing in to <strong>{hospital.name}</strong>
                    </span>
                  </div>
                ) : null}
                {hospitalError ? (
                  <p className="text-xs text-destructive">{hospitalError}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="username">Username</Label>
                <Input
                  id="username"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  placeholder="e.g. test.reception or test.reception@test-hospital.medicore.binarycode.tech"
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
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground transition-colors"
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
                  className="flex items-start gap-2 rounded-md border border-[#F3C6C3] bg-[#FDF2F2] p-3 text-sm text-destructive"
                >
                  <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{state.error}</span>
                </div>
              ) : null}

              <Button type="submit" size="lg" className="w-full" disabled={pending}>
                {pending ? "Signing in..." : "Sign in"}
              </Button>
            </form>

            <div className="mt-6 flex items-start gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>
                Accounts are managed by your hospital administrator. Data is strictly isolated per
                facility.
              </span>
            </div>
            <Link
              href="/"
              className="mt-4 inline-flex text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              Back to the MediCore website
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
