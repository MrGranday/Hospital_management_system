import { z } from "zod";

export const ASSIGNABLE_STAFF_ROLES = [
  "hospital_admin",
  "doctor",
  "nurse",
  "receptionist",
  "cashier",
  "pharmacist",
  "lab_technician",
  "radiology_technician",
  "inventory_manager",
  "accountant",
  "hr_manager",
  "auditor",
] as const;

export const staffRoleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9](?:[a-z0-9._-]{1,40}[a-z0-9])?$/,
    "Choose a valid role.",
  )
  .refine((value) => value !== "super_admin", "That role cannot be assigned.");

export type StaffRoleKey = z.infer<typeof staffRoleSchema>;

export type StaffRoleOption = {
  key: StaffRoleKey;
  name: string;
};

export const staffPasswordSchema = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(128, "Use 128 characters or fewer.");

export const staffCreateSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the staff member's full name.")
    .max(120, "Use 120 characters or fewer."),
  role: staffRoleSchema,
  password: staffPasswordSchema,
});

export type StaffCreateInput = z.infer<typeof staffCreateSchema>;

export const staffUserIdSchema = z.string().uuid("Unknown staff member.");

export const staffRoleUpdateSchema = z.object({
  userId: staffUserIdSchema,
  role: staffRoleSchema,
});

export const staffStatusUpdateSchema = z.object({
  userId: staffUserIdSchema,
  isActive: z.enum(["true", "false"]).transform((value) => value === "true"),
});
