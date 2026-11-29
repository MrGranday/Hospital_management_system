"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import {
  hospitalCodeSchema,
  loginInputSchema,
  passwordChangeSchema,
  toLoginIdentifier,
} from "@/lib/auth/identifier";
import { getAuthContext } from "@/server/auth/session";
import { requireAuthenticatedUser } from "@/server/auth/require-permission";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type AuthFormState = { error: string } | undefined;

const GENERIC_LOGIN_ERROR = "Hospital code, username or password is incorrect.";

const hospitalPreloadSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  status: z.string(),
  timezone: z.string(),
  currency: z.string(),
  modules: z.array(z.string()),
});

export type PreloadedHospital = z.infer<typeof hospitalPreloadSchema>;

export type HospitalPreloadState =
  | { ok: true; hospital: PreloadedHospital }
  | { ok: false };

const preloadCache = new Map<string, { hospital: PreloadedHospital; expiresAt: number }>();

export async function preloadHospitalAction(
  hospitalCode: string,
): Promise<HospitalPreloadState> {
  const parsed = hospitalCodeSchema.safeParse(hospitalCode);
  if (!parsed.success) return { ok: false };

  const cached = preloadCache.get(parsed.data);
  if (cached && cached.expiresAt > Date.now()) {
    return { ok: true, hospital: cached.hospital };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("preload_hospital", { p_code: parsed.data });
  if (error) return { ok: false };

  const hospital = hospitalPreloadSchema.safeParse(data);
  if (!hospital.success) return { ok: false };

  preloadCache.set(parsed.data, {
    hospital: hospital.data,
    expiresAt: Date.now() + 60_000,
  });

  return { ok: true, hospital: hospital.data };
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

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: toLoginIdentifier(parsed.data.hospitalCode, parsed.data.username),
    password: parsed.data.password,
  });

  if (error) return { error: GENERIC_LOGIN_ERROR };

  const context = await getAuthContext();
  if (context?.mustChangePassword) redirect("/change-password");
  redirect("/");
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

  const admin = createSupabaseAdminClient();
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
  redirect("/");
}
