"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getSuperAdminContext } from "@/server/platform/guard";
import { setModuleEnabled } from "@/server/platform/modules";

const moduleToggleSchema = z.object({
  hospitalId: z.string().uuid(),
  moduleKey: z.string().min(1).max(30),
  enabled: z.enum(["true", "false"]),
  reason: z.string().trim().min(3, "Enter a reason for the module change.").max(500),
});

export type ToggleModuleResult =
  | { ok: true }
  | { ok: false; error: string };

export async function toggleModuleAction(formData: FormData): Promise<ToggleModuleResult> {
  const context = await getSuperAdminContext();
  if (!context) return { ok: false, error: "Super admin authentication required." };

  const parsed = moduleToggleSchema.safeParse({
    hospitalId: formData.get("hospitalId"),
    moduleKey: formData.get("moduleKey"),
    enabled: formData.get("enabled"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid module request." };
  }

  const result = await setModuleEnabled(
    parsed.data.hospitalId,
    parsed.data.moduleKey,
    parsed.data.enabled === "true",
    parsed.data.reason,
  );

  if (result.ok) {
    revalidatePath(`/platform/hospitals/${parsed.data.hospitalId}`);
    revalidatePath("/platform/audit");
  }

  return result;
}
