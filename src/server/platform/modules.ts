import "server-only";

import { getModule, getModules, resolveModuleSelection } from "@/modules/registry";
import { getSuperAdminContext } from "@/server/platform/guard";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type HospitalModuleStatus = {
  key: string;
  name: string;
  description: string | undefined;
  enabled: boolean;
  requires: string[];
  softRequires: string[];
  sort: number;
  isDeferred: boolean;
  isCore: boolean;
};

export async function getHospitalModules(hospitalId: string): Promise<HospitalModuleStatus[]> {
  const context = await getSuperAdminContext();
  if (!context) throw new Error("Super admin authentication required.");

  const admin = createSupabaseAdminClient();
  const { data: enabledRows, error } = await admin
    .from("hospital_modules")
    .select("module_key, enabled")
    .eq("hospital_id", hospitalId);

  if (error) throw new Error(error.message);

  const enabledMap = new Map<string, boolean>(
    (enabledRows ?? []).map((row) => [row.module_key, Boolean(row.enabled)]),
  );

  return getModules().map((mod) => ({
    key: mod.key,
    name: mod.name,
    description: mod.description,
    enabled: mod.isCore ? true : (enabledMap.get(mod.key) ?? false),
    requires: mod.requires,
    softRequires: mod.softRequires,
    sort: mod.sort,
    isDeferred: mod.isDeferred,
    isCore: mod.isCore,
  }));
}

export async function setModuleEnabled(
  hospitalId: string,
  moduleKey: string,
  enabled: boolean,
  reason: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const context = await getSuperAdminContext();
  if (!context) return { ok: false, error: "Super admin authentication required." };

  if (reason.trim().length < 3) {
    return { ok: false, error: "Enter a reason for the module change." };
  }

  const mod = getModule(moduleKey);
  if (!mod) return { ok: false, error: "Unknown module." };
  if (mod.isCore) {
    return { ok: false, error: `${mod.name} is a core module and cannot be disabled.` };
  }

  const current = await getHospitalModules(hospitalId);
  const enabledKeys = current.filter((item) => item.enabled).map((item) => item.key);

  if (enabled) {
    const next = resolveModuleSelection([...enabledKeys, moduleKey]);
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("set_hospital_modules", {
      p_hospital_id: hospitalId,
      p_modules: next,
      p_reason: reason.trim(),
    });
    if (error) return { ok: false, error: mapModuleError(error.message) };
    return { ok: true };
  }

  const dependents = current.filter(
    (item) => item.enabled && item.key !== moduleKey && item.requires.includes(moduleKey),
  );
  if (dependents.length > 0) {
    return {
      ok: false,
      error: `Cannot disable "${mod.name}": ${dependents
        .map((item) => `"${item.name}"`)
        .join(", ")} require it.`,
    };
  }

  const next = enabledKeys.filter((key) => key !== moduleKey);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_hospital_modules", {
    p_hospital_id: hospitalId,
    p_modules: next,
    p_reason: reason.trim(),
  });

  if (error) return { ok: false, error: mapModuleError(error.message) };
  return { ok: true };
}

function mapModuleError(message: string): string {
  if (message.includes("module_dependency_missing")) {
    return "A required dependency is not enabled.";
  }
  if (message.includes("unknown_module")) {
    return "Unknown module.";
  }
  if (message.includes("reason_required")) {
    return "Enter a reason for the module change.";
  }
  if (message.includes("hospital_not_found")) {
    return "Hospital not found.";
  }
  if (message.includes("not_super_admin")) {
    return "Super admin authentication required.";
  }
  return "Could not update module status.";
}
