"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Activity, ClipboardList, Pill, Stethoscope } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  administerMedicationAction,
  createNursingHandoverAction,
  recordInpatientVitalsAction,
  scheduleMedicationAction,
} from "@/features/inpatient/actions";
import type {
  AdmissionSummary,
  InpatientSnapshot,
  MedicationAdministrationSummary,
} from "@/features/inpatient/snapshot-types";
import { useAppStore } from "@/store/app-store";

const ROUTES = [
  { value: "oral", label: "Oral" },
  { value: "iv", label: "IV" },
  { value: "im", label: "IM" },
  { value: "sc", label: "SC" },
  { value: "topical", label: "Topical" },
  { value: "inhalation", label: "Inhalation" },
  { value: "rectal", label: "Rectal" },
  { value: "other", label: "Other" },
] as const;

const MED_STATUS: Record<MedicationAdministrationSummary["status"], string> = {
  scheduled: "bg-amber-50 text-amber-700 border-amber-200",
  administered: "bg-emerald-50 text-emerald-700 border-emerald-200",
  held: "bg-blue-50 text-blue-700 border-blue-200",
  refused: "bg-rose-50 text-rose-700 border-rose-200",
};

function formatDateTime(value: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type Tab = "medication" | "vitals" | "handover";

export function NursingOperations({
  snapshot,
  admissions,
  onSaved,
}: {
  snapshot: InpatientSnapshot;
  admissions: AdmissionSummary[];
  onSaved: () => Promise<void>;
}) {
  const { pushToast } = useAppStore();
  const [tab, setTab] = useState<Tab>("medication");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [recording, setRecording] = useState<MedicationAdministrationSummary | null>(null);
  const [vitalsOpen, setVitalsOpen] = useState(false);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [formError, setFormError] = useState("");
  const [isPending, startTransition] = useTransition();

  const run = (action: () => Promise<{ ok: true } | { ok: false; error: string }>, done: () => void) => {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      setFormError("");
      done();
      await onSaved();
      pushToast({ title: "Saved", description: "Nursing record was updated.", variant: "success" });
    });
  };

  const submitSchedule = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    run(
      () =>
        scheduleMedicationAction({
          admissionId: formData.get("admissionId"),
          medicineName: formData.get("medicineName"),
          dose: formData.get("dose"),
          route: formData.get("route"),
          scheduledAt: formData.get("scheduledAt"),
          notes: formData.get("notes"),
        }),
      () => {
        form.reset();
        setScheduleOpen(false);
      },
    );
  };

  const submitRecord = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!recording) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    run(
      () =>
        administerMedicationAction({
          administrationId: recording.id,
          status: formData.get("status"),
          notes: formData.get("notes"),
        }),
      () => {
        form.reset();
        setRecording(null);
      },
    );
  };

  const submitVitals = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    run(
      () =>
        recordInpatientVitalsAction({
          admissionId: formData.get("admissionId"),
          temperatureC: formData.get("temperatureC"),
          heartRate: formData.get("heartRate"),
          respiratoryRate: formData.get("respiratoryRate"),
          bloodPressureSystolic: formData.get("bloodPressureSystolic"),
          bloodPressureDiastolic: formData.get("bloodPressureDiastolic"),
          oxygenSaturation: formData.get("oxygenSaturation"),
          weightKg: formData.get("weightKg"),
          heightCm: formData.get("heightCm"),
          notes: formData.get("notes"),
        }),
      () => {
        form.reset();
        setVitalsOpen(false);
      },
    );
  };

  const submitHandover = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    run(
      () =>
        createNursingHandoverAction({
          shift: formData.get("shift"),
          summary: formData.get("summary"),
          pendingItems: formData.get("pendingItems"),
        }),
      () => {
        form.reset();
        setHandoverOpen(false);
      },
    );
  };

  const scheduled = snapshot.medications.filter((item) => item.status === "scheduled");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { value: "medication", label: "Medication (MAR)", icon: Pill },
            { value: "vitals", label: "Vitals chart", icon: Stethoscope },
            { value: "handover", label: "Handover", icon: ClipboardList },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => {
                setFormError("");
                setTab(item.value);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
                tab === item.value
                  ? "border-brand-300 bg-brand-50 text-brand-700"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "medication" ? (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Medication Administration</h2>
              <p className="text-[11px] text-muted-foreground">
                {scheduled.length} dose{scheduled.length === 1 ? "" : "s"} awaiting administration
              </p>
            </div>
            <Button
              size="sm"
              className="h-8 bg-brand-600 hover:bg-brand-700"
              disabled={!admissions.length}
              onClick={() => {
                setFormError("");
                setScheduleOpen(true);
              }}
            >
              Schedule dose
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2">Patient</th>
                  <th className="px-4 py-2">Medicine</th>
                  <th className="px-4 py-2">Scheduled</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.medications.length ? (
                  snapshot.medications.map((item) => (
                    <tr key={item.id} className="border-b border-border/50 last:border-0">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-foreground">{item.patientName}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {item.mrn} - bed {item.bedNumber}
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="text-foreground">{item.medicineName}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {item.dose} - {item.route}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {formatDateTime(item.scheduledAt)}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant="outline" className={`capitalize ${MED_STATUS[item.status]}`}>
                          {item.status}
                        </Badge>
                        {item.notes ? (
                          <p className="mt-1 max-w-[14rem] truncate text-[11px] text-muted-foreground">
                            {item.notes}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {item.status === "scheduled" ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-[11px]"
                            disabled={isPending}
                            onClick={() => {
                              setFormError("");
                              setRecording(item);
                            }}
                          >
                            Record
                          </Button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            {formatDateTime(item.administeredAt)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                      No medication doses scheduled.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {tab === "vitals" ? (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Inpatient Vitals</h2>
              <p className="text-[11px] text-muted-foreground">Most recent charts across the ward</p>
            </div>
            <Button
              size="sm"
              className="h-8 bg-brand-600 hover:bg-brand-700"
              disabled={!admissions.length}
              onClick={() => {
                setFormError("");
                setVitalsOpen(true);
              }}
            >
              <Activity className="h-3.5 w-3.5 mr-1" />
              Record vitals
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2">Patient</th>
                  <th className="px-4 py-2">Recorded</th>
                  <th className="px-4 py-2">Temp</th>
                  <th className="px-4 py-2">HR / RR</th>
                  <th className="px-4 py-2">BP</th>
                  <th className="px-4 py-2">SpO2</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.vitals.length ? (
                  snapshot.vitals.map((item) => (
                    <tr key={item.id} className="border-b border-border/50 last:border-0">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-foreground">{item.patientName}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {item.mrn} - bed {item.bedNumber}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {formatDateTime(item.recordedAt)}
                      </td>
                      <td className="px-4 py-2.5">
                        {item.temperatureC === null ? "-" : `${item.temperatureC} C`}
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {item.heartRate ?? "-"} / {item.respiratoryRate ?? "-"}
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {item.bloodPressureSystolic ?? "-"}/{item.bloodPressureDiastolic ?? "-"}
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {item.oxygenSaturation === null ? "-" : `${item.oxygenSaturation}%`}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-muted-foreground">
                      No inpatient vitals recorded.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {tab === "handover" ? (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Shift Handover</h2>
              <p className="text-[11px] text-muted-foreground">Recent nursing handover notes</p>
            </div>
            <Button
              size="sm"
              className="h-8 bg-brand-600 hover:bg-brand-700"
              onClick={() => {
                setFormError("");
                setHandoverOpen(true);
              }}
            >
              New handover
            </Button>
          </div>
          <div className="divide-y divide-border">
            {snapshot.handovers.length ? (
              snapshot.handovers.map((item) => (
                <div key={item.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="capitalize">
                      {item.shift}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-foreground whitespace-pre-line">{item.summary}</p>
                  {item.pendingItems ? (
                    <p className="mt-1 text-[12px] text-muted-foreground whitespace-pre-line">
                      Pending: {item.pendingItems}
                    </p>
                  ) : null}
                </div>
              ))
            ) : (
              <p className="p-8 text-center text-sm text-muted-foreground">
                No handovers recorded yet.
              </p>
            )}
          </div>
        </Card>
      ) : null}

      {formError && (scheduleOpen || recording || vitalsOpen || handoverOpen) ? (
        <p className="text-xs text-rose-600">{formError}</p>
      ) : null}

      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Medication Dose</DialogTitle>
            <DialogDescription>Add a dose to the medication administration record.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitSchedule} className="space-y-3">
            <div>
              <label htmlFor="mar-admission" className="text-xs font-medium text-foreground">
                Admitted patient
              </label>
              <select
                id="mar-admission"
                name="admissionId"
                required
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
              >
                {admissions.map((admission) => (
                  <option key={admission.id} value={admission.id}>
                    {admission.patientName} - {admission.wardName} {admission.bedNumber}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mar-medicine" className="text-xs font-medium text-foreground">
                Medicine
              </label>
              <input
                id="mar-medicine"
                name="medicineName"
                required
                maxLength={200}
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="mar-dose" className="text-xs font-medium text-foreground">
                  Dose
                </label>
                <input
                  id="mar-dose"
                  name="dose"
                  required
                  maxLength={100}
                  placeholder="500 mg"
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                />
              </div>
              <div>
                <label htmlFor="mar-route" className="text-xs font-medium text-foreground">
                  Route
                </label>
                <select
                  id="mar-route"
                  name="route"
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                  defaultValue="oral"
                >
                  {ROUTES.map((route) => (
                    <option key={route.value} value={route.value}>
                      {route.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="mar-time" className="text-xs font-medium text-foreground">
                Scheduled time
              </label>
              <input
                id="mar-time"
                name="scheduledAt"
                type="datetime-local"
                required
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
              />
            </div>
            <div>
              <label htmlFor="mar-notes" className="text-xs font-medium text-foreground">
                Instructions
              </label>
              <textarea
                id="mar-notes"
                name="notes"
                rows={2}
                maxLength={1000}
                className="mt-1 w-full rounded-md border border-border bg-card text-sm px-2 py-2"
              />
            </div>
            {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setScheduleOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className="bg-brand-600 hover:bg-brand-700">
                {isPending ? "Saving..." : "Schedule"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(recording)} onOpenChange={(open) => !open && setRecording(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Administration</DialogTitle>
            <DialogDescription>
              {recording ? `${recording.patientName} - ${recording.medicineName} ${recording.dose}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitRecord} className="space-y-3">
            <div>
              <label htmlFor="mar-outcome" className="text-xs font-medium text-foreground">
                Outcome
              </label>
              <select
                id="mar-outcome"
                name="status"
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                defaultValue="administered"
              >
                <option value="administered">Administered</option>
                <option value="held">Held</option>
                <option value="refused">Refused</option>
              </select>
            </div>
            <div>
              <label htmlFor="mar-record-notes" className="text-xs font-medium text-foreground">
                Notes
              </label>
              <textarea
                id="mar-record-notes"
                name="notes"
                rows={3}
                maxLength={1000}
                className="mt-1 w-full rounded-md border border-border bg-card text-sm px-2 py-2"
              />
            </div>
            {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRecording(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className="bg-brand-600 hover:bg-brand-700">
                {isPending ? "Saving..." : "Record"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={vitalsOpen} onOpenChange={setVitalsOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Record Inpatient Vitals</DialogTitle>
            <DialogDescription>At least one measurement is required.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitVitals} className="space-y-3">
            <div>
              <label htmlFor="vitals-admission" className="text-xs font-medium text-foreground">
                Admitted patient
              </label>
              <select
                id="vitals-admission"
                name="admissionId"
                required
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
              >
                {admissions.map((admission) => (
                  <option key={admission.id} value={admission.id}>
                    {admission.patientName} - {admission.wardName} {admission.bedNumber}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { name: "temperatureC", label: "Temp (C)", step: "0.1" },
                { name: "heartRate", label: "HR" },
                { name: "respiratoryRate", label: "RR" },
                { name: "bloodPressureSystolic", label: "BP systolic" },
                { name: "bloodPressureDiastolic", label: "BP diastolic" },
                { name: "oxygenSaturation", label: "SpO2 (%)" },
                { name: "weightKg", label: "Weight (kg)", step: "0.1" },
                { name: "heightCm", label: "Height (cm)", step: "0.1" },
              ].map((field) => (
                <div key={field.name}>
                  <label
                    htmlFor={`vitals-${field.name}`}
                    className="text-[11px] font-medium text-foreground"
                  >
                    {field.label}
                  </label>
                  <input
                    id={`vitals-${field.name}`}
                    name={field.name}
                    type="number"
                    step={field.step}
                    className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                  />
                </div>
              ))}
            </div>
            <div>
              <label htmlFor="vitals-notes" className="text-xs font-medium text-foreground">
                Notes
              </label>
              <textarea
                id="vitals-notes"
                name="notes"
                rows={2}
                maxLength={1000}
                className="mt-1 w-full rounded-md border border-border bg-card text-sm px-2 py-2"
              />
            </div>
            {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setVitalsOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className="bg-brand-600 hover:bg-brand-700">
                {isPending ? "Saving..." : "Record vitals"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={handoverOpen} onOpenChange={setHandoverOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Shift Handover</DialogTitle>
            <DialogDescription>Summarize the shift and outstanding items.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitHandover} className="space-y-3">
            <div>
              <label htmlFor="handover-shift" className="text-xs font-medium text-foreground">
                Shift
              </label>
              <select
                id="handover-shift"
                name="shift"
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                defaultValue="morning"
              >
                <option value="morning">Morning</option>
                <option value="evening">Evening</option>
                <option value="night">Night</option>
              </select>
            </div>
            <div>
              <label htmlFor="handover-summary" className="text-xs font-medium text-foreground">
                Summary
              </label>
              <textarea
                id="handover-summary"
                name="summary"
                required
                rows={4}
                maxLength={4000}
                className="mt-1 w-full rounded-md border border-border bg-card text-sm px-2 py-2"
              />
            </div>
            <div>
              <label htmlFor="handover-pending" className="text-xs font-medium text-foreground">
                Pending items
              </label>
              <textarea
                id="handover-pending"
                name="pendingItems"
                rows={3}
                maxLength={2000}
                className="mt-1 w-full rounded-md border border-border bg-card text-sm px-2 py-2"
              />
            </div>
            {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setHandoverOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className="bg-brand-600 hover:bg-brand-700">
                {isPending ? "Saving..." : "Save handover"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
