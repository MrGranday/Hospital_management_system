"use server";

import { revalidatePath } from "next/cache";

import packageJson from "../../../package.json";
import {
  hospitalProfileSchema,
  notificationPreferencesSchema,
  type HospitalProfileInput,
  type NotificationPreferencesInput,
} from "@/features/settings/schema";
import type {
  NotificationPreferences,
  SettingsModule,
  SettingsRole,
  SettingsSnapshot,
  SettingsSnapshotResult,
  SettingsUser,
} from "@/features/settings/settings-types";
import { isMfaRequiredForRole } from "@/lib/auth/mfa";
import { getModules } from "@/modules/registry";
import { hasPermission, requirePermission } from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

type ActionResult = { ok: true } | { ok: false; error: string };

const NOT_AUTHORIZED = "You do not have permission to view settings.";

const DEFAULT_NOTIFICATIONS: NotificationPreferences = {
  criticalPatientAlerts: true,
  lowStockWarnings: true,
  newAppointments: true,
  paymentReceipts: true,
  labResultsReady: true,
  staffScheduleChanges: true,
};

function parseNotifications(value: unknown): NotificationPreferences {
  const parsed = notificationPreferencesSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_NOTIFICATIONS;
}

function revalidateSettings() {
  revalidatePath("/app/settings");
  revalidatePath("/app");
}

export async function getSettingsSnapshotAction(): Promise<SettingsSnapshotResult> {
  try {
    const context = await requirePermission("settings:read");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const hospitalId = context.hospitalId;
    const supabase = await createSupabaseServerClient();

    const [
      hospitalResult,
      settingsResult,
      profilesResult,
      rolesResult,
      rolePermissionsResult,
      modulesResult,
      factorsResult,
    ] = await Promise.all([
      supabase
        .from("hospitals")
        .select("name, code, address, phone, country, timezone, currency, status, created_at")
        .eq("id", hospitalId)
        .maybeSingle(),
      supabase
        .from("hospital_settings")
        .select("tax_rate, currency, timezone, notification_preferences")
        .eq("hospital_id", hospitalId)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("user_id, full_name, username, is_active, must_change_password, role_id, created_at")
        .eq("hospital_id", hospitalId)
        .order("full_name")
        .limit(1000),
      supabase
        .from("roles")
        .select("id, key, name, description, is_system")
        .or(`hospital_id.is.null,hospital_id.eq.${hospitalId}`)
        .order("name"),
      supabase.from("role_permissions").select("role_id, permission_id").limit(5000),
      supabase.from("hospital_modules").select("module_key, enabled").eq("hospital_id", hospitalId),
      supabase.auth.mfa.listFactors(),
    ]);

    if (
      hospitalResult.error ||
      settingsResult.error ||
      profilesResult.error ||
      rolesResult.error ||
      rolePermissionsResult.error ||
      modulesResult.error
    ) {
      return { ok: false, error: "Could not load settings. Try again." };
    }

    const hospitalRow = hospitalResult.data;
    if (!hospitalRow) {
      return { ok: false, error: "Hospital profile is unavailable." };
    }

    const roles = rolesResult.data ?? [];
    const profiles = profilesResult.data ?? [];
    const roleById = new Map(roles.map((role) => [role.id, role]));
    const userCounts = new Map<string, number>();
    for (const profile of profiles) {
      if (!profile.role_id) continue;
      userCounts.set(profile.role_id, (userCounts.get(profile.role_id) ?? 0) + 1);
    }
    const permissionCounts = new Map<string, number>();
    for (const row of rolePermissionsResult.data ?? []) {
      permissionCounts.set(row.role_id, (permissionCounts.get(row.role_id) ?? 0) + 1);
    }

    const users: SettingsUser[] = profiles.map((profile) => {
      const role = profile.role_id ? roleById.get(profile.role_id) : undefined;
      return {
        userId: profile.user_id,
        name: profile.full_name,
        username: profile.username,
        roleKey: role?.key ?? null,
        roleName: role?.name ?? "No role",
        isActive: profile.is_active,
        mustChangePassword: profile.must_change_password,
        createdAt: profile.created_at,
      };
    });

    const settingsRoles: SettingsRole[] = roles.map((role) => ({
      id: role.id,
      key: role.key,
      name: role.name,
      description: role.description,
      isSystem: role.is_system,
      userCount: userCounts.get(role.id) ?? 0,
      permissionCount: permissionCounts.get(role.id) ?? 0,
    }));

    const enabledModules = new Map(
      (modulesResult.data ?? []).map((row) => [row.module_key, row.enabled]),
    );
    const modules: SettingsModule[] = getModules().map((module) => ({
      key: module.key,
      name: module.name,
      description: module.description ?? "",
      enabled: enabledModules.get(module.key) ?? false,
      isDeferred: module.isDeferred,
    }));

    const settings = settingsResult.data;
    const verifiedFactors = (factorsResult.data?.all ?? []).filter(
      (factor) => factor.status === "verified",
    ).length;
    const roleKey = context.role;
    const roleName = roles.find((role) => role.key === roleKey)?.name ?? roleKey;

    const snapshot: SettingsSnapshot = {
      hospital: {
        name: hospitalRow.name,
        code: hospitalRow.code,
        address: hospitalRow.address,
        phone: hospitalRow.phone,
        country: hospitalRow.country,
        timezone: settings?.timezone ?? hospitalRow.timezone,
        currency: (settings?.currency ?? hospitalRow.currency).trim(),
        status: hospitalRow.status,
        taxRate: settings ? Number(settings.tax_rate) : 0,
        createdAt: hospitalRow.created_at,
      },
      users,
      roles: settingsRoles,
      notifications: parseNotifications(settings?.notification_preferences),
      security: {
        roleKey,
        roleName,
        mfaRequired: isMfaRequiredForRole(roleKey),
        mfaEnrolled: verifiedFactors > 0,
        verifiedFactors,
        permissionCount: context.permissions.length,
        mustChangePassword: context.mustChangePassword,
      },
      system: {
        version: packageJson.version,
        moduleCount: modules.length,
        enabledModuleCount: modules.filter((module) => module.enabled).length,
        userCount: users.length,
        roleCount: settingsRoles.length,
        modules,
      },
      capabilities: {
        canUpdate: hasPermission(context, "settings:update"),
      },
    };

    return { ok: true, snapshot };
  } catch {
    return { ok: false, error: NOT_AUTHORIZED };
  }
}

export async function updateHospitalProfileAction(
  input: HospitalProfileInput,
): Promise<ActionResult> {
  try {
    const context = await requirePermission("settings:update");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const parsed = hospitalProfileSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Check the hospital profile details.",
      };
    }

    const supabase = await createSupabaseServerClient();
    const hospitalId = context.hospitalId;
    const data = parsed.data;

    const hospitalUpdate = await supabase
      .from("hospitals")
      .update({
        name: data.name,
        address: data.address || null,
        phone: data.phone || null,
        country: data.country,
        timezone: data.timezone,
        currency: data.currency,
      })
      .eq("id", hospitalId);
    if (hospitalUpdate.error) {
      return { ok: false, error: "Could not save the hospital profile. Try again." };
    }

    const settingsUpdate = await supabase
      .from("hospital_settings")
      .update({
        currency: data.currency,
        timezone: data.timezone,
        tax_rate: data.taxRate,
      })
      .eq("hospital_id", hospitalId);
    if (settingsUpdate.error) {
      return { ok: false, error: "Could not save hospital preferences. Try again." };
    }

    revalidateSettings();
    return { ok: true };
  } catch {
    return { ok: false, error: "You do not have permission to change settings." };
  }
}

export async function updateNotificationPreferencesAction(
  input: NotificationPreferencesInput,
): Promise<ActionResult> {
  try {
    const context = await requirePermission("settings:update");
    if (!context.hospitalId) {
      return { ok: false, error: "No hospital is associated with this account." };
    }

    const parsed = notificationPreferencesSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: "Check the notification preferences." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("hospital_settings")
      .update({ notification_preferences: parsed.data })
      .eq("hospital_id", context.hospitalId);
    if (error) {
      return { ok: false, error: "Could not save notification preferences. Try again." };
    }

    revalidateSettings();
    return { ok: true };
  } catch {
    return { ok: false, error: "You do not have permission to change settings." };
  }
}
