import { z } from "zod";

// Supabase Auth requires an email-shaped identifier. Users only ever enter a
// hospital code and username, so the server derives the internal address.
// The hospital code keeps usernames globally unique inside Supabase Auth.
export const LOGIN_IDENTIFIER_DOMAIN = "medicore.binarycode.tech";
export const LOGIN_USERNAME_SUFFIX = `@${LOGIN_IDENTIFIER_DOMAIN}`;
export const PLATFORM_HOSPITAL_CODE = "platform";
export const RESERVED_HOSPITAL_CODES = new Set([PLATFORM_HOSPITAL_CODE]);

export const hospitalCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Hospital code must be at least 3 characters.")
  .max(30, "Hospital code must be at most 30 characters.")
  .regex(
    /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/,
    "Hospital code may only contain lowercase letters, digits and dashes.",
  );

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9](?:[a-z0-9._-]{1,30}[a-z0-9])?$/,
    "Username may only contain letters, digits, dots, dashes and underscores.",
  );

const HOSPITAL_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

function stripLoginEmailDomain(value: string): string {
  const atIndex = value.lastIndexOf("@");
  if (atIndex === -1) return value;

  const local = value.slice(0, atIndex);
  const domain = value.slice(atIndex + 1);
  if (domain === LOGIN_IDENTIFIER_DOMAIN) return local;

  const hospitalSuffix = `.${LOGIN_IDENTIFIER_DOMAIN}`;
  if (domain.endsWith(hospitalSuffix)) {
    const hospitalLabel = domain.slice(0, -hospitalSuffix.length);
    if (HOSPITAL_LABEL_PATTERN.test(hospitalLabel)) return local;
  }

  return value;
}

export const loginUsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .transform(stripLoginEmailDomain)
  .pipe(usernameSchema);

export const loginInputSchema = z.object({
  hospitalCode: hospitalCodeSchema,
  username: loginUsernameSchema,
  password: z.string().min(1),
});

export type LoginInput = z.infer<typeof loginInputSchema>;

export const passwordChangeSchema = z
  .object({
    password: z.string().min(12, "Use at least 12 characters."),
    confirmPassword: z.string().min(12, "Use at least 12 characters."),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;

export function toLoginIdentifier(hospitalCode: string, username: string): string {
  return `${username}@${hospitalCode}.${LOGIN_IDENTIFIER_DOMAIN}`;
}

export function toLoginUsername(username: string): string {
  const local = username.endsWith(LOGIN_USERNAME_SUFFIX)
    ? username.slice(0, -LOGIN_USERNAME_SUFFIX.length)
    : username;
  return `${local}${LOGIN_USERNAME_SUFFIX}`;
}

export function usernameFromFullName(fullName: string): string {
  const normalized = fullName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  let username = normalized
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join(".")
    .replace(/^[._-]+|[._-]+$/g, "");

  if (username.length > 30) {
    username = username.slice(0, 30).replace(/[._-]+$/g, "");
  }

  if (username.length < 3) return "user";

  return username;
}
