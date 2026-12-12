"use client";

import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ClipboardList,
  Loader2,
  Plus,
  Save,
  ShieldAlert,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  createClinicalRecordAction,
  updateDiagnosisForUiAction,
} from "@/features/emr/record-actions";
import { useAppStore } from "@/store/app-store";

export type ClinicalRecordKind = "diagnosis" | "allergy" | "problem";

export type DiagnosisRecordDraft = {
  id: string;
  visitId: string | null;
  icdCode: string;
  description: string;
  isPrimary: boolean;
  isChronic: boolean;
};

const KIND_INFO: Record<
  ClinicalRecordKind,
  { label: string; description: string; icon: typeof ClipboardList }
> = {
  diagnosis: {
    label: "Diagnosis",
    description: "Record a confirmed diagnosis for this patient.",
    icon: ClipboardList,
  },
  allergy: {
    label: "Allergy",
    description: "Record an allergy or clinical alert.",
    icon: ShieldAlert,
  },
  problem: {
    label: "Problem",
    description: "Add an ongoing or resolved problem to the chart.",
    icon: AlertTriangle,
  },
};

type VisitOption = {
  id: string;
  createdAt: string;
  chiefComplaint: string | null;
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function defaultForm(kind: ClinicalRecordKind) {
  return {
    kind,
    visitId: "",
    icdCode: "",
    description: "",
    isPrimary: false,
    isChronic: false,
    allergen: "",
    reaction: "",
    severity: "",
    condition: "",
    isActive: true,
    onsetDate: "",
  };
}

export function ClinicalRecordDialog({
  patientId,
  patientName,
  visits,
  availableKinds,
  initialKind,
  editingDiagnosis,
  onClose,
  onSaved,
}: {
  patientId: string;
  patientName: string;
  visits: VisitOption[];
  availableKinds: ClinicalRecordKind[];
  initialKind: ClinicalRecordKind;
  editingDiagnosis?: DiagnosisRecordDraft;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { pushToast } = useAppStore();
  const [form, setForm] = useState(() => {
    const base = defaultForm(initialKind);
    if (!editingDiagnosis) return base;
    return {
      ...base,
      kind: "diagnosis" as const,
      visitId: editingDiagnosis.visitId ?? "",
      icdCode: editingDiagnosis.icdCode,
      description: editingDiagnosis.description,
      isPrimary: editingDiagnosis.isPrimary,
      isChronic: editingDiagnosis.isChronic,
    };
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const isEditing = Boolean(editingDiagnosis);

  const update = <K extends keyof ReturnType<typeof defaultForm>>(
    field: K,
    value: ReturnType<typeof defaultForm>[K],
  ) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;

    setPending(true);
    setError("");

    const result = editingDiagnosis
      ? await updateDiagnosisForUiAction({
          id: editingDiagnosis.id,
          patientId,
          visitId: form.visitId || undefined,
          icdCode: form.icdCode,
          description: form.description,
          isPrimary: form.isPrimary,
          isChronic: form.isChronic,
        })
      : form.kind === "diagnosis"
        ? await createClinicalRecordAction({
            recordType: "diagnosis",
            patientId,
            visitId: form.visitId || undefined,
            icdCode: form.icdCode,
            description: form.description,
            isPrimary: form.isPrimary,
            isChronic: form.isChronic,
          })
        : form.kind === "allergy"
          ? await createClinicalRecordAction({
              recordType: "allergy",
              patientId,
              allergen: form.allergen,
              reaction: form.reaction || undefined,
              severity: form.severity || undefined,
              isActive: true,
            })
          : await createClinicalRecordAction({
              recordType: "problem",
              patientId,
              condition: form.condition,
              icdCode: form.icdCode || undefined,
              isActive: form.isActive,
              onsetDate: form.onsetDate || undefined,
            });

    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    pushToast({
      title: isEditing ? "Diagnosis updated" : `${KIND_INFO[form.kind].label} saved`,
      description: isEditing
        ? `Changes saved to ${patientName}'s chart.`
        : `Added to ${patientName}'s chart.`,
      variant: "success",
    });
    onSaved();
    onClose();
  };

  const kind = KIND_INFO[form.kind];
  const KindIcon = kind.icon;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KindIcon className="h-4 w-4 text-brand-600" />
            {isEditing ? "Edit diagnosis" : "Add clinical record"}
          </DialogTitle>
          <DialogDescription>
            {patientName} —{" "}
            {isEditing ? "Update the diagnosis and visit linkage." : kind.description}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {availableKinds.length > 1 ? (
            <div className="flex flex-wrap gap-2">
              {availableKinds.map((option) => (
                <Button
                  key={option}
                  type="button"
                  size="sm"
                  variant={form.kind === option ? "default" : "outline"}
                  className="h-8"
                  onClick={() => {
                    update("kind", option);
                    setError("");
                  }}
                  disabled={pending}
                >
                  {KIND_INFO[option].label}
                </Button>
              ))}
            </div>
          ) : (
            <Badge variant="outline" className="w-fit">
              {kind.label}
            </Badge>
          )}

          {form.kind === "diagnosis" ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="record-description">Diagnosis</Label>
                <Input
                  id="record-description"
                  value={form.description}
                  onChange={(event) => update("description", event.target.value)}
                  placeholder="Confirmed diagnosis"
                  maxLength={500}
                  disabled={pending}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="record-icd">ICD code</Label>
                  <Input
                    id="record-icd"
                    value={form.icdCode}
                    onChange={(event) => update("icdCode", event.target.value)}
                    placeholder="e.g. J06.9"
                    maxLength={20}
                    disabled={pending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="record-visit">Visit</Label>
                  <select
                    id="record-visit"
                    value={form.visitId}
                    onChange={(event) => update("visitId", event.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    disabled={pending}
                  >
                    <option value="">No specific visit</option>
                    {visits.map((visit) => (
                      <option key={visit.id} value={visit.id}>
                        {formatDate(visit.createdAt)} —{" "}
                        {visit.chiefComplaint ?? "General visit"}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.isPrimary}
                    onChange={(event) => update("isPrimary", event.target.checked)}
                    disabled={pending}
                  />
                  Primary diagnosis
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.isChronic}
                    onChange={(event) => update("isChronic", event.target.checked)}
                    disabled={pending}
                  />
                  Chronic
                </label>
              </div>
            </>
          ) : null}

          {form.kind === "allergy" ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="record-allergen">Allergen</Label>
                <Input
                  id="record-allergen"
                  value={form.allergen}
                  onChange={(event) => update("allergen", event.target.value)}
                  placeholder="e.g. Penicillin"
                  maxLength={200}
                  disabled={pending}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="record-reaction">Reaction</Label>
                  <Textarea
                    id="record-reaction"
                    rows={2}
                    value={form.reaction}
                    onChange={(event) => update("reaction", event.target.value)}
                    placeholder="Rash, swelling, anaphylaxis…"
                    maxLength={500}
                    disabled={pending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="record-severity">Severity</Label>
                  <select
                    id="record-severity"
                    value={form.severity}
                    onChange={(event) => update("severity", event.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    disabled={pending}
                  >
                    <option value="">Unknown</option>
                    <option value="mild">Mild</option>
                    <option value="moderate">Moderate</option>
                    <option value="severe">Severe</option>
                  </select>
                </div>
              </div>
            </>
          ) : null}

          {form.kind === "problem" ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="record-condition">Problem</Label>
                <Input
                  id="record-condition"
                  value={form.condition}
                  onChange={(event) => update("condition", event.target.value)}
                  placeholder="e.g. Hypertension"
                  maxLength={200}
                  disabled={pending}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="record-problem-icd">ICD code</Label>
                  <Input
                    id="record-problem-icd"
                    value={form.icdCode}
                    onChange={(event) => update("icdCode", event.target.value)}
                    placeholder="Optional"
                    maxLength={20}
                    disabled={pending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="record-onset">Onset date</Label>
                  <Input
                    id="record-onset"
                    type="date"
                    value={form.onsetDate}
                    onChange={(event) => update("onsetDate", event.target.value)}
                    disabled={pending}
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) => update("isActive", event.target.checked)}
                  disabled={pending}
                />
                Active problem
              </label>
            </>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isEditing ? (
                <Save className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {isEditing ? "Save changes" : `Save ${kind.label.toLowerCase()}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
