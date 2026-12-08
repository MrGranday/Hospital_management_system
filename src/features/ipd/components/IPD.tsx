"use client";

import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";
import {
  Activity,
  BedDouble,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
  Users,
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
  admitPatientAction,
  createBedAction,
  createWardAction,
  dischargePatientAction,
  getInpatientSnapshotAction,
  transferAdmissionAction,
} from "@/features/inpatient/actions";
import type {
  AdmissionSummary,
  BedSummary,
  InpatientSnapshot,
} from "@/features/inpatient/snapshot-types";
import { useAppStore } from "@/store/app-store";

const WARD_TYPES = ["general", "private", "icu", "maternity", "pediatric"] as const;
const CONDITIONS = ["stable", "observation", "serious", "critical"] as const;

const BED_STATUS: Record<BedSummary["status"], string> = {
  available: "bg-emerald-50 border-emerald-200 text-emerald-700",
  occupied: "bg-brand-50 border-brand-200 text-brand-700",
  reserved: "bg-amber-50 border-amber-200 text-amber-700",
  cleaning: "bg-blue-50 border-blue-200 text-blue-700",
  maintenance: "bg-muted border-border text-muted-foreground",
};

const CONDITION_TONE: Record<string, string> = {
  stable: "bg-emerald-50 text-emerald-700 border-emerald-200",
  observation: "bg-blue-50 text-blue-700 border-blue-200",
  serious: "bg-amber-50 text-amber-700 border-amber-200",
  critical: "bg-rose-50 text-rose-700 border-rose-200",
};

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function money(minor: number, currency: string) {
  return `${currency} ${(minor / 100).toFixed(2)}`;
}

export default function IPD() {
  const { realPatients, pushToast } = useAppStore();
  const [snapshot, setSnapshot] = useState<InpatientSnapshot | null>(null);
  const [error, setError] = useState("");
  const [selectedWard, setSelectedWard] = useState("all");
  const [dialog, setDialog] = useState<"ward" | "bed" | "admit" | null>(null);
  const [discharging, setDischarging] = useState<AdmissionSummary | null>(null);
  const [transferring, setTransferring] = useState<AdmissionSummary | null>(null);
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

  const beds = useMemo(
    () =>
      (snapshot?.beds ?? []).filter(
        (bed) => selectedWard === "all" || bed.wardId === selectedWard,
      ),
    [selectedWard, snapshot],
  );
  const bedsById = useMemo(
    () => new Map((snapshot?.beds ?? []).map((bed) => [bed.id, bed])),
    [snapshot],
  );
  const admissionsByBed = useMemo(
    () =>
      new Map(
        (snapshot?.admissions ?? []).map((admission) => [admission.bedId, admission]),
      ),
    [snapshot],
  );
  const availableBeds = (snapshot?.beds ?? []).filter((bed) => bed.status === "available");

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
      pushToast({ title: "Saved", description: "Inpatient data was updated.", variant: "success" });
    });
  };

  const submitWard = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    run(
      () =>
        createWardAction({
          name: formData.get("name"),
          wardType: formData.get("wardType"),
        }),
      () => {
        form.reset();
        setDialog(null);
      },
    );
  };

  const submitBed = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    run(
      () =>
        createBedAction({
          wardId: formData.get("wardId"),
          bedNumber: formData.get("bedNumber"),
          dailyPriceMinor: formData.get("dailyPriceMinor"),
          currency: formData.get("currency"),
        }),
      () => {
        form.reset();
        setDialog(null);
      },
    );
  };

  const submitAdmission = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    run(
      () =>
        admitPatientAction({
          patientId: formData.get("patientId"),
          bedId: formData.get("bedId"),
          diagnosis: formData.get("diagnosis"),
          condition: formData.get("condition"),
          expectedStayDays: formData.get("expectedStayDays"),
          notes: formData.get("notes"),
        }),
      () => {
        form.reset();
        setDialog(null);
      },
    );
  };

  const submitDischarge = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!discharging) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    run(
      () =>
        dischargePatientAction({
          admissionId: discharging.id,
          outcomeNotes: formData.get("outcomeNotes"),
          dischargeSummary: formData.get("dischargeSummary"),
          dischargeType: formData.get("dischargeType"),
          overrideReason: formData.get("overrideReason"),
        }),
      () => {
        form.reset();
        setDischarging(null);
      },
    );
  };

  const submitTransfer = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!transferring) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    run(
      () =>
        transferAdmissionAction({
          admissionId: transferring.id,
          toBedId: formData.get("toBedId"),
          reason: formData.get("reason"),
        }),
      () => {
        form.reset();
        setTransferring(null);
      },
    );
  };

  if (error && !snapshot) {
    return (
      <Card className="p-10 text-center">
        <Activity className="h-8 w-8 text-rose-500 mx-auto mb-3" />
        <p className="text-sm font-semibold text-foreground">Inpatient data could not be loaded</p>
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
          <span className="text-xs font-semibold text-brand-600 uppercase tracking-wider">
            Inpatient Department
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Ward & Bed Board</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Live admissions, bed occupancy, and discharge workflow
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" className="h-9" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4 mr-1.5" />
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            onClick={() => {
              setFormError("");
              setDialog("ward");
            }}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Add Ward
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            disabled={!snapshot?.wards.length}
            onClick={() => {
              setFormError("");
              setDialog("bed");
            }}
          >
            <BedDouble className="h-4 w-4 mr-1.5" />
            Add Bed
          </Button>
          <Button
            size="sm"
            className="h-9 bg-brand-600 hover:bg-brand-700 shadow-blue-glow"
            disabled={!availableBeds.length || !realPatients?.length}
            onClick={() => {
              setFormError("");
              setDialog("admit");
            }}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Admit Patient
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Beds"
          value={snapshot?.stats.totalBeds ?? 0}
          icon={BedDouble}
          accent="brand"
          sub={`${snapshot?.stats.availableBeds ?? 0} available`}
        />
        <KpiCard
          label="Occupied"
          value={snapshot?.stats.occupiedBeds ?? 0}
          icon={Users}
          accent="blue"
          sub={`${snapshot?.stats.activeAdmissions ?? 0} active admissions`}
        />
        <KpiCard
          label="Available"
          value={snapshot?.stats.availableBeds ?? 0}
          icon={CheckCircle2}
          accent="emerald"
        />
        <KpiCard
          label="Pending Tasks"
          value={snapshot?.stats.pendingTasks ?? 0}
          icon={Clock}
          accent="amber"
        />
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setSelectedWard("all")}
          className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
            selectedWard === "all"
              ? "border-brand-300 bg-brand-50 text-brand-700"
              : "border-border text-muted-foreground hover:text-foreground"
          }`}
        >
          All wards
        </button>
        {(snapshot?.wards ?? []).map((ward) => (
          <button
            key={ward.id}
            type="button"
            onClick={() => setSelectedWard(ward.id)}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
              selectedWard === ward.id
                ? "border-brand-300 bg-brand-50 text-brand-700"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {ward.name}
          </button>
        ))}
      </div>

      {!snapshot ? (
        <ModuleSkeleton kind="ipd" contentOnly />
      ) : !snapshot.wards.length ? (
        <Card className="p-10 text-center border-dashed border-border/70">
          <BedDouble className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm font-semibold text-foreground">No wards configured</p>
          <p className="text-sm text-muted-foreground mt-1">
            Add the first ward, then add beds to start admitting patients.
          </p>
          <Button size="sm" className="mt-4 bg-brand-600 hover:bg-brand-700" onClick={() => setDialog("ward")}>
            <Plus className="h-4 w-4 mr-1.5" />
            Add Ward
          </Button>
        </Card>
      ) : !beds.length ? (
        <Card className="p-10 text-center border-dashed border-border/70">
          <BedDouble className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm font-semibold text-foreground">No beds in this ward</p>
          <p className="text-sm text-muted-foreground mt-1">Add beds to make them available for admission.</p>
        </Card>
      ) : (
        <Card className="p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {beds.map((bed) => {
              const admission = admissionsByBed.get(bed.id);
              return (
                <div
                  key={bed.id}
                  className={`rounded-xl border p-3 ${BED_STATUS[bed.status]}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold">{bed.bedNumber}</p>
                      <p className="text-[11px] opacity-80">{bed.wardName}</p>
                    </div>
                    <Badge variant="outline" className={`text-[10px] capitalize ${BED_STATUS[bed.status]}`}>
                      {bed.status}
                    </Badge>
                  </div>
                  <p className="text-[11px] mt-2 opacity-80">{money(bed.dailyPriceMinor, bed.currency)} / day</p>
                  {admission ? (
                    <div className="mt-2 border-t border-current/10 pt-2">
                      <p className="text-xs font-semibold truncate">{admission.patientName}</p>
                      <p className="text-[10px] opacity-80 font-mono">{admission.mrn}</p>
                      <div className="flex items-center justify-between gap-2 mt-2">
                        <Badge
                          variant="outline"
                          className={`text-[10px] capitalize ${CONDITION_TONE[admission.condition] ?? ""}`}
                        >
                          {admission.condition}
                        </Badge>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-6 px-2 text-[10px] bg-card/60"
                          onClick={() => {
                            setFormError("");
                            setDischarging(admission);
                          }}
                        >
                          Discharge
                        </Button>
                      </div>
                    </div>
                  ) : bed.status === "available" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3 h-7 w-full text-[11px] bg-card/60"
                      onClick={() => {
                        setFormError("");
                        setDialog("admit");
                      }}
                    >
                      Admit here
                    </Button>
                  ) : (
                    <p className="text-[11px] mt-3 opacity-70">Not available</p>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">Active Admissions</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-2">Patient</th>
                <th className="px-4 py-2">Bed</th>
                <th className="px-4 py-2">Diagnosis</th>
                <th className="px-4 py-2">Condition</th>
                <th className="px-4 py-2">Admitted</th>
                <th className="px-4 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {(snapshot?.admissions ?? []).length ? (
                snapshot?.admissions.map((admission) => (
                  <tr key={admission.id} className="border-b border-border/50 last:border-0">
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-foreground">{admission.patientName}</p>
                      <p className="text-[11px] text-muted-foreground font-mono">{admission.mrn}</p>
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="text-foreground">{admission.bedNumber}</p>
                      <p className="text-[11px] text-muted-foreground">{admission.wardName}</p>
                    </td>
                    <td className="px-4 py-2.5 max-w-[16rem] truncate text-muted-foreground">
                      {admission.diagnosis}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant="outline"
                        className={`capitalize ${CONDITION_TONE[admission.condition] ?? ""}`}
                      >
                        {admission.condition}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {formatDateTime(admission.admittedAt)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[11px]"
                          onClick={() => {
                            setFormError("");
                            setTransferring(admission);
                          }}
                        >
                          Transfer
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[11px]"
                          onClick={() => {
                            setFormError("");
                            setDischarging(admission);
                          }}
                        >
                          Discharge
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    No active admissions.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={dialog === "ward"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Ward</DialogTitle>
            <DialogDescription>Create a ward before adding beds.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitWard} className="space-y-3">
            <div>
              <label htmlFor="ward-name" className="text-xs font-medium text-foreground">
                Ward name
              </label>
              <input
                id="ward-name"
                name="name"
                required
                maxLength={80}
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
              />
            </div>
            <div>
              <label htmlFor="ward-type" className="text-xs font-medium text-foreground">
                Type
              </label>
              <select
                id="ward-type"
                name="wardType"
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2 capitalize"
                defaultValue="general"
              >
                {WARD_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className="bg-brand-600 hover:bg-brand-700">
                {isPending ? "Saving..." : "Add Ward"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "bed"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Bed</DialogTitle>
            <DialogDescription>Add a bed to an existing ward.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitBed} className="space-y-3">
            <div>
              <label htmlFor="bed-ward" className="text-xs font-medium text-foreground">
                Ward
              </label>
              <select
                id="bed-ward"
                name="wardId"
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                defaultValue={snapshot?.wards[0]?.id ?? ""}
                required
              >
                {(snapshot?.wards ?? []).map((ward) => (
                  <option key={ward.id} value={ward.id}>
                    {ward.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bed-number" className="text-xs font-medium text-foreground">
                  Bed number
                </label>
                <input
                  id="bed-number"
                  name="bedNumber"
                  required
                  maxLength={20}
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                />
              </div>
              <div>
                <label htmlFor="bed-price" className="text-xs font-medium text-foreground">
                  Daily price (minor units)
                </label>
                <input
                  id="bed-price"
                  name="dailyPriceMinor"
                  type="number"
                  min={0}
                  defaultValue={0}
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                />
              </div>
            </div>
            <div>
              <label htmlFor="bed-currency" className="text-xs font-medium text-foreground">
                Currency
              </label>
              <input
                id="bed-currency"
                name="currency"
                defaultValue="AFN"
                maxLength={3}
                required
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2 uppercase"
              />
            </div>
            {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className="bg-brand-600 hover:bg-brand-700">
                {isPending ? "Saving..." : "Add Bed"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "admit"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Admit Patient</DialogTitle>
            <DialogDescription>
              Assign an available bed and record the admitting diagnosis.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitAdmission} className="space-y-3">
            <div>
              <label htmlFor="admit-patient" className="text-xs font-medium text-foreground">
                Patient
              </label>
              <select
                id="admit-patient"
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
            <div>
              <label htmlFor="admit-bed" className="text-xs font-medium text-foreground">
                Available bed
              </label>
              <select
                id="admit-bed"
                name="bedId"
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                required
              >
                {availableBeds.map((bed) => (
                  <option key={bed.id} value={bed.id}>
                    {bed.wardName} - {bed.bedNumber}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="admit-diagnosis" className="text-xs font-medium text-foreground">
                Admitting diagnosis
              </label>
              <input
                id="admit-diagnosis"
                name="diagnosis"
                required
                maxLength={500}
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="admit-condition" className="text-xs font-medium text-foreground">
                  Condition
                </label>
                <select
                  id="admit-condition"
                  name="condition"
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2 capitalize"
                  defaultValue="stable"
                >
                  {CONDITIONS.map((condition) => (
                    <option key={condition} value={condition}>
                      {condition}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="admit-stay" className="text-xs font-medium text-foreground">
                  Expected stay (days)
                </label>
                <input
                  id="admit-stay"
                  name="expectedStayDays"
                  type="number"
                  min={0}
                  max={365}
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                />
              </div>
            </div>
            <div>
              <label htmlFor="admit-notes" className="text-xs font-medium text-foreground">
                Notes
              </label>
              <textarea
                id="admit-notes"
                name="notes"
                rows={3}
                maxLength={2000}
                className="mt-1 w-full rounded-md border border-border bg-card text-sm px-2 py-2"
              />
            </div>
            {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className="bg-brand-600 hover:bg-brand-700">
                {isPending ? "Admitting..." : "Admit Patient"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(discharging)} onOpenChange={(open) => !open && setDischarging(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Discharge Patient</DialogTitle>
            <DialogDescription>
              {discharging
                ? `${discharging.patientName} from ${discharging.wardName} ${discharging.bedNumber}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitDischarge} className="space-y-3">
            <div>
              <label htmlFor="discharge-type" className="text-xs font-medium text-foreground">
                Discharge type
              </label>
              <select
                id="discharge-type"
                name="dischargeType"
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                defaultValue="routine"
              >
                <option value="routine">Routine</option>
                <option value="against_advice">Against medical advice</option>
                <option value="transfer">Transfer to another facility</option>
                <option value="deceased">Deceased</option>
              </select>
            </div>
            <div>
              <label htmlFor="discharge-summary" className="text-xs font-medium text-foreground">
                Discharge summary
              </label>
              <textarea
                id="discharge-summary"
                name="dischargeSummary"
                rows={4}
                maxLength={4000}
                placeholder="Course in hospital, treatment given, condition on discharge and follow-up."
                className="mt-1 w-full rounded-md border border-border bg-card text-sm px-2 py-2"
              />
            </div>
            <div>
              <label htmlFor="discharge-notes" className="text-xs font-medium text-foreground">
                Outcome notes
              </label>
              <textarea
                id="discharge-notes"
                name="outcomeNotes"
                rows={2}
                maxLength={2000}
                className="mt-1 w-full rounded-md border border-border bg-card text-sm px-2 py-2"
              />
            </div>
            <div>
              <label htmlFor="discharge-override" className="text-xs font-medium text-foreground">
                Billing override reason
              </label>
              <input
                id="discharge-override"
                name="overrideReason"
                maxLength={500}
                placeholder="Only with finance approval for unpaid bed charges"
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Daily bed charges are posted automatically. Unpaid charges block discharge unless
                an approved override is recorded.
              </p>
            </div>
            {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDischarging(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className="bg-brand-600 hover:bg-brand-700">
                {isPending ? "Discharging..." : "Discharge"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(transferring)} onOpenChange={(open) => !open && setTransferring(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transfer Bed</DialogTitle>
            <DialogDescription>
              {transferring
                ? `${transferring.patientName} from ${transferring.wardName} ${transferring.bedNumber}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitTransfer} className="space-y-3">
            <div>
              <label htmlFor="transfer-bed" className="text-xs font-medium text-foreground">
                Destination bed
              </label>
              <select
                id="transfer-bed"
                name="toBedId"
                required
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
              >
                <option value="">Select an available bed</option>
                {availableBeds.map((bed) => (
                  <option key={bed.id} value={bed.id}>
                    {bed.wardName} - {bed.bedNumber}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="transfer-reason" className="text-xs font-medium text-foreground">
                Reason
              </label>
              <textarea
                id="transfer-reason"
                name="reason"
                required
                rows={3}
                maxLength={500}
                className="mt-1 w-full rounded-md border border-border bg-card text-sm px-2 py-2"
              />
            </div>
            {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTransferring(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending} className="bg-brand-600 hover:bg-brand-700">
                {isPending ? "Transferring..." : "Transfer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
