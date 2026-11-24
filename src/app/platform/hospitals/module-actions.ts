"use server";

import { z } from "zod";

import { getSuperAdminContext } from "@/server/platform/guard";
import { setModuleEnabled } from "@/server/platform/modules";

const moduleToggleSchema = z.object({
  hospitalId: z.string().uuid(),
  moduleKey: z.string(),
  enabled: z.enum(["true", "false"]),
});

export type ToggleModuleResult =
  | { ok: true }
  | { ok: false; error: string };

export async function toggleModuleAction(
  formData: FormData
): Promise<ToggleModuleResult> {
  const context = await getSuperAdminContext();
  if (!context) return { ok: false, error: "Super admin authentication required." };

  const parsed = moduleToggleSchema.safeParse({
    hospitalId: formData.get("hospitalId"),
    moduleKey: formData.get("moduleKey"),
    enabled: formData.get("enabled"),
  });
  if (!parsed.success) {
    return { ok: false, error: "Invalid module toggle request." };
  }

  const enabled = parsed.data.enabled === "true";
  return setModuleEnabled(parsed.data.hospitalId, parsed.data.moduleKey, enabled);
}
