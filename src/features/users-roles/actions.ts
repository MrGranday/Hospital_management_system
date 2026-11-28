"use server";

import { revalidatePath } from "next/cache";

import {
  roleCreateSchema,
  roleTemplateKeySchema,
  type RoleCreateInput,
} from "@/lib/roles/schema";
import { requirePermission } from "@/server/auth/require-permission";
import {
  createHospitalRole,
  createHospitalRoleFromTemplate,
  getRoleCatalog,
  type RoleCatalog,
} from "@/server/admin/roles";

type CatalogState =
  | { ok: true; catalog: RoleCatalog }
  | { ok: false; error: string };

const NOT_AUTHORIZED = "You do not have permission to manage roles.";

export async function loadRoleCatalogAction(): Promise<CatalogState> {
  try {
    const context = await requirePermission("roles:read");
    if (!context.hospitalId) return { ok: false, error: NOT_AUTHORIZED };
    return { ok: true, catalog: await getRoleCatalog(context.hospitalId) };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createRoleAction(input: RoleCreateInput): Promise<CatalogState> {
  try {
    const context = await requirePermission("roles:manage");
    if (!context.hospitalId) return { ok: false, error: NOT_AUTHORIZED };

    const parsed = roleCreateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the role details." };
    }

    const result = await createHospitalRole(
      context.hospitalId,
      context.userId,
      context.permissions,
      parsed.data,
    );
    if (result.ok) revalidatePath("/staff/roles");
    return result;
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function createRoleFromTemplateAction(templateKey: string): Promise<CatalogState> {
  try {
    const context = await requirePermission("roles:manage");
    if (!context.hospitalId) return { ok: false, error: NOT_AUTHORIZED };

    const parsed = roleTemplateKeySchema.safeParse(templateKey);
    if (!parsed.success) return { ok: false, error: "Choose a valid role template." };

    const result = await createHospitalRoleFromTemplate(
      context.hospitalId,
      context.userId,
      parsed.data,
    );
    if (result.ok) revalidatePath("/staff/roles");
    return result;
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}
