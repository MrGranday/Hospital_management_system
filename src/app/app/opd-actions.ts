"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  addPatientAllergy,
  createLabOrderWithBill,
  createPrescriptionWithBill,
  getOpdVisitDetail,
  requestAdmission,
  saveAdmissionDischargeNote,
  saveCheckup,
} from "@/server/hospital/opd";

export async function loadOpdVisitAction(visitId: string) {
  return getOpdVisitDetail(visitId);
}

export async function saveCheckupAction(formData: FormData) {
  const schema = z.object({
    visitId: z.string().uuid(),
    complaint: z.string().trim().max(1000).default(""),
    history: z.string().trim().max(2000).default(""),
    examination: z.string().trim().max(1000).default(""),
    diagnosis: z.string().trim().max(1000).default(""),
    plan: z.string().trim().max(1000).default(""),
    bp: z.string().trim().max(40).default(""),
    pulse: z.string().trim().max(40).default(""),
    temperature: z.string().trim().max(40).default(""),
    weight: z.string().trim().max(40).default(""),
    followUpDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$|^$/, "Invalid follow-up date.")
      .default(""),
  });
  const parsed = schema.safeParse({
    visitId: formData.get("visitId"),
    complaint: formData.get("complaint") ?? "",
    history: formData.get("history") ?? "",
    examination: formData.get("examination") ?? "",
    diagnosis: formData.get("diagnosis") ?? "",
    plan: formData.get("plan") ?? "",
    bp: formData.get("bp") ?? "",
    pulse: formData.get("pulse") ?? "",
    temperature: formData.get("temperature") ?? "",
    weight: formData.get("weight") ?? "",
    followUpDate: formData.get("followUpDate") ?? "",
  });
  if (!parsed.success) return { ok: false as const, error: "Invalid checkup data." };

  const res = await saveCheckup(parsed.data);
  if (res.ok) revalidatePath("/app/opd");
  return res;
}

export async function addAllergyAction(patientId: string, allergy: string, note = "") {
  if (!allergy.trim()) return { ok: false as const, error: "Enter allergy name." };
  const res = await addPatientAllergy({ patientId, allergy: allergy.trim(), note });
  if (res.ok) revalidatePath("/app/opd");
  return res;
}

export async function requestAdmissionAction(visitId: string) {
  if (!visitId) return { ok: false as const, error: "Select a patient visit first." };
  const res = await requestAdmission(visitId);
  if (res.ok) {
    revalidatePath("/app/opd");
    revalidatePath("/app/ipd");
  }
  return res;
}

export async function saveAdmissionDischargeNoteAction(admissionId: string, note: string) {
  if (!admissionId) return { ok: false as const, error: "Admission not found." };
  const res = await saveAdmissionDischargeNote(admissionId, note);
  if (res.ok) {
    revalidatePath("/app/opd");
    revalidatePath("/app/ipd");
  }
  return res;
}

export async function submitPrescriptionAction(input: {
  visitId: string;
  patientId: string;
  items: Array<{
    medicineId: string | null;
    medicineName: string;
    dose: string;
    frequency: string;
    days: number;
    quantity: number;
    instruction: string;
  }>;
}) {
  const res = await createPrescriptionWithBill(input);
  if (res.ok) {
    revalidatePath("/app/opd");
    revalidatePath("/app/cashier");
    revalidatePath("/app/pharmacy");
  }
  return res;
}

export async function submitLabOrderAction(input: {
  visitId: string;
  patientId: string;
  testIds: string[];
}) {
  const res = await createLabOrderWithBill(input);
  if (res.ok) {
    revalidatePath("/app/opd");
    revalidatePath("/app/cashier");
    revalidatePath("/app/lab");
  }
  return res;
}
