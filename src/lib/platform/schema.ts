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
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Enter a valid IANA timezone, for example Africa/Cairo.");

export const hospitalCreateSchema = z
  .object({
    code: hospitalCodeSchema,
    name: z.string().trim().min(2, "Enter the hospital name.").max(120),
    country: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, "Use a two-letter country code, for example EG."),
    timezone: timezoneSchema,
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Use a three-letter currency code, for example EGP."),
    taxRate: z.coerce.number().min(0, "Tax rate cannot be negative.").max(100).default(0),
    address: z.string().trim().max(200).optional().default(""),
    phone: z
      .string()
      .trim()
      .max(30)
      .refine((value) => value === "" || /^[+0-9()\-\s]{6,30}$/.test(value), {
        message: "Enter a valid phone number.",
      })
      .optional()
      .default(""),
    logoPath: z.string().trim().max(500).optional().default(""),
    modules: z.array(z.string()).default([]),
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
  name: z.string().trim().min(2, "Enter the hospital name.").max(120),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Use a two-letter country code, for example EG."),
  timezone: timezoneSchema,
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a three-letter currency code, for example EGP."),
  taxRate: z.coerce.number().min(0, "Tax rate cannot be negative.").max(100),
  address: z.string().trim().max(200).optional().default(""),
  phone: z
    .string()
    .trim()
    .max(30)
    .refine((value) => value === "" || /^[+0-9()\-\s]{6,30}$/.test(value), {
      message: "Enter a valid phone number.",
    })
    .optional()
    .default(""),
});

export type HospitalUpdateInput = z.infer<typeof hospitalUpdateSchema>;

export const hospitalAdminCreateSchema = z.object({
  username: usernameSchema,
  fullName: z.string().trim().min(2, "Enter the administrator's name.").max(120),
});

export type HospitalAdminCreateInput = z.infer<typeof hospitalAdminCreateSchema>;

export const hospitalStatusSchema = z.enum(["active", "suspended", "archived"]);

export const hospitalStatusChangeSchema = z.object({
  hospitalId: z.string().uuid(),
  status: hospitalStatusSchema,
  reason: z.string().trim().max(500).optional().default(""),
});
