"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  addBedAction,
  addDepartmentAction,
  addWardAction,
  saveDoctorProfileAction,
  saveServiceAction,
  updateHospitalSetupAction,
  uploadHospitalLogoAction,
} from "@/app/app/admin-actions";
import type { PrintLanguage, PrintPaperSize } from "@/lib/print/doctor-settings";
import type { CalendarSystem } from "@/lib/time/hospital-time";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMessageToast } from "@/lib/notify";
import type { AdminSetupData } from "@/server/hospital/admin-setup";

export function AdminSetupView({ initial }: { initial: AdminSetupData }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  useMessageToast(message);
  const [calendar, setCalendar] = useState<CalendarSystem>(initial.hospital.calendar);
  const [printLanguage, setPrintLanguage] = useState<PrintLanguage>(
    initial.hospital.printLanguage,
  );
  const [selectedWardId, setSelectedWardId] = useState<string>(initial.wards[0]?.id ?? "");

  function runAction(fn: () => Promise<{ ok: boolean; error?: string }>, okText: string) {
    setMessage(null);
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        setMessage({ type: "ok", text: okText });
        router.refresh();
      } else {
        setMessage({ type: "err", text: res.error ?? "Failed." });
      }
    });
  }

  return (
    <div className="space-y-6">
      <section className="hero-section p-5 md:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="hero-badge">Hospital Setup</span>
            </div>
            <h1 className="hero-title">Hospital Setup</h1>
            <p className="hero-subtitle">{`${initial.hospital.hasIpd ? "Hospital (with IPD)" : "Clinic (no IPD)"} · Code: ${initial.hospital.code}`}</p>
          </div>
          <div className="hero-divider hidden md:block" />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline">
              Save Setup
            </Button>
          </div>
        </div>
      </section>
      {message ? (
        <div
          role="alert"
          className={`rounded-md border p-3 text-sm ${
            message.type === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {message.text}
        </div>
      ) : null}

      {/* 1. Hospital Details & Print/Calendar */}
      <Card>
        <CardHeader>
          <CardTitle>Hospital Details & Defaults</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            action={(fd) =>
              runAction(() => updateHospitalSetupAction(fd), "Hospital settings saved.")
            }
            className="space-y-4"
          >
            <input type="hidden" name="calendar" value={calendar} />
            <input type="hidden" name="printLanguage" value={printLanguage} />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="nameEn">Hospital Name (English) *</Label>
                <Input
                  id="nameEn"
                  name="nameEn"
                  defaultValue={initial.hospital.nameEn}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="nameLocal">Local Name (Dari / Pashto)</Label>
                <Input
                  id="nameLocal"
                  name="nameLocal"
                  dir="rtl"
                  defaultValue={initial.hospital.nameLocal}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phones">Phones (comma-separated)</Label>
                <Input
                  id="phones"
                  name="phones"
                  defaultValue={initial.hospital.phones.join(", ")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="address">Address</Label>
                <Input id="address" name="address" defaultValue={initial.hospital.address} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Display Calendar</Label>
                <div className="flex gap-2">
                  {(
                    [
                      ["jalali", "Solar Hijri (Jalali)"],
                      ["hijri", "Lunar Hijri"],
                      ["gregorian", "Gregorian"],
                    ] as const
                  ).map(([val, label]) => (
                    <Button
                      key={val}
                      type="button"
                      variant={calendar === val ? "default" : "outline"}
                      onClick={() => setCalendar(val)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Default Print Language</Label>
                <div className="flex gap-2">
                  {(
                    [
                      ["en", "English"],
                      ["fa", "Dari"],
                      ["ps", "Pashto"],
                    ] as const
                  ).map(([val, label]) => (
                    <Button
                      key={val}
                      type="button"
                      variant={printLanguage === val ? "default" : "outline"}
                      onClick={() => setPrintLanguage(val)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            <Button type="submit" disabled={pending}>
              Save Hospital Settings
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Hospital Logo */}
      <Card>
        <CardHeader>
          <CardTitle>Hospital Logo</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {initial.hospital.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={initial.hospital.logoUrl}
              alt={`${initial.hospital.nameEn} logo`}
              className="h-20 w-20 rounded border border-border bg-white object-contain p-1"
            />
          ) : (
            <p className="text-sm text-muted-foreground">No logo uploaded yet.</p>
          )}
          <form
            action={(fd) =>
              runAction(() => uploadHospitalLogoAction(fd), "Hospital logo updated.")
            }
            className="flex flex-wrap items-center gap-2"
          >
            <Input
              type="file"
              name="logo"
              accept="image/png,image/jpeg,image/webp"
              required
              className="max-w-xs"
            />
            <Button type="submit" disabled={pending}>
              Upload Logo
            </Button>
          </form>
          <p className="text-xs text-muted-foreground">
            PNG, JPEG or WebP up to 2 MB. Shown on prescription, lab, and receipt printouts.
          </p>
        </CardContent>
      </Card>

      {/* 2. Departments */}
      <Card>
        <CardHeader>
          <CardTitle>Departments</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {initial.departments.length === 0 ? (
              <span className="text-sm text-muted-foreground">No departments yet.</span>
            ) : (
              initial.departments.map((d) => (
                <span
                  key={d.id}
                  className="rounded-md border border-border bg-muted/40 px-3 py-1.5 text-sm font-medium"
                >
                  {d.name}
                </span>
              ))
            )}
          </div>
          <form
            action={(fd) => runAction(() => addDepartmentAction(fd), "Department added.")}
            className="flex gap-2 max-w-md"
          >
            <Input name="name" placeholder="New department name..." required />
            <Button type="submit" disabled={pending}>
              Add Department
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* 3. Doctors & Consultation Fees */}
      <Card>
        <CardHeader>
          <CardTitle>Doctors & Consultation Fees (AFN)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {initial.doctors.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No active doctor accounts yet. Create a doctor user in Staff first.
            </p>
          ) : (
            initial.doctors.map((doc) => (
              <DoctorSetupRow
                key={doc.user_id}
                doc={doc}
                departments={initial.departments}
                pending={pending}
                onSave={(fd) =>
                  runAction(() => saveDoctorProfileAction(fd), `Saved ${doc.full_name}.`)
                }
              />
            ))
          )}
        </CardContent>
      </Card>

      {/* 4. Services & Prices */}
      <Card>
        <CardHeader>
          <CardTitle>Services & Prices (AFN)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            {initial.services.map((srv) => (
              <form
                key={srv.id}
                action={(fd) => runAction(() => saveServiceAction(fd), `Updated ${srv.name}.`)}
                className="flex flex-wrap items-center gap-2"
              >
                <input type="hidden" name="id" value={srv.id} />
                <Input name="name" defaultValue={srv.name} className="max-w-xs" required />
                <Input
                  name="priceAfn"
                  type="number"
                  min={0}
                  defaultValue={srv.price_minor}
                  className="w-32"
                  required
                />
                <Button type="submit" variant="outline" disabled={pending}>
                  Update
                </Button>
              </form>
            ))}
          </div>

          <form
            action={(fd) => runAction(() => saveServiceAction(fd), "Service added.")}
            className="flex flex-wrap items-center gap-2 border-t border-border pt-3"
          >
            <Input name="name" placeholder="New service name..." className="max-w-xs" required />
            <Input
              name="priceAfn"
              type="number"
              min={0}
              placeholder="Price (AFN)"
              className="w-32"
              required
            />
            <Button type="submit" disabled={pending}>
              Add Service
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* 5. Wards & Beds (only when hasIpd is true) */}
      {initial.hospital.hasIpd ? (
        <Card>
          <CardHeader>
            <CardTitle>Wards & Beds</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {initial.wards.map((w) => (
                <div key={w.id} className="rounded-md border border-border p-3 space-y-2">
                  <div className="font-semibold">{w.name}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {w.beds.length === 0 ? (
                      <span className="text-xs text-muted-foreground">No beds yet</span>
                    ) : (
                      w.beds.map((b) => (
                        <span
                          key={b.id}
                          className="rounded border border-border px-2 py-0.5 text-xs"
                        >
                          {b.bed_number} ({b.daily_price_minor} AFN/day · {b.status})
                        </span>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 border-t border-border pt-4">
              <form
                action={(fd) => runAction(() => addWardAction(fd), "Ward added.")}
                className="flex gap-2"
              >
                <Input name="name" placeholder="New ward name..." required />
                <Button type="submit" disabled={pending}>
                  Add Ward
                </Button>
              </form>

              {initial.wards.length > 0 ? (
                <form
                  action={(fd) => runAction(() => addBedAction(fd), "Bed added.")}
                  className="space-y-2"
                >
                  <input type="hidden" name="wardId" value={selectedWardId} />
                  <div className="flex flex-wrap gap-1.5">
                    {initial.wards.map((w) => (
                      <Button
                        key={w.id}
                        type="button"
                        size="sm"
                        variant={selectedWardId === w.id ? "default" : "outline"}
                        onClick={() => setSelectedWardId(w.id)}
                      >
                        {w.name}
                      </Button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Input name="bedNumber" placeholder="Bed # (e.g. B-105)" required />
                    <Input
                      name="dailyPriceAfn"
                      type="number"
                      min={0}
                      placeholder="AFN/day"
                      className="w-28"
                      required
                    />
                    <Button type="submit" disabled={pending || !selectedWardId}>
                      Add Bed
                    </Button>
                  </div>
                </form>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function DoctorSetupRow({
  doc,
  departments,
  pending,
  onSave,
}: {
  doc: AdminSetupData["doctors"][number];
  departments: AdminSetupData["departments"];
  pending: boolean;
  onSave: (fd: FormData) => void;
}) {
  const [deptId, setDeptId] = useState<string>(doc.department_id ?? "");
  const [paperSize, setPaperSize] = useState<PrintPaperSize>(doc.settings.printPaperSize);
  const [printLanguage, setPrintLanguage] = useState<PrintLanguage>(doc.settings.printLanguage);

  return (
    <form action={onSave} className="rounded-md border border-border p-4 space-y-3">
      <input type="hidden" name="userId" value={doc.user_id} />
      <input type="hidden" name="departmentId" value={deptId} />
      <input type="hidden" name="printPaperSize" value={paperSize} />
      <input type="hidden" name="printLanguage" value={printLanguage} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-semibold">{doc.full_name}</div>
          <div className="text-xs text-muted-foreground">@{doc.username}</div>
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-xs">Fee (AFN)</Label>
          <Input
            name="feeAfn"
            type="number"
            min={0}
            defaultValue={doc.consultation_fee_minor}
            className="w-28"
            required
          />
          <Button type="submit" size="sm" disabled={pending}>
            Save
          </Button>
        </div>
      </div>

      <div className="space-y-1">
        <Label className="text-xs">Department</Label>
        <div className="flex flex-wrap gap-1.5">
          {departments.map((d) => (
            <Button
              key={d.id}
              type="button"
              size="sm"
              variant={deptId === d.id ? "default" : "outline"}
              onClick={() => setDeptId(d.id)}
            >
              {d.name}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-xs">Qualification (Local)</Label>
          <Input name="qualificationLocal" defaultValue={doc.settings.qualificationLocal} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Qualification (English)</Label>
          <Input name="qualificationEn" defaultValue={doc.settings.qualificationEn} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Specialty (Local)</Label>
          <Input name="specialtyLocal" defaultValue={doc.settings.specialtyLocal} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Specialty (English)</Label>
          <Input name="specialtyEn" defaultValue={doc.settings.specialtyEn} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">License No</Label>
          <Input name="licenseNo" defaultValue={doc.settings.licenseNo} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Phone</Label>
          <Input name="phone" defaultValue={doc.settings.phone} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-xs">Prescription Header</Label>
          <Input name="prescriptionHeader" defaultValue={doc.settings.prescriptionHeader} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Prescription Footer</Label>
          <Input name="prescriptionFooter" defaultValue={doc.settings.prescriptionFooter} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-xs">Paper Size</Label>
          <div className="flex gap-1.5">
            {(["A4", "A5"] as const).map((size) => (
              <Button
                key={size}
                type="button"
                size="sm"
                variant={paperSize === size ? "default" : "outline"}
                onClick={() => setPaperSize(size)}
              >
                {size}
              </Button>
            ))}
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Print Language</Label>
          <div className="flex gap-1.5">
            {(
              [
                ["en", "English"],
                ["fa", "Dari"],
                ["ps", "Pashto"],
              ] as const
            ).map(([value, label]) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={printLanguage === value ? "default" : "outline"}
                onClick={() => setPrintLanguage(value)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-1">
        <Label className="text-xs">Show on Prescription</Label>
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              name="printShowComplaint"
              defaultChecked={doc.settings.printShowComplaint}
            />
            Complaint
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              name="printShowHistory"
              defaultChecked={doc.settings.printShowHistory}
            />
            History
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              name="printShowExamination"
              defaultChecked={doc.settings.printShowExamination}
            />
            Examination / Vitals
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              name="printShowDiagnosis"
              defaultChecked={doc.settings.printShowDiagnosis}
            />
            Diagnosis
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              name="printShowTests"
              defaultChecked={doc.settings.printShowTests}
            />
            Tests Advised
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              name="printShowAllergies"
              defaultChecked={doc.settings.printShowAllergies}
            />
            Allergies
          </label>
        </div>
      </div>
    </form>
  );
}
