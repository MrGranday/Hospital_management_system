"use client";

import { useActionState, useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { createHospitalAction } from "../actions";
import { getModules } from "@/modules/registry";

const STEPS = 4;

type Step = 1 | 2 | 3 | 4;

type WizardData = {
  code: string;
  name: string;
  country: string;
  timezone: string;
  currency: string;
  modules: Record<string, boolean>;
  adminFullName: string;
  adminUsername: string;
};

const INITIAL_DATA: WizardData = {
  code: "",
  name: "",
  country: "",
  timezone: "UTC",
  currency: "AFN",
  modules: {},
  adminFullName: "",
  adminUsername: "",
};

function StepIndicator({ currentStep }: { currentStep: Step }) {
  return (
    <div className="flex w-full items-center mb-8">
      {[1, 2, 3, 4].map((n) => {
        const active = n === currentStep;
        const completed = n < currentStep;
        return (
          <div key={n} className="flex-1 flex items-center gap-2 relative">
            <div className="relative z-10 flex h-9 w-9 items-center justify-center rounded-full border px-3 py-1 text-xs font-medium transition-colors">
              {completed ? (
                <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                </svg>
              ) : active ? (
                <span className="text-indigo-600">{n}</span>
              ) : (
                <span className="text-muted-foreground/50">{n}</span>
              )}
            </div>
            {n < STEPS && (
              <div className={`-left-1/2 h-px flex-1 ${active ? "bg-indigo-200" : "bg-border"}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function CreateHospitalWizard() {
  const [step, setStep] = useState<Step>(1);
  const [data, setData] = useState<WizardData>(INITIAL_DATA);
  const [createdHospitalId, setCreatedHospitalId] = useState<string | null>(null);

  const [state, formAction, pending] = useActionState(createHospitalAction, undefined);

  const allModules = getModules();
  const modulesList = [...allModules].sort(
    (a: { sort?: number }, b: { sort?: number }) => (a.sort ?? 0) - (b.sort ?? 0)
  );

  const setField = useCallback(
    <K extends keyof WizardData>(key: K, value: WizardData[K]) => {
      setData((d) => ({ ...d, [key]: value }));
    },
    []
  );

  const toggleModule = (key: string, enabled: boolean) => {
    setData((d) => ({
      ...d,
      modules: { ...d.modules, [key]: enabled },
    }));
  };

  const canProceed = () => {
    switch (step) {
      case 1:
        return !!data.code && !!data.name && !!data.country && !!data.timezone && !!data.currency;
      case 2:
        return true;
      case 3:
        return !!data.adminFullName && !!data.adminUsername;
      case 4:
        return true;
      default:
        return false;
    }
  };

  const next = () => {
    if (canProceed() && step < STEPS) {
      setStep((s) => (s + 1) as Step);
    }
  };

  const prev = () => {
    if (step > 1) setStep((s) => (s - 1) as Step);
  };

  // Step 1: Basic Information
  if (step === 1) {
    return (
      <form action={formAction} className="space-y-6 max-w-xl">
        {/*
          Hidden inputs for all fields that the server action expects.
          Values are populated from React state across all steps.
        */}
        <input type="hidden" name="code" value={data.code} />
        <input type="hidden" name="name" value={data.name} />
        <input type="hidden" name="country" value={data.country} />
        <input type="hidden" name="timezone" value={data.timezone} />
        <input type="hidden" name="currency" value={data.currency} />
        <input type="hidden" name="adminUsername" value={data.adminUsername} />
        <input type="hidden" name="adminFullName" value={data.adminFullName} />

        <StepIndicator currentStep={step} />
        <h2 className="text-2xl font-bold tracking-tight">Basic Information</h2>
        <p className="text-sm text-muted-foreground">
          Set the hospital&apos;s identity, locale, and currency. These cannot be changed after creation.
        </p>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Hospital name</Label>
            <Input
              id="name"
              name="name"
              defaultValue={data.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="Al Noor Hospital"
              required
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="code">Hospital code</Label>
              <Input
                id="code"
                name="code"
                defaultValue={data.code}
                onChange={(e) => setField("code", e.target.value)}
                placeholder="alnoor"
                autoCapitalize="none"
                required
                maxLength={30}
              />
              <p className="text-xs text-muted-foreground">
                Lowercase letters, numbers, and hyphens only. Used in URLs and JWT claims.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="country">Country code</Label>
              <Input
                id="country"
                name="country"
                defaultValue={data.country}
                onChange={(e) => setField("country", e.target.value.toUpperCase())}
                placeholder="EG"
                maxLength={2}
                required
              />
              <p className="text-xs text-muted-foreground">Two-letter ISO country code.</p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="timezone">Timezone</Label>
              <Input
                id="timezone"
                name="timezone"
                defaultValue={data.timezone}
                onChange={(e) => setField("timezone", e.target.value)}
                placeholder="Africa/Cairo"
                required
              />
              <p className="text-xs text-muted-foreground">IANA timezone, e.g. Africa/Cairo.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="currency">Currency code</Label>
              <Input
                id="currency"
                name="currency"
                defaultValue={data.currency}
                onChange={(e) => setField("currency", e.target.value.toUpperCase())}
                placeholder="AFN"
                maxLength={3}
                required
              />
              <p className="text-xs text-muted-foreground">Three-letter ISO currency code.</p>
            </div>
          </div>
        </div>

        <div className="flex justify-between">
          <Button variant="outline" type="button" disabled>
            Back
          </Button>
          <Button type="button" onClick={next} disabled={pending || !canProceed()}>
            Next
          </Button>
        </div>
      </form>
    );
  }

  // Step 2: Modules
  if (step === 2) {
    return (
      <form className="space-y-6 max-w-2xl">
        <StepIndicator currentStep={step} />
        <h2 className="text-2xl font-bold tracking-tight">Modules</h2>
        <p className="text-sm text-muted-foreground">
          Choose which modules this hospital can use. Required dependencies are enforced
          automatically. All modules are enabled by default; disable any you do not need.
        </p>

        <div className="space-y-3">
          {modulesList.map((mod) => {
            const isEnabled = data.modules[mod.key] ?? true;
            const hasMissingDeps = mod.requires.some((r: string) => !data.modules[r]);
            return (
              <div
                key={mod.key}
                className={`rounded-lg border p-4 ${isEnabled ? "bg-indigo-50 border-indigo-200" : "bg-card border-border"}`}
              >
                <div className="flex items-start gap-3">
                  <Switch
                    checked={isEnabled}
                    onCheckedChange={(enabled) => toggleModule(mod.key, enabled)}
                    disabled={hasMissingDeps}
                    className="mt-1"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium">{mod.name}</span>
                      {mod.isDeferred && (
                        <span className="text-xs text-muted-foreground uppercase tracking-wider">
                          deferred
                        </span>
                      )}
                      {hasMissingDeps && (
                        <span className="text-xs text-amber-600">
                          Requires: {mod.requires.join(", ")}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {mod.description ?? "Core functional hospital module."}
                    </p>
                    {mod.requires.length > 0 && !hasMissingDeps && (
                      <p className="text-[10px] text-indigo-600 mt-1">
                        Requires: {mod.requires.join(", ")}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-between">
          <Button type="button" onClick={prev} disabled={pending}>
            Back
          </Button>
          <Button type="button" onClick={next} disabled={pending}>
            Next
          </Button>
        </div>
      </form>
    );
  }

  // Step 3: First hospital admin
  if (step === 3) {
    return (
      <form action={formAction} className="space-y-6 max-w-xl">
        <StepIndicator currentStep={step} />
        <h2 className="text-2xl font-bold tracking-tight">First Administrator</h2>
        <p className="text-sm text-muted-foreground">
          Create the hospital administrator account. A temporary password will be generated and
          shown once on the final step.
        </p>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="adminFullName">Full name</Label>
            <Input
              id="adminFullName"
              name="adminFullName"
              defaultValue={data.adminFullName}
              onChange={(e) => setField("adminFullName", e.target.value)}
              placeholder="Dr. Sarah Hassan"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="adminUsername">Username</Label>
            <Input
              id="adminUsername"
              name="adminUsername"
              defaultValue={data.adminUsername}
              onChange={(e) => setField("adminUsername", e.target.value.toLowerCase())}
              placeholder="s.hassan"
              autoCapitalize="none"
              required
            />
            <p className="text-xs text-muted-foreground">
              Used to sign in together with the hospital code.
            </p>
          </div>
        </div>

        <div className="flex justify-between">
          <Button type="button" onClick={prev} disabled={pending}>
            Back
          </Button>
          <Button type="button" onClick={next} disabled={pending || !canProceed()}>
            Next
          </Button>
        </div>
      </form>
    );
  }

  // Step 4: Review & Create
  if (step === 4) {
    // Ensure hidden inputs reflect latest state for submission
    return (
      <form action={formAction} className="space-y-6 max-w-xl">
        <input type="hidden" name="code" value={data.code} />
        <input type="hidden" name="name" value={data.name} />
        <input type="hidden" name="country" value={data.country} />
        <input type="hidden" name="timezone" value={data.timezone} />
        <input type="hidden" name="currency" value={data.currency} />
        <input type="hidden" name="adminUsername" value={data.adminUsername} />
        <input type="hidden" name="adminFullName" value={data.adminFullName} />

        <StepIndicator currentStep={step} />
        <h2 className="text-2xl font-bold tracking-tight">Review & Create</h2>
        <p className="text-sm text-muted-foreground">
          Review the hospital details before creation. The administrator credentials will be
          shown once after creation.
        </p>

        <div className="rounded-lg border border-border bg-card p-4">
          <dl className="space-y-3 text-sm">
            <div className="grid grid-cols-4 gap-4">
              <div>
                <dt className="text-xs text-muted-foreground">Hospital code</dt>
                <dd className="font-mono text-sm">{data.code}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Name</dt>
                <dd className="text-sm">{data.name}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-muted-foreground">Locale</dt>
                <dd className="text-sm">{`${data.country} · ${data.timezone} · ${data.currency}`}</dd>
              </div>
            </div>
            <Separator />
            <div className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-xs text-muted-foreground">Administrator name</dt>
                <dd className="text-sm">{data.adminFullName}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Administrator username</dt>
                <dd className="font-mono text-sm">{data.adminUsername}</dd>
              </div>
            </div>
          </dl>
        </div>

        <div className="rounded-lg border border-border bg-amber-50 p-4">
          <h3 className="text-xs font-semibold text-amber-800 uppercase tracking-wider mb-2">
            Important
          </h3>
          <p className="text-sm text-amber-700">
            The temporary administrator password will be shown once after creation. Hand it to
            the hospital administrator in person or by phone. The system sends no email.
          </p>
        </div>

        <div className="flex justify-between">
          <Button type="button" onClick={prev} disabled={pending}>
            Back
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Creating hospital..." : "Create Hospital"}
          </Button>
        </div>

        {state && "error" in state ? (
          <p role="alert" className="mt-4 text-sm text-destructive">{state.error}</p>
        ) : null}

        {state && "created" in state && (
          <div className="rounded-lg border border-border bg-card p-4">
            <h2 className="text-sm font-semibold">Hospital Created</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Hand these credentials to the hospital administrator in person or by phone.
            </p>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Hospital code</dt>
                <dd className="font-mono">{state.created.code}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Username</dt>
                <dd className="font-mono">{state.created.username}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Temporary password</dt>
                <dd className="font-mono">{state.created.tempPassword}</dd>
              </div>
            </dl>
            <div className="mt-4 flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                Hospital ID:{createdHospitalId ?? "—"}
              </span>
            </div>
          </div>
        )}
      </form>
    );
  }

  return null;
}
