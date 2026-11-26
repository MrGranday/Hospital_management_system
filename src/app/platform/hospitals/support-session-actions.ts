"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getSuperAdminContext } from "@/server/platform/guard";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

const supportSessionSchema = z.object({
  hospitalId: z.string().uuid(),
  mode: z.enum(["view", "act"]),
  reason: z.string().trim().min(20, "Reason must be at least 20 characters.").max(1000),
});

const endSupportSessionSchema = z.object({
  hospitalId: z.string().uuid(),
  sessionId: z.string().uuid(),
});

export type StartSupportSessionResult =
  | { ok: true; sessionId: string; status: "active" | "requested" }
  | { ok: false; error: string };

export async function startSupportSessionAction(
  formData: FormData,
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

  const admin = createSupabaseAdminClient();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 60 * 60 * 1000);
  const status = parsed.data.mode === "view" ? "active" : "requested";

  const { data, error } = await admin
    .from("support_sessions")
    .insert({
      hospital_id: parsed.data.hospitalId,
      super_admin_id: context.userId,
      mode: parsed.data.mode,
      reason: parsed.data.reason,
      status,
      starts_at: parsed.data.mode === "view" ? now.toISOString() : null,
      expires_at: expiresAt.toISOString(),
      created_by: context.userId,
      updated_by: context.userId,
    })
    .select("id")
    .single();

  if (error) {
    return { ok: false, error: "Could not create support session." };
  }

  const supabase = await createSupabaseServerClient();
  await supabase.rpc("record_platform_audit_event", {
    p_action:
      parsed.data.mode === "view"
        ? "support_session.started"
        : "support_session.requested",
    p_hospital_id: parsed.data.hospitalId,
    p_target_table: "public.support_sessions",
    p_target_id: data.id,
    p_details: { mode: parsed.data.mode, status },
    p_reason: parsed.data.reason,
  });

  revalidatePath(`/platform/hospitals/${parsed.data.hospitalId}`);
  revalidatePath("/platform/audit");

  return { ok: true, sessionId: data.id, status };
}

export type EndSupportSessionResult = { ok: true } | { ok: false; error: string };

export async function endSupportSessionAction(formData: FormData): Promise<EndSupportSessionResult> {
  const context = await getSuperAdminContext();
  if (!context) return { ok: false, error: "Super admin authentication required." };

  const parsed = endSupportSessionSchema.safeParse({
    hospitalId: formData.get("hospitalId"),
    sessionId: formData.get("sessionId"),
  });
  if (!parsed.success) return { ok: false, error: "Invalid support session." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("support_sessions")
    .update({
      status: "ended",
      ended_at: new Date().toISOString(),
      ended_by: context.userId,
      updated_by: context.userId,
    })
    .eq("id", parsed.data.sessionId)
    .eq("hospital_id", parsed.data.hospitalId)
    .in("status", ["requested", "approved", "active"]);

  if (error) return { ok: false, error: "Could not end the support session." };

  await supabase.rpc("record_platform_audit_event", {
    p_action: "support_session.ended",
    p_hospital_id: parsed.data.hospitalId,
    p_target_table: "public.support_sessions",
    p_target_id: parsed.data.sessionId,
    p_details: { ended_by: context.userId },
    p_reason: "Super admin ended the support session.",
  });

  revalidatePath(`/platform/hospitals/${parsed.data.hospitalId}`);
  revalidatePath("/platform/audit");

  return { ok: true };
}
