"use client";

import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";
import {
  Activity,
  AlertTriangle,
  Ambulance,
  Clock,
  Plus,
  RefreshCw,
  Stethoscope,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ModuleSkeleton } from "@/components/shared/module-skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { KpiCard } from "@/components/shared/ui-bits";
import {
  admitEmergencyCaseAction,
  createEmergencyCaseAction,
  disposeEmergencyCaseAction,
  getInpatientSnapshotAction,
} from "@/features/inpatient/actions";
import type {
  EmergencySummary,
  InpatientSnapshot,
} from "@/features/inpatient/snapshot-types";
import { useAppStore } from "@/store/app-store";

const ARRIVAL_MODES = [
  { value: "walk_in", label: "Walk-in" },
  { value: "ambulance", label: "Ambulance" },
  { value: "referral", label: "Referral" },
  { value: "police", label: "Police" },
  { value: "other", label: "Other" },
] as const;

const DISPOSITIONS = [
  { value: "admitted", label: "Admit to ward" },
  { value: "discharged", label: "Discharge home" },
  { value: "referred", label: "Refer to another facility" },
  { value: "died", label: "Record death" },
] as const;

const ADMISSION_CONDITIONS = [
  { value: "stable", label: "Stable" },
  { value: "observation", label: "Observation" },
  { value: "serious", label: "Serious" },
  { value: "critical", label: "Critical" },
] as const;

const TRIAGE: Record<number, { label: string; tone: string; dot: string }> = {  1: { label: "Resuscitation", tone: "bg-rose-50 text-rose-700 border-rose-200", dot: "bg-rose-500" },
  2: { label: "Emergent", tone: "bg-orange-50 text-orange-700 border-orange-200", dot: "bg-orange-500" },
  3: { label: "Urgent", tone: "bg-amber-50 text-amber-700 border-amber-200", dot: "bg-amber-500" },
  4: { label: "Less urgent", tone: "bg-blue-50 text-blue-700 border-blue-200", dot: "bg-blue-500" },
  5: { label: "Non-urgent", tone: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-500" },
};

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function Emergency() {
  const { realPatients, pushToast } = useAppStore();
  const [snapshot, setSnapshot] = useState<InpatientSnapshot | null>(null);
  const [error, setError] = useState("");
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [disposing, setDisposing] = useState<EmergencySummary | null>(null);
  const [dispositionStatus, setDispositionStatus] = useState<string>("discharged");
  const [formError, setFormError] = useState("");
  const [isPending, startTransition] = useTransition();

  const load = async () => {
    const result = await getInpatientSnapshotAction();
    if (result.ok) {
      setSnapshot(result.snapshot);
      setError("");
    } else {
      setError(result.error);
    }
  };

  useEffect(() => {
    let active = true;
    void getInpatientSnapshotAction().then((result) => {
      if (!active) return;
      if (result.ok) {
        setSnapshot(result.snapshot);
        setError("");
      } else {
        setError(result.error);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const activeCases = useMemo(
    () =>
      (snapshot?.emergency ?? []).filter(
        (item) => item.status === "waiting" || item.status === "in_treatment",
      ),
    [snapshot],
  );
  const closedCases = useMemo(
    () =>
      (snapshot?.emergency ?? []).filter(
        (item) => item.status !== "waiting" && item.status !== "in_treatment",
      ),
    [snapshot],
  );
  const criticalCount = activeCases.filter((item) => item.triageLevel <= 2).length;
  const availableBeds = useMemo(
    () => (snapshot?.beds ?? []).filter((bed) => bed.status === "available"),
    [snapshot],
  );

  const run = (action: () => Promise<{ ok: true } | { ok: false; error: string }>, done: () => void) => {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      setFormError("");
      done();
      await load();
      pushToast({ title: "Saved", description: "Emergency board was updated.", variant: "success" });
    });
  };

  const submitIntake = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    run(
      () =>
        createEmergencyCaseAction({
          patientId: formData.get("patientId"),
          arrivalMode: formData.get("arrivalMode"),
          chiefComplaint: formData.get("chiefComplaint"),
          triageLevel: formData.get("triageLevel"),
          temperatureC: formData.get("temperatureC"),
          heartRate: formData.get("heartRate"),
          respiratoryRate: formData.get("respiratoryRate"),
          bloodPressureSystolic: formData.get("bloodPressureSystolic"),
          bloodPressureDiastolic: formData.get("bloodPressureDiastolic"),
          oxygenSaturation: formData.get("oxygenSaturation"),
          notes: formData.get("notes"),
        }),
      () => {
        form.reset();
        setIntakeOpen(false);
      },
    );
  };

  const submitDisposition = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!disposing) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    const done = () => {
      form.reset();
      setDisposing(null);
      setDispositionStatus("discharged");
    };
    if (formData.get("status") === "admitted") {
      run(
        () =>
          admitEmergencyCaseAction({
            caseId: disposing.id,
            bedId: formData.get("bedId"),
            diagnosis: formData.get("diagnosis"),
            condition: formData.get("condition"),
            expectedStayDays: formData.get("expectedStayDays"),
            notes: formData.get("outcomeNotes"),
          }),
        done,
      );
      return;
    }
    run(
      () =>
        disposeEmergencyCaseAction({
          caseId: disposing.id,
          version: disposing.version,
          status: formData.get("status"),
          outcomeNotes: formData.get("outcomeNotes"),
        }),
      done,
    );
  };

  if (error && !snapshot) {
    return (
      <Card className="p-10 text-center">
        <AlertTriangle className="h-8 w-8 text-rose-500 mx-auto mb-3" />
        <p className="text-sm font-semibold text-foreground">Emergency board could not be loaded</p>
        <p className="text-sm text-muted-foreground mt-1">{error}</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={() => void load()}>
          Try again
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-rose-600 uppercase tracking-wider">
            Emergency Department
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Triage Board</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Live arrivals, triage priority, and disposition tracking
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-9" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4 mr-1.5" />
            Refresh
          </Button>
          <Button
            size="sm"
            className="h-9 bg-rose-600 hover:bg-rose-700"
            disabled={!realPatients?.length}
            onClick={() => {
              setFormError("");
              setIntakeOpen(true);
            }}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Register Arrival
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Active Cases" value={activeCases.length} icon={Stethoscope} accent="rose" />
        <KpiCard label="Critical" value={criticalCount} icon={AlertTriangle} accent="amber" />
        <KpiCard
          label="Waiting"
          value={activeCases.filter((item) => item.status === "waiting").length}
          icon={Clock}
          accent="blue"
        />
        <KpiCard
          label="Closed Today"
          value={
            closedCases.filter(
              (item) => new Date(item.arrivedAt).toDateString() === new Date().toDateString(),
            ).length
          }
          icon={Activity}
          accent="emerald"
        />
      </div>

      {!snapshot ? (
        <ModuleSkeleton kind="emergency" contentOnly />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Card className="overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">Active Cases</h2>
              <Badge variant="outline">{activeCases.length} open</Badge>
            </div>
            <div className="divide-y divide-border">
              {activeCases.length ? (
                activeCases.map((item) => {
                  const triage = TRIAGE[item.triageLevel] ?? TRIAGE[3]!;
                  return (
                    <div key={item.id} className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`h-2.5 w-2.5 rounded-full ${triage.dot}`} />
                            <p className="text-sm font-semibold text-foreground">{item.patientName}</p>
                            <span className="text-[11px] text-muted-foreground font-mono">{item.mrn}</span>
                            <Badge variant="outline" className={triage.tone}>
                              L{item.triageLevel} {triage.label}
                            </Badge>
                            <Badge variant="outline" className="capitalize">
                              {item.status.replace("_", " ")}
                            </Badge>
                          </div>
                          <p className="text-sm text-foreground mt-2">{item.chiefComplaint}</p>
                          <div className="flex items-center gap-3 mt-1.5 text-[11px] text-muted-foreground flex-wrap">
                            <span className="flex items-center gap-1">
                              <Ambulance className="h-3 w-3" />
                              {item.arrivalMode.replace("_", " ")}
                            </span>
                            <span>Arrived {formatTime(item.arrivedAt)}</span>
                            {item.heartRate ? <span>HR {item.heartRate}</span> : null}
                            {item.bloodPressureSystolic ? (
                              <span>
                                BP {item.bloodPressureSystolic}/{item.bloodPressureDiastolic ?? "-"}
                              </span>
                            ) : null}
                            {item.oxygenSaturation ? <span>SpO2 {item.oxygenSaturation}%</span> : null}
                            {item.temperatureC ? <span>Temp {item.temperatureC}C</span> : null}
                          </div>
                          {item.notes ? (
                            <p className="text-xs text-muted-foreground mt-2">{item.notes}</p>
                          ) : null}
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 shrink-0"
                          onClick={() => {
                            setFormError("");
                            setDispositionStatus("discharged");
                            setDisposing(item);
                          }}
                        >
                          Disposition
                        </Button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-10 text-center">
                  <Stethoscope className="h-7 w-7 text-muted-foreground mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">No active emergency cases.</p>
                </div>
              )}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="px-4 py-3 border-b border-border">
              <h2 className="text-sm font-semibold text-foreground">Recent Dispositions</h2>
            </div>
            <div className="divide-y divide-border max-h-[32rem] overflow-y-auto">
              {closedCases.length ? (
                closedCases.map((item) => (
                  <div key={item.id} className="p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-foreground truncate">{item.patientName}</p>
                      <Badge variant="outline" className="capitalize">
                        {item.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {item.mrn} - {formatDateTime(item.arrivedAt)}
                    </p>
                    {item.outcomeNotes ? (
                      <p className="text-xs text-muted-foreground mt-1">{item.outcomeNotes}</p>
                    ) : null}
                  </div>
                ))
              ) : (
                <p className="p-6 text-center text-sm text-muted-foreground">
                  No closed cases yet.
                </p>
              )}
            </div>
          </Card>
        </div>
      )}

      <Dialog open={intakeOpen} onOpenChange={setIntakeOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Register Emergency Arrival</DialogTitle>
            <DialogDescription>
              Record triage priority and the first set of vitals.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitIntake} className="space-y-3">
            <div>
              <label htmlFor="emergency-patient" className="text-xs font-medium text-foreground">
                Patient
              </label>
              <select
                id="emergency-patient"
                name="patientId"
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                required
              >
                {(realPatients ?? []).map((patient) => (
                  <option key={patient.id} value={patient.id}>
                    {patient.name} - {patient.mrn}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="emergency-arrival" className="text-xs font-medium text-foreground">
                  Arrival mode
                </label>
                <select
                  id="emergency-arrival"
                  name="arrivalMode"
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                  defaultValue="walk_in"
                >
                  {ARRIVAL_MODES.map((mode) => (
                    <option key={mode.value} value={mode.value}>
                      {mode.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="emergency-triage" className="text-xs font-medium text-foreground">
                  Triage level
                </label>
                <select
                  id="emergency-triage"
                  name="triageLevel"
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                  defaultValue="3"
                >
                  {[1, 2, 3, 4, 5].map((level) => (
                    <option key={level} value={level}>
                      L{level} - {TRIAGE[level]!.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="emergency-complaint" className="text-xs font-medium text-foreground">
                Chief complaint
              </label>
              <input
                id="emergency-complaint"
                name="chiefComplaint"
                required
                maxLength={500}
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="emergency-temp" className="text-[11px] font-medium text-foreground">
                  Temp (C)
                </label>
                <input
                  id="emergency-temp"
                  name="temperatureC"
                  type="number"
                  step="0.1"
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                />
              </div>
              <div>
                <label htmlFor="emergency-hr" className="text-[11px] font-medium text-foreground">
                  HR
                </label>
                <input
                  id="emergency-hr"
                  name="heartRate"
                  type="number"
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                />
              </div>
              <div>
                <label htmlFor="emergency-rr" className="text-[11px] font-medium text-foreground">
                  RR
                </label>
                <input
                  id="emergency-rr"
                  name="respiratoryRate"
                  type="number"
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                />
              </div>
              <div>
                <label htmlFor="emergency-sys" className="text-[11px] font-medium text-foreground">
                  BP systolic
                </label>
                <input
                  id="emergency-sys"
                  name="bloodPressureSystolic"
                  type="number"
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                />
              </div>
              <div>
                <label htmlFor="emergency-dia" className="text-[11px] font-medium text-foreground">
                  BP diastolic
                </label>
                <input
                  id="emergency-dia"
                  name="bloodPressureDiastolic"
                  type="number"
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                />
              </div>
              <div>
                <label htmlFor="emergency-spo2" className="text-[11px] font-medium text-foreground">
                  SpO2 (%)
                </label>
                <input
                  id="emergency-spo2"
                  name="oxygenSaturation"
                  type="number"
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                />
              </div>
            </div>
            <div>
              <label htmlFor="emergency-notes" className="text-xs font-medium text-foreground">
                Notes
              </label>
              <textarea
                id="emergency-notes"
                name="notes"
                rows={3}
                maxLength={2000}
                className="mt-1 w-full rounded-md border border-border bg-card text-sm px-2 py-2"
              />
            </div>
            {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIntakeOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className="bg-rose-600 hover:bg-rose-700">
                {isPending ? "Registering..." : "Register Arrival"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(disposing)} onOpenChange={(open) => !open && setDisposing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close Emergency Case</DialogTitle>
            <DialogDescription>
              {disposing ? `${disposing.patientName} - ${disposing.chiefComplaint}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitDisposition} className="space-y-3">
            <div>
              <label htmlFor="disposition-status" className="text-xs font-medium text-foreground">
                Disposition
              </label>
              <select
                id="disposition-status"
                name="status"
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                value={dispositionStatus}
                onChange={(event) => setDispositionStatus(event.target.value)}
              >
                {DISPOSITIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            {dispositionStatus === "admitted" ? (
              <>
                <div>
                  <label htmlFor="disposition-bed" className="text-xs font-medium text-foreground">
                    Available bed
                  </label>
                  <select
                    id="disposition-bed"
                    name="bedId"
                    required
                    className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                  >
                    <option value="">Select a bed</option>
                    {availableBeds.map((bed) => (
                      <option key={bed.id} value={bed.id}>
                        {bed.wardName} - {bed.bedNumber}
                      </option>
                    ))}
                  </select>
                  {!availableBeds.length ? (
                    <p className="mt-1 text-[11px] text-rose-600">
                      No beds are available. Free a bed before admitting.
                    </p>
                  ) : null}
                </div>
                <div>
                  <label
                    htmlFor="disposition-diagnosis"
                    className="text-xs font-medium text-foreground"
                  >
                    Admitting diagnosis
                  </label>
                  <input
                    id="disposition-diagnosis"
                    name="diagnosis"
                    required
                    maxLength={500}
                    className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="disposition-condition"
                      className="text-xs font-medium text-foreground"
                    >
                      Condition
                    </label>
                    <select
                      id="disposition-condition"
                      name="condition"
                      className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                      defaultValue="stable"
                    >
                      {ADMISSION_CONDITIONS.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="disposition-stay"
                      className="text-xs font-medium text-foreground"
                    >
                      Expected stay (days)
                    </label>
                    <input
                      id="disposition-stay"
                      name="expectedStayDays"
                      type="number"
                      min={0}
                      max={365}
                      className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                    />
                  </div>
                </div>
              </>
            ) : null}
            <div>
              <label htmlFor="disposition-notes" className="text-xs font-medium text-foreground">
                {dispositionStatus === "admitted" ? "Admission notes" : "Outcome note"}
              </label>
              <textarea
                id="disposition-notes"
                name="outcomeNotes"
                required={dispositionStatus !== "admitted"}
                rows={4}
                maxLength={2000}
                className="mt-1 w-full rounded-md border border-border bg-card text-sm px-2 py-2"
              />
            </div>
            {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDisposing(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className="bg-rose-600 hover:bg-rose-700">
                {isPending ? "Saving..." : "Close Case"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

