import { z } from "zod";

export const WARD_TYPE_VALUES = ["general", "private", "icu", "maternity", "pediatric"] as const;
export const ADMISSION_CONDITION_VALUES = [
  "stable",
  "observation",
  "serious",
  "critical",
] as const;
export const ARRIVAL_MODE_VALUES = [
  "walk_in",
  "ambulance",
  "referral",
  "police",
  "other",
] as const;
export const EMERGENCY_DISPOSITION_VALUES = [
  "admitted",
  "discharged",
  "referred",
  "died",
] as const;
export const DISCHARGE_TYPE_VALUES = [
  "routine",
  "against_advice",
  "transfer",
  "deceased",
] as const;
export const NURSING_TASK_TYPE_VALUES = [
  "vitals",
  "medication",
  "care",
  "observation",
  "other",
] as const;

function optionalText(max: number, message: string) {
  return z
    .union([z.string(), z.null(), z.undefined()])
    .transform((value) => {
      const trimmed = typeof value === "string" ? value.trim() : "";
      return trimmed === "" ? null : trimmed;
    })
    .refine((value) => value === null || value.length <= max, { message })
    .optional();
}

function optionalInt(min: number, max: number, low: string, high: string) {
  return z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? undefined : value),
    z.coerce.number().int().min(min, low).max(max, high).optional(),
  );
}

export const wardCreateSchema = z.object({
  name: z.string().trim().min(1, "Enter a ward name.").max(80, "Use 80 characters or fewer."),
  wardType: z.enum(WARD_TYPE_VALUES),
});

export type WardCreateInput = z.infer<typeof wardCreateSchema>;

export const bedCreateSchema = z.object({
  wardId: z.string().uuid("Select a ward."),
  bedNumber: z.string().trim().min(1, "Enter a bed number.").max(20, "Use 20 characters or fewer."),
  dailyPriceMinor: z.coerce.number().int().min(0, "Price cannot be negative.").default(0),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a three-letter currency code."),
});

export type BedCreateInput = z.infer<typeof bedCreateSchema>;

export const admissionCreateSchema = z.object({
  patientId: z.string().uuid("Select a patient."),
  bedId: z.string().uuid("Select an available bed."),
  diagnosis: z.string().trim().min(1, "Enter an admitting diagnosis.").max(500, "Use 500 characters or fewer."),
  condition: z.enum(ADMISSION_CONDITION_VALUES),
  expectedStayDays: optionalInt(0, 365, "Stay cannot be negative.", "Stay cannot exceed 365 days."),
  notes: optionalText(2000, "Use 2000 characters or fewer."),
});

export type AdmissionCreateInput = z.infer<typeof admissionCreateSchema>;

export const dischargeSchema = z.object({
  admissionId: z.string().uuid("Select an admission."),
  outcomeNotes: optionalText(2000, "Use 2000 characters or fewer."),
  dischargeSummary: optionalText(4000, "Use 4000 characters or fewer."),
  dischargeType: z.enum(DISCHARGE_TYPE_VALUES).default("routine"),
  overrideReason: optionalText(500, "Use 500 characters or fewer."),
});

export type DischargeInput = z.infer<typeof dischargeSchema>;

export const admissionTransferSchema = z.object({
  admissionId: z.string().uuid("Select an admission."),
  toBedId: z.string().uuid("Select an available bed."),
  reason: z.string().trim().min(1, "Enter a transfer reason.").max(500, "Use 500 characters or fewer."),
});

export type AdmissionTransferInput = z.infer<typeof admissionTransferSchema>;

export const emergencyCreateSchema = z.object({
  patientId: z.string().uuid("Select a patient."),
  arrivalMode: z.enum(ARRIVAL_MODE_VALUES),
  chiefComplaint: z.string().trim().min(1, "Enter the chief complaint.").max(500, "Use 500 characters or fewer."),
  triageLevel: z.coerce.number().int().min(1, "Triage level must be 1 to 5.").max(5, "Triage level must be 1 to 5."),
  temperatureC: optionalInt(20, 45, "Temperature is out of range.", "Temperature is out of range."),
  heartRate: optionalInt(20, 220, "Heart rate is out of range.", "Heart rate is out of range."),
  respiratoryRate: optionalInt(5, 60, "Respiratory rate is out of range.", "Respiratory rate is out of range."),
  bloodPressureSystolic: optionalInt(50, 300, "Systolic pressure is out of range.", "Systolic pressure is out of range."),
  bloodPressureDiastolic: optionalInt(20, 200, "Diastolic pressure is out of range.", "Diastolic pressure is out of range."),
  oxygenSaturation: optionalInt(50, 100, "Oxygen saturation is out of range.", "Oxygen saturation is out of range."),
  notes: optionalText(2000, "Use 2000 characters or fewer."),
});

export type EmergencyCreateInput = z.infer<typeof emergencyCreateSchema>;

export const emergencyDisposeSchema = z.object({
  caseId: z.string().uuid("Select an emergency case."),
  version: z.coerce.number().int().min(1),
  status: z.enum(EMERGENCY_DISPOSITION_VALUES),
  outcomeNotes: z.string().trim().min(1, "Enter the disposition note.").max(2000, "Use 2000 characters or fewer."),
});

export type EmergencyDisposeInput = z.infer<typeof emergencyDisposeSchema>;

export const emergencyAdmitSchema = z.object({
  caseId: z.string().uuid("Select an emergency case."),
  bedId: z.string().uuid("Select an available bed."),
  diagnosis: z.string().trim().min(1, "Enter an admitting diagnosis.").max(500, "Use 500 characters or fewer."),
  condition: z.enum(ADMISSION_CONDITION_VALUES),
  expectedStayDays: optionalInt(0, 365, "Stay cannot be negative.", "Stay cannot exceed 365 days."),
  notes: optionalText(2000, "Use 2000 characters or fewer."),
});

export type EmergencyAdmitInput = z.infer<typeof emergencyAdmitSchema>;

export const nursingTaskCreateSchema = z.object({
  admissionId: z.string().uuid("Select an admitted patient."),
  title: z.string().trim().min(1, "Enter a task title.").max(200, "Use 200 characters or fewer."),
  taskType: z.enum(NURSING_TASK_TYPE_VALUES),
  dueAt: optionalText(40, "Due time is too long."),
  notes: optionalText(1000, "Use 1000 characters or fewer."),
});

export type NursingTaskCreateInput = z.infer<typeof nursingTaskCreateSchema>;

export const nursingTaskCompleteSchema = z.object({
  taskId: z.string().uuid("Select a task."),
  version: z.coerce.number().int().min(1),
});

function optionalDecimal(min: number, max: number, message: string) {
  return z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? undefined : value),
    z.coerce.number().min(min, message).max(max, message).optional(),
  );
}

export const inpatientVitalsSchema = z.object({
  admissionId: z.string().uuid("Select an admitted patient."),
  temperatureC: optionalDecimal(20, 45, "Temperature is out of range."),
  heartRate: optionalInt(20, 220, "Heart rate is out of range.", "Heart rate is out of range."),
  respiratoryRate: optionalInt(5, 60, "Respiratory rate is out of range.", "Respiratory rate is out of range."),
  bloodPressureSystolic: optionalInt(50, 300, "Systolic pressure is out of range.", "Systolic pressure is out of range."),
  bloodPressureDiastolic: optionalInt(20, 200, "Diastolic pressure is out of range.", "Diastolic pressure is out of range."),
  oxygenSaturation: optionalInt(50, 100, "Oxygen saturation is out of range.", "Oxygen saturation is out of range."),
  weightKg: optionalDecimal(0, 500, "Weight is out of range."),
  heightCm: optionalDecimal(0, 300, "Height is out of range."),
  notes: optionalText(1000, "Use 1000 characters or fewer."),
});

export type InpatientVitalsInput = z.infer<typeof inpatientVitalsSchema>;

export const MEDICATION_ROUTE_VALUES = [
  "oral",
  "iv",
  "im",
  "sc",
  "topical",
  "inhalation",
  "rectal",
  "other",
] as const;
export const MEDICATION_OUTCOME_VALUES = ["administered", "held", "refused"] as const;
export const NURSING_SHIFT_VALUES = ["morning", "evening", "night"] as const;

export const medicationScheduleSchema = z.object({
  admissionId: z.string().uuid("Select an admitted patient."),
  medicineName: z.string().trim().min(1, "Enter the medicine name.").max(200, "Use 200 characters or fewer."),
  dose: z.string().trim().min(1, "Enter the dose.").max(100, "Use 100 characters or fewer."),
  route: z.enum(MEDICATION_ROUTE_VALUES),
  scheduledAt: z.string().trim().min(1, "Enter the scheduled time."),
  notes: optionalText(1000, "Use 1000 characters or fewer."),
});

export type MedicationScheduleInput = z.infer<typeof medicationScheduleSchema>;

export const medicationAdministerSchema = z.object({
  administrationId: z.string().uuid("Select a medication dose."),
  status: z.enum(MEDICATION_OUTCOME_VALUES),
  notes: optionalText(1000, "Use 1000 characters or fewer."),
});

export type MedicationAdministerInput = z.infer<typeof medicationAdministerSchema>;

export const nursingHandoverSchema = z.object({
  shift: z.enum(NURSING_SHIFT_VALUES),
  summary: z.string().trim().min(1, "Enter a handover summary.").max(4000, "Use 4000 characters or fewer."),
  pendingItems: optionalText(2000, "Use 2000 characters or fewer."),
});

export type NursingHandoverInput = z.infer<typeof nursingHandoverSchema>;
