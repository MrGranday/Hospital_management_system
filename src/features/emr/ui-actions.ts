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

const createPrescriptionUiSchema = z.object({
  patientId: z.string().uuid("Select a valid patient."),
  providerId: z.string().uuid("Select a valid provider."),
  visitId: z.string().uuid().optional(),
  medicationName: z.string().trim().min(1, "Select a medication.").max(200, "Use 200 characters or fewer."),
  dosage: z.string().trim().min(1, "Enter a dosage.").max(200, "Use 200 characters or fewer."),
  frequency: z.string().trim().min(1, "Select a frequency.").max(80, "Use 80 characters or fewer."),
  duration: z.string().trim().max(80, "Use 80 characters or fewer.").optional(),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1.").max(100000, "Quantity is too large."),
  refills: z.coerce.number().int().min(0, "Refills cannot be negative.").max(100, "Refills are too high.").optional(),
  instructions: z.string().trim().max(500, "Use 500 characters or fewer.").optional(),
  notes: z.string().trim().max(1000, "Use 1000 characters or fewer.").optional(),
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
    const { data, error } = await supabase.rpc("create_prescription_with_item", {
      p_patient_id: parsed.data.patientId,
      p_provider_id: parsed.data.providerId,
      p_visit_id: parsed.data.visitId ?? undefined,
      p_medication_name: parsed.data.medicationName,
      p_dosage: parsed.data.dosage,
      p_frequency: parsed.data.frequency,
      p_duration: parsed.data.duration || undefined,
      p_quantity: parsed.data.quantity,
      p_refills: parsed.data.refills ?? 0,
      p_instructions: parsed.data.instructions || undefined,
      p_notes: parsed.data.notes || undefined,
    });

    if (error) {
      return { ok: false as const, error: error.message || "Could not create the prescription." };
    }

    revalidatePath("/pharmacy");
    revalidatePath(`/patients/${parsed.data.patientId}`);
    return { ok: true as const, prescriptionId: data };
  } catch {
    return { ok: false as const, error: "You do not have permission to create prescriptions." };
  }
}
