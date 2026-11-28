import "server-only";

import { getModules } from "@/modules/registry";
import type { RoleCreateInput } from "@/lib/roles/schema";
import type { RoleCatalog, RoleSummary } from "@/lib/roles/types";
import { createSupabaseAdminClient } from "@/server/supabase/admin";

const ADMIN_MODULES = new Set(["users", "roles", "settings", "audit"]);
const RESERVED_ROLE_KEYS = new Set(["super_admin", "hospital_admin"]);

export type { RoleCatalog, RoleSummary } from "@/lib/roles/types";

type RoleRow = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  is_system: boolean;
  hospital_id: string | null;
};

type PermissionRow = {
  id: string;
  key: string;
  module: string;
  label: string;
  clinical_authoring: boolean;
};

type CatalogResult = { ok: true; catalog: RoleCatalog } | { ok: false; error: string };

function roleKeyFromName(name: string): string {
  const normalized = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  const key = normalized
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join("-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");

  return key.length >= 3 ? key : "custom-role";
}

function moduleLabel(moduleKey: string): string {
  return getModules().find((module) => module.key === moduleKey)?.name ?? moduleKey;
}

async function loadEnabledModules(hospitalId: string): Promise<string[]> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("hospital_modules")
    .select("module_key")
    .eq("hospital_id", hospitalId)
    .eq("enabled", true);

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => row.module_key);
}

export async function getRoleCatalog(hospitalId: string): Promise<RoleCatalog> {
  const admin = createSupabaseAdminClient();
  const [enabledModules, rolesResult, permissionsResult] = await Promise.all([
    loadEnabledModules(hospitalId),
    admin
      .from("roles")
      .select("id, key, name, description, is_system, hospital_id")
      .or(`hospital_id.eq.${hospitalId},hospital_id.is.null`)
      .is("deleted_at", null)
      .order("name"),
    admin
      .from("permissions")
      .select("id, key, module, label, clinical_authoring")
      .neq("module", "platform")
      .order("module")
      .order("key"),
  ]);

  if (rolesResult.error) throw new Error(rolesResult.error.message);
  if (permissionsResult.error) throw new Error(permissionsResult.error.message);

  const roleRows = (rolesResult.data ?? []) as RoleRow[];
  const permissionRows = (permissionsResult.data ?? []) as PermissionRow[];
  const permissionByKey = new Map(permissionRows.map((permission) => [permission.key, permission]));

  const roleIds = roleRows.map((role) => role.id);
  const { data: grants, error: grantError } =
    roleIds.length > 0
      ? await admin.from("role_permissions").select("role_id, permission_id").in("role_id", roleIds)
      : { data: [], error: null };

  if (grantError) throw new Error(grantError.message);

  const permissionById = new Map(permissionRows.map((permission) => [permission.id, permission.key]));
  const keysByRole = new Map<string, string[]>();
  for (const grant of grants ?? []) {
    const permissionKey = permissionById.get(grant.permission_id);
    if (!permissionKey) continue;
    const keys = keysByRole.get(grant.role_id) ?? [];
    keys.push(permissionKey);
    keysByRole.set(grant.role_id, keys);
  }

  const enabled = new Set(enabledModules);
  const toSummary = (role: RoleRow): RoleSummary => ({
    id: role.id,
    key: role.key,
    name: role.name,
    description: role.description,
    isSystem: role.is_system,
    isTemplate: role.hospital_id === null,
    permissionKeys: (keysByRole.get(role.id) ?? []).sort(),
  });

  const roles = roleRows
    .filter((role) => role.hospital_id === hospitalId)
    .map(toSummary)
    .sort((left, right) => left.name.localeCompare(right.name));

  const templates = roleRows
    .filter(
      (role) =>
        role.hospital_id === null &&
        !RESERVED_ROLE_KEYS.has(role.key),
    )
    .map(toSummary)
    .map((role) => ({
      ...role,
      permissionKeys: role.permissionKeys.filter((key) => {
        const permission = permissionByKey.get(key);
        return permission ? enabled.has(permission.module) : false;
      }),
    }))
    .filter((role) => role.permissionKeys.length > 0)
    .sort((left, right) => left.name.localeCompare(right.name));

  const permissions = permissionRows
    .filter(
      (permission) =>
        enabled.has(permission.module) &&
        !permission.clinical_authoring &&
        !ADMIN_MODULES.has(permission.module),
    )
    .map((permission) => ({
      key: permission.key,
      label: permission.label || permission.key,
      module: permission.module,
      moduleLabel: moduleLabel(permission.module),
    }));

  return {
    roles,
    templates,
    permissions,
    permissionLabels: Object.fromEntries(
      permissionRows.map((permission) => [permission.key, permission.label || permission.key]),
    ),
    modules: enabledModules
      .map((key) => ({ key, label: moduleLabel(key) }))
      .sort((left, right) => left.label.localeCompare(right.label)),
  };
}

async function chooseRoleKey(hospitalId: string, base: string): Promise<string> {
  const admin = createSupabaseAdminClient();

  for (let attempt = 1; attempt <= 99; attempt += 1) {
    const suffix = attempt === 1 ? "" : `-${attempt}`;
    const candidate = `${base.slice(0, 40 - suffix.length)}${suffix}`;
    const { data, error } = await admin
      .from("roles")
      .select("id")
      .eq("hospital_id", hospitalId)
      .eq("key", candidate)
      .limit(1)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return candidate;
  }

  throw new Error("Could not generate a unique role key.");
}

export async function createHospitalRole(
  hospitalId: string,
  actorId: string,
  actorPermissions: readonly string[],
  input: RoleCreateInput,
): Promise<CatalogResult> {
  const admin = createSupabaseAdminClient();
  const permissionKeys = [...new Set(input.permissionKeys)];

  const { data: permissionRows, error: permissionError } = await admin
    .from("permissions")
    .select("id, key, module, clinical_authoring")
    .in("key", permissionKeys);

  if (permissionError) return { ok: false, error: "Could not load permissions." };
  if ((permissionRows ?? []).length !== permissionKeys.length) {
    return { ok: false, error: "One or more permissions are not available." };
  }

  const enabledModules = new Set(await loadEnabledModules(hospitalId));
  const actorPermissionSet = new Set(actorPermissions);

  for (const permission of permissionRows ?? []) {
    if (
      permission.clinical_authoring ||
      ADMIN_MODULES.has(permission.module) ||
      !enabledModules.has(permission.module) ||
      !actorPermissionSet.has(permission.key)
    ) {
      return { ok: false, error: "You cannot grant that permission." };
    }
  }

  const baseKey = roleKeyFromName(input.name);
  const { data: templateConflict, error: conflictError } = await admin
    .from("roles")
    .select("id")
    .eq("key", baseKey)
    .is("hospital_id", null)
    .maybeSingle();

  if (conflictError) return { ok: false, error: "Could not check the role name." };
  if (templateConflict) {
    return {
      ok: false,
      error: "A template with that name already exists. Create it from the template instead.",
    };
  }

  let roleKey: string;
  try {
    roleKey = await chooseRoleKey(hospitalId, baseKey);
  } catch {
    return { ok: false, error: "Could not generate a role key." };
  }

  const { data: role, error: roleError } = await admin
    .from("roles")
    .insert({
      hospital_id: hospitalId,
      key: roleKey,
      name: input.name,
      description: input.description?.trim() || null,
      is_system: false,
      created_by: actorId,
    })
    .select("id")
    .single();

  if (roleError || !role) {
    if (roleError?.code === "23505") return { ok: false, error: "That role already exists." };
    return { ok: false, error: "Could not create the role." };
  }

  const { error: grantError } = await admin.from("role_permissions").insert(
    (permissionRows ?? []).map((permission) => ({
      role_id: role.id,
      permission_id: permission.id,
      hospital_id: hospitalId,
    })),
  );

  if (grantError) {
    await admin.from("roles").delete().eq("id", role.id);
    return { ok: false, error: "Could not save the role permissions." };
  }

  return { ok: true, catalog: await getRoleCatalog(hospitalId) };
}

export async function createHospitalRoleFromTemplate(
  hospitalId: string,
  actorId: string,
  templateKey: string,
): Promise<CatalogResult> {
  const admin = createSupabaseAdminClient();

  const { data: template, error: templateError } = await admin
    .from("roles")
    .select("id, key, name, description")
    .eq("key", templateKey)
    .is("hospital_id", null)
    .is("deleted_at", null)
    .maybeSingle();

  if (templateError) return { ok: false, error: "Could not load the template." };
  if (!template || RESERVED_ROLE_KEYS.has(template.key)) {
    return { ok: false, error: "That role template is not available." };
  }

  const { data: existing, error: existingError } = await admin
    .from("roles")
    .select("id")
    .eq("hospital_id", hospitalId)
    .eq("key", template.key)
    .maybeSingle();

  if (existingError) return { ok: false, error: "Could not check the existing roles." };
  if (existing) return { ok: false, error: "That role already exists at this hospital." };

  const enabledModules = new Set(await loadEnabledModules(hospitalId));
  const { data: templateGrants, error: permissionError } = await admin
    .from("role_permissions")
    .select("permission_id")
    .eq("role_id", template.id);

  if (permissionError) return { ok: false, error: "Could not load the template permissions." };

  const permissionIds = (templateGrants ?? []).map((grant) => grant.permission_id);
  const { data: templatePermissions, error: templatePermissionError } =
    permissionIds.length > 0
      ? await admin.from("permissions").select("id, module").in("id", permissionIds)
      : { data: [], error: null };

  if (templatePermissionError) {
    return { ok: false, error: "Could not load the template permissions." };
  }

  const permissions = (templatePermissions ?? [])
    .filter((permission) => enabledModules.has(permission.module))
    .map((permission) => ({ permission_id: permission.id }));

  if (permissions.length === 0) {
    return { ok: false, error: "This template has no permissions for the enabled modules." };
  }

  const { data: role, error: roleError } = await admin
    .from("roles")
    .insert({
      hospital_id: hospitalId,
      key: template.key,
      name: template.name,
      description: template.description,
      is_system: false,
      created_by: actorId,
    })
    .select("id")
    .single();

  if (roleError || !role) {
    if (roleError?.code === "23505") return { ok: false, error: "That role already exists." };
    return { ok: false, error: "Could not create the role." };
  }

  const { error: grantError } = await admin.from("role_permissions").insert(
    permissions.map((permission) => ({
      role_id: role.id,
      permission_id: permission.permission_id,
      hospital_id: hospitalId,
    })),
  );

  if (grantError) {
    await admin.from("roles").delete().eq("id", role.id);
    return { ok: false, error: "Could not save the role permissions." };
  }

  return { ok: true, catalog: await getRoleCatalog(hospitalId) };
}
