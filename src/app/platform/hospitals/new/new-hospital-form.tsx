"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createHospitalAction } from "../actions";

export default function NewHospitalForm() {
  const [state, formAction, pending] = useActionState(createHospitalAction, undefined);
  const [hasIpd, setHasIpd] = useState(true);

  if (state && "created" in state) {
    return (
      <div className="space-y-4 rounded-lg border border-border bg-card p-6">
        <h2 className="text-lg font-semibold text-emerald-700">Hospital Registered</h2>
        <div className="space-y-2 rounded-md border border-border bg-muted/40 p-4 text-sm">
          <p>
            <span className="font-medium">Hospital code:</span>{" "}
            <span className="font-mono">{state.created.code}</span>
          </p>
          <p>
            <span className="font-medium">Admin username:</span>{" "}
            <span className="font-mono">{state.created.username}</span>
          </p>
          <p>
            <span className="font-medium">Temporary password (shown once):</span>{" "}
            <span className="font-mono font-bold">{state.created.tempPassword}</span>
          </p>
        </div>
        {state.created.logoWarning ? (
          <p role="alert" className="text-sm text-amber-700">
            {state.created.logoWarning}
          </p>
        ) : null}
        <div className="flex gap-3">
          <Link
            href={`/platform/hospitals/${state.created.hospitalId}`}
            className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Open Hospital
          </Link>
          <Link
            href="/platform/hospitals"
            className="inline-flex h-10 items-center justify-center rounded-md border border-input px-4 text-sm font-medium"
          >
            Back to List
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-6 rounded-lg border border-border bg-card p-6">
      <input type="hidden" name="hasIpd" value={hasIpd ? "true" : "false"} />
      <input type="hidden" name="timezone" value="Asia/Kabul" />
      <input type="hidden" name="currency" value="AFN" />

      <div className="space-y-2">
        <Label>Facility Type</Label>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setHasIpd(true)}
            className={`rounded-md border p-3 text-left text-sm ${
              hasIpd ? "border-primary bg-primary/10 font-semibold" : "border-input"
            }`}
          >
            <div>Hospital (with IPD)</div>
            <div className="text-xs font-normal text-muted-foreground">
              Includes wards, beds & admissions
            </div>
          </button>
          <button
            type="button"
            onClick={() => setHasIpd(false)}
            className={`rounded-md border p-3 text-left text-sm ${
              !hasIpd ? "border-primary bg-primary/10 font-semibold" : "border-input"
            }`}
          >
            <div>Clinic (no IPD)</div>
            <div className="text-xs font-normal text-muted-foreground">
              OPD, lab & pharmacy only
            </div>
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="nameEn">Hospital Name (English) *</Label>
          <Input id="nameEn" name="nameEn" required placeholder="Kabul Central Clinic" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nameLocal">Local Name (Dari / Pashto, optional)</Label>
          <Input id="nameLocal" name="nameLocal" dir="rtl" placeholder="کلینیک مرکزی کابل" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="code">Hospital Code (for login) *</Label>
          <Input id="code" name="code" required placeholder="kabul-central" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="phones">Phone Numbers (comma-separated, optional)</Label>
          <Input id="phones" name="phones" placeholder="0700111222, 0700333444" />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="address">Address (optional)</Label>
          <Input id="address" name="address" placeholder="Shahr-e-Naw, Kabul" />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="logo">Hospital Logo (optional, PNG/JPEG/WebP up to 2 MB)</Label>
          <Input id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp" />
        </div>
      </div>

      <div className="border-t border-border pt-4">
        <h3 className="text-sm font-semibold">First Hospital Administrator</h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="adminFullName">Full Name *</Label>
            <Input id="adminFullName" name="adminFullName" required placeholder="Ahmad Khan" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="adminUsername">Username *</Label>
            <Input id="adminUsername" name="adminUsername" required placeholder="admin" />
          </div>
        </div>
      </div>

      {state && "error" in state ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}

      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Registering..." : "Register Hospital"}
        </Button>
        <Link
          href="/platform/hospitals"
          className="inline-flex h-10 items-center justify-center rounded-md border border-input px-4 text-sm font-medium"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
