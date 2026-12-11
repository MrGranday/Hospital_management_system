"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { PrescriptionPrintInput } from "@/lib/prescription-print";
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
  medicineId: string | null;
};

export type PatientAllergyUi = {
  id: string;
  allergen: string;
  reaction: string | null;
  severity: string | null;
};

const optionalUuid = z
  .union([z.string().uuid("Select a valid record."), z.literal(""), z.null(), z.undefined()])
  .transform((value) => (value ? value : null))
  .optional();

const prescriptionItemUiSchema = z.object({
  medicationName: z.string().trim().min(1, "Select a medication.").max(200, "Use 200 characters or fewer."),
  genericName: z.string().trim().max(200, "Use 200 characters or fewer.").optional(),
  itemId: optionalUuid,
  medicineId: optionalUuid,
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
  substitutionAllowed: z.boolean().optional(),
  items: z.array(prescriptionItemUiSchema).min(1, "Add at least one medication."),
});

export type CreatePrescriptionUiInput = z.input<typeof createPrescriptionUiSchema>;

export async function listPrescriptionMedicationsForUi() {
  try {
    await requirePermission("opd:visit:read");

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
      medicineId: row.medicine_id ?? null,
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
    const context = await requirePermission("opd:visit:read");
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

export async function getPrescriptionPrintDataAction(input: {
  prescriptionId: string;
}): Promise<
  | { ok: true; data: PrescriptionPrintInput }
  | { ok: false; error: string }
> {
  const parsed = z
    .object({ prescriptionId: z.string().uuid("Select a valid prescription.") })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Select a valid prescription." };
  }

  try {
    const context = await requirePermission("opd:visit:read");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: prescription, error: prescriptionError } = await supabase
      .from("prescriptions")
      .select("id, patient_id, provider_id, prescribed_at, valid_until, notes")
      .eq("hospital_id", context.hospitalId)
      .eq("id", parsed.data.prescriptionId)
      .is("deleted_at", null)
      .maybeSingle();

    if (prescriptionError) {
      return { ok: false, error: "Could not load the prescription. Try again." };
    }
    if (!prescription) {
      return { ok: false, error: "Prescription not found." };
    }

    const [patientResult, providerResult, hospitalResult, settingsResult, itemsResult, allergiesResult] =
      await Promise.all([
        supabase
          .from("patients")
          .select("full_name, mrn, sex, date_of_birth, phone")
          .eq("hospital_id", context.hospitalId)
          .eq("id", prescription.patient_id)
          .is("deleted_at", null)
          .maybeSingle(),
        supabase
          .from("profiles")
          .select("full_name")
          .eq("hospital_id", context.hospitalId)
          .eq("user_id", prescription.provider_id)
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
        supabase
          .from("prescription_items")
          .select("medication_name, dosage, frequency, duration, quantity, instructions")
          .eq("hospital_id", context.hospitalId)
          .eq("prescription_id", prescription.id)
          .order("created_at"),
        supabase
          .from("allergies")
          .select("allergen, reaction, severity")
          .eq("hospital_id", context.hospitalId)
          .eq("patient_id", prescription.patient_id)
          .eq("is_active", true)
          .is("deleted_at", null)
          .order("recorded_at", { ascending: false }),
      ]);

    if (
      patientResult.error ||
      providerResult.error ||
      hospitalResult.error ||
      settingsResult.error ||
      itemsResult.error ||
      allergiesResult.error
    ) {
      return { ok: false, error: "Could not prepare the prescription for printing." };
    }

    const patient = patientResult.data;
    const provider = providerResult.data;
    const hospital = hospitalResult.data;
    if (!patient || !provider || !hospital) {
      return { ok: false, error: "Prescription details are incomplete." };
    }

    const logoPath = settingsResult.data?.logo_path ?? "";
    const logoUrl = /^(?:https?:\/\/|\/(?!\/))/i.test(logoPath) ? logoPath : null;

    return {
      ok: true,
      data: {
        number: `RX-${prescription.id.slice(0, 8).toUpperCase()}`,
        date: prescription.prescribed_at,
        validUntil: prescription.valid_until,
        notes: prescription.notes,
        hospital: {
          name: hospital.name,
          address: hospital.address,
          phone: hospital.phone,
          logoUrl,
        },
        doctor: { name: provider.full_name },
        patient: {
          name: patient.full_name,
          mrn: patient.mrn,
          age: ageFromDateOfBirth(patient.date_of_birth),
          sex: patient.sex,
          phone: patient.phone,
        },
        items: (itemsResult.data ?? []).map((item) => ({
          name: item.medication_name,
          dosage: item.dosage,
          frequency: item.frequency,
          duration: item.duration,
          quantity: item.quantity,
          instructions: item.instructions,
        })),
        allergies: (allergiesResult.data ?? []).map((allergy) => ({
          allergen: allergy.allergen,
          reaction: allergy.reaction,
          severity: allergy.severity,
        })),
      },
    };
  } catch {
    return { ok: false, error: "You do not have permission to print prescriptions." };
  }
}

export async function createPrescriptionForUi(input: CreatePrescriptionUiInput) {
  try {
    const context = await requirePermission("opd:prescription:create");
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
      p_substitution_allowed: parsed.data.substitutionAllowed ?? false,
      p_items: parsed.data.items.map((item) => ({
        medication_name: item.medicationName,
        generic_name: item.genericName || undefined,
        item_id: item.itemId ?? undefined,
        medicine_id: item.medicineId ?? undefined,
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
