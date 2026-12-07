"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type PrescriptionMedicationOption = {
  id: string;
  name: string;
  genericName: string;
  strength: string;
  dosageForm: string;
  unit: string;
  requiresPrescription: boolean;
  isControlled: boolean;
};

export type PatientAllergyUi = {
  id: string;
  allergen: string;
  reaction: string | null;
  severity: string | null;
};

const prescriptionItemUiSchema = z.object({
  medicationName: z.string().trim().min(1, "Select a medication.").max(200, "Use 200 characters or fewer."),
  genericName: z.string().trim().max(200, "Use 200 characters or fewer.").optional(),
  dosage: z.string().trim().min(1, "Enter a dosage.").max(200, "Use 200 characters or fewer."),
  frequency: z.string().trim().min(1, "Select a frequency.").max(80, "Use 80 characters or fewer."),
  duration: z.string().trim().max(80, "Use 80 characters or fewer.").optional(),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1.").max(100000, "Quantity is too large."),
  refills: z.coerce.number().int().min(0, "Refills cannot be negative.").max(100, "Refills are too high.").optional(),
  instructions: z.string().trim().max(500, "Use 500 characters or fewer.").optional(),
});

const createPrescriptionUiSchema = z.object({
  patientId: z.string().uuid("Select a valid patient."),
  providerId: z.string().uuid("Select a valid provider."),
  visitId: z.string().uuid().optional(),
  notes: z.string().trim().max(1000, "Use 1000 characters or fewer.").optional(),
  allowAllergyOverride: z.boolean().optional(),
  items: z.array(prescriptionItemUiSchema).min(1, "Add at least one medication."),
});

export type CreatePrescriptionUiInput = z.input<typeof createPrescriptionUiSchema>;

export async function listPrescriptionMedicationsForUi() {
  try {
    await requirePermission("emr:read");

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("list_prescription_medications", { p_limit: 500 });

    if (error) {
      return { ok: false as const, error: "Could not load medications. Try again." };
    }

    const medications: PrescriptionMedicationOption[] = (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      genericName: row.generic_name ?? "",
      strength: row.strength ?? "",
      dosageForm: row.dosage_form ?? "",
      unit: row.unit,
      requiresPrescription: row.requires_prescription,
      isControlled: row.is_controlled,
    }));

    return { ok: true as const, medications };
  } catch {
    return { ok: false as const, error: "You do not have permission to view medications." };
  }
}

export async function listPatientAllergiesForUi(input: { patientId: string }) {
  const parsed = z.object({ patientId: z.string().uuid("Select a valid patient.") }).safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Select a valid patient." };
  }

  try {
    const context = await requirePermission("emr:read");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("allergies")
      .select("id, allergen, reaction, severity")
      .eq("hospital_id", context.hospitalId)
      .eq("patient_id", parsed.data.patientId)
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("recorded_at", { ascending: false });

    if (error) {
      return { ok: false as const, error: "Could not load allergies. Try again." };
    }

    const allergies: PatientAllergyUi[] = (data ?? []).map((row) => ({
      id: row.id,
      allergen: row.allergen,
      reaction: row.reaction,
      severity: row.severity,
    }));

    return { ok: true as const, allergies };
  } catch {
    return { ok: false as const, error: "You do not have permission to view allergies." };
  }
}

export async function createPrescriptionForUi(input: CreatePrescriptionUiInput) {
  try {
    const context = await requirePermission("prescriptions:create");
    if (!context.hospitalId) {
      return { ok: false as const, error: "No hospital is associated with this account." };
    }

    const parsed = createPrescriptionUiSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the prescription details." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("create_prescription_with_items", {
      p_patient_id: parsed.data.patientId,
      p_provider_id: parsed.data.providerId,
      p_visit_id: parsed.data.visitId ?? undefined,
      p_notes: parsed.data.notes || undefined,
      p_allow_allergy_override: parsed.data.allowAllergyOverride ?? false,
      p_items: parsed.data.items.map((item) => ({
        medication_name: item.medicationName,
        generic_name: item.genericName || undefined,
        dosage: item.dosage,
        frequency: item.frequency,
        duration: item.duration || undefined,
        quantity: item.quantity,
        refills: item.refills ?? 0,
        instructions: item.instructions || undefined,
      })),
    });

    if (error) {
      const message = error.message || "Could not create the prescription.";
      const conflict = message.match(/allergy_conflict:([^\n]+)/)?.[1]?.trim();
      if (conflict) {
        return {
          ok: false as const,
          error: `Allergy conflict with ${conflict}. Confirm the override to prescribe anyway.`,
          allergyConflict: conflict,
        };
      }
      return { ok: false as const, error: message };
    }

    revalidatePath("/pharmacy");
    revalidatePath(`/patients/${parsed.data.patientId}`);
    return { ok: true as const, prescriptionId: data };
  } catch {
    return { ok: false as const, error: "You do not have permission to create prescriptions." };
  }
}
