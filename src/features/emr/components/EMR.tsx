"use client";

import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";
import {
  Activity,
  AlertTriangle,
  ClipboardList,
  Download,
  FileText,
  FlaskConical,
  Heart,
  Loader2,
  Pencil,
  Pill,
  Plus,
  Printer,
  Stethoscope,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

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
import { KpiCard, ColorAvatar } from "@/components/shared/ui-bits";
import { createEmrNoteAction } from "@/features/emr/actions";
import { getPatientChartAction } from "@/features/emr/chart-actions";
import {
  ClinicalRecordDialog,
  type ClinicalRecordKind,
  type DiagnosisRecordDraft,
} from "./clinical-record-dialog";
import { setClinicalRecordActiveAction } from "@/features/emr/record-actions";
import { acknowledgeLabResultForUi } from "@/features/lab";
import type { PatientChart } from "@/features/emr/chart-types";
import { getPrescriptionPrintDataAction } from "@/features/emr/ui-actions";
import { printDoc, printPrescriptionDocument } from "@/lib/print";
import type { PrescriptionTemplate } from "@/lib/prescription-print";
import { useAppStore } from "@/store/app-store";

const TABS = [
  { key: "overview", label: "Overview", icon: Activity },
  { key: "timeline", label: "Timeline", icon: ClipboardList },
  { key: "medications", label: "Medications", icon: Pill },
  { key: "results", label: "Lab Results", icon: FlaskConical },
  { key: "vitals", label: "Vitals", icon: Heart },
  { key: "notes", label: "Clinical Notes", icon: FileText },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const NOTE_TYPES = [
  { value: "consultation", label: "Consultation" },
  { value: "progress", label: "Progress" },
  { value: "discharge", label: "Discharge" },
  { value: "procedure", label: "Procedure" },
] as const;

function formatDate(value: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusTone(status: string) {
  if (status === "completed") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "cancelled") return "bg-rose-50 text-rose-700 border-rose-200";
  if (status === "consultation" || status === "vitals")
    return "bg-blue-50 text-blue-700 border-blue-200";
  return "bg-amber-50 text-amber-700 border-amber-200";
}

export default function EMR({
  canAddDiagnosis = false,
  canAddProblem = false,
  canAddAllergy = false,
  canUpdateAllergy = false,
  canReviewLabResults = false,
}: {
  canAddDiagnosis?: boolean;
  canAddProblem?: boolean;
  canAddAllergy?: boolean;
  canUpdateAllergy?: boolean;
  canReviewLabResults?: boolean;
}) {
  const { realPatients, pushToast } = useAppStore();
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [patientId, setPatientId] = useState("");
  const [charts, setCharts] = useState<Record<string, PatientChart>>({});
  const [chartErrors, setChartErrors] = useState<Record<string, string>>({});
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteError, setNoteError] = useState("");
  const [recordKind, setRecordKind] = useState<ClinicalRecordKind | null>(null);
  const [editingDiagnosis, setEditingDiagnosis] = useState<DiagnosisRecordDraft | null>(
    null,
  );
  const [updatingRecordId, setUpdatingRecordId] = useState("");
  const [acknowledgingResultId, setAcknowledgingResultId] = useState("");
  const [isSaving, startSaving] = useTransition();
  const [printingId, setPrintingId] = useState("");
  const [printTemplate, setPrintTemplate] = useState<PrescriptionTemplate>("bilingual");

  const patients = useMemo(() => realPatients ?? [], [realPatients]);
  const selectedId = patientId || patients[0]?.id || "";
  const selectedPatient = patients.find((patient) => patient.id === selectedId);
  const chart = selectedId ? charts[selectedId] : undefined;
  const chartError = selectedId ? chartErrors[selectedId] : undefined;
  const isLoading = Boolean(selectedId) && !chart && !chartError;

  useEffect(() => {
    if (!selectedId || charts[selectedId] || chartErrors[selectedId]) return;
    let active = true;
    void getPatientChartAction(selectedId)
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setCharts((current) => ({ ...current, [selectedId]: result.chart }));
        } else {
          setChartErrors((current) => ({ ...current, [selectedId]: result.error }));
        }
      })
      .catch(() => {
        if (!active) return;
        setChartErrors((current) => ({
          ...current,
          [selectedId]: "Could not load the patient chart. Try again.",
        }));
      });
    return () => {
      active = false;
    };
  }, [selectedId, charts, chartErrors]);

  const refreshChart = () => {
    if (!selectedId) return;
    setCharts((current) => {
      const next = { ...current };
      delete next[selectedId];
      return next;
    });
    setChartErrors((current) => {
      const next = { ...current };
      delete next[selectedId];
      return next;
    });
  };

  const handleExport = () => {
    if (!chart) return;
    const activeMeds = chart.prescriptions
      .filter((prescription) => prescription.status === "active")
      .flatMap((prescription) => prescription.items);
    printDoc({
      title: `Clinical Summary - ${chart.patient.name}`,
      docType: "Clinical Summary",
      docNum: chart.patient.mrn,
      patient: chart.patient.name,
      mrn: chart.patient.mrn,
      date: new Date().toISOString(),
      body: `<h3>Allergies</h3><p>${chart.allergies.filter((a) => a.isActive).map((a) => a.allergen).join(", ") || "No known allergies"}</p><h3>Active Problems</h3><p>${chart.problems.filter((p) => p.isActive).map((p) => p.condition).join(", ") || "None recorded"}</p><h3>Active Medications</h3><p>${activeMeds.map((item) => `${item.medicationName} ${item.dosage} - ${item.frequency}`).join("<br/>") || "No active medications"}</p><h3>Recent Notes</h3><p>${chart.notes.slice(0, 5).map((note) => `${note.title}: ${note.content}`).join("<br/>") || "No notes recorded"}</p>`,
    });
  };

  const handlePrintPrescription = async (prescriptionId: string) => {
    if (printingId) return;
    setPrintingId(prescriptionId);
    try {
      const result = await getPrescriptionPrintDataAction({ prescriptionId });
      if (!result.ok) {
        pushToast({
          title: "Could not print prescription",
          description: result.error,
          variant: "danger",
        });
        return;
      }
      printPrescriptionDocument({ ...result.data, template: printTemplate });
    } finally {
      setPrintingId("");
    }
  };

  const submitNote = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!chart) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    const visitId = String(formData.get("visitId") ?? "");
    if (!visitId) {
      setNoteError("Select a visit before saving this note.");
      return;
    }
    startSaving(async () => {
      const result = await createEmrNoteAction({
        visitId,
        noteType: formData.get("noteType"),
        title: formData.get("title"),
        content: formData.get("content"),
        isConfidential: formData.get("isConfidential") === "on",
      });
      if (!result.ok) {
        setNoteError(result.error);
        return;
      }
      setNoteError("");
      setNoteOpen(false);
      form.reset();
      refreshChart();
      pushToast({
        title: "Note saved",
        description: "The clinical note was added to the patient chart.",
        variant: "success",
      });
    });
  };

  const availableRecordKinds: ClinicalRecordKind[] = [
    ...(canAddDiagnosis ? (["diagnosis"] as const) : []),
    ...(canAddProblem ? (["problem"] as const) : []),
    ...(canAddAllergy ? (["allergy"] as const) : []),
  ];
  const dialogKinds: ClinicalRecordKind[] = editingDiagnosis
    ? ["diagnosis"]
    : availableRecordKinds;

  const toggleClinicalRecord = async (
    recordType: "allergy" | "problem",
    id: string,
    isActive: boolean,
  ) => {
    if (updatingRecordId) return;
    setUpdatingRecordId(id);
    const result = await setClinicalRecordActiveAction({
      recordType,
      id,
      isActive: !isActive,
    });
    setUpdatingRecordId("");
    if (!result.ok) {
      pushToast({
        title: "Could not update record",
        description: result.error,
        variant: "danger",
      });
      return;
    }
    refreshChart();
    pushToast({
      title: isActive ? "Record updated" : "Record reopened",
      description: isActive ? "The record is no longer active." : "The record is active again.",
      variant: "success",
    });
  };

  const acknowledgeResult = async (itemId: string) => {
    if (acknowledgingResultId) return;
    setAcknowledgingResultId(itemId);
    const result = await acknowledgeLabResultForUi({ itemId });
    setAcknowledgingResultId("");
    if (!result.ok) {
      pushToast({
        title: "Could not acknowledge the result",
        description: result.error,
        variant: "danger",
      });
      return;
    }
    refreshChart();
    pushToast({
      title: "Result acknowledged",
      description: "The result has been marked as reviewed.",
      variant: "success",
    });
  };

  const activeAllergies = chart?.allergies.filter((allergy) => allergy.isActive) ?? [];
  const inactiveAllergies = chart?.allergies.filter((allergy) => !allergy.isActive) ?? [];
  const activeProblems = chart?.problems.filter((problem) => problem.isActive) ?? [];
  const inactiveProblems = chart?.problems.filter((problem) => !problem.isActive) ?? [];
  const activeMedications =
    chart?.prescriptions
      .filter((prescription) => prescription.status === "active")
      .flatMap((prescription) => prescription.items) ?? [];
  const latestVitals = chart?.vitals[0];
  const vitalSeries = useMemo(() => {
    if (!chart) return [];
    return [...chart.vitals]
      .reverse()
      .filter(
        (vital) =>
          vital.heartRate !== null ||
          vital.bloodPressureSystolic !== null ||
          vital.oxygenSaturation !== null,
      )
      .map((vital) => ({
        time: formatDateTime(vital.recordedAt),
        heartRate: vital.heartRate,
        systolic: vital.bloodPressureSystolic,
        diastolic: vital.bloodPressureDiastolic,
        oxygen: vital.oxygenSaturation,
      }));
  }, [chart]);

  if (!patients.length) {
    return (
      <div className="space-y-6">
        <div>
          <span className="text-xs font-semibold text-brand-600 uppercase tracking-wider">
            Electronic Medical Record
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Patient Chart</h1>
        </div>
        <Card className="p-10 text-center border-dashed border-border/70">
          <Stethoscope className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm font-semibold text-foreground">No patients available</p>
          <p className="text-sm text-muted-foreground mt-1">
            Register a patient from the Patients screen to start a medical record.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold text-brand-600 uppercase tracking-wider">
              Electronic Medical Record
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Patient Chart</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Longitudinal view of patient history, notes, and medications
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={selectedId}
            onChange={(event) => setPatientId(event.target.value)}
            className="h-9 max-w-[15rem] rounded-md border border-border bg-card text-sm px-2 py-1 text-foreground focus:outline-none focus:ring-2 focus:ring-brand-500/40"
            aria-label="Select patient"
          >
            {patients.map((patient) => (
              <option key={patient.id} value={patient.id}>
                {patient.name} - {patient.mrn}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            onClick={handleExport}
            disabled={!chart}
          >
            <Download className="h-4 w-4 mr-1.5" />
            Export
          </Button>
          {availableRecordKinds.length ? (
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              disabled={!chart}
              onClick={() => {
                setEditingDiagnosis(null);
                setRecordKind(availableRecordKinds[0] ?? null);
              }}
            >
              <ClipboardList className="h-4 w-4 mr-1.5" />
              Add record
            </Button>
          ) : null}
          <Button
            size="sm"
            className="h-9 bg-brand-600 hover:bg-brand-700 shadow-blue-glow"
            disabled={!chart || !chart.visits.length}
            onClick={() => {
              setNoteError("");
              setNoteOpen(true);
            }}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            New Note
          </Button>
        </div>
      </div>

      {isLoading ? (
        <ModuleSkeleton kind="emr" contentOnly />
      ) : chartError ? (
        <Card className="p-10 text-center">
          <AlertTriangle className="h-7 w-7 text-rose-500 mx-auto mb-3" />
          <p className="text-sm font-semibold text-foreground">Chart could not be loaded</p>
          <p className="text-sm text-muted-foreground mt-1">{chartError}</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={refreshChart}>
            Try again
          </Button>
        </Card>
      ) : chart ? (
        <>
          <Card className="border-border/60 shadow-soft rounded-xl overflow-hidden">
            <div className="p-5 bg-gradient-to-br from-brand-50 to-brand-100/30 border-b border-border">
              <div className="flex items-start gap-4">
                <ColorAvatar
                  name={chart.patient.name}
                  color={selectedPatient?.avatarColor ?? "bg-brand-600"}
                  size="lg"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div>
                      <h2 className="text-xl font-bold text-foreground">{chart.patient.name}</h2>
                      <p className="text-xs text-muted-foreground font-mono mt-0.5">
                        {chart.patient.mrn}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {activeAllergies.length ? (
                        <Badge
                          variant="outline"
                          className="bg-rose-50 text-rose-700 border-rose-200"
                        >
                          <AlertTriangle className="h-3 w-3 mr-1" />
                          {activeAllergies.length} active{" "}
                          {activeAllergies.length === 1 ? "allergy" : "allergies"}
                        </Badge>
                      ) : (
                        <Badge variant="outline">No known allergies</Badge>
                      )}
                      {chart.patient.bloodGroup ? (
                        <Badge variant="outline">{chart.patient.bloodGroup}</Badge>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 mt-3 text-xs text-muted-foreground flex-wrap">
                    <span>
                      {chart.patient.age}y -{" "}
                      {chart.patient.sex === "female"
                        ? "Female"
                        : chart.patient.sex === "male"
                          ? "Male"
                          : "Other"}
                    </span>
                    <span>-</span>
                    <span>Registered {formatDate(chart.patient.registeredOn)}</span>
                    <span>-</span>
                    <span>{chart.patient.phone ?? "No phone"}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-3 flex-wrap">
                    {activeProblems.slice(0, 5).map((problem) => (
                      <Badge
                        key={problem.id}
                        variant="outline"
                        className="bg-amber-50 text-amber-700 border-amber-200 text-[10px]"
                      >
                        {problem.condition}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-border">
              <div className="p-4">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Latest BP
                </p>
                <p className="text-lg font-bold text-foreground mt-1">
                  {latestVitals?.bloodPressureSystolic ?? "-"}/
                  {latestVitals?.bloodPressureDiastolic ?? "-"}
                </p>
                <p className="text-[11px] text-muted-foreground">mmHg</p>
              </div>
              <div className="p-4">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Heart rate
                </p>
                <p className="text-lg font-bold text-foreground mt-1">
                  {latestVitals?.heartRate ?? "-"}
                </p>
                <p className="text-[11px] text-muted-foreground">bpm</p>
              </div>
              <div className="p-4">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  SpO2
                </p>
                <p className="text-lg font-bold text-foreground mt-1">
                  {latestVitals?.oxygenSaturation ?? "-"}
                </p>
                <p className="text-[11px] text-muted-foreground">%</p>
              </div>
              <div className="p-4">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Temperature
                </p>
                <p className="text-lg font-bold text-foreground mt-1">
                  {latestVitals?.temperatureC ?? "-"}
                </p>
                <p className="text-[11px] text-muted-foreground">C</p>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard label="Total Visits" value={chart.visits.length} icon={Stethoscope} accent="brand" />
            <KpiCard label="Active Problems" value={activeProblems.length} icon={ClipboardList} accent="amber" />
            <KpiCard label="Active Medications" value={activeMedications.length} icon={Pill} accent="emerald" />
            <KpiCard label="Clinical Notes" value={chart.notes.length} icon={FileText} accent="violet" />
          </div>

          <Card className="border-border/60 shadow-soft rounded-xl overflow-hidden">
            <div className="flex items-center gap-1 px-4 pt-3 border-b border-border overflow-x-auto">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                      activeTab === tab.key
                        ? "border-brand-600 text-brand-700"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                    {tab.key === "results" && chart.pendingLabResults.length ? (
                      <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                        {chart.pendingLabResults.length}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="p-5">
              {activeTab === "overview" ? (
                <div className="grid gap-5 lg:grid-cols-2">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground mb-3">Active Problems</h3>
                    <div className="space-y-2">
                      {activeProblems.length ? (
                        activeProblems.map((problem) => (
                          <div
                            key={problem.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-border/60 px-3 py-2"
                          >
                            <div>
                              <p className="text-sm font-medium text-foreground">{problem.condition}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {problem.icdCode ?? "No ICD code"} - onset {formatDate(problem.onsetDate)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                                Active
                              </Badge>
                              {canAddProblem ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2 text-[11px]"
                                  disabled={updatingRecordId === problem.id}
                                  onClick={() =>
                                    toggleClinicalRecord("problem", problem.id, true)
                                  }
                                >
                                  {updatingRecordId === problem.id ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    "Resolve"
                                  )}
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-muted-foreground">No active problems recorded.</p>
                      )}
                    </div>
                    {inactiveProblems.length ? (
                      <div className="mt-4 space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Resolved problems
                        </p>
                        {inactiveProblems.map((problem) => (
                          <div
                            key={problem.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-border/40 bg-muted/20 px-3 py-2"
                          >
                            <p className="text-sm text-muted-foreground">{problem.condition}</p>
                            {canAddProblem ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                disabled={updatingRecordId === problem.id}
                                onClick={() =>
                                  toggleClinicalRecord("problem", problem.id, false)
                                }
                              >
                                {updatingRecordId === problem.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  "Reactivate"
                                )}
                              </Button>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground mb-3">Allergies</h3>
                    <div className="space-y-2">
                      {activeAllergies.length ? (
                        activeAllergies.map((allergy) => (
                          <div
                            key={allergy.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-border/60 px-3 py-2"
                          >
                            <div>
                              <p className="text-sm font-medium text-foreground">{allergy.allergen}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {allergy.reaction ?? "No reaction recorded"}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge
                                variant="outline"
                                className={
                                  allergy.severity === "severe"
                                    ? "bg-rose-50 text-rose-700 border-rose-200"
                                    : "bg-amber-50 text-amber-700 border-amber-200"
                                }
                              >
                                {allergy.severity ?? "Unknown"}
                              </Badge>
                              {canUpdateAllergy ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2 text-[11px]"
                                  disabled={updatingRecordId === allergy.id}
                                  onClick={() =>
                                    toggleClinicalRecord("allergy", allergy.id, true)
                                  }
                                >
                                  {updatingRecordId === allergy.id ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    "Deactivate"
                                  )}
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-muted-foreground">No known allergies.</p>
                      )}
                    </div>
                    {inactiveAllergies.length ? (
                      <div className="mt-4 space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Inactive allergies
                        </p>
                        {inactiveAllergies.map((allergy) => (
                          <div
                            key={allergy.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-border/40 bg-muted/20 px-3 py-2"
                          >
                            <p className="text-sm text-muted-foreground">{allergy.allergen}</p>
                            {canUpdateAllergy ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                disabled={updatingRecordId === allergy.id}
                                onClick={() =>
                                  toggleClinicalRecord("allergy", allergy.id, false)
                                }
                              >
                                {updatingRecordId === allergy.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  "Reactivate"
                                )}
                              </Button>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="lg:col-span-2">
                    <h3 className="text-sm font-semibold text-foreground mb-3">Recent Diagnoses</h3>
                    <div className="space-y-2">
                      {chart.diagnoses.length ? (
                        chart.diagnoses.slice(0, 8).map((diagnosis) => (
                          <div
                            key={diagnosis.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-border/60 px-3 py-2"
                          >
                            <div>
                              <p className="text-sm font-medium text-foreground">
                                {diagnosis.description}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {diagnosis.icdCode} - {formatDate(diagnosis.diagnosedAt)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {canAddDiagnosis ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 px-2 text-[11px]"
                                  onClick={() => {
                                    setEditingDiagnosis({
                                      id: diagnosis.id,
                                      visitId: diagnosis.visitId,
                                      icdCode: diagnosis.icdCode,
                                      description: diagnosis.description,
                                      isPrimary: diagnosis.isPrimary,
                                      isChronic: diagnosis.isChronic,
                                    });
                                    setRecordKind("diagnosis");
                                  }}
                                >
                                  <Pencil className="h-3 w-3" />
                                  Edit
                                </Button>
                              ) : null}
                              {diagnosis.isPrimary ? <Badge variant="outline">Primary</Badge> : null}
                              {diagnosis.isChronic ? (
                                <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                                  Chronic
                                </Badge>
                              ) : null}
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-muted-foreground">No diagnoses recorded.</p>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}

              {activeTab === "timeline" ? (
                <div className="space-y-3">
                  {chart.visits.length ? (
                    chart.visits.map((visit) => (
                      <div
                        key={visit.id}
                        className="flex gap-3 rounded-lg border border-border/60 p-3"
                      >
                        <div className="mt-1 h-2.5 w-2.5 rounded-full bg-brand-500 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <p className="text-sm font-medium text-foreground">
                              {visit.chiefComplaint ?? "General visit"}
                            </p>
                            <Badge variant="outline" className={statusTone(visit.status)}>
                              {visit.status}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-1">
                            {formatDateTime(visit.createdAt)} - visit {visit.id.slice(0, 8)}
                          </p>
                          {visit.notes ? (
                            <p className="text-xs text-muted-foreground mt-2">{visit.notes}</p>
                          ) : null}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">No visits recorded.</p>
                  )}
                </div>
              ) : null}

              {activeTab === "medications" ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Prescription history
                    </p>
                    <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      Print template
                      <select
                        value={printTemplate}
                        onChange={(event) =>
                          setPrintTemplate(event.target.value as PrescriptionTemplate)
                        }
                        className="h-8 rounded-lg border border-border bg-card px-2 text-xs text-foreground"
                      >
                        <option value="bilingual">Bilingual</option>
                        <option value="classic">Classic</option>
                        <option value="modern">Modern</option>
                        <option value="compact">Compact</option>
                      </select>
                    </label>
                  </div>
                  {chart.prescriptions.length ? (
                    chart.prescriptions.map((prescription) => (
                      <div key={prescription.id} className="rounded-lg border border-border/60 p-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="text-sm font-medium text-foreground">
                            Prescription {prescription.id.slice(0, 8)}
                          </p>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => void handlePrintPrescription(prescription.id)}
                              disabled={printingId === prescription.id}
                            >
                              <Printer className="mr-1 h-3.5 w-3.5" />
                              {printingId === prescription.id ? "Preparing..." : "Print"}
                            </Button>
                            <Badge variant="outline" className={statusTone(prescription.status)}>
                              {prescription.status}
                            </Badge>
                            <span className="text-[11px] text-muted-foreground">
                              {formatDate(prescription.prescribedAt)}
                            </span>
                          </div>
                        </div>
                        <div className="mt-2 space-y-1.5">
                          {prescription.items.length ? (
                            prescription.items.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-3 rounded-md bg-muted/40 px-2.5 py-1.5"
                              >
                                <div>
                                  <p className="text-xs font-medium text-foreground">
                                    {item.medicationName} - {item.dosage}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {item.frequency}
                                    {item.duration ? ` for ${item.duration}` : ""}
                                    {item.quantity ? ` - qty ${item.quantity}` : ""}
                                  </p>
                                </div>
                                {item.instructions ? (
                                  <span className="text-[11px] text-muted-foreground text-right">
                                    {item.instructions}
                                  </span>
                                ) : null}
                              </div>
                            ))
                          ) : (
                            <p className="text-xs text-muted-foreground">
                              No medication items on this prescription.
                            </p>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">No prescriptions recorded.</p>
                  )}
                </div>
              ) : null}

              {activeTab === "results" ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Verified results awaiting review
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Acknowledge each result after reviewing it. Acknowledged results leave
                        this queue.
                      </p>
                    </div>
                    <Badge variant="outline">
                      {chart.pendingLabResults.length} pending
                    </Badge>
                  </div>
                  {chart.pendingLabResults.length ? (
                    <div className="space-y-2">
                      {chart.pendingLabResults.map((result) => (
                        <div
                          key={result.id}
                          className="flex items-start justify-between gap-3 rounded-lg border border-border/60 px-3 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-medium text-foreground">
                                {result.testName}
                              </p>
                              <Badge
                                variant="outline"
                                className={
                                  result.flag === "critical"
                                    ? "bg-rose-50 text-rose-700 border-rose-200"
                                    : result.flag === "high" ||
                                        result.flag === "low" ||
                                        result.flag === "abnormal"
                                      ? "bg-amber-50 text-amber-700 border-amber-200"
                                      : result.flag === "normal"
                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                        : ""
                                }
                              >
                                {result.flag ?? "unknown"}
                              </Badge>
                              {result.priority === "stat" ? (
                                <Badge
                                  variant="outline"
                                  className="bg-rose-50 text-rose-700 border-rose-200"
                                >
                                  STAT
                                </Badge>
                              ) : null}
                            </div>
                            <p className="text-sm text-foreground mt-1">
                              {result.resultValue}
                              {result.resultUnit ? ` ${result.resultUnit}` : ""}
                            </p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              {result.orderNumber}
                              {result.referenceRange
                                ? ` - reference ${result.referenceRange}`
                                : ""}
                              {result.verifiedAt
                                ? ` - verified ${formatDateTime(result.verifiedAt)}`
                                : ""}
                            </p>
                          </div>
                          {canReviewLabResults ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs shrink-0"
                              disabled={acknowledgingResultId === result.id}
                              onClick={() => void acknowledgeResult(result.id)}
                            >
                              {acknowledgingResultId === result.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                "Acknowledge"
                              )}
                            </Button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No verified results are waiting to be acknowledged.
                    </p>
                  )}
                </div>
              ) : null}

              {activeTab === "vitals" ? (
                <div className="space-y-5">
                  {vitalSeries.length > 1 ? (
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={vitalSeries}>
                          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                          <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                          <YAxis tick={{ fontSize: 10 }} />
                          <Tooltip />
                          <Line type="monotone" dataKey="systolic" stroke="#2563eb" dot={false} name="Systolic" />
                          <Line type="monotone" dataKey="diastolic" stroke="#0ea5e9" dot={false} name="Diastolic" />
                          <Line type="monotone" dataKey="heartRate" stroke="#f43f5e" dot={false} name="Heart rate" />
                          <Line type="monotone" dataKey="oxygen" stroke="#10b981" dot={false} name="SpO2" />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Record at least two vitals readings to see the trend.
                    </p>
                  )}
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                          <th className="py-2 pr-3">Recorded</th>
                          <th className="py-2 pr-3">Temp</th>
                          <th className="py-2 pr-3">HR</th>
                          <th className="py-2 pr-3">RR</th>
                          <th className="py-2 pr-3">BP</th>
                          <th className="py-2 pr-3">SpO2</th>
                          <th className="py-2 pr-3">Pain</th>
                          <th className="py-2 pr-3">BMI</th>
                          <th className="py-2 pr-3">Weight</th>
                        </tr>
                      </thead>
                      <tbody>
                        {chart.vitals.length ? (
                          chart.vitals.map((vital) => (
                            <tr key={vital.id} className="border-b border-border/50 last:border-0">
                              <td className="py-2 pr-3 text-muted-foreground">
                                {formatDateTime(vital.recordedAt)}
                              </td>
                              <td className="py-2 pr-3">{vital.temperatureC ?? "-"}</td>
                              <td className="py-2 pr-3">{vital.heartRate ?? "-"}</td>
                              <td className="py-2 pr-3">{vital.respiratoryRate ?? "-"}</td>
                              <td className="py-2 pr-3">
                                {vital.bloodPressureSystolic ?? "-"}/{vital.bloodPressureDiastolic ?? "-"}
                              </td>
                              <td className="py-2 pr-3">{vital.oxygenSaturation ?? "-"}</td>
                              <td className="py-2 pr-3">{vital.painScore ?? "-"}</td>
                              <td className="py-2 pr-3">{vital.bmi ?? "-"}</td>
                              <td className="py-2 pr-3">{vital.weightKg ?? "-"}</td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={9} className="py-4 text-muted-foreground">
                              No vitals recorded.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              {activeTab === "notes" ? (
                <div className="space-y-3">
                  {chart.notes.length ? (
                    chart.notes.map((note) => (
                      <div key={note.id} className="rounded-lg border border-border/60 p-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="text-sm font-medium text-foreground">{note.title}</p>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline">{note.noteType}</Badge>
                            {note.isConfidential ? (
                              <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200">
                                Confidential
                              </Badge>
                            ) : null}
                            <span className="text-[11px] text-muted-foreground">
                              {formatDateTime(note.createdAt)}
                            </span>
                          </div>
                        </div>
                        <p className="text-xs text-muted-foreground mt-2 whitespace-pre-wrap">
                          {note.content}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">No clinical notes recorded.</p>
                  )}
                </div>
              ) : null}
            </div>
          </Card>
        </>
      ) : null}

      {recordKind && chart ? (
        <ClinicalRecordDialog
          patientId={chart.patient.id}
          patientName={chart.patient.name}
          visits={chart.visits.map((visit) => ({
            id: visit.id,
            createdAt: visit.createdAt,
            chiefComplaint: visit.chiefComplaint,
          }))}
          availableKinds={dialogKinds}
          initialKind={recordKind}
          editingDiagnosis={editingDiagnosis ?? undefined}
          onClose={() => {
            setRecordKind(null);
            setEditingDiagnosis(null);
          }}
          onSaved={refreshChart}
        />
      ) : null}

      <Dialog open={noteOpen} onOpenChange={setNoteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Clinical Note</DialogTitle>
            <DialogDescription>
              Add a note to a visit for {chart?.patient.name ?? "this patient"}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitNote} className="space-y-3">
            <div>
              <label htmlFor="note-visit" className="text-xs font-medium text-foreground">
                Visit
              </label>
              <select
                id="note-visit"
                name="visitId"
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                defaultValue={chart?.visits[0]?.id ?? ""}
                required
              >
                {chart?.visits.map((visit) => (
                  <option key={visit.id} value={visit.id}>
                    {formatDateTime(visit.createdAt)} - {visit.chiefComplaint ?? "General visit"}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="note-type" className="text-xs font-medium text-foreground">
                  Type
                </label>
                <select
                  id="note-type"
                  name="noteType"
                  className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
                  defaultValue="consultation"
                >
                  {NOTE_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs text-foreground">
                  <input type="checkbox" name="isConfidential" className="h-4 w-4" />
                  Confidential
                </label>
              </div>
            </div>
            <div>
              <label htmlFor="note-title" className="text-xs font-medium text-foreground">
                Title
              </label>
              <input
                id="note-title"
                name="title"
                required
                maxLength={200}
                className="mt-1 w-full h-9 rounded-md border border-border bg-card text-sm px-2"
              />
            </div>
            <div>
              <label htmlFor="note-content" className="text-xs font-medium text-foreground">
                Note
              </label>
              <textarea
                id="note-content"
                name="content"
                required
                rows={5}
                className="mt-1 w-full rounded-md border border-border bg-card text-sm px-2 py-2"
              />
            </div>
            {noteError ? <p className="text-xs text-rose-600">{noteError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNoteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving} className="bg-brand-600 hover:bg-brand-700">
                {isSaving ? "Saving..." : "Save Note"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
