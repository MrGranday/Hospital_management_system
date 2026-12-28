import { z } from "zod";

import {
  RESERVED_HOSPITAL_CODES,
  hospitalCodeSchema,
  usernameSchema,
} from "@/lib/auth/identifier";

const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .default("Asia/Kabul")
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Enter a valid IANA timezone, for example Asia/Kabul.");

const phoneListSchema = z
  .string()
  .trim()
  .max(200)
  .optional()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );

export const hospitalCreateSchema = z
  .object({
    code: hospitalCodeSchema,
    nameEn: z.string().trim().min(2, "Enter the hospital name (English).").max(120),
    nameLocal: z.string().trim().max(120).optional().default(""),
    address: z.string().trim().max(200).optional().default(""),
    phones: phoneListSchema,
    hasIpd: z.boolean().default(false),
    timezone: timezoneSchema,
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Use a three-letter currency code, for example AFN.")
      .default("AFN"),
    adminUsername: usernameSchema,
    adminFullName: z.string().trim().min(2, "Enter the administrator's name.").max(120),
  })
  .refine((value) => !RESERVED_HOSPITAL_CODES.has(value.code), {
    message: "That hospital code is reserved.",
    path: ["code"],
  });

export type HospitalCreateInput = z.infer<typeof hospitalCreateSchema>;

export const hospitalUpdateSchema = z.object({
  hospitalId: z.string().uuid(),
  nameEn: z.string().trim().min(2, "Enter the hospital name (English).").max(120),
  nameLocal: z.string().trim().max(120).optional().default(""),
  address: z.string().trim().max(200).optional().default(""),
  phones: phoneListSchema,
  hasIpd: z.boolean().default(false),
  timezone: timezoneSchema,
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a three-letter currency code, for example AFN.")
    .default("AFN"),
});

export type HospitalUpdateInput = z.infer<typeof hospitalUpdateSchema>;

export const hospitalAdminCreateSchema = z.object({
  username: usernameSchema,
  fullName: z.string().trim().min(2, "Enter the administrator's name.").max(120),
});

export type HospitalAdminCreateInput = z.infer<typeof hospitalAdminCreateSchema>;

export const hospitalStatusSchema = z.enum(["active", "suspended"]);

export const hospitalStatusChangeSchema = z.object({
  hospitalId: z.string().uuid(),
  status: hospitalStatusSchema,
  reason: z.string().trim().max(500).optional().default(""),
});
