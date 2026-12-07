import "server-only";

import { randomBytes } from "node:crypto";

import { toLoginIdentifier } from "@/lib/auth/identifier";
import type { HospitalCreateInput, HospitalUpdateInput } from "@/lib/platform/schema";
import { getModules, resolveModuleSelection, validateModuleSelection } from "@/modules/registry";
import { getSuperAdminContext } from "@/server/platform/guard";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type HospitalStatus = "active" | "suspended" | "archived";

export type HospitalSummary = {
  id: string;
  code: string;
  name: string;
  status: HospitalStatus;
  country: string;
  timezone: string;
  currency: string;
  address: string | null;
  phone: string | null;
  created_at: string;
  modules: string[];
  users_count: number;
  last_activity_at: string | null;
};

export type HospitalDetails = HospitalSummary & {
  taxRate: number;
  logoPath: string | null;
};

export type HospitalListFilters = {
  search?: string;
  status?: HospitalStatus | "all";
};

export type HospitalUser = {
  user_id: string;
  username: string;
  full_name: string;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
  role_key: string | null;
  role_name: string | null;
};

export type HospitalUsage = {
  patients: number;
  visits: number;
  invoices: number;
  lab_orders: number;
  prescriptions: number;
};

export type ProvisionResult =
  | { ok: true; hospitalId: string; code: string; username: string; tempPassword: string }
  | { ok: false; error: string };

export type ResetPasswordResult =
  | { ok: true; username: string; tempPassword: string }
  | { ok: false; error: string };

export type CreateHospitalAdminResult =
  | { ok: true; username: string; tempPassword: string }
  | { ok: false; error: string };

export type SupportSession = {
  id: string;
  mode: "view" | "act";
  status: "requested" | "approved" | "active" | "denied" | "ended" | "expired";
  reason: string;
  requested_at: string;
  starts_at: string | null;
  expires_at: string;
  ended_at: string | null;
  super_admin_name: string;
};

export type PlatformAuditEvent = {
  id: string | number;
  occurred_at: string;
  action: string;
  table_name: string;
  actor_role: string | null;
  record_id: string | null;
  hospital_id: string | null;
};

export type ModuleAdoption = {
  key: string;
  name: string;
  enabled_hospitals: number;
};

export type PlatformDashboardMetrics = {
  totalHospitals: number;
  activeHospitals: number;
  suspendedHospitals: number;
  archivedHospitals: number;
  totalUsers: number;
  moduleAdoption: ModuleAdoption[];
  recentHospitals: Array<{
    id: string;
    code: string;
    name: string;
    status: HospitalStatus;
    created_at: string;
  }>;
};

const HOSPITAL_COLUMNS =
  "id, code, name, status, country, timezone, currency, address, phone, created_at";

function normalizeStatus(status: string): HospitalStatus {
  if (status === "suspended" || status === "archived") return status;
  return "active";
}

function generateTempPassword(): string {
  return randomBytes(12).toString("base64url");
}

function mapProvisionError(message: string, fallback = "Could not create hospital"): string {
  if (message.includes("hospital_code_exists")) {
    return "That hospital code is already in use.";
  }
  if (message.includes("profile_username_exists") || message.includes("duplicate key")) {
    return "That administrator username is already in use for this hospital.";
  }
  if (message.includes("already been registered") || message.includes("already registered")) {
    return "That administrator username is already in use.";
  }
  if (message.includes("hospital_code_invalid")) {
    return "Hospital codes must be 3-30 lowercase letters, digits or dashes.";
  }
  if (message.includes("hospital_name_invalid")) {
    return "Enter a hospital name between 2 and 120 characters.";
  }
  if (message.includes("hospital_archived")) {
    return "Archived hospitals cannot be changed. Reactivate the hospital first.";
  }
  if (message.includes("country_invalid")) {
    return "Use a valid two-letter country code.";
  }
  if (message.includes("currency_invalid")) {
    return "Use a valid three-letter currency code.";
  }
  if (message.includes("timezone_invalid")) {
    return "Enter a valid IANA timezone, for example Africa/Cairo.";
  }
  if (message.includes("address_invalid")) {
    return "Enter an address of 200 characters or fewer.";
  }
  if (message.includes("phone_invalid")) {
    return "Enter a phone number of 30 characters or fewer.";
  }
  if (message.includes("hospital_admin_role_missing")) {
    return "This hospital does not have an administrator role.";
  }
  if (message.includes("admin_username_invalid")) {
    return "Enter a valid administrator username.";
  }
  if (message.includes("admin_full_name_invalid")) {
    return "Enter the administrator's full name.";
  }
  if (message.includes("module_requires")) {
    return "A selected module is missing a required dependency.";
  }
  if (message.includes("not_super_admin")) {
    return "Super admin authentication required.";
  }
  return `${fallback}: ${message}`;
}

async function loadHospitalModules(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  hospitalIds: string[],
): Promise<Map<string, string[]>> {
  const modulesByHospital = new Map<string, string[]>();
  if (hospitalIds.length === 0) return modulesByHospital;

  const { data, error } = await admin
    .from("hospital_modules")
    .select("hospital_id, module_key, enabled")
    .in("hospital_id", hospitalIds)
    .eq("enabled", true);

  if (error) throw new Error(error.message);

  for (const row of data ?? []) {
    const list = modulesByHospital.get(row.hospital_id) ?? [];
    list.push(row.module_key);
    modulesByHospital.set(row.hospital_id, list);
  }

  return modulesByHospital;
}

async function loadHospitalUserCounts(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  hospitalIds: string[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (hospitalIds.length === 0) return counts;

  const { data, error } = await admin
    .from("profiles")
    .select("hospital_id")
    .in("hospital_id", hospitalIds);

  if (error) throw new Error(error.message);

  for (const row of data ?? []) {
    if (!row.hospital_id) continue;
    counts.set(row.hospital_id, (counts.get(row.hospital_id) ?? 0) + 1);
  }

  return counts;
}

async function loadLastActivity(
  hospitalIds: string[],
): Promise<Map<string, string>> {
  const lastActivity = new Map<string, string>();
  if (hospitalIds.length === 0) return lastActivity;

  const events = await listPlatformAuditEvents(500);
  const wanted = new Set(hospitalIds);

  for (const event of events) {
    if (!event.hospital_id || !wanted.has(event.hospital_id)) continue;
    if (!lastActivity.has(event.hospital_id)) {
      lastActivity.set(event.hospital_id, event.occurred_at);
    }
  }

  return lastActivity;
}

export async function listHospitals(
  filters: HospitalListFilters = {},
): Promise<HospitalSummary[]> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("hospitals")
    .select(HOSPITAL_COLUMNS)
    .order("name");

  if (error) throw new Error(error.message);

  const hospitals = data ?? [];
  const ids = hospitals.map((hospital) => hospital.id);
  const [modulesByHospital, userCounts, lastActivity] = await Promise.all([
    loadHospitalModules(admin, ids),
    loadHospitalUserCounts(admin, ids),
    loadLastActivity(ids),
  ]);

  const search = filters.search?.trim().toLowerCase() ?? "";
  const status = filters.status ?? "all";

  return hospitals
    .filter((hospital) => {
      if (status !== "all" && hospital.status !== status) return false;
      if (!search) return true;
      return (
        hospital.name.toLowerCase().includes(search) ||
        hospital.code.toLowerCase().includes(search)
      );
    })
    .map((hospital) => ({
      id: hospital.id,
      code: hospital.code,
      name: hospital.name,
      status: normalizeStatus(hospital.status),
      country: hospital.country,
      timezone: hospital.timezone,
      currency: hospital.currency,
      address: hospital.address,
      phone: hospital.phone,
      created_at: hospital.created_at,
      modules: modulesByHospital.get(hospital.id) ?? [],
      users_count: userCounts.get(hospital.id) ?? 0,
      last_activity_at: lastActivity.get(hospital.id) ?? null,
    }));
}

export async function getHospital(id: string): Promise<HospitalDetails | null> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("hospitals")
    .select(HOSPITAL_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const [modulesByHospital, userCounts, lastActivity, settings] = await Promise.all([
    loadHospitalModules(admin, [id]),
    loadHospitalUserCounts(admin, [id]),
    loadLastActivity([id]),
    admin
      .from("hospital_settings")
      .select("tax_rate, logo_path")
      .eq("hospital_id", id)
      .maybeSingle(),
  ]);

  if (settings.error) throw new Error(settings.error.message);

  return {
    id: data.id,
    code: data.code,
    name: data.name,
    status: normalizeStatus(data.status),
    country: data.country,
    timezone: data.timezone,
    currency: data.currency,
    address: data.address,
    phone: data.phone,
    created_at: data.created_at,
    modules: modulesByHospital.get(id) ?? [],
    users_count: userCounts.get(id) ?? 0,
    last_activity_at: lastActivity.get(id) ?? null,
    taxRate: numericToNumber(settings.data?.tax_rate),
    logoPath: settings.data?.logo_path ?? null,
  };
}

function numericToNumber(value: number | string | null | undefined): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return 0;
}

export async function listSupportSessions(hospitalId: string): Promise<SupportSession[]> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("support_sessions")
    .select(
      "id, super_admin_id, mode, status, reason, requested_at, starts_at, expires_at, ended_at",
    )
    .eq("hospital_id", hospitalId)
    .order("requested_at", { ascending: false })
    .limit(50);

  if (error) throw new Error(error.message);

  const sessions = data ?? [];
  const superAdminIds = [...new Set(sessions.map((session) => session.super_admin_id))];
  const names = new Map<string, string>();

  if (superAdminIds.length > 0) {
    const { data: profiles, error: profileError } = await admin
      .from("profiles")
      .select("user_id, full_name")
      .in("user_id", superAdminIds);
    if (profileError) throw new Error(profileError.message);
    for (const profile of profiles ?? []) {
      names.set(profile.user_id, profile.full_name);
    }
  }

  return sessions.map((session) => ({
    id: session.id,
    mode: session.mode === "act" ? "act" : "view",
    status:
      session.status === "requested" ||
      session.status === "approved" ||
      session.status === "active" ||
      session.status === "denied" ||
      session.status === "ended"
        ? session.status
        : "expired",
    reason: session.reason,
    requested_at: session.requested_at,
    starts_at: session.starts_at,
    expires_at: session.expires_at,
    ended_at: session.ended_at,
    super_admin_name: names.get(session.super_admin_id) ?? "Platform support",
  }));
}

export async function listHospitalUsers(hospitalId: string): Promise<HospitalUser[]> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("user_id, username, full_name, is_active, must_change_password, created_at, role_id")
    .eq("hospital_id", hospitalId)
    .order("created_at");

  if (error) throw new Error(error.message);

  const roleIds = [
    ...new Set(
      (data ?? [])
        .map((profile) => profile.role_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const rolesById = new Map<string, { key: string; name: string }>();
  if (roleIds.length > 0) {
    const { data: roles, error: roleError } = await admin
      .from("roles")
      .select("id, key, name")
      .in("id", roleIds);
    if (roleError) throw new Error(roleError.message);
    for (const role of roles ?? []) {
      rolesById.set(role.id, { key: role.key, name: role.name });
    }
  }

  return (data ?? []).map((profile) => {
    const role = profile.role_id ? rolesById.get(profile.role_id) : undefined;
    return {
      user_id: profile.user_id,
      username: profile.username ?? "",
      full_name: profile.full_name,
      is_active: profile.is_active,
      must_change_password: profile.must_change_password,
      created_at: profile.created_at,
      role_key: role?.key ?? null,
      role_name: role?.name ?? null,
    };
  });
}

export async function getHospitalUsage(hospitalId: string): Promise<HospitalUsage> {
  const admin = createSupabaseAdminClient();
  const tables = ["patients", "visits", "invoices", "lab_orders", "prescriptions"] as const;
  const counts = await Promise.all(
    tables.map(async (table) => {
      const { count, error } = await admin
        .from(table)
        .select("id", { count: "exact", head: true })
        .eq("hospital_id", hospitalId);
      if (error) throw new Error(error.message);
      return count ?? 0;
    }),
  );

  return {
    patients: counts[0] ?? 0,
    visits: counts[1] ?? 0,
    invoices: counts[2] ?? 0,
    lab_orders: counts[3] ?? 0,
    prescriptions: counts[4] ?? 0,
  };
}

export async function listPlatformAuditEvents(limit = 100): Promise<PlatformAuditEvent[]> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("list_platform_audit_events", {
      p_limit: limit,
    });

    if (error) return [];
    return (data ?? []).map((event) => ({
      id: event.id,
      occurred_at: event.occurred_at,
      action: event.action,
      table_name: event.table_name,
      actor_role: event.actor_role,
      record_id: event.record_id,
      hospital_id: event.hospital_id,
    }));
  } catch {
    return [];
  }
}

export async function provisionHospital(
  input: HospitalCreateInput,
  actorId: string,
): Promise<ProvisionResult> {
  const context = await getSuperAdminContext();
  if (!context) {
    return { ok: false, error: "Super admin authentication required." };
  }

  const selection = validateModuleSelection(input.modules);
  if (!selection.valid) {
    return { ok: false, error: selection.errors[0] ?? "Invalid module selection." };
  }

  const modules = resolveModuleSelection(input.modules);
  const admin = createSupabaseAdminClient();
  const tempPassword = generateTempPassword();
  const email = toLoginIdentifier(input.code, input.adminUsername);

  const { data: createdUser, error: userError } = await admin.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
    user_metadata: {
      full_name: input.adminFullName,
      provisioned_by: actorId,
    },
  });

  if (userError || !createdUser.user) {
    const message = userError?.message ?? "Could not create the administrator account.";
    return { ok: false, error: mapProvisionError(message) };
  }

  const createdUserId = createdUser.user.id;

  try {
    const supabase = await createSupabaseServerClient();
    const { data: hospitalId, error } = await supabase.rpc("create_hospital", {
      p_input: {
        code: input.code,
        name: input.name,
        country: input.country,
        timezone: input.timezone,
        currency: input.currency,
        taxRate: input.taxRate,
        address: input.address,
        phone: input.phone,
        logoPath: input.logoPath,
        adminUsername: input.adminUsername,
        adminFullName: input.adminFullName,
        modules,
      },
      p_user_id: createdUserId,
    });

    if (error) {
      await admin.auth.admin.deleteUser(createdUserId);
      return { ok: false, error: mapProvisionError(error.message) };
    }

    if (!hospitalId) {
      await admin.auth.admin.deleteUser(createdUserId);
      return { ok: false, error: "Could not create hospital: no hospital id was returned." };
    }

    return {
      ok: true,
      hospitalId,
      code: input.code,
      username: input.adminUsername,
      tempPassword,
    };
  } catch (error) {
    await admin.auth.admin.deleteUser(createdUserId);
    const message = error instanceof Error ? error.message : "Provisioning failed.";
    return { ok: false, error: mapProvisionError(message) };
  }
}

export async function getPlatformDashboardMetrics(): Promise<PlatformDashboardMetrics> {
  const admin = createSupabaseAdminClient();
  const [hospitalsResult, usersResult, enabledModulesResult] = await Promise.all([
    admin
      .from("hospitals")
      .select("id, code, name, status, created_at")
      .order("created_at", { ascending: false }),
    admin
      .from("profiles")
      .select("user_id", { count: "exact", head: true })
      .not("hospital_id", "is", null),
    admin
      .from("hospital_modules")
      .select("module_key")
      .eq("enabled", true),
  ]);

  if (hospitalsResult.error) throw new Error(hospitalsResult.error.message);
  if (usersResult.error) throw new Error(usersResult.error.message);
  if (enabledModulesResult.error) throw new Error(enabledModulesResult.error.message);

  const hospitals = hospitalsResult.data ?? [];
  const enabledCounts = new Map<string, number>();
  for (const row of enabledModulesResult.data ?? []) {
    enabledCounts.set(row.module_key, (enabledCounts.get(row.module_key) ?? 0) + 1);
  }

  const moduleAdoption = getModules().map((mod) => ({
    key: mod.key,
    name: mod.name,
    enabled_hospitals: mod.isCore ? hospitals.length : (enabledCounts.get(mod.key) ?? 0),
  }));

  return {
    totalHospitals: hospitals.length,
    activeHospitals: hospitals.filter((hospital) => hospital.status === "active").length,
    suspendedHospitals: hospitals.filter((hospital) => hospital.status === "suspended").length,
    archivedHospitals: hospitals.filter((hospital) => hospital.status === "archived").length,
    totalUsers: usersResult.count ?? 0,
    moduleAdoption,
    recentHospitals: hospitals.slice(0, 5).map((hospital) => ({
      id: hospital.id,
      code: hospital.code,
      name: hospital.name,
      status: normalizeStatus(hospital.status),
      created_at: hospital.created_at,
    })),
  };
}

export async function setHospitalStatus(
  hospitalId: string,
  status: HospitalStatus,
  reason: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const context = await getSuperAdminContext();
  if (!context) {
    return { ok: false, error: "Super admin authentication required." };
  }

  if (status !== "active" && reason.trim().length < 10) {
    return { ok: false, error: "Enter a reason of at least 10 characters." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_hospital_status", {
    p_hospital_id: hospitalId,
    p_status: status,
    p_reason: reason.trim() || undefined,
  });

  if (error) {
    if (error.message.includes("hospital_not_found")) {
      return { ok: false, error: "Hospital not found." };
    }
    if (error.message.includes("invalid_status")) {
      return { ok: false, error: "Invalid hospital status." };
    }
    return { ok: false, error: "Could not update the hospital status." };
  }

  return { ok: true };
}

export async function updateHospital(
  input: HospitalUpdateInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const context = await getSuperAdminContext();
  if (!context) {
    return { ok: false, error: "Super admin authentication required." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("update_hospital", {
    p_hospital_id: input.hospitalId,
    p_name: input.name,
    p_country: input.country,
    p_timezone: input.timezone,
    p_currency: input.currency,
    p_tax_rate: input.taxRate,
    p_address: input.address,
    p_phone: input.phone,
  });

  if (error) {
    return { ok: false, error: mapProvisionError(error.message, "Could not update the hospital") };
  }

  return { ok: true };
}

export async function resetHospitalAdminPassword(
  hospitalId: string,
  userId?: string,
): Promise<ResetPasswordResult> {
  const context = await getSuperAdminContext();
  if (!context) {
    return { ok: false, error: "Super admin authentication required." };
  }

  const admin = createSupabaseAdminClient();
  const { data: roles, error: roleError } = await admin
    .from("roles")
    .select("id")
    .eq("key", "hospital_admin")
    .or(`hospital_id.is.null,hospital_id.eq.${hospitalId}`);
  if (roleError) return { ok: false, error: "Hospital administrator role is missing." };

  const roleIds = (roles ?? []).map((role) => role.id);
  if (roleIds.length === 0) {
    return { ok: false, error: "Hospital administrator role is missing." };
  }

  let profile: { user_id: string; username: string | null } | null = null;

  if (userId) {
    const { data, error } = await admin
      .from("profiles")
      .select("user_id, username, role_id")
      .eq("hospital_id", hospitalId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return { ok: false, error: "Could not load the administrator profile." };
    if (!data) return { ok: false, error: "This hospital has no administrator account." };

    const { data: grants, error: grantError } = await admin
      .from("user_roles")
      .select("role_id, hospital_id")
      .eq("user_id", userId)
      .in("role_id", roleIds);
    if (grantError) return { ok: false, error: "Could not verify the administrator role." };

    const hasAdminRole =
      (data.role_id !== null && roleIds.includes(data.role_id)) ||
      (grants ?? []).some(
        (grant) => grant.hospital_id === null || grant.hospital_id === hospitalId,
      );
    if (!hasAdminRole) {
      return { ok: false, error: "Only hospital administrator accounts can be reset here." };
    }

    profile = { user_id: data.user_id, username: data.username };
  } else {
    const { data, error } = await admin
      .from("profiles")
      .select("user_id, username")
      .eq("hospital_id", hospitalId)
      .in("role_id", roleIds)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (error) return { ok: false, error: "Could not load the administrator profile." };
    profile = data;

    if (!profile) {
      const { data: grants, error: grantError } = await admin
        .from("user_roles")
        .select("user_id, hospital_id")
        .in("role_id", roleIds);
      if (grantError) return { ok: false, error: "Could not load the administrator profile." };

      const candidateIds = (grants ?? [])
        .filter((grant) => grant.hospital_id === null || grant.hospital_id === hospitalId)
        .map((grant) => grant.user_id);

      if (candidateIds.length > 0) {
        const { data: fallbackProfile, error: fallbackError } = await admin
          .from("profiles")
          .select("user_id, username")
          .eq("hospital_id", hospitalId)
          .in("user_id", candidateIds)
          .order("created_at")
          .limit(1)
          .maybeSingle();
        if (fallbackError) {
          return { ok: false, error: "Could not load the administrator profile." };
        }
        profile = fallbackProfile;
      }
    }
  }

  if (!profile?.username) {
    return { ok: false, error: "This hospital has no administrator account." };
  }

  const tempPassword = generateTempPassword();
  const { error: userError } = await admin.auth.admin.updateUserById(profile.user_id, {
    password: tempPassword,
  });
  if (userError) return { ok: false, error: "Could not reset the administrator password." };

  const { error: flagError } = await admin
    .from("profiles")
    .update({ must_change_password: true })
    .eq("user_id", profile.user_id);
  if (flagError) return { ok: false, error: "Password reset, but the change flag was not set." };

  const supabase = await createSupabaseServerClient();
  await supabase.rpc("record_platform_audit_event", {
    p_action: "hospital.admin_password_reset",
    p_hospital_id: hospitalId,
    p_target_table: "public.profiles",
    p_target_id: profile.user_id,
    p_details: { username: profile.username },
    p_reason: "Super admin reset the hospital administrator password.",
  });

  return { ok: true, username: profile.username, tempPassword };
}

export async function createHospitalAdmin(
  hospitalId: string,
  input: { username: string; fullName: string },
): Promise<CreateHospitalAdminResult> {
  const context = await getSuperAdminContext();
  if (!context) {
    return { ok: false, error: "Super admin authentication required." };
  }

  const hospital = await getHospital(hospitalId);
  if (!hospital) return { ok: false, error: "Hospital not found." };
  if (hospital.status === "archived") {
    return { ok: false, error: "Archived hospitals cannot receive new administrators." };
  }

  const admin = createSupabaseAdminClient();
  const tempPassword = generateTempPassword();
  const email = toLoginIdentifier(hospital.code, input.username);

  const { data: createdUser, error: userError } = await admin.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
    user_metadata: {
      full_name: input.fullName,
      provisioned_by: context.userId,
    },
  });

  if (userError || !createdUser.user) {
    const message = userError?.message ?? "Could not create the administrator account.";
    return { ok: false, error: mapProvisionError(message, "Could not create administrator") };
  }

  const createdUserId = createdUser.user.id;

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("create_hospital_admin", {
      p_hospital_id: hospitalId,
      p_user_id: createdUserId,
      p_username: input.username,
      p_full_name: input.fullName,
    });

    if (error) {
      await admin.auth.admin.deleteUser(createdUserId);
      return { ok: false, error: mapProvisionError(error.message, "Could not create administrator") };
    }

    return { ok: true, username: input.username, tempPassword };
  } catch (error) {
    await admin.auth.admin.deleteUser(createdUserId);
    const message = error instanceof Error ? error.message : "Administrator creation failed.";
    return { ok: false, error: mapProvisionError(message, "Could not create administrator") };
  }
}
