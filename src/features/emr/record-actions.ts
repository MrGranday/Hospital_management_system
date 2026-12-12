"use server";

import { z } from "zod";

import {
  allergyCreateSchema,
  diagnosisCreateSchema,
  problemCreateSchema,
} from "@/lib/emr/schema";
import { requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type ClinicalRecordMutationResult =
  | { ok: true }
  | { ok: false; error: string };

const createRecordSchema = z.discriminatedUnion("recordType", [
  z.object({
    recordType: z.literal("diagnosis"),
    ...diagnosisCreateSchema.omit({ providerId: true }).shape,
  }),
  z.object({
    recordType: z.literal("allergy"),
    ...allergyCreateSchema.shape,
  }),
  z.object({
    recordType: z.literal("problem"),
    ...problemCreateSchema.shape,
  }),
]);

export async function createClinicalRecordAction(
  input: unknown,
): Promise<ClinicalRecordMutationResult> {
  const parsed = createRecordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details." };
  }

  const permission =
    parsed.data.recordType === "allergy"
      ? "reception:allergy:create"
      : "opd:diagnosis:create";

  try {
    const context = await requirePermission(permission);
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: patient, error: patientError } = await supabase
      .from("patients")
      .select("id")
      .eq("hospital_id", context.hospitalId)
      .eq("id", parsed.data.patientId)
      .is("deleted_at", null)
      .maybeSingle();

    if (patientError || !patient) {
      return { ok: false, error: "Select a valid patient." };
    }

    if (parsed.data.recordType === "diagnosis") {
      if (parsed.data.visitId) {
        const { data: visit, error: visitError } = await supabase
          .from("visits")
          .select("id")
          .eq("hospital_id", context.hospitalId)
          .eq("patient_id", parsed.data.patientId)
          .eq("id", parsed.data.visitId)
          .is("deleted_at", null)
          .maybeSingle();
        if (visitError || !visit) {
          return { ok: false, error: "Select a valid visit for this patient." };
        }
      }

      const { error } = await supabase.from("diagnoses").insert({
        hospital_id: context.hospitalId,
        patient_id: parsed.data.patientId,
        visit_id: parsed.data.visitId ?? undefined,
        provider_id: context.userId,
        icd_code: parsed.data.icdCode,
        description: parsed.data.description,
        is_primary: parsed.data.isPrimary,
        is_chronic: parsed.data.isChronic,
        created_by: context.userId,
        updated_by: context.userId,
      });
      if (error) return { ok: false, error: "Could not save the diagnosis. Try again." };
      return { ok: true };
    }

    if (parsed.data.recordType === "allergy") {
      const { error } = await supabase.from("allergies").insert({
        hospital_id: context.hospitalId,
        patient_id: parsed.data.patientId,
        allergen: parsed.data.allergen,
        reaction: parsed.data.reaction,
        severity: parsed.data.severity ?? undefined,
        is_active: parsed.data.isActive,
        recorded_by: context.userId,
      });
      if (error) return { ok: false, error: "Could not save the allergy. Try again." };
      return { ok: true };
    }

    const { error } = await supabase.from("problems").insert({
      hospital_id: context.hospitalId,
      patient_id: parsed.data.patientId,
      condition: parsed.data.condition,
      icd_code: parsed.data.icdCode,
      is_active: parsed.data.isActive,
      onset_date: parsed.data.onsetDate ?? undefined,
      resolved_date: parsed.data.resolvedDate ?? undefined,
      recorded_by: context.userId,
    });
    if (error) return { ok: false, error: "Could not save the problem. Try again." };
    return { ok: true };
  } catch {
    return { ok: false, error: "You do not have permission to change EMR records." };
  }
}

const updateDiagnosisSchema = z.object({
  id: z.string().uuid("Select a valid diagnosis."),
  patientId: z.string().uuid("Select a valid patient."),
  visitId: z.string().uuid().optional(),
  icdCode: z.string().trim().min(1, "Enter an ICD code.").max(20, "Use 20 characters or fewer."),
  description: z
    .string()
    .trim()
    .min(1, "Enter a description.")
    .max(500, "Use 500 characters or fewer."),
  isPrimary: z.boolean().default(false),
  isChronic: z.boolean().default(false),
});

export async function updateDiagnosisForUiAction(
  input: unknown,
): Promise<ClinicalRecordMutationResult> {
  const parsed = updateDiagnosisSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the diagnosis details." };
  }

  try {
    const context = await requirePermission("opd:diagnosis:create");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    if (parsed.data.visitId) {
      const { data: visit, error: visitError } = await supabase
        .from("visits")
        .select("id")
        .eq("hospital_id", context.hospitalId)
        .eq("patient_id", parsed.data.patientId)
        .eq("id", parsed.data.visitId)
        .is("deleted_at", null)
        .maybeSingle();
      if (visitError || !visit) {
        return { ok: false, error: "Select a valid visit for this patient." };
      }
    }

    const { data, error } = await supabase
      .from("diagnoses")
      .update({
        visit_id: parsed.data.visitId ?? null,
        icd_code: parsed.data.icdCode,
        description: parsed.data.description,
        is_primary: parsed.data.isPrimary,
        is_chronic: parsed.data.isChronic,
        updated_by: context.userId,
      })
      .eq("hospital_id", context.hospitalId)
      .eq("patient_id", parsed.data.patientId)
      .eq("id", parsed.data.id)
      .is("deleted_at", null)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      return { ok: false, error: "Could not update the diagnosis. Try again." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "You do not have permission to change EMR records." };
  }
}

const setActiveSchema = z.object({
  recordType: z.enum(["allergy", "problem"]),
  id: z.string().uuid("Select a valid record."),
  isActive: z.boolean(),
});

export async function setClinicalRecordActiveAction(
  input: unknown,
): Promise<ClinicalRecordMutationResult> {
  const parsed = setActiveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Select a valid record." };
  }

  const permission =
    parsed.data.recordType === "allergy"
      ? "reception:allergy:update"
      : "opd:diagnosis:create";

  try {
    const context = await requirePermission(permission);
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const now = new Date().toISOString();

    if (parsed.data.recordType === "allergy") {
      const { error } = await supabase
        .from("allergies")
        .update({ is_active: parsed.data.isActive, updated_at: now })
        .eq("hospital_id", context.hospitalId)
        .eq("id", parsed.data.id)
        .is("deleted_at", null);
      if (error) return { ok: false, error: "Could not update the allergy. Try again." };
      return { ok: true };
    }

    const { error } = await supabase
      .from("problems")
      .update({
        is_active: parsed.data.isActive,
        resolved_date: parsed.data.isActive ? null : now.slice(0, 10),
        updated_at: now,
      })
      .eq("hospital_id", context.hospitalId)
      .eq("id", parsed.data.id)
      .is("deleted_at", null);
    if (error) return { ok: false, error: "Could not update the problem. Try again." };
    return { ok: true };
  } catch {
    return { ok: false, error: "You do not have permission to change EMR records." };
  }
}
