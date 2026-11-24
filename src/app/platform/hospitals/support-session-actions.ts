"use server";

import { z } from "zod";

import { getSuperAdminContext } from "@/server/platform/guard";
import { createSupabaseAdminClient } from "@/server/supabase/admin";

const supportSessionSchema = z.object({
  hospitalId: z.string().uuid(),
  mode: z.enum(["view", "act"]),
  reason: z.string().min(20, "Reason must be at least 20 characters."),
});

export type StartSupportSessionResult =
  | { ok: true; sessionId: string }
  | { ok: false; error: string };

export async function startSupportSessionAction(
  formData: FormData
): Promise<StartSupportSessionResult> {
  const context = await getSuperAdminContext();
  if (!context) return { ok: false, error: "Super admin authentication required." };

  const parsed = supportSessionSchema.safeParse({
    hospitalId: formData.get("hospitalId"),
    mode: formData.get("mode"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request." };
  }

  const admin = createSupabaseAdminClient() as any;

  const expiresAt = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(); // 4 hours

  const { data, error } = await admin
    .from("support_sessions")
    .insert({
      hospital_id: parsed.data.hospitalId,
      super_admin_id: context.userId,
      mode: parsed.data.mode,
      reason: parsed.data.reason,
      status: "active",
      expires_at: expiresAt,
      started_at: new Date().toISOString(),
      created_by: context.userId,
      updated_by: context.userId,
    })
    .select("id")
    .single();

  if (error) {
    return { ok: false, error: "Could not create support session." };
  }

  return { ok: true, sessionId: data.id };
}
