"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Building2,
  Check,
  CircleAlert,
  ClipboardCheck,
  Clock3,
  ImageUp,
  MapPin,
  ShieldCheck,
  Stethoscope,
  Upload,
  UserRound,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  RESERVED_HOSPITAL_CODES,
  hospitalCodeSchema,
  usernameSchema,
} from "@/lib/auth/identifier";
import { HOSPITAL_LOGO_MAX_BYTES, logoExtensionForMime } from "@/lib/logo";
import { createHospitalAction } from "../actions";

const STEPS = [
  {
    id: "facility",
    label: "Facility type",
    title: "What kind of facility are you registering?",
    description:
      "Choose the facility type once. A hospital includes wards and beds; a clinic keeps outpatient, lab, and pharmacy workflows only.",
  },
  {
    id: "identity",
    label: "Identity",
    title: "Name the hospital and choose its login code",
    description:
      "The English name appears on records and printouts. The local name is optional. The code is lowercase and used by staff when signing in.",
  },
  {
    id: "contact",
    label: "Contact & location",
    title: "Where is the hospital, and how can staff reach it?",
    description:
      "These details are optional and can be edited later. Add phone numbers separated by commas.",
  },
  {
    id: "branding",
    label: "Logo",
    title: "Add the hospital logo",
    description:
      "The logo appears on prescriptions, lab reports, and receipts. You can skip this and upload it later in hospital setup.",
  },
  {
    id: "administrator",
    label: "Administrator",
    title: "Create the first hospital administrator",
    description:
      "This account owns the hospital setup. A temporary password is generated automatically and shown once after registration.",
  },
  {
    id: "review",
    label: "Review",
    title: "Review the details before registering",
    description:
      "Check each section below. Use Edit to reopen any step. Nothing is saved until you press Register hospital.",
  },
] as const;

const LAST_STEP = STEPS.length - 1;

const FIELD_LABELS: Record<string, string> = {
  nameEn: "Hospital name (English)",
  nameLocal: "Local name",
  code: "Hospital code",
  phones: "Phone numbers",
  address: "Address",
  logo: "Hospital logo",
  adminFullName: "Administrator full name",
  adminUsername: "Administrator username",
};

type FormValues = {
  hasIpd: boolean;
  nameEn: string;
  nameLocal: string;
  code: string;
  phones: string;
  address: string;
  adminFullName: string;
  adminUsername: string;
};

type FieldErrors = Partial<Record<keyof FormValues | "logo", string>>;

const INITIAL_VALUES: FormValues = {
  hasIpd: true,
  nameEn: "",
  nameLocal: "",
  code: "",
  phones: "",
  address: "",
  adminFullName: "",
  adminUsername: "",
};

function validateStep(step: number, values: FormValues, logoError: string | null): FieldErrors {
  const errors: FieldErrors = {};

  if (step === 1) {
    const name = values.nameEn.trim();
    if (name.length < 2) errors.nameEn = "Enter the hospital name in English.";
    else if (name.length > 120) errors.nameEn = "Keep the name under 120 characters.";

    if (values.nameLocal.trim().length > 120) {
      errors.nameLocal = "Keep the local name under 120 characters.";
    }

    const code = hospitalCodeSchema.safeParse(values.code);
    if (!code.success) {
      errors.code = code.error.issues[0]?.message ?? "Enter a valid hospital code.";
    } else if (RESERVED_HOSPITAL_CODES.has(code.data)) {
      errors.code = "That hospital code is reserved.";
    }
  }

  if (step === 2) {
    if (values.phones.trim().length > 200) {
      errors.phones = "Keep phone numbers under 200 characters.";
    }
    if (values.address.trim().length > 200) {
      errors.address = "Keep the address under 200 characters.";
    }
  }

  if (step === 3 && logoError) {
    errors.logo = logoError;
  }

  if (step === 4) {
    const fullName = values.adminFullName.trim();
    if (fullName.length < 2) errors.adminFullName = "Enter the administrator's full name.";
    else if (fullName.length > 120) {
      errors.adminFullName = "Keep the name under 120 characters.";
    }

    const username = usernameSchema.safeParse(values.adminUsername);
    if (!username.success) {
      errors.adminUsername =
        username.error.issues[0]?.message ?? "Enter a valid administrator username.";
    }
  }

  return errors;
}

function FieldMessage({
  id,
  error,
  hint,
}: {
  id: string;
  error?: string;
  hint?: string;
}) {
  if (error) {
    return (
      <p id={`${id}-error`} role="alert" className="flex items-start gap-1.5 text-xs text-destructive">
        <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{error}</span>
      </p>
    );
  }
  if (hint) {
    return (
      <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">
        {hint}
      </p>
    );
  }
  return null;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
      <dt className="shrink-0 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="min-w-0 break-words text-right text-sm font-medium text-foreground">
        {value || "Not provided"}
      </dd>
    </div>
  );
}

function SummaryCard({
  title,
  step,
  onEdit,
  children,
}: {
  title: string;
  step: number;
  onEdit: (step: number) => void;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-background/60 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <button
          type="button"
          onClick={() => onEdit(step)}
          className="rounded-md px-2 py-1 text-xs font-semibold text-primary underline-offset-4 transition-colors hover:bg-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Edit
        </button>
      </div>
      <dl className="divide-y divide-border">{children}</dl>
    </section>
  );
}

export default function NewHospitalForm() {
  const [state, formAction, pending] = useActionState(createHospitalAction, undefined);
  const [currentStep, setCurrentStep] = useState(0);
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  if (state && "created" in state) {
    return (
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="border-b border-border bg-[#EFF7F2] px-6 py-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#15623A] text-white">
              <Check className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-[#123D27]">Hospital Registered</h2>
              <p className="mt-1 text-sm text-[#356451]">
                The tenant is ready and isolated from every other hospital.
              </p>
            </div>
          </div>
        </div>
        <div className="space-y-5 p-6">
          <dl className="divide-y divide-border rounded-lg border border-border bg-background/60 px-4">
            <SummaryRow label="Hospital code" value={state.created.code} />
            <SummaryRow label="Admin username" value={state.created.username} />
            <SummaryRow
              label="Temporary password"
              value={`${state.created.tempPassword} (shown once)`}
            />
          </dl>
          {state.created.logoWarning ? (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
            >
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {state.created.logoWarning}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/platform/hospitals/${state.created.hospitalId}`}
              className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-[#0B3A47]"
            >
              Open Hospital
            </Link>
            <Link
              href="/platform/hospitals"
              className="inline-flex h-10 items-center justify-center rounded-md border border-input bg-card px-4 text-sm font-medium transition-colors hover:bg-secondary"
            >
              Back to List
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const allErrors = {
    ...validateStep(1, values, logoError),
    ...validateStep(2, values, logoError),
    ...validateStep(3, values, logoError),
    ...validateStep(4, values, logoError),
  } as FieldErrors;
  const missingLabels = Object.keys(allErrors).map(
    (key) => FIELD_LABELS[key] ?? key,
  );
  const isReview = currentStep === LAST_STEP;

  function updateField<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => {
      if (!(field in previous)) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  function goToStep(step: number) {
    setCurrentStep(step);
    setErrors({});
  }

  function handleNext() {
    const stepErrors = validateStep(currentStep, values, logoError);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    setErrors({});
    setCurrentStep((step) => Math.min(step + 1, LAST_STEP));
  }

  function handleBack() {
    setErrors({});
    setCurrentStep((step) => Math.max(step - 1, 0));
  }

  function handleLogoChange(file: File | null) {
    if (!file) {
      setLogoFile(null);
      setLogoPreview(null);
      setLogoError(null);
      return;
    }

    if (!logoExtensionForMime(file.type)) {
      setLogoFile(null);
      setLogoPreview(null);
      setLogoError("Logo must be a PNG, JPEG, or WebP image.");
      if (logoInputRef.current) logoInputRef.current.value = "";
      return;
    }

    if (file.size > HOSPITAL_LOGO_MAX_BYTES) {
      setLogoFile(null);
      setLogoPreview(null);
      setLogoError("Logo must be 2 MB or smaller.");
      if (logoInputRef.current) logoInputRef.current.value = "";
      return;
    }

    setLogoFile(file);
    setLogoError(null);
    const reader = new FileReader();
    reader.onload = () => {
      setLogoPreview(typeof reader.result === "string" ? reader.result : null);
    };
    reader.readAsDataURL(file);
  }

  function removeLogo() {
    setLogoFile(null);
    setLogoPreview(null);
    setLogoError(null);
    if (logoInputRef.current) logoInputRef.current.value = "";
  }

  const activeStep = STEPS[currentStep] ?? STEPS[0];
  const identifierPreview =
    values.adminUsername.trim() && values.code.trim()
      ? `${values.adminUsername.trim().toLowerCase()}@${values.code.trim().toLowerCase()}.medicore.binarycode.tech`
      : "username@hospital-code.medicore.binarycode.tech";

  return (
    <form
      action={formAction}
      onKeyDown={(event) => {
        if (
          event.key === "Enter" &&
          !isReview &&
          event.target instanceof HTMLInputElement
        ) {
          event.preventDefault();
          handleNext();
        }
      }}
      className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
    >
      <input type="hidden" name="hasIpd" value={values.hasIpd ? "true" : "false"} />
      <input type="hidden" name="timezone" value="Asia/Kabul" />
      <input type="hidden" name="currency" value="AFN" />

      <div className="grid lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="min-w-0 border-b border-border bg-[#132229] text-sidebar-foreground lg:border-b-0 lg:border-r">
          <div className="hidden px-5 pb-2 pt-5 lg:block">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8FA7B3]">
              Registration steps
            </p>
            <p className="mt-1 text-sm font-medium text-white">6 steps to a new tenant</p>
          </div>
          <nav aria-label="Registration steps" className="min-w-0 p-3 lg:px-3 lg:pb-5 lg:pt-3">
            <ol className="flex min-w-0 gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
              {STEPS.map((step, index) => {
                const active = index === currentStep;
                return (
                  <li key={step.id} className="shrink-0 lg:shrink">
                    <button
                      type="button"
                      onClick={() => goToStep(index)}
                      aria-current={active ? "step" : undefined}
                      className={`flex w-full min-w-[168px] items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FB8C6] lg:min-w-0 ${
                        active
                          ? "bg-sidebar-primary text-white shadow-sm"
                          : "text-[#C9D6DC] hover:bg-sidebar-accent hover:text-white"
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold ${
                          active
                            ? "border-white/30 bg-white/15 text-white"
                            : "border-white/15 bg-white/5 text-[#AFC1C9]"
                        }`}
                      >
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{step.label}</span>
                      </span>
                      {active ? (
                        <span className="hidden text-[10px] font-semibold uppercase tracking-wide text-white/70 lg:inline">
                          Here
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
          <div className="hidden border-t border-sidebar-border px-5 py-4 lg:block">
            <p className="flex items-center gap-2 text-[11px] text-[#9DB3BE]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Each hospital gets isolated data.
            </p>
            <p className="mt-1.5 flex items-center gap-2 text-[11px] text-[#9DB3BE]">
              <Clock3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Asia/Kabul · AFN defaults
            </p>
          </div>
        </aside>

        <div className="flex min-w-0 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3 md:px-8">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <span className="font-mono tabular-nums text-primary">
                {String(currentStep + 1).padStart(2, "0")} / {String(STEPS.length).padStart(2, "0")}
              </span>
              <span className="h-1 w-1 rounded-full bg-border" aria-hidden="true" />
              <span>{activeStep.label}</span>
            </div>
            <div
              className="h-1.5 w-28 overflow-hidden rounded-full bg-muted sm:w-44"
              role="progressbar"
              aria-label="Registration progress"
              aria-valuemin={1}
              aria-valuemax={STEPS.length}
              aria-valuenow={currentStep + 1}
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${((currentStep + 1) / STEPS.length) * 100}%` }}
              />
            </div>
          </div>

          <div className="px-5 py-6 md:px-8 md:py-7">
            <div className="mb-6">
              <h2 className="text-xl font-semibold tracking-tight text-foreground md:text-2xl">
                {activeStep.title}
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                {activeStep.description}
              </p>
            </div>

            <div
              role="group"
              aria-label={`Step ${currentStep + 1}: ${activeStep.label}`}
              hidden={currentStep !== 0}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  aria-pressed={values.hasIpd}
                  onClick={() => updateField("hasIpd", true)}
                  className={`group relative rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    values.hasIpd
                      ? "border-primary bg-accent/70 ring-1 ring-primary/20"
                      : "border-input bg-background hover:border-primary/40 hover:bg-accent/30"
                  }`}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                        values.hasIpd
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      <Building2 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    {values.hasIpd ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="h-3 w-3" aria-hidden="true" />
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-4 block text-sm font-semibold text-foreground">
                    Hospital (with IPD)
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                    Includes wards, beds, admissions, and discharge workflows.
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={!values.hasIpd}
                  onClick={() => updateField("hasIpd", false)}
                  className={`group relative rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    !values.hasIpd
                      ? "border-primary bg-accent/70 ring-1 ring-primary/20"
                      : "border-input bg-background hover:border-primary/40 hover:bg-accent/30"
                  }`}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                        !values.hasIpd
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      <Stethoscope className="h-5 w-5" aria-hidden="true" />
                    </span>
                    {!values.hasIpd ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="h-3 w-3" aria-hidden="true" />
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-4 block text-sm font-semibold text-foreground">
                    Clinic (no IPD)
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                    Outpatient visits, lab orders, pharmacy, and cashier only.
                  </span>
                </button>
              </div>

              <div className="mt-5 flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-3.5 text-sm">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-card text-primary">
                  {values.hasIpd ? (
                    <BedDouble className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Stethoscope className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <div>
                  <p className="font-medium text-foreground">
                    {values.hasIpd ? "Hospital workspace" : "Clinic workspace"}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {values.hasIpd
                      ? "Wards and the inpatient bed board will be available after setup."
                      : "The inpatient bed board stays hidden. Outpatient, lab, pharmacy, and cashier stay available."}
                  </p>
                </div>
              </div>
            </div>

            <div
              role="group"
              aria-label={`Step 2: ${STEPS[1].label}`}
              hidden={currentStep !== 1}
              className="space-y-5"
            >
              <div className="space-y-1.5">
                <Label htmlFor="nameEn">
                  Hospital Name (English) <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="nameEn"
                  name="nameEn"
                  value={values.nameEn}
                  onChange={(event) => updateField("nameEn", event.target.value)}
                  aria-required="true"
                  aria-invalid={Boolean(errors.nameEn)}
                  aria-describedby={errors.nameEn ? "nameEn-error" : undefined}
                  placeholder="Kabul Central Hospital"
                  className="h-11 bg-background"
                />
                <FieldMessage id="nameEn" error={errors.nameEn} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="nameLocal">Local Name (Dari / Pashto, optional)</Label>
                <Input
                  id="nameLocal"
                  name="nameLocal"
                  dir="rtl"
                  value={values.nameLocal}
                  onChange={(event) => updateField("nameLocal", event.target.value)}
                  aria-invalid={Boolean(errors.nameLocal)}
                  aria-describedby={errors.nameLocal ? "nameLocal-error" : "nameLocal-hint"}
                  placeholder="نوم محلی"
                  className="h-11 bg-background text-right"
                />
                <FieldMessage
                  id="nameLocal"
                  error={errors.nameLocal}
                  hint="Shown alongside the English name on printed documents."
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="code">
                  Hospital Code (for login) <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="code"
                  name="code"
                  value={values.code}
                  onChange={(event) => updateField("code", event.target.value)}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-required="true"
                  aria-invalid={Boolean(errors.code)}
                  aria-describedby={errors.code ? "code-error" : "code-hint"}
                  placeholder="kabul-central"
                  className="h-11 bg-background font-mono"
                />
                <FieldMessage
                  id="code"
                  error={errors.code}
                  hint="3–30 characters. Lowercase letters, numbers, and dashes only. Staff will enter this code to sign in."
                />
              </div>
            </div>

            <div
              role="group"
              aria-label={`Step 3: ${STEPS[2].label}`}
              hidden={currentStep !== 2}
              className="space-y-5"
            >
              <div className="space-y-1.5">
                <Label htmlFor="phones">Phone Numbers (optional)</Label>
                <Input
                  id="phones"
                  name="phones"
                  value={values.phones}
                  onChange={(event) => updateField("phones", event.target.value)}
                  aria-invalid={Boolean(errors.phones)}
                  aria-describedby={errors.phones ? "phones-error" : "phones-hint"}
                  placeholder="0700111222, 0700333444"
                  className="h-11 bg-background"
                />
                <FieldMessage
                  id="phones"
                  error={errors.phones}
                  hint="Separate multiple numbers with commas."
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="address">Address (optional)</Label>
                <Input
                  id="address"
                  name="address"
                  value={values.address}
                  onChange={(event) => updateField("address", event.target.value)}
                  aria-invalid={Boolean(errors.address)}
                  aria-describedby={errors.address ? "address-error" : "address-hint"}
                  placeholder="Shahr-e-Naw, Kabul"
                  className="h-11 bg-background"
                />
                <FieldMessage
                  id="address"
                  error={errors.address}
                  hint="Appears on receipts and printed reports."
                />
              </div>

              <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-3.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Contact details are optional. You can add or change them later from hospital
                  setup.
                </p>
              </div>
            </div>

            <div
              role="group"
              aria-label={`Step 4: ${STEPS[3].label}`}
              hidden={currentStep !== 3}
              className="space-y-5"
            >
              {logoFile && logoPreview ? (
                <div className="flex flex-col gap-4 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-center">
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={logoPreview}
                      alt="Selected hospital logo preview"
                      className="h-full w-full object-contain p-2"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold text-foreground">
                      {logoFile.name}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {logoExtensionForMime(logoFile.type)?.toUpperCase()} ·{" "}
                      {Math.max(1, Math.round(logoFile.size / 1024))} KB
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Label
                        htmlFor="logo"
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-card px-3 text-xs font-medium transition-colors hover:bg-secondary"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        Replace logo
                      </Label>
                      <Button type="button" variant="ghost" size="sm" onClick={removeLogo}>
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor="logo"
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-input bg-background px-6 py-10 text-center transition-colors hover:border-primary/50 hover:bg-accent/30 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-primary">
                    <ImageUp className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="mt-3 text-sm font-semibold text-foreground">
                    Choose a logo file
                  </span>
                  <span className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
                    PNG, JPEG, or WebP up to 2 MB. Optional — you can upload it later in hospital
                    setup.
                  </span>
                  <span className="mt-4 inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-xs font-medium text-foreground">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Browse files
                  </span>
                </label>
              )}

              <Input
                ref={logoInputRef}
                id="logo"
                name="logo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => handleLogoChange(event.target.files?.[0] ?? null)}
                aria-invalid={Boolean(logoError)}
                aria-describedby={logoError ? "logo-error" : "logo-hint"}
                className="sr-only"
              />

              <FieldMessage
                id="logo"
                error={logoError ?? undefined}
                hint="Shown on prescriptions, lab reports, and receipts."
              />
            </div>

            <div
              role="group"
              aria-label={`Step 5: ${STEPS[4].label}`}
              hidden={currentStep !== 4}
              className="space-y-5"
            >
              <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-3.5">
                <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  The first administrator can add staff, set consultation fees and service prices,
                  and configure departments from hospital setup.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="adminFullName">
                    Full Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="adminFullName"
                    name="adminFullName"
                    value={values.adminFullName}
                    onChange={(event) => updateField("adminFullName", event.target.value)}
                    aria-required="true"
                    aria-invalid={Boolean(errors.adminFullName)}
                    aria-describedby={
                      errors.adminFullName ? "adminFullName-error" : undefined
                    }
                    placeholder="Ahmad Khan"
                    className="h-11 bg-background"
                  />
                  <FieldMessage id="adminFullName" error={errors.adminFullName} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="adminUsername">
                    Username <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="adminUsername"
                    name="adminUsername"
                    value={values.adminUsername}
                    onChange={(event) => updateField("adminUsername", event.target.value)}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-required="true"
                    aria-invalid={Boolean(errors.adminUsername)}
                    aria-describedby={
                      errors.adminUsername ? "adminUsername-error" : "adminUsername-hint"
                    }
                    placeholder="admin"
                    className="h-11 bg-background font-mono"
                  />
                  <FieldMessage
                    id="adminUsername"
                    error={errors.adminUsername}
                    hint="Letters, digits, dots, dashes, and underscores."
                  />
                </div>
              </div>

              <div className="rounded-lg border border-border bg-background px-4 py-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Sign-in preview
                </p>
                <p className="mt-1 break-all font-mono text-xs text-foreground">
                  {identifierPreview}
                </p>
              </div>

              <div className="flex items-start gap-3 rounded-lg border border-[#C9DDE3] bg-[#F1F7F9] p-3.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <p className="text-xs leading-relaxed text-[#294B57]">
                  A temporary password is created automatically and shown once after
                  registration. The administrator must change it at first sign-in.
                </p>
              </div>
            </div>

            <div
              role="group"
              aria-label={`Step 6: ${STEPS[5].label}`}
              hidden={currentStep !== 5}
              className="space-y-5"
            >
              {state && "error" in state ? (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3.5 text-sm text-destructive"
                >
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {state.error}
                </p>
              ) : null}

              {missingLabels.length > 0 ? (
                <div
                  role="status"
                  className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900"
                >
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Some required details are still missing</p>
                    <p className="mt-0.5 text-xs leading-relaxed">
                      {missingLabels.join(", ")}. Use Edit in the relevant section below to
                      complete it.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#15623A] text-white">
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold">Ready to register</p>
                    <p className="mt-0.5 text-xs leading-relaxed">
                      Review the summary below, then create the hospital tenant.
                    </p>
                  </div>
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <SummaryCard title="Facility type" step={0} onEdit={goToStep}>
                  <SummaryRow
                    label="Type"
                    value={values.hasIpd ? "Hospital (with IPD)" : "Clinic (no IPD)"}
                  />
                  <SummaryRow
                    label="Modules"
                    value={
                      values.hasIpd
                        ? "OPD, cashier, lab, pharmacy, wards"
                        : "OPD, cashier, lab, pharmacy"
                    }
                  />
                </SummaryCard>

                <SummaryCard title="Hospital identity" step={1} onEdit={goToStep}>
                  <SummaryRow label="English name" value={values.nameEn.trim()} />
                  <SummaryRow label="Local name" value={values.nameLocal.trim()} />
                  <SummaryRow label="Login code" value={values.code.trim().toLowerCase()} />
                </SummaryCard>

                <SummaryCard title="Contact & location" step={2} onEdit={goToStep}>
                  <SummaryRow label="Phone numbers" value={values.phones.trim()} />
                  <SummaryRow label="Address" value={values.address.trim()} />
                </SummaryCard>

                <SummaryCard title="Hospital logo" step={3} onEdit={goToStep}>
                  <SummaryRow
                    label="Selected file"
                    value={logoFile ? logoFile.name : "No logo uploaded"}
                  />
                  <SummaryRow
                    label="Size"
                    value={logoFile ? `${Math.max(1, Math.round(logoFile.size / 1024))} KB` : "—"}
                  />
                </SummaryCard>

                <SummaryCard title="First administrator" step={4} onEdit={goToStep}>
                  <SummaryRow label="Full name" value={values.adminFullName.trim()} />
                  <SummaryRow label="Username" value={values.adminUsername.trim().toLowerCase()} />
                </SummaryCard>

                <section className="rounded-xl border border-border bg-background/60 p-4">
                  <h3 className="mb-2 text-sm font-semibold text-foreground">Defaults</h3>
                  <dl className="divide-y divide-border">
                    <SummaryRow label="Timezone" value="Asia/Kabul" />
                    <SummaryRow label="Currency" value="AFN" />
                    <SummaryRow label="Temporary password" value="Generated automatically" />
                  </dl>
                </section>
              </div>
            </div>
          </div>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/30 px-5 py-4 md:px-8">
            <div>
              {currentStep > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleBack}
                  disabled={pending}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back
                </Button>
              ) : (
                <Link
                  href="/platform/hospitals"
                  className="inline-flex h-10 items-center justify-center rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
                >
                  Cancel
                </Link>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden text-xs text-muted-foreground sm:inline">
                Step {currentStep + 1} of {STEPS.length}
              </span>
              {!isReview ? (
                <Button type="button" onClick={handleNext} disabled={pending}>
                  Continue
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  type="submit"
                  disabled={pending || missingLabels.length > 0}
                  title={
                    missingLabels.length > 0
                      ? "Complete the required fields before registering."
                      : undefined
                  }
                >
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                  {pending ? "Registering..." : "Register hospital"}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
