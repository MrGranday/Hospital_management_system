"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { isValidIsoDate, todayInTimeZone } from "@/lib/time/hospital-time";

import {
  cancelAppointmentAndBill,
  checkInAppointment,
  createAppointmentWithVisitAndBill,
  registerPatient,
  rescheduleAppointment,
  searchPatients,
  updatePatient,
  type PatientRow,
} from "@/server/hospital/reception";

export async function searchPatientsAction(query: string): Promise<PatientRow[]> {
  return searchPatients(query);
}

export async function registerPatientAction(formData: FormData) {
  const schema = z.object({
    fullName: z.string().trim().min(2, "Enter patient name.").max(120),
    fatherName: z.string().trim().max(120).default(""),
    phone: z.string().trim().max(30).default(""),
    ageYears: z.coerce.number().int().min(0).max(150),
    sex: z.enum(["male", "female"]),
    address: z.string().trim().max(200).default(""),
  });

  const parsed = schema.safeParse({
    fullName: formData.get("fullName"),
    fatherName: formData.get("fatherName") ?? "",
    phone: formData.get("phone") ?? "",
    ageYears: formData.get("ageYears"),
    sex: formData.get("sex"),
    address: formData.get("address") ?? "",
  });

  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid patient." };
  }

  const res = await registerPatient(parsed.data);
  if (res.ok) {
    revalidatePath("/app/patients");
    revalidatePath("/app/appointments");
  }
  return res;
}

export async function updatePatientAction(formData: FormData) {
  const schema = z.object({
    patientId: z.string().uuid("Unknown patient."),
    fullName: z.string().trim().min(2, "Enter patient name.").max(120),
    fatherName: z.string().trim().max(120).default(""),
    phone: z.string().trim().max(30).default(""),
    ageYears: z.coerce.number().int().min(0).max(150),
    sex: z.enum(["male", "female"]),
    address: z.string().trim().max(200).default(""),
  });

  const parsed = schema.safeParse({
    patientId: formData.get("patientId"),
    fullName: formData.get("fullName"),
    fatherName: formData.get("fatherName") ?? "",
    phone: formData.get("phone") ?? "",
    ageYears: formData.get("ageYears"),
    sex: formData.get("sex"),
    address: formData.get("address") ?? "",
  });

  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid patient." };
  }

  const res = await updatePatient(parsed.data);
  if (res.ok) {
    revalidatePath("/app/patients");
    revalidatePath("/app/appointments");
    revalidatePath("/app/opd");
  }
  return res;
}

export async function createAppointmentAction(formData: FormData) {
  const schema = z.object({
    patientId: z.string().uuid("Select a patient."),
    departmentId: z.string().uuid("Select a department."),
    doctorId: z.string().uuid("Select a doctor."),
    visitType: z.enum(["opd", "emergency"]).default("opd"),
    appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date."),
  });

  const parsed = schema.safeParse({
    patientId: formData.get("patientId"),
    departmentId: formData.get("departmentId"),
    doctorId: formData.get("doctorId"),
    visitType: formData.get("visitType") || "opd",
    appointmentDate: formData.get("appointmentDate") || todayInTimeZone(),
  });

  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Check appointment fields.",
    };
  }
  if (!isValidIsoDate(parsed.data.appointmentDate)) {
    return { ok: false as const, error: "Pick a valid date." };
  }

  const res = await createAppointmentWithVisitAndBill(parsed.data);
  if (res.ok) {
    revalidatePath("/app/appointments");
    revalidatePath("/app/cashier");
    revalidatePath("/app/opd");
  }
  return res;
}

export async function checkInAppointmentAction(appointmentId: string) {
  const res = await checkInAppointment(appointmentId);
  if (res.ok) {
    revalidatePath("/app/appointments");
    revalidatePath("/app/opd");
  }
  return res;
}

export async function rescheduleAppointmentAction(appointmentId: string, appointmentDate: string) {
  if (!isValidIsoDate(appointmentDate)) {
    return { ok: false as const, error: "Pick a valid appointment date." };
  }
  const res = await rescheduleAppointment(appointmentId, appointmentDate);
  if (res.ok) {
    revalidatePath("/app/appointments");
    revalidatePath("/app/opd");
  }
  return res;
}

export async function cancelAppointmentAction(appointmentId: string, reason: string) {
  const res = await cancelAppointmentAndBill(appointmentId, reason);
  if (res.ok) {
    revalidatePath("/app/appointments");
    revalidatePath("/app/cashier");
  }
  return res;
}
