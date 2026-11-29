"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { toLoginUsername, usernameSchema } from "@/lib/auth/identifier";
import { getPresetModules, type PlatformPreset } from "@/lib/platform/presets";
import { createHospitalAction } from "../actions";

const STEPS = 4;

type Step = 1 | 2 | 3 | 4;

export type WizardModule = {
  key: string;
  name: string;
  description: string | undefined;
  requires: string[];
  softRequires: string[];
  sort: number;
  isDeferred: boolean;
  isCore: boolean;
};

type WizardData = {
  code: string;
  name: string;
  country: string;
  timezone: string;
  currency: string;
  taxRate: string;
  address: string;
  phone: string;
  adminFullName: string;
  adminUsername: string;
};

function StepIndicator({ currentStep }: { currentStep: Step }) {
  return (
    <ol className="mb-8 flex w-full items-center gap-2" aria-label="Provisioning steps">
      {[1, 2, 3, 4].map((n) => {
        const active = n === currentStep;
        const completed = n < currentStep;
        return (
          <li key={n} className="flex flex-1 items-center gap-2">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-medium ${
                active
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : completed
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-border text-muted-foreground"
              }`}
              aria-current={active ? "step" : undefined}
            >
              {n}
            </span>
            {n < STEPS ? <span className="h-px flex-1 bg-border" /> : null}
          </li>
        );
      })}
    </ol>
  );
}

function resolveSelection(keys: string[], modules: WizardModule[]): string[] {
  const valid = new Set(modules.map((mod) => mod.key));
  const selected = new Set(
    keys.filter((key) => valid.has(key)).concat(modules.filter((mod) => mod.isCore).map((mod) => mod.key)),
  );

  let changed = true;
  while (changed) {
    changed = false;
    for (const key of [...selected]) {
      const mod = modules.find((item) => item.key === key);
      for (const dependency of mod?.requires ?? []) {
        if (!selected.has(dependency)) {
          selected.add(dependency);
          changed = true;
        }
      }
    }
  }

  return modules.filter((mod) => selected.has(mod.key)).map((mod) => mod.key);
}

function toggleSelection(
  keys: string[],
  moduleKey: string,
  enabled: boolean,
  modules: WizardModule[],
): { keys: string[]; error?: string } {
  if (enabled) {
    return { keys: resolveSelection([...keys, moduleKey], modules) };
  }

  const dependents = modules.filter(
    (mod) => keys.includes(mod.key) && mod.requires.includes(moduleKey),
  );
  if (dependents.length > 0) {
    return {
      keys,
      error: `${dependents.map((mod) => mod.name).join(", ")} require this module.`,
    };
  }

  return { keys: keys.filter((key) => key !== moduleKey) };
}

export default function CreateHospitalWizard({
  modules,
  presets,
}: {
  modules: WizardModule[];
  presets: PlatformPreset[];
}) {
  const [step, setStep] = useState<Step>(1);
  const [data, setData] = useState<WizardData>({
    code: "",
    name: "",
    country: "",
    timezone: "UTC",
    currency: "USD",
    taxRate: "0",
    address: "",
    phone: "",
    adminFullName: "",
    adminUsername: "",
  });
  const [selectedModules, setSelectedModules] = useState<string[]>(() =>
    resolveSelection(getPresetModules("small_clinic"), modules),
  );
  const [moduleError, setModuleError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [state, formAction, pending] = useActionState(createHospitalAction, undefined);

  const sortedModules = useMemo(
    () => [...modules].sort((a, b) => a.sort - b.sort),
    [modules],
  );

  const selectedSet = useMemo(() => new Set(selectedModules), [selectedModules]);

  const selectedModuleNames = sortedModules
    .filter((mod) => selectedSet.has(mod.key))
    .map((mod) => mod.name);

  const stepOneValid = (() => {
    const taxRate = Number(data.taxRate);
    if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(data.code)) return false;
    if (data.name.trim().length < 2) return false;
    if (!/^[A-Z]{2}$/.test(data.country)) return false;
    if (!/^[A-Z]{3}$/.test(data.currency)) return false;
    if (Number.isNaN(taxRate) || taxRate < 0 || taxRate > 100) return false;
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: data.timezone });
    } catch {
      return false;
    }
    return true;
  })();

  const stepThreeValid =
    data.adminFullName.trim().length >= 2 && usernameSchema.safeParse(data.adminUsername).success;

  const setField = <K extends keyof WizardData>(key: K, value: WizardData[K]) => {
    setData((current) => ({ ...current, [key]: value }));
  };

  const applyPreset = (preset: PlatformPreset) => {
    setModuleError(null);
    setSelectedModules(resolveSelection(preset.modules, modules));
  };

  const toggleModule = (moduleKey: string, enabled: boolean) => {
    setModuleError(null);
    const result = toggleSelection(selectedModules, moduleKey, enabled, modules);
    if (result.error) {
      setModuleError(result.error);
      return;
    }
    setSelectedModules(result.keys);
  };

  const next = () => {
    if (step === 1 && !stepOneValid) return;
    if (step === 3 && !stepThreeValid) return;
    if (step < STEPS) setStep((current) => (current + 1) as Step);
  };

  const previous = () => {
    if (step > 1) setStep((current) => (current - 1) as Step);
  };

  const copyCredentials = async () => {
    if (!state || !("created" in state)) return;
    const text = `Hospital code: ${state.created.code}\nUsername: ${toLoginUsername(state.created.username)}\nTemporary password: ${state.created.tempPassword}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href="/platform/hospitals" className="text-xs text-muted-foreground hover:underline">
          Back to hospitals
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">Create hospital</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Provision a tenant, choose its modules and create the first administrator.
        </p>
      </div>

      <StepIndicator currentStep={step} />

      {step === 1 ? (
        <section className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold">Hospital details</h2>
            <p className="text-sm text-muted-foreground">
              Identity, locale and billing defaults. The code cannot be changed later.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="name">Hospital name</Label>
            <Input
              id="name"
              value={data.name}
              onChange={(event) => setField("name", event.target.value)}
              placeholder="Al Noor Hospital"
              autoComplete="organization"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="code">Hospital code</Label>
              <Input
                id="code"
                value={data.code}
                onChange={(event) => setField("code", event.target.value.toLowerCase())}
                placeholder="alnoor"
                autoCapitalize="none"
                autoComplete="off"
                maxLength={30}
              />
              <p className="text-xs text-muted-foreground">
                Lowercase letters, numbers and dashes. Used in the sign-in identifier.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="country">Country code</Label>
              <Input
                id="country"
                value={data.country}
                onChange={(event) => setField("country", event.target.value.toUpperCase())}
                placeholder="EG"
                maxLength={2}
                autoComplete="country"
              />
              <p className="text-xs text-muted-foreground">Two-letter ISO country code.</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="timezone">Timezone</Label>
              <Input
                id="timezone"
                value={data.timezone}
                onChange={(event) => setField("timezone", event.target.value)}
                placeholder="Africa/Cairo"
              />
              <p className="text-xs text-muted-foreground">IANA timezone, for example Africa/Cairo.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="currency">Currency code</Label>
              <Input
                id="currency"
                value={data.currency}
                onChange={(event) => setField("currency", event.target.value.toUpperCase())}
                placeholder="EGP"
                maxLength={3}
              />
              <p className="text-xs text-muted-foreground">Three-letter ISO currency code.</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="taxRate">Tax rate (%)</Label>
              <Input
                id="taxRate"
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={data.taxRate}
                onChange={(event) => setField("taxRate", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Hospital phone</Label>
              <Input
                id="phone"
                value={data.phone}
                onChange={(event) => setField("phone", event.target.value)}
                placeholder="+20 2 1234 5678"
                autoComplete="tel"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="address">Address</Label>
            <Input
              id="address"
              value={data.address}
              onChange={(event) => setField("address", event.target.value)}
              placeholder="Street, city, governorate"
              autoComplete="street-address"
            />
          </div>

          <div className="flex justify-between">
            <Button type="button" variant="outline" disabled>
              Back
            </Button>
            <Button type="button" onClick={next} disabled={!stepOneValid}>
              Continue
            </Button>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold">Modules and presets</h2>
            <p className="text-sm text-muted-foreground">
              Pick a starting preset, then adjust individual modules. Core modules are always on and
              hard dependencies are added automatically.
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {presets.map((preset) => {
              const active =
                preset.modules.every((key) => selectedSet.has(key)) &&
                preset.modules.length === selectedModules.length - modules.filter((mod) => mod.isCore).length;
              return (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? "border-indigo-600 bg-indigo-50"
                      : "border-border bg-card hover:bg-accent"
                  }`}
                >
                  <span className="block text-sm font-medium">{preset.name}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {preset.description}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            {sortedModules.map((mod) => {
              const enabled = selectedSet.has(mod.key);
              const missingHardDependencies = mod.requires.filter((key) => !selectedSet.has(key));
              const missingSoftDependencies = mod.softRequires.filter(
                (key) => !selectedSet.has(key) && modules.some((item) => item.key === key),
              );
              return (
                <div
                  key={mod.key}
                  className={`rounded-lg border p-4 ${
                    enabled ? "border-indigo-200 bg-indigo-50" : "border-border bg-card"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <Switch
                      checked={enabled}
                      onCheckedChange={(checked) => toggleModule(mod.key, checked)}
                      disabled={mod.isCore}
                      aria-label={`Toggle ${mod.name}`}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{mod.name}</span>
                        {mod.isCore ? (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                            core
                          </span>
                        ) : null}
                        {mod.isDeferred ? (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                            deferred
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {mod.description ?? "Hospital module."}
                      </p>
                      {missingHardDependencies.length > 0 ? (
                        <p className="mt-1 text-xs text-amber-700">
                          Requires: {missingHardDependencies.join(", ")}
                        </p>
                      ) : null}
                      {missingSoftDependencies.length > 0 ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Works best with: {missingSoftDependencies.join(", ")}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {moduleError ? (
            <p role="alert" className="text-sm text-destructive">
              {moduleError}
            </p>
          ) : null}

          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Selected modules
            </p>
            <p className="mt-2 text-sm">{selectedModuleNames.join(", ")}</p>
          </div>

          <div className="flex justify-between">
            <Button type="button" variant="outline" onClick={previous}>
              Back
            </Button>
            <Button type="button" onClick={next} disabled={selectedModules.length === 0}>
              Continue
            </Button>
          </div>
        </section>
      ) : null}

      {step === 3 ? (
        <section className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold">First administrator</h2>
            <p className="text-sm text-muted-foreground">
              This account receives the hospital administrator role. A temporary password is
              generated and shown once.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="adminFullName">Full name</Label>
            <Input
              id="adminFullName"
              value={data.adminFullName}
              onChange={(event) => setField("adminFullName", event.target.value)}
              placeholder="Dr. Sarah Hassan"
              autoComplete="name"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="adminUsername">Username</Label>
            <Input
              id="adminUsername"
              value={data.adminUsername}
              onChange={(event) => setField("adminUsername", event.target.value.toLowerCase())}
              placeholder="s.hassan"
              autoCapitalize="none"
              autoComplete="username"
            />
            <p className="text-xs text-muted-foreground">
              The administrator signs in with the hospital code and this username.
            </p>
          </div>

          <div className="flex justify-between">
            <Button type="button" variant="outline" onClick={previous}>
              Back
            </Button>
            <Button type="button" onClick={next} disabled={!stepThreeValid}>
              Review
            </Button>
          </div>
        </section>
      ) : null}

      {step === 4 ? (
        <form action={formAction} className="space-y-5">
          <input type="hidden" name="code" value={data.code} />
          <input type="hidden" name="name" value={data.name} />
          <input type="hidden" name="country" value={data.country} />
          <input type="hidden" name="timezone" value={data.timezone} />
          <input type="hidden" name="currency" value={data.currency} />
          <input type="hidden" name="taxRate" value={data.taxRate} />
          <input type="hidden" name="address" value={data.address} />
          <input type="hidden" name="phone" value={data.phone} />
          <input type="hidden" name="logoPath" value="" />
          <input type="hidden" name="modules" value={JSON.stringify(selectedModules)} />
          <input type="hidden" name="adminFullName" value={data.adminFullName} />
          <input type="hidden" name="adminUsername" value={data.adminUsername} />

          <div>
            <h2 className="text-lg font-semibold">Review and create</h2>
            <p className="text-sm text-muted-foreground">
              The hospital is created with the selected modules and one administrator.
            </p>
          </div>

          <div className="rounded-lg border border-border bg-card p-4">
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Hospital</dt>
                <dd>{data.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Code</dt>
                <dd className="font-mono">{data.code}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Locale</dt>
                <dd>{`${data.country} · ${data.timezone} · ${data.currency}`}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Tax rate</dt>
                <dd>{data.taxRate}%</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Modules</dt>
                <dd>{selectedModuleNames.join(", ")}</dd>
              </div>
            </dl>
            <Separator className="my-4" />
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Administrator</dt>
                <dd>{data.adminFullName}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Username</dt>
                <dd className="font-mono">{data.adminUsername}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm text-amber-800">
              The temporary password is shown once after creation. Hand it to the administrator in
              person or by phone. MediCore sends no email or SMS.
            </p>
          </div>

          <div className="flex justify-between">
            <Button type="button" variant="outline" onClick={previous} disabled={pending}>
              Back
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Creating hospital..." : "Create hospital"}
            </Button>
          </div>

          {state && "error" in state ? (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          ) : null}

          {state && "created" in state ? (
            <div className="space-y-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
              <div>
                <h2 className="text-sm font-semibold text-emerald-900">Hospital created</h2>
                <p className="mt-1 text-xs text-emerald-800">
                  These credentials are shown once. Copy them now and hand them over securely.
                </p>
              </div>
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Hospital code</dt>
                  <dd className="font-mono">{state.created.code}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Username</dt>
                  <dd className="break-all font-mono">
                    {toLoginUsername(state.created.username)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Temporary password</dt>
                  <dd className="font-mono">{state.created.tempPassword}</dd>
                </div>
              </dl>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="outline" onClick={copyCredentials}>
                  {copied ? "Copied" : "Copy credentials"}
                </Button>
                <Link
                  href={`/platform/hospitals/${state.created.hospitalId}`}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Open hospital
                </Link>
              </div>
            </div>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
