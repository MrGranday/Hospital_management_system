"use server";

import { z } from "zod";

import type {
  ClinicalDocumentCreateResult,
  ClinicalDocumentPrintTrackResult,
  ClinicalDocumentUi,
} from "@/features/opd/clinical-document-types";
import {
  clinicalDocumentCreateSchema,
  type ClinicalDocumentType,
} from "@/lib/opd/clinical-documents";
import { requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

const NOT_AUTHORIZED = "You do not have permission to issue clinical documents.";

type ClinicalDocumentRow = {
  id: string;
  patient_id: string;
  visit_id: string | null;
  provider_id: string;
  document_type: ClinicalDocumentType;
  document_number: string;
  status: "issued" | "cancelled";
  issue_date: string;
  valid_from: string | null;
  valid_until: string | null;
  diagnosis: string | null;
  clinical_summary: string | null;
  recommendations: string | null;
  rest_days: number | null;
  fit_status: "fit" | "unfit" | "fit_with_restrictions" | null;
  referred_to: string | null;
  referred_specialty: string | null;
  referral_urgency: "routine" | "urgent" | "emergency" | null;
  notes: string | null;
  provider_license: string | null;
  issued_at: string;
  printed_at: string | null;
  print_count: number;
};

function createError(message: string): string {
  if (message.includes("not_authorized")) return NOT_AUTHORIZED;
  if (message.includes("invalid_patient")) return "Select a valid patient.";
  if (message.includes("invalid_visit")) return "Select a valid visit for this patient.";
  if (message.includes("invalid_document_type")) return "Select a valid document type.";
  if (message.includes("missing_clinical_content")) {
    return "Enter a diagnosis or clinical summary.";
  }
  if (message.includes("invalid_referral_target")) {
    return "Enter a referral facility or specialty.";
  }
  if (message.includes("invalid_date_range")) {
    return "Valid-until must be on or after valid-from.";
  }
  return "Could not issue the document. Try again.";
}

function mapDocument(row: ClinicalDocumentRow, providerName: string): ClinicalDocumentUi {
  return {
    id: row.id,
    patientId: row.patient_id,
    visitId: row.visit_id,
    providerId: row.provider_id,
    providerName,
    type: row.document_type,
    number: row.document_number,
    status: row.status,
    issueDate: row.issue_date,
    validFrom: row.valid_from,
    validUntil: row.valid_until,
    diagnosis: row.diagnosis,
    clinicalSummary: row.clinical_summary,
    recommendations: row.recommendations,
    restDays: row.rest_days,
    fitStatus: row.fit_status,
    referredTo: row.referred_to,
    referredSpecialty: row.referred_specialty,
    referralUrgency: row.referral_urgency,
    notes: row.notes,
    providerLicense: row.provider_license,
    issuedAt: row.issued_at,
    printedAt: row.printed_at,
    printCount: row.print_count,
  };
}

export async function createClinicalDocumentAction(
  input: unknown,
): Promise<ClinicalDocumentCreateResult> {
  const parsed = clinicalDocumentCreateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check the document details.",
    };
  }

  try {
    const context = await requirePermission("opd:certificate:create");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_clinical_document", {
      p_patient_id: parsed.data.patientId,
      p_visit_id: parsed.data.visitId,
      p_document_type: parsed.data.documentType,
      p_issue_date: parsed.data.issueDate,
      p_valid_from: parsed.data.validFrom,
      p_valid_until: parsed.data.validUntil,
      p_diagnosis: parsed.data.diagnosis,
      p_clinical_summary: parsed.data.clinicalSummary,
      p_recommendations: parsed.data.recommendations,
      p_rest_days: parsed.data.restDays,
      p_fit_status: parsed.data.fitStatus,
      p_referred_to: parsed.data.referredTo,
      p_referred_specialty: parsed.data.referredSpecialty,
      p_referral_urgency: parsed.data.referralUrgency,
      p_notes: parsed.data.notes,
      p_provider_license: parsed.data.providerLicense,
    });

    if (error || !data) {
      return {
        ok: false,
        error: createError(error?.message ?? ""),
      };
    }

    return {
      ok: true,
      document: mapDocument(data as ClinicalDocumentRow, context.fullName),
    };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

const printTrackSchema = z.object({
  documentId: z.string().uuid("Select a valid document."),
});

export async function markClinicalDocumentPrintedAction(
  input: unknown,
): Promise<ClinicalDocumentPrintTrackResult> {
  const parsed = printTrackSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Select a valid document.",
    };
  }

  try {
    await requirePermission("opd:certificate:print");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("mark_clinical_document_printed", {
      p_document_id: parsed.data.documentId,
    });

    if (error || !data) {
      return {
        ok: false,
        error: "The document was printed but its print count could not be updated.",
      };
    }

    return { ok: true, printCount: data.print_count };
  } catch {
    return {
      ok: false,
      error: "You do not have permission to print clinical documents.",
    };
  }
}
