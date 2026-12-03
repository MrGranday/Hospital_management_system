import { z } from "zod";

export const hospitalProfileSchema = z.object({
  name: z.string().trim().min(1, "Enter the hospital name.").max(120),
  address: z.string().trim().max(240, "Use 240 characters or fewer.").optional().default(""),
  phone: z.string().trim().max(40, "Use 40 characters or fewer.").optional().default(""),
  country: z.string().trim().max(80, "Use 80 characters or fewer.").optional().default(""),
  timezone: z.string().trim().min(1, "Enter a timezone.").max(80),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a three-letter currency code."),
  taxRate: z.coerce
    .number()
    .min(0, "Tax rate cannot be negative.")
    .max(100, "Tax rate cannot exceed 100."),
});

export type HospitalProfileInput = z.infer<typeof hospitalProfileSchema>;

export const notificationPreferencesSchema = z.object({
  criticalPatientAlerts: z.boolean(),
  lowStockWarnings: z.boolean(),
  newAppointments: z.boolean(),
  paymentReceipts: z.boolean(),
  labResultsReady: z.boolean(),
  staffScheduleChanges: z.boolean(),
});

export type NotificationPreferencesInput = z.infer<typeof notificationPreferencesSchema>;
