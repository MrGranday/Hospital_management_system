"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  FileText,
  Loader2,
  Plus,
  Printer,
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
  createClinicalDocumentAction,
  markClinicalDocumentPrintedAction,
} from "@/features/opd/actions";
import type { ClinicalDocumentUi } from "@/features/opd/clinical-document-types";
import {
  getClinicalDocumentPrintDataAction,
  listClinicalDocumentsForUi,
} from "@/features/opd/ui-actions";
import type { OpdVisitUi } from "@/features/visits/opd-types";
import { printClinicalDocument } from "@/lib/print";
import {
  clinicalDocumentTypeLabel,
  clinicalDocumentTypeLabels,
  type ClinicalDocumentType,
} from "@/lib/opd/clinical-documents";
import { useAppStore } from "@/store/app-store";

const TYPE_OPTIONS = Object.entries(clinicalDocumentTypeLabels) as [
  ClinicalDocumentType,
  string,
][];

function todayInput(): string {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const parsed = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function defaultForm() {
  return {
    documentType: "medical_certificate" as ClinicalDocumentType,
    issueDate: todayInput(),
    validFrom: "",
    validUntil: "",
    diagnosis: "",
    clinicalSummary: "",
    recommendations: "",
    restDays: "",
    fitStatus: "",
    referredTo: "",
    referredSpecialty: "",
    referralUrgency: "routine",
    notes: "",
    providerLicense: "",
  };
}

export function ClinicalDocumentsDialog({
  visit,
  canCreate,
  canPrint,
  onClose,
}: {
  visit: OpdVisitUi;
  canCreate: boolean;
  canPrint: boolean;
  onClose: () => void;
}) {
  const { pushToast, logActivity } = useAppStore();
  const [documents, setDocuments] = useState<ClinicalDocumentUi[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [printingId, setPrintingId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [form, setForm] = useState(defaultForm);

  useEffect(() => {
    let active = true;

    listClinicalDocumentsForUi({
      patientId: visit.patientId,
      visitId: visit.id,
    })
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setDocuments(result.documents);
          setError(null);
        } else {
          setDocuments([]);
          setError(result.error);
        }
      })
      .catch(() => {
        if (!active) return;
        setDocuments([]);
        setError("Could not load clinical documents. Try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [visit.id, visit.patientId, refreshKey]);

  const update = (field: keyof ReturnType<typeof defaultForm>, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || !canCreate) return;

    setPending(true);
    setError(null);
    const result = await createClinicalDocumentAction({
      patientId: visit.patientId,
      visitId: visit.id,
      documentType: form.documentType,
      issueDate: form.issueDate || undefined,
      validFrom: form.validFrom || undefined,
      validUntil: form.validUntil || undefined,
      diagnosis: form.diagnosis || undefined,
      clinicalSummary: form.clinicalSummary || undefined,
      recommendations: form.recommendations || undefined,
      restDays: form.restDays === "" ? undefined : Number(form.restDays),
      fitStatus: form.fitStatus || undefined,
      referredTo: form.referredTo || undefined,
      referredSpecialty: form.referredSpecialty || undefined,
      referralUrgency: form.referralUrgency || undefined,
      notes: form.notes || undefined,
      providerLicense: form.providerLicense || undefined,
    });
    setPending(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    pushToast({
      title: "Document issued",
      description: `${result.document.number} · ${visit.patientName}`,
      variant: "success",
    });
    logActivity({
      action: "Issued clinical document",
      category: "opd",
      details: `${clinicalDocumentTypeLabel(result.document.type)} ${result.document.number} for ${visit.patientName} (${visit.mrn})`,
    });
    setForm(defaultForm());
    setRefreshKey((value) => value + 1);
  };

  const handlePrint = async (document: ClinicalDocumentUi) => {
    if (printingId) return;
    setPrintingId(document.id);
    setError(null);

    const result = await getClinicalDocumentPrintDataAction({ documentId: document.id });
    if (!result.ok) {
      setError(result.error);
      setPrintingId(null);
      return;
    }

    printClinicalDocument(result.data);
    const tracked = await markClinicalDocumentPrintedAction({ documentId: document.id });
    setPrintingId(null);

    if (tracked.ok) {
      setRefreshKey((value) => value + 1);
    } else {
      pushToast({
        title: "Printed with a warning",
        description: tracked.error,
        variant: "danger",
      });
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Certificates and referrals</DialogTitle>
          <DialogDescription>
            {visit.patientName} ({visit.mrn}) · Issue a printable medical certificate,
            sick leave certificate, or referral letter.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">Issued documents</h3>
              <Badge variant="outline" className="text-[10px]">
                {documents?.length ?? 0} total
              </Badge>
            </div>

            <div className="max-h-56 overflow-y-auto rounded-lg border border-border/60">
              {loading ? (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  Loading documents…
                </p>
              ) : documents && documents.length > 0 ? (
                <div className="divide-y divide-border/60">
                  {documents.map((document) => (
                    <div
                      key={document.id}
                      className="flex items-start justify-between gap-3 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-brand-600" />
                          <p className="text-sm font-medium text-foreground">
                            {clinicalDocumentTypeLabel(document.type)}
                          </p>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {document.number}
                          </span>
                          {document.status === "cancelled" ? (
                            <Badge variant="outline" className="text-[10px] text-destructive">
                              Cancelled
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          Issued {formatDate(document.issueDate)} · {document.providerName}
                          {document.printCount > 0
                            ? ` · printed ${document.printCount} time${document.printCount === 1 ? "" : "s"}`
                            : ""}
                        </p>
                      </div>
                      {canPrint ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 shrink-0"
                          disabled={Boolean(printingId)}
                          onClick={() => handlePrint(document)}
                        >
                          {printingId === document.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Printer className="h-3.5 w-3.5" />
                          )}
                          Print
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  No certificates or referrals issued for this patient yet.
                </p>
              )}
            </div>
          </section>

          {error ? (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          ) : null}

          {canCreate ? (
            <form onSubmit={handleCreate} className="space-y-4" noValidate>
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-brand-600" />
                <h3 className="text-sm font-semibold text-foreground">Issue new document</h3>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="document-type">Document type</Label>
                  <select
                    id="document-type"
                    value={form.documentType}
                    onChange={(event) =>
                      update("documentType", event.target.value as ClinicalDocumentType)
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    disabled={pending}
                  >
                    {TYPE_OPTIONS.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="issue-date">Issue date</Label>
                  <Input
                    id="issue-date"
                    type="date"
                    value={form.issueDate}
                    onChange={(event) => update("issueDate", event.target.value)}
                    disabled={pending}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="diagnosis">Diagnosis</Label>
                  <Input
                    id="diagnosis"
                    value={form.diagnosis}
                    onChange={(event) => update("diagnosis", event.target.value)}
                    placeholder="Primary diagnosis or reason"
                    maxLength={500}
                    disabled={pending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="provider-license">Doctor license number</Label>
                  <Input
                    id="provider-license"
                    value={form.providerLicense}
                    onChange={(event) => update("providerLicense", event.target.value)}
                    placeholder="Printed beside the signature"
                    maxLength={120}
                    disabled={pending}
                  />
                </div>
              </div>
              <p className="-mt-2 text-[11px] text-muted-foreground">
                Enter a diagnosis or a clinical summary; at least one is required.
              </p>

              <div className="space-y-1.5">
                <Label htmlFor="clinical-summary">Clinical summary</Label>
                <Textarea
                  id="clinical-summary"
                  rows={3}
                  value={form.clinicalSummary}
                  onChange={(event) => update("clinicalSummary", event.target.value)}
                  placeholder="Examination findings and clinical context"
                  maxLength={4000}
                  disabled={pending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="recommendations">Recommendations</Label>
                <Textarea
                  id="recommendations"
                  rows={2}
                  value={form.recommendations}
                  onChange={(event) => update("recommendations", event.target.value)}
                  placeholder="Treatment advice, restrictions, or follow-up"
                  maxLength={2000}
                  disabled={pending}
                />
              </div>

              {form.documentType === "sick_leave" ? (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="rest-days">Rest days</Label>
                    <Input
                      id="rest-days"
                      type="number"
                      min={0}
                      max={365}
                      value={form.restDays}
                      onChange={(event) => update("restDays", event.target.value)}
                      disabled={pending}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="valid-from">Valid from</Label>
                    <Input
                      id="valid-from"
                      type="date"
                      value={form.validFrom}
                      onChange={(event) => update("validFrom", event.target.value)}
                      disabled={pending}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="valid-until">Valid until</Label>
                    <Input
                      id="valid-until"
                      type="date"
                      value={form.validUntil}
                      onChange={(event) => update("validUntil", event.target.value)}
                      disabled={pending}
                    />
                  </div>
                </div>
              ) : null}

              {form.documentType === "referral" ? (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="referred-to">Refer to facility</Label>
                    <Input
                      id="referred-to"
                      value={form.referredTo}
                      onChange={(event) => update("referredTo", event.target.value)}
                      placeholder="Hospital or clinic"
                      maxLength={300}
                      disabled={pending}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="referred-specialty">Specialty</Label>
                    <Input
                      id="referred-specialty"
                      value={form.referredSpecialty}
                      onChange={(event) => update("referredSpecialty", event.target.value)}
                      placeholder="Cardiology, surgery…"
                      maxLength={300}
                      disabled={pending}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="referral-urgency">Urgency</Label>
                    <select
                      id="referral-urgency"
                      value={form.referralUrgency}
                      onChange={(event) => update("referralUrgency", event.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                      disabled={pending}
                    >
                      <option value="routine">Routine</option>
                      <option value="urgent">Urgent</option>
                      <option value="emergency">Emergency</option>
                    </select>
                  </div>
                </div>
              ) : null}

              {form.documentType !== "referral" ? (
                <div className="space-y-1.5 sm:max-w-xs">
                  <Label htmlFor="fit-status">Fitness for work</Label>
                  <select
                    id="fit-status"
                    value={form.fitStatus}
                    onChange={(event) => update("fitStatus", event.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    disabled={pending}
                  >
                    <option value="">Not stated</option>
                    <option value="fit">Fit for work</option>
                    <option value="unfit">Unfit for work</option>
                    <option value="fit_with_restrictions">Fit with restrictions</option>
                  </select>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="document-notes">Notes</Label>
                <Textarea
                  id="document-notes"
                  rows={2}
                  value={form.notes}
                  onChange={(event) => update("notes", event.target.value)}
                  placeholder="Optional additional instructions"
                  maxLength={2000}
                  disabled={pending}
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
                  Close
                </Button>
                <Button type="submit" disabled={pending}>
                  {pending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                  {pending ? "Issuing…" : "Issue document"}
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <p className="rounded-lg border border-border/60 bg-accent/30 p-3 text-sm text-muted-foreground">
              You can view and print issued documents, but you do not have permission to
              create new ones.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
