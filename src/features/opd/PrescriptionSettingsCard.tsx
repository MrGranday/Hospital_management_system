"use client";

import { useState, useTransition } from "react";

import { saveOwnDoctorSettingsAction } from "@/app/app/admin-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMessageToast } from "@/lib/notify";
import type { DoctorPrescriptionSettings } from "@/lib/print/doctor-settings";
import { isRtlPrintLanguage, printLabel } from "@/lib/i18n/print-labels";

function ToggleField({
  name,
  label,
  checked,
  onChange,
}: {
  name: string;
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        name={name}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4"
      />
      {label}
    </label>
  );
}

export function PrescriptionSettingsCard({
  initial,
}: {
  initial: DoctorPrescriptionSettings;
}) {
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  useMessageToast(message);

  function update<K extends keyof DoctorPrescriptionSettings>(
    key: K,
    value: DoctorPrescriptionSettings[K],
  ) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  function submit(formData: FormData) {
    setMessage(null);
    startTransition(async () => {
      const result = await saveOwnDoctorSettingsAction(formData);
      if (!result.ok) setMessage({ type: "err", text: result.error });
      else setMessage({ type: "ok", text: "Prescription settings saved." });
    });
  }

  const lang = settings.printLanguage;
  const rtl = isRtlPrintLanguage(lang);
  const t = (key: Parameters<typeof printLabel>[1]) => printLabel(lang, key);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="text-base">My Prescription Print Settings</CardTitle>
        <Button type="button" variant="outline" onClick={() => setOpen((v) => !v)}>
          {open ? "Hide Settings" : "Edit Settings"}
        </Button>
      </CardHeader>
      {open ? (
        <CardContent>
          <form
            action={submit}
            className="grid gap-6 lg:grid-cols-5"
          >
            <div className="space-y-3 lg:col-span-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="qualificationLocal">Qualification (Local)</Label>
                  <Input
                    id="qualificationLocal"
                    name="qualificationLocal"
                    value={settings.qualificationLocal}
                    onChange={(e) => update("qualificationLocal", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="qualificationEn">Qualification (English)</Label>
                  <Input
                    id="qualificationEn"
                    name="qualificationEn"
                    value={settings.qualificationEn}
                    onChange={(e) => update("qualificationEn", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="specialtyLocal">Specialty (Local)</Label>
                  <Input
                    id="specialtyLocal"
                    name="specialtyLocal"
                    value={settings.specialtyLocal}
                    onChange={(e) => update("specialtyLocal", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="specialtyEn">Specialty (English)</Label>
                  <Input
                    id="specialtyEn"
                    name="specialtyEn"
                    value={settings.specialtyEn}
                    onChange={(e) => update("specialtyEn", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="licenseNo">License No</Label>
                  <Input
                    id="licenseNo"
                    name="licenseNo"
                    value={settings.licenseNo}
                    onChange={(e) => update("licenseNo", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    name="phone"
                    value={settings.phone}
                    onChange={(e) => update("phone", e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="prescriptionHeader">Prescription Header</Label>
                <Textarea
                  id="prescriptionHeader"
                  name="prescriptionHeader"
                  rows={2}
                  value={settings.prescriptionHeader}
                  onChange={(e) => update("prescriptionHeader", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="prescriptionFooter">Prescription Footer</Label>
                <Textarea
                  id="prescriptionFooter"
                  name="prescriptionFooter"
                  rows={2}
                  value={settings.prescriptionFooter}
                  onChange={(e) => update("prescriptionFooter", e.target.value)}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Paper Size</Label>
                  <div className="flex gap-2">
                    {(["A4", "A5"] as const).map((size) => (
                      <Button
                        key={size}
                        type="button"
                        variant={settings.printPaperSize === size ? "default" : "outline"}
                        onClick={() => update("printPaperSize", size)}
                      >
                        {size}
                      </Button>
                    ))}
                  </div>
                  <input type="hidden" name="printPaperSize" value={settings.printPaperSize} />
                </div>
                <div className="space-y-1">
                  <Label>Print Language</Label>
                  <div className="flex gap-2">
                    {(["en", "fa", "ps"] as const).map((code) => (
                      <Button
                        key={code}
                        type="button"
                        variant={settings.printLanguage === code ? "default" : "outline"}
                        onClick={() => update("printLanguage", code)}
                      >
                        {code === "en" ? "English" : code === "fa" ? "Dari" : "Pashto"}
                      </Button>
                    ))}
                  </div>
                  <input type="hidden" name="printLanguage" value={settings.printLanguage} />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Show on Prescription</Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  <ToggleField
                    name="printShowComplaint"
                    label="Complaint"
                    checked={settings.printShowComplaint}
                    onChange={(v) => update("printShowComplaint", v)}
                  />
                  <ToggleField
                    name="printShowHistory"
                    label="History"
                    checked={settings.printShowHistory}
                    onChange={(v) => update("printShowHistory", v)}
                  />
                  <ToggleField
                    name="printShowExamination"
                    label="Examination / Vitals"
                    checked={settings.printShowExamination}
                    onChange={(v) => update("printShowExamination", v)}
                  />
                  <ToggleField
                    name="printShowDiagnosis"
                    label="Diagnosis"
                    checked={settings.printShowDiagnosis}
                    onChange={(v) => update("printShowDiagnosis", v)}
                  />
                  <ToggleField
                    name="printShowTests"
                    label="Tests Advised"
                    checked={settings.printShowTests}
                    onChange={(v) => update("printShowTests", v)}
                  />
                  <ToggleField
                    name="printShowAllergies"
                    label="Allergies"
                    checked={settings.printShowAllergies}
                    onChange={(v) => update("printShowAllergies", v)}
                  />
                </div>
              </div>

              {message ? (
                <div
                  role="alert"
                  className={`rounded-md border p-2 text-sm ${
                    message.type === "ok"
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-destructive/30 bg-destructive/10 text-destructive"
                  }`}
                >
                  {message.text}
                </div>
              ) : null}

              <Button type="submit" disabled={pending}>
                {pending ? "Saving..." : "Save Print Settings"}
              </Button>
            </div>

            <div className="lg:col-span-2">
              <div className="mb-2 text-xs font-semibold text-muted-foreground">
                Live Preview ({settings.printPaperSize})
              </div>
              <div
                dir={rtl ? "rtl" : "ltr"}
                className="rounded border border-dashed p-3 text-xs space-y-2 bg-white text-black"
              >
                <div className="border-b border-black pb-1">
                  <div className="text-sm font-bold">Doctor Name</div>
                  <div>
                    {lang === "en"
                      ? settings.qualificationEn || settings.qualificationLocal
                      : settings.qualificationLocal || settings.qualificationEn}
                  </div>
                  <div>
                    {lang === "en"
                      ? settings.specialtyEn || settings.specialtyLocal
                      : settings.specialtyLocal || settings.specialtyEn}
                  </div>
                  <div>
                    {settings.licenseNo ? `${t("license")}: ${settings.licenseNo}` : ""}{" "}
                    {settings.phone ? `· ${t("phone")}: ${settings.phone}` : ""}
                  </div>
                  {settings.prescriptionHeader ? <div>{settings.prescriptionHeader}</div> : null}
                </div>
                <div>
                  {t("patient")}: Sample Patient · {t("age")}: 30y
                </div>
                {settings.printShowComplaint ? (
                  <div>
                    <strong>{t("complaint")}:</strong> Headache
                  </div>
                ) : null}
                {settings.printShowHistory ? (
                  <div>
                    <strong>{t("history")}:</strong> 2 days
                  </div>
                ) : null}
                {settings.printShowExamination ? (
                  <div>
                    <strong>{t("examination")}:</strong> BP 120/80, Pulse 78
                  </div>
                ) : null}
                {settings.printShowDiagnosis ? (
                  <div>
                    <strong>{t("diagnosis")}:</strong> Migraine
                  </div>
                ) : null}
                {settings.printShowAllergies ? (
                  <div>
                    <strong>{t("allergies")}:</strong> Penicillin
                  </div>
                ) : null}
                {settings.printShowTests ? (
                  <div>
                    <strong>{t("tests")}:</strong> CBC
                  </div>
                ) : null}
                <div className="border-t border-dotted pt-1">
                  <strong>Rx</strong> 1. Paracetamol 500mg — 1 tab — 3 {t("days")}
                </div>
                <div className="border-t border-black pt-1">
                  <strong>{t("advice")}:</strong> {settings.prescriptionFooter || "Rest"}
                </div>
                <div className="text-end">{t("signatureStamp")}</div>
              </div>
            </div>
          </form>
        </CardContent>
      ) : null}
    </Card>
  );
}
