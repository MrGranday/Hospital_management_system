"use server";

import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { pagePath } from "@/lib/app-routes";
import {
  hospitalCodeSchema,
  loginInputSchema,
  passwordChangeSchema,
  toLoginIdentifier,
} from "@/lib/auth/identifier";
import { isMfaSatisfied } from "@/lib/auth/mfa";
import { getPublicEnv } from "@/lib/env";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { getAuthContext } from "@/server/auth/session";
import { requireAuthenticatedUser } from "@/server/auth/require-permission";
import { logger } from "@/server/logger";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type AuthFormState = { error: string } | undefined;

const GENERIC_LOGIN_ERROR = "Hospital code, username or password is incorrect.";
const RATE_LIMIT_ERROR = "Too many login attempts. Wait a few minutes and try again.";

// Pre-auth response intentionally exposes only display name + active flag.
// Internal IDs, enabled modules, and user roles are never sent before authentication.
const hospitalPreloadSchema = z.object({
  name: z.string(),
  status: z.string(),
});

export type PreloadedHospital = {
  name: string;
  active: boolean;
};

export type HospitalPreloadState =
  | { ok: true; hospital: PreloadedHospital }
  | { ok: false };

const getCachedHospitalPreload = unstable_cache(
  async (code: string): Promise<PreloadedHospital | null> => {
    const env = getPublicEnv();
    const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.rpc("preload_hospital", { p_code: code });
    if (error || !data) return null;

    const parsed = hospitalPreloadSchema.safeParse(data);
    if (!parsed.success) return null;

    return {
      name: parsed.data.name,
      active: parsed.data.status === "active",
    };
  },
  ["hospital-preload"],
  { revalidate: 60 },
);

export async function preloadHospitalAction(
  hospitalCode: string,
): Promise<HospitalPreloadState> {
  const parsed = hospitalCodeSchema.safeParse(hospitalCode);
  if (!parsed.success) return { ok: false };

  const reqHeaders = await headers();
  const ip = getClientIp(reqHeaders);
  const rate = checkRateLimit(`preload:${ip}`, { limit: 30, windowMs: 60_000 });
  if (!rate.allowed) return { ok: false };

  const hospital = await getCachedHospitalPreload(parsed.data);
  if (!hospital || !hospital.active) return { ok: false };

  return { ok: true, hospital };
}

export async function signInAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = loginInputSchema.safeParse({
    hospitalCode: formData.get("hospitalCode"),
    username: formData.get("username"),
    password: formData.get("password"),
  });

  if (!parsed.success) return { error: GENERIC_LOGIN_ERROR };

  const reqHeaders = await headers();
  const ip = getClientIp(reqHeaders);
  const ipRate = checkRateLimit(`login-ip:${ip}`, { limit: 40, windowMs: 15 * 60_000 });
  const rateKey = `login:${ip}:${parsed.data.hospitalCode}:${parsed.data.username}`;
  const rate = checkRateLimit(rateKey, { limit: 10, windowMs: 15 * 60_000 });
  if (!ipRate.allowed || !rate.allowed) {
    logger.warn({
      action: "auth.sign_in.rate_limited",
      errorCode: "RATE_LIMITED",
    });
    return { error: RATE_LIMIT_ERROR };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: toLoginIdentifier(parsed.data.hospitalCode, parsed.data.username),
    password: parsed.data.password,
  });

  if (error) {
    logger.warn({
      action: "auth.sign_in.failed",
      errorCode: "INVALID_CREDENTIALS",
    });
    return { error: GENERIC_LOGIN_ERROR };
  }

  const context = await getAuthContext();
  if (!context) redirect("/login");
  if (context.mustChangePassword) redirect("/change-password");
  if (!isMfaSatisfied(context.role, context.aal)) redirect("/mfa");
  if (context.role === "super_admin") redirect("/platform");

  logger.info({
    hospitalId: context.hospitalId,
    userId: context.userId,
    action: "auth.sign_in.success",
  });

  redirect(pagePath("dashboard"));
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function changePasswordAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const context = await requireAuthenticatedUser();

  const parsed = passwordChangeSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Enter a valid new password." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: "Could not update the password. Try again." };

  const admin = createSupabaseAdminClient(context.userId);
  const { error: flagError } = await admin
    .from("profiles")
    .update({ must_change_password: false })
    .eq("user_id", context.userId);

  if (flagError) {
    return {
      error: "Password changed, but the account could not be unlocked. Contact an administrator.",
    };
  }

  await supabase.auth.refreshSession();
  redirect(context.role === "super_admin" ? "/platform" : pagePath("dashboard"));
}
