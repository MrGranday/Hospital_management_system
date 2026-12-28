import { z } from "zod";

export const CLINICAL_DOCUMENT_TYPES = [
  "medical_certificate",
  "sick_leave",
  "referral",
] as const;

export type ClinicalDocumentType = (typeof CLINICAL_DOCUMENT_TYPES)[number];

export const FIT_STATUSES = ["fit", "unfit", "fit_with_restrictions"] as const;
export const REFERRAL_URGENCIES = ["routine", "urgent", "emergency"] as const;

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .or(z.literal(""))
    .or(z.null())
    .transform((value) => (value ? value : undefined));

const optionalDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.")
  .optional()
  .or(z.literal(""))
  .or(z.null())
  .transform((value) => (value ? value : undefined));

const optionalRestDays = z.preprocess(
  (value) => {
    if (value === "" || value === null || value === undefined) return undefined;
    return typeof value === "number" ? value : Number(value);
  },
  z.number().int("Use a whole number of days.").min(0).max(365).optional(),
);

export const clinicalDocumentCreateSchema = z
  .object({
    patientId: z.string().uuid("Select a valid patient."),
    visitId: z
      .string()
      .uuid("Select a valid visit.")
      .optional()
      .or(z.literal(""))
      .transform((value) => (value ? value : undefined)),
    documentType: z.enum(CLINICAL_DOCUMENT_TYPES, "Select a document type."),
    issueDate: optionalDate,
    validFrom: optionalDate,
    validUntil: optionalDate,
    diagnosis: optionalText(500, "Use 500 characters or fewer for the diagnosis."),
    clinicalSummary: optionalText(
      4000,
      "Use 4,000 characters or fewer for the clinical summary.",
    ),
    recommendations: optionalText(
      2000,
      "Use 2,000 characters or fewer for the recommendations.",
    ),
    restDays: optionalRestDays,
    fitStatus: z
      .enum(FIT_STATUSES, "Select a valid fitness status.")
      .optional()
      .or(z.literal(""))
      .or(z.null())
      .transform((value) => (value ? value : undefined)),
    referredTo: optionalText(300, "Use 300 characters or fewer for the referral target."),
    referredSpecialty: optionalText(
      300,
      "Use 300 characters or fewer for the specialty.",
    ),
    referralUrgency: z
      .enum(REFERRAL_URGENCIES, "Select a valid urgency.")
      .optional()
      .or(z.literal(""))
      .or(z.null())
      .transform((value) => (value ? value : undefined)),
    notes: optionalText(2000, "Use 2,000 characters or fewer for notes."),
    providerLicense: optionalText(
      120,
      "Use 120 characters or fewer for the license number.",
    ),
  })
  .superRefine((value, ctx) => {
    if (!value.diagnosis && !value.clinicalSummary) {
      ctx.addIssue({
        code: "custom",
        path: ["diagnosis"],
        message: "Enter a diagnosis or clinical summary.",
      });
    }

    if (value.documentType === "referral" && !value.referredTo && !value.referredSpecialty) {
      ctx.addIssue({
        code: "custom",
        path: ["referredTo"],
        message: "Enter a referral facility or specialty.",
      });
    }

    if (
      value.documentType === "sick_leave" &&
      value.restDays === undefined &&
      !value.validUntil
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["restDays"],
        message: "Enter the number of rest days or a valid-until date.",
      });
    }

    if (value.validFrom && value.validUntil && value.validUntil < value.validFrom) {
      ctx.addIssue({
        code: "custom",
        path: ["validUntil"],
        message: "Valid-until must be on or after valid-from.",
      });
    }
  });

export type ClinicalDocumentCreateInput = z.infer<typeof clinicalDocumentCreateSchema>;

export const clinicalDocumentTypeLabels: Record<ClinicalDocumentType, string> = {
  medical_certificate: "Medical certificate",
  sick_leave: "Sick leave certificate",
  referral: "Referral letter",
};

export function clinicalDocumentTypeLabel(type: string): string {
  return (
    clinicalDocumentTypeLabels[type as ClinicalDocumentType] ?? "Clinical document"
  );
}
