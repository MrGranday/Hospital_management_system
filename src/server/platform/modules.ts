import "server-only";

import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { getSuperAdminContext } from "@/server/platform/guard";
import { getModules, getModule } from "@/modules/registry";

export type HospitalModuleStatus = {
  key: string;
  name: string;
  description: string | undefined;
  enabled: boolean;
  requires: string[];
  softRequires: string[];
  sort: number;
  isDeferred: boolean;
};

export async function getHospitalModules(hospitalId: string): Promise<HospitalModuleStatus[]> {
  const context = await getSuperAdminContext();
  if (!context) throw new Error("Super admin authentication required.");

  const admin = createSupabaseAdminClient() as any;
  const { data: enabledRows, error } = await admin
    .from("hospital_modules")
    .select("module_key, enabled")
    .eq("hospital_id", hospitalId);

  if (error) throw new Error(error.message);

  const enabledMap = new Map<string, boolean>(
    (enabledRows ?? []).map((row: any) => [row.module_key, Boolean(row.enabled)])
  );

  const modules = getModules();
  return modules.map((mod) => ({
    key: mod.key,
    name: mod.name,
    description: mod.description,
    enabled: enabledMap.get(mod.key) ?? false,
    requires: mod.requires,
    softRequires: mod.softRequires,
    sort: mod.sort,
    isDeferred: mod.isDeferred,
  }));
}

export async function setModuleEnabled(
  hospitalId: string,
  moduleKey: string,
  enabled: boolean
): Promise<{ ok: true } | { ok: false; error: string }> {
  const context = await getSuperAdminContext();
  if (!context) return { ok: false, error: "Super admin authentication required." };

  const admin = createSupabaseAdminClient() as any;

  const mod = getModule(moduleKey);
  if (!mod) return { ok: false, error: "Unknown module." };

  // If enabling, check all hard dependencies are satisfied.
  if (enabled) {
    for (const req of mod.requires) {
      const { data: reqRow } = await admin
        .from("hospital_modules")
        .select("enabled")
        .eq("hospital_id", hospitalId)
        .eq("module_key", req)
        .maybeSingle();
      if (!reqRow?.enabled) {
        return {
          ok: false,
          error: `Cannot enable "${mod.name}": required module "${req}" is not enabled.`,
        };
      }
    }
  }

  // If disabling, check no enabled module hard-depends on this one.
  if (!enabled) {
    const allModules = await getHospitalModules(hospitalId);
    const dependents = allModules.filter((m) => m.enabled && m.requires.includes(moduleKey));
    if (dependents.length > 0) {
      return {
        ok: false,
        error: `Cannot disable "${mod.name}": enabled module${
          dependents.length > 1 ? "s" : ""
        } ${dependents.map((m) => `"${m.name}"`).join(", ")} require${dependents.length > 1 ? "s" : ""} it.`,
      };
    }
  }

  const { error } = await admin
    .from("hospital_modules")
    .upsert(
      {
        hospital_id: hospitalId,
        module_key: moduleKey,
        enabled,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "hospital_id, module_key" }
    );

  if (error) return { ok: false, error: "Could not update module status." };

  return { ok: true };
}
