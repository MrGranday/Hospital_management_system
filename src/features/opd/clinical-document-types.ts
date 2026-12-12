import type { ClinicalDocumentPrintInput } from "@/lib/clinical-document-print";
import type { ClinicalDocumentType } from "@/lib/opd/clinical-documents";

export type ClinicalDocumentUi = {
  id: string;
  patientId: string;
  visitId: string | null;
  providerId: string;
  providerName: string;
  type: ClinicalDocumentType;
  number: string;
  status: "issued" | "cancelled";
  issueDate: string;
  validFrom: string | null;
  validUntil: string | null;
  diagnosis: string | null;
  clinicalSummary: string | null;
  recommendations: string | null;
  restDays: number | null;
  fitStatus: "fit" | "unfit" | "fit_with_restrictions" | null;
  referredTo: string | null;
  referredSpecialty: string | null;
  referralUrgency: "routine" | "urgent" | "emergency" | null;
  notes: string | null;
  providerLicense: string | null;
  issuedAt: string;
  printedAt: string | null;
  printCount: number;
};

export type ClinicalDocumentListResult =
  | {
      ok: true;
      documents: ClinicalDocumentUi[];
      canCreate: boolean;
      canPrint: boolean;
    }
  | { ok: false; error: string };

export type ClinicalDocumentCreateResult =
  | { ok: true; document: ClinicalDocumentUi }
  | { ok: false; error: string };

export type ClinicalDocumentPrintResult =
  | { ok: true; data: ClinicalDocumentPrintInput }
  | { ok: false; error: string };

export type ClinicalDocumentPrintTrackResult =
  | { ok: true; printCount: number }
  | { ok: false; error: string };
