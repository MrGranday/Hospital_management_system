"use server";

import { z } from "zod";

import type {
  ClinicalDocumentListResult,
  ClinicalDocumentPrintResult,
  ClinicalDocumentUi,
} from "@/features/opd/clinical-document-types";
import type { ClinicalDocumentPrintInput } from "@/lib/clinical-document-print";
import type { ClinicalDocumentType } from "@/lib/opd/clinical-documents";
import {
  hasPermission,
  requirePermission,
} from "@/server/auth/require-permission";
import { getAuthContext } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server";

type ClinicalDocumentListRow = {
  id: string;
  patient_id: string;
  visit_id: string | null;
  provider_id: string;
  provider_name: string;
  document_type: string;
  document_number: string;
  status: string;
  issue_date: string;
  valid_from: string | null;
  valid_until: string | null;
  diagnosis: string | null;
  clinical_summary: string | null;
  recommendations: string | null;
  rest_days: number | null;
  fit_status: string | null;
  referred_to: string | null;
  referred_specialty: string | null;
  referral_urgency: string | null;
  notes: string | null;
  provider_license: string | null;
  issued_at: string;
  printed_at: string | null;
  print_count: number;
};

type ClinicalDocumentPrintRow = Omit<ClinicalDocumentListRow, "provider_name">;

function normalizeType(value: string): ClinicalDocumentType {
  if (value === "sick_leave" || value === "referral") return value;
  return "medical_certificate";
}

function normalizeStatus(value: string): "issued" | "cancelled" {
  return value === "cancelled" ? "cancelled" : "issued";
}

function normalizeFitStatus(
  value: string | null,
): "fit" | "unfit" | "fit_with_restrictions" | null {
  if (value === "fit" || value === "unfit" || value === "fit_with_restrictions") {
    return value;
  }
  return null;
}

function normalizeUrgency(
  value: string | null,
): "routine" | "urgent" | "emergency" | null {
  if (value === "routine" || value === "urgent" || value === "emergency") {
    return value;
  }
  return null;
}

function mapDocument(row: ClinicalDocumentListRow): ClinicalDocumentUi {
  return {
    id: row.id,
    patientId: row.patient_id,
    visitId: row.visit_id,
    providerId: row.provider_id,
    providerName: row.provider_name,
    type: normalizeType(row.document_type),
    number: row.document_number,
    status: normalizeStatus(row.status),
    issueDate: row.issue_date,
    validFrom: row.valid_from,
    validUntil: row.valid_until,
    diagnosis: row.diagnosis,
    clinicalSummary: row.clinical_summary,
    recommendations: row.recommendations,
    restDays: row.rest_days,
    fitStatus: normalizeFitStatus(row.fit_status),
    referredTo: row.referred_to,
    referredSpecialty: row.referred_specialty,
    referralUrgency: normalizeUrgency(row.referral_urgency),
    notes: row.notes,
    providerLicense: row.provider_license,
    issuedAt: row.issued_at,
    printedAt: row.printed_at,
    printCount: row.print_count,
  };
}

function ageFromDateOfBirth(value: string | null): number | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - date.getFullYear();
  const monthDifference = today.getMonth() - date.getMonth();
  if (monthDifference < 0 || (monthDifference === 0 && today.getDate() < date.getDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

const listInputSchema = z.object({
  patientId: z.string().uuid("Select a valid patient."),
  visitId: z
    .string()
    .uuid("Select a valid visit.")
    .optional()
    .or(z.literal(""))
    .transform((value) => (value ? value : undefined)),
  limit: z.number().int().min(1).max(200).optional(),
});

export async function listClinicalDocumentsForUi(input: {
  patientId: string;
  visitId?: string;
  limit?: number;
}): Promise<ClinicalDocumentListResult> {
  const parsed = listInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Select a valid patient.",
    };
  }

  try {
    const context = await getAuthContext();
    if (!context) {
      return { ok: false, error: "You do not have permission to view clinical documents." };
    }

    const canCreate = hasPermission(context, "opd:certificate:create");
    const canPrint = hasPermission(context, "opd:certificate:print");
    if (!canCreate && !canPrint) {
      return { ok: false, error: "You do not have permission to view clinical documents." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("list_clinical_documents", {
      p_patient_id: parsed.data.patientId,
      p_visit_id: parsed.data.visitId,
      p_limit: parsed.data.limit ?? 100,
    });

    if (error) {
      return { ok: false, error: "Could not load clinical documents. Try again." };
    }

    const documents = ((data ?? []) as ClinicalDocumentListRow[]).map(mapDocument);
    return { ok: true, documents, canCreate, canPrint };
  } catch {
    return { ok: false, error: "You do not have permission to view clinical documents." };
  }
}

const printInputSchema = z.object({
  documentId: z.string().uuid("Select a valid document."),
});

export async function getClinicalDocumentPrintDataAction(input: {
  documentId: string;
}): Promise<ClinicalDocumentPrintResult> {
  const parsed = printInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Select a valid document.",
    };
  }

  try {
    const context = await requirePermission("opd:certificate:print");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: document, error: documentError } = await supabase
      .from("clinical_documents")
      .select(
        "id, patient_id, provider_id, document_type, document_number, status, issue_date, valid_from, valid_until, diagnosis, clinical_summary, recommendations, rest_days, fit_status, referred_to, referred_specialty, referral_urgency, notes, provider_license, issued_at, printed_at, print_count",
      )
      .eq("hospital_id", context.hospitalId)
      .eq("id", parsed.data.documentId)
      .maybeSingle();

    if (documentError) {
      return { ok: false, error: "Could not load the document. Try again." };
    }
    if (!document) {
      return { ok: false, error: "Document not found." };
    }
    if (document.status === "cancelled") {
      return { ok: false, error: "This document was cancelled and cannot be printed." };
    }

    const [patientResult, providerResult, hospitalResult, settingsResult] =
      await Promise.all([
        supabase
          .from("patients")
          .select("full_name, mrn, sex, date_of_birth, phone")
          .eq("hospital_id", context.hospitalId)
          .eq("id", document.patient_id)
          .is("deleted_at", null)
          .maybeSingle(),
        supabase
          .from("profiles")
          .select("full_name")
          .eq("hospital_id", context.hospitalId)
          .eq("user_id", document.provider_id)
          .maybeSingle(),
        supabase
          .from("hospitals")
          .select("name, address, phone")
          .eq("id", context.hospitalId)
          .maybeSingle(),
        supabase
          .from("hospital_settings")
          .select("logo_path")
          .eq("hospital_id", context.hospitalId)
          .maybeSingle(),
      ]);

    if (
      patientResult.error ||
      providerResult.error ||
      hospitalResult.error ||
      settingsResult.error
    ) {
      return { ok: false, error: "Could not prepare the document for printing." };
    }

    const patient = patientResult.data;
    const provider = providerResult.data;
    const hospital = hospitalResult.data;
    if (!patient || !provider || !hospital) {
      return { ok: false, error: "Document details are incomplete." };
    }

    const logoPath = settingsResult.data?.logo_path ?? "";
    const logoUrl = /^(?:https?:\/\/|\/(?!\/))/i.test(logoPath) ? logoPath : null;
    const documentRow = document as ClinicalDocumentPrintRow;

    const data: ClinicalDocumentPrintInput = {
      number: documentRow.document_number,
      type: normalizeType(documentRow.document_type),
      issueDate: documentRow.issue_date,
      validFrom: documentRow.valid_from,
      validUntil: documentRow.valid_until,
      diagnosis: documentRow.diagnosis,
      clinicalSummary: documentRow.clinical_summary,
      recommendations: documentRow.recommendations,
      restDays: documentRow.rest_days,
      fitStatus: normalizeFitStatus(documentRow.fit_status),
      referredTo: documentRow.referred_to,
      referredSpecialty: documentRow.referred_specialty,
      referralUrgency: normalizeUrgency(documentRow.referral_urgency),
      notes: documentRow.notes,
      hospital: {
        name: hospital.name,
        address: hospital.address,
        phone: hospital.phone,
        logoUrl,
      },
      doctor: {
        name: provider.full_name,
        licenseNumber: documentRow.provider_license,
      },
      patient: {
        name: patient.full_name,
        mrn: patient.mrn,
        age: ageFromDateOfBirth(patient.date_of_birth),
        sex: patient.sex,
        phone: patient.phone,
      },
    };

    return { ok: true, data };
  } catch {
    return { ok: false, error: "You do not have permission to print clinical documents." };
  }
}
