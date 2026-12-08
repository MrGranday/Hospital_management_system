import { z } from "zod";

export const MODALITY_VALUES = [
  "X-Ray",
  "CT",
  "MRI",
  "Ultrasound",
  "Mammography",
  "Fluoroscopy",
  "Other",
] as const;

export const RADIOLOGY_STATUS_VALUES = [
  "ordered",
  "in_progress",
  "completed",
  "cancelled",
] as const;

export const RADIOLOGY_PRIORITY_VALUES = ["routine", "urgent", "stat"] as const;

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

export const radiologyOrderCreateSchema = z.object({
  patientId: z.string().uuid("Select a patient."),
  examName: z
    .string()
    .trim()
    .min(1, "Enter the exam name.")
    .max(120, "Use 120 characters or fewer."),
  modality: z.enum(MODALITY_VALUES),
  bodyPart: optionalText(80, "Use 80 characters or fewer."),
  priority: z.enum(RADIOLOGY_PRIORITY_VALUES),
  clinicalNote: optionalText(1000, "Use 1000 characters or fewer."),
});

export type RadiologyOrderCreateInput = z.infer<typeof radiologyOrderCreateSchema>;

export const radiologyOrderUpdateSchema = z
  .object({
    orderId: z.string().uuid("Select an imaging order."),
    version: z.coerce.number().int().min(1, "Unknown order version."),
    status: z.enum(["in_progress", "completed", "cancelled"]).optional(),
    report: optionalText(4000, "Use 4000 characters or fewer."),
  })
  .refine((value) => value.status !== undefined || (value.report ?? null) !== null, {
    message: "Choose a status or enter a report.",
  });

export type RadiologyOrderUpdateInput = z.infer<typeof radiologyOrderUpdateSchema>;

export const radiologyCatalogOrderCreateSchema = z.object({
  patientId: z.string().uuid("Select a patient."),
  examId: z.string().uuid("Select an imaging exam."),
  priority: z.enum(RADIOLOGY_PRIORITY_VALUES),
  clinicalNote: optionalText(1000, "Use 1000 characters or fewer."),
  scheduledAt: optionalText(40, "Use a valid schedule time."),
  visitId: z.string().uuid().nullish(),
});

export type RadiologyCatalogOrderCreateInput = z.infer<typeof radiologyCatalogOrderCreateSchema>;

export const radiologyReportSchema = z.object({
  orderId: z.string().uuid("Select an imaging order."),
  findings: z.string().trim().min(1, "Enter the findings.").max(4000, "Use 4000 characters or fewer."),
  impression: optionalText(2000, "Use 2000 characters or fewer."),
  finalize: z.boolean(),
  amendReason: optionalText(300, "Use 300 characters or fewer."),
});

export const radiologyStartSchema = z.object({
  orderId: z.string().uuid("Select an imaging order."),
  overrideReason: optionalText(300, "Use 300 characters or fewer."),
});

export const imagingExamSchema = z.object({
  code: z.string().trim().min(1, "Enter a code.").max(20, "Use 20 characters or fewer."),
  name: z.string().trim().min(1, "Enter a name.").max(120, "Use 120 characters or fewer."),
  modality: z.enum(MODALITY_VALUES),
  bodyPart: optionalText(80, "Use 80 characters or fewer."),
  prepInstructions: optionalText(1000, "Use 1000 characters or fewer."),
  priceMinor: z.coerce.number().int().min(0, "Price cannot be negative."),
});

