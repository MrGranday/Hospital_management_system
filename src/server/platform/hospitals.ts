import "server-only";

import { randomBytes } from "node:crypto";

import { toLoginIdentifier } from "@/lib/auth/identifier";
import { HOSPITAL_LOGO_BUCKET } from "@/lib/logo";
import type { HospitalCreateInput, HospitalUpdateInput } from "@/lib/platform/schema";
import {
  buildHospitalLogoPath,
  isSafeHospitalLogoPath,
  processHospitalLogo,
} from "@/server/hospital/logo-image";
import { getSuperAdminContext } from "@/server/platform/guard";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type HospitalStatus = "active" | "suspended";

export type HospitalSummary = {
  id: string;
  code: string;
  nameEn: string;
  nameLocal: string;
  status: HospitalStatus;
  hasIpd: boolean;
  timezone: string;
  currency: string;
  address: string;
  phones: string[];
  logoPath: string | null;
  created_at: string;
  users_count: number;
};

export type HospitalUser = {
  user_id: string;
  username: string;
  full_name: string;
  role: string;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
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

export type PlatformAuditEvent = {
  id: string | number;
  occurred_at: string;
  action: string;
  table_name: string;
  actor_role: string | null;
  record_id: string | null;
  hospital_id: string | null;
};

export type PlatformDashboardMetrics = {
  totalHospitals: number;
  activeHospitals: number;
  suspendedHospitals: number;
  totalUsers: number;
  recentHospitals: HospitalSummary[];
};

function generateTempPassword(): string {
  return randomBytes(12).toString("base64url");
}

function normalizeStatus(status: string): HospitalStatus {
  return status === "suspended" ? "suspended" : "active";
}

function mapHospitalRow(
  row: {
    id: string;
    code: string;
    name_en: string;
    name_local: string;
    status: string;
    has_ipd: boolean;
    timezone: string;
    currency: string;
    address: string;
    phones: string[];
    logo_path: string | null;
    created_at: string;
  },
  usersCount: number,
): HospitalSummary {
  return {
    id: row.id,
    code: row.code,
    nameEn: row.name_en,
    nameLocal: row.name_local,
    status: normalizeStatus(row.status),
    hasIpd: row.has_ipd,
    timezone: row.timezone,
    currency: row.currency,
    address: row.address,
    phones: row.phones ?? [],
    logoPath: row.logo_path,
    created_at: row.created_at,
    users_count: usersCount,
  };
}

export async function getPlatformDashboardMetrics(): Promise<PlatformDashboardMetrics> {
  const ctx = await getSuperAdminContext();
  if (!ctx) {
    return {
      totalHospitals: 0,
      activeHospitals: 0,
      suspendedHospitals: 0,
      totalUsers: 0,
      recentHospitals: [],
    };
  }

  const admin = createSupabaseAdminClient(ctx.userId);
  const [{ data: hospitals }, { count: usersCount }] = await Promise.all([
    admin
      .from("hospitals")
      .select("id, code, name_en, name_local, status, has_ipd, timezone, currency, address, phones, logo_path, created_at")
      .order("created_at", { ascending: false }),
    admin
      .from("profiles")
      .select("user_id", { count: "exact", head: true })
      .not("hospital_id", "is", null),
  ]);

  const rows = hospitals ?? [];
  const activeHospitals = rows.filter((h) => h.status === "active").length;
  const suspendedHospitals = rows.filter((h) => h.status === "suspended").length;

  return {
    totalHospitals: rows.length,
    activeHospitals,
    suspendedHospitals,
    totalUsers: usersCount ?? 0,
    recentHospitals: rows.slice(0, 5).map((r) => mapHospitalRow(r, 0)),
  };
}

export async function listHospitals(filters?: {
  search?: string;
  status?: "all" | HospitalStatus;
}): Promise<HospitalSummary[]> {
  const ctx = await getSuperAdminContext();
  if (!ctx) return [];

  const admin = createSupabaseAdminClient(ctx.userId);
  let query = admin
    .from("hospitals")
    .select("id, code, name_en, name_local, status, has_ipd, timezone, currency, address, phones, logo_path, created_at")
    .order("created_at", { ascending: false });

  if (filters?.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim();
    query = query.or(`name_en.ilike.%${q}%,name_local.ilike.%${q}%,code.ilike.%${q}%`);
  }

  const [{ data: hospitals }, { data: profileRows }] = await Promise.all([
    query,
    admin.from("profiles").select("hospital_id").not("hospital_id", "is", null),
  ]);

  const counts = new Map<string, number>();
  for (const p of profileRows ?? []) {
    if (p.hospital_id) {
      counts.set(p.hospital_id, (counts.get(p.hospital_id) ?? 0) + 1);
    }
  }

  return (hospitals ?? []).map((row) => mapHospitalRow(row, counts.get(row.id) ?? 0));
}

export async function getHospitalDetails(hospitalId: string): Promise<HospitalSummary | null> {
  const ctx = await getSuperAdminContext();
  if (!ctx) return null;

  const admin = createSupabaseAdminClient(ctx.userId);
  const [{ data: hospital }, { count }] = await Promise.all([
    admin
      .from("hospitals")
      .select("id, code, name_en, name_local, status, has_ipd, timezone, currency, address, phones, logo_path, created_at")
      .eq("id", hospitalId)
      .maybeSingle(),
    admin
      .from("profiles")
      .select("user_id", { count: "exact", head: true })
      .eq("hospital_id", hospitalId),
  ]);

  if (!hospital) return null;
  return mapHospitalRow(hospital, count ?? 0);
}

export async function listHospitalUsers(hospitalId: string): Promise<HospitalUser[]> {
  const ctx = await getSuperAdminContext();
  if (!ctx) return [];

  const admin = createSupabaseAdminClient(ctx.userId);
  const { data } = await admin
    .from("profiles")
    .select("user_id, username, full_name, role, is_active, must_change_password, created_at")
    .eq("hospital_id", hospitalId)
    .order("created_at", { ascending: false });

  return data ?? [];
}

export async function provisionHospital(
  input: HospitalCreateInput,
  actorUserId: string,
): Promise<ProvisionResult> {
  const admin = createSupabaseAdminClient(actorUserId);

  const { data: existing } = await admin
    .from("hospitals")
    .select("id")
    .eq("code", input.code)
    .maybeSingle();
  if (existing) {
    return { ok: false, error: "That hospital code is already in use." };
  }

  const { data: hospital, error: hospErr } = await admin
    .from("hospitals")
    .insert({
      code: input.code,
      name_en: input.nameEn,
      name_local: input.nameLocal,
      address: input.address,
      phones: input.phones,
      has_ipd: input.hasIpd,
      timezone: input.timezone,
      currency: input.currency,
      status: "active",
    })
    .select("id, code")
    .single();

  if (hospErr || !hospital) {
    return { ok: false, error: hospErr?.message ?? "Could not create hospital." };
  }

  await admin.from("hospital_settings").upsert({
    hospital_id: hospital.id,
    calendar: "jalali",
    print_language: "en",
    created_by: actorUserId,
  });

  const tempPassword = generateTempPassword();
  const email = toLoginIdentifier(hospital.code, input.adminUsername);
  const { data: authData, error: authErr } = await admin.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
  });

  if (authErr || !authData.user) {
    await admin.from("hospital_settings").delete().eq("hospital_id", hospital.id);
    await admin.from("hospitals").delete().eq("id", hospital.id);
    return { ok: false, error: authErr?.message ?? "Could not create hospital admin account." };
  }

  const { error: profErr } = await admin.from("profiles").insert({
    user_id: authData.user.id,
    hospital_id: hospital.id,
    username: input.adminUsername,
    full_name: input.adminFullName,
    role: "hospital_admin",
    is_active: true,
    must_change_password: true,
    created_by: actorUserId,
  });

  if (profErr) {
    await admin.auth.admin.deleteUser(authData.user.id);
    await admin.from("hospital_settings").delete().eq("hospital_id", hospital.id);
    await admin.from("hospitals").delete().eq("id", hospital.id);
    return { ok: false, error: profErr.message };
  }

  await admin.from("platform_audit_events").insert({
    action: "hospital_created",
    table_name: "hospitals",
    record_id: hospital.id,
    hospital_id: hospital.id,
    actor_id: actorUserId,
    actor_role: "super_admin",
    details: { code: hospital.code, name_en: input.nameEn, has_ipd: input.hasIpd },
  });

  return {
    ok: true,
    hospitalId: hospital.id,
    code: hospital.code,
    username: input.adminUsername,
    tempPassword,
  };
}

export async function updateHospital(
  input: HospitalUpdateInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await getSuperAdminContext();
  if (!ctx) return { ok: false, error: "Forbidden" };

  const admin = createSupabaseAdminClient(ctx.userId);
  const { error } = await admin
    .from("hospitals")
    .update({
      name_en: input.nameEn,
      name_local: input.nameLocal,
      address: input.address,
      phones: input.phones,
      has_ipd: input.hasIpd,
      timezone: input.timezone,
      currency: input.currency,
    })
    .eq("id", input.hospitalId);

  if (error) return { ok: false, error: error.message };

  await admin.from("platform_audit_events").insert({
    action: "hospital_updated",
    table_name: "hospitals",
    record_id: input.hospitalId,
    hospital_id: input.hospitalId,
    actor_id: ctx.userId,
    actor_role: "super_admin",
    details: { name_en: input.nameEn, has_ipd: input.hasIpd },
  });

  return { ok: true };
}

export async function uploadHospitalLogo(
  hospitalId: string,
  file: File,
): Promise<{ ok: true; logoPath: string } | { ok: false; error: string }> {
  const ctx = await getSuperAdminContext();
  if (!ctx) return { ok: false, error: "Forbidden" };

  const processed = await processHospitalLogo(new Uint8Array(await file.arrayBuffer()));
  if (!processed.ok) return { ok: false, error: processed.error };

  const admin = createSupabaseAdminClient(ctx.userId);
  const { data: hospital } = await admin
    .from("hospitals")
    .select("id, logo_path")
    .eq("id", hospitalId)
    .maybeSingle();
  if (!hospital) return { ok: false, error: "Hospital not found." };

  const path = await buildHospitalLogoPath(hospitalId);
  const { error: uploadErr } = await admin.storage
    .from(HOSPITAL_LOGO_BUCKET)
    .upload(path, processed.bytes, { contentType: "image/png", upsert: false });
  if (uploadErr) return { ok: false, error: uploadErr.message };

  const { error: updateErr } = await admin
    .from("hospitals")
    .update({ logo_path: path })
    .eq("id", hospitalId);
  if (updateErr) {
    await admin.storage.from(HOSPITAL_LOGO_BUCKET).remove([path]);
    return { ok: false, error: updateErr.message };
  }

  if (
    hospital.logo_path &&
    hospital.logo_path !== path &&
    isSafeHospitalLogoPath(hospitalId, hospital.logo_path)
  ) {
    await admin.storage.from(HOSPITAL_LOGO_BUCKET).remove([hospital.logo_path]);
  }

  await admin.from("platform_audit_events").insert({
    action: "hospital_logo_updated",
    table_name: "hospitals",
    record_id: hospitalId,
    hospital_id: hospitalId,
    actor_id: ctx.userId,
    actor_role: "super_admin",
    details: { logo_path: path },
  });

  return { ok: true, logoPath: path };
}

export async function setHospitalStatus(
  hospitalId: string,
  status: HospitalStatus,
  reason = "",
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await getSuperAdminContext();
  if (!ctx) return { ok: false, error: "Forbidden" };

  const admin = createSupabaseAdminClient(ctx.userId);
  const { error } = await admin
    .from("hospitals")
    .update({ status })
    .eq("id", hospitalId);

  if (error) return { ok: false, error: error.message };

  await admin.from("platform_audit_events").insert({
    action: status === "suspended" ? "hospital_suspended" : "hospital_activated",
    table_name: "hospitals",
    record_id: hospitalId,
    hospital_id: hospitalId,
    actor_id: ctx.userId,
    actor_role: "super_admin",
    details: { status, reason },
  });

  return { ok: true };
}

export async function createHospitalAdmin(
  hospitalId: string,
  username: string,
  fullName: string,
): Promise<CreateHospitalAdminResult> {
  const ctx = await getSuperAdminContext();
  if (!ctx) return { ok: false, error: "Forbidden" };

  const admin = createSupabaseAdminClient(ctx.userId);
  const { data: hospital } = await admin
    .from("hospitals")
    .select("id, code")
    .eq("id", hospitalId)
    .maybeSingle();
  if (!hospital) return { ok: false, error: "Hospital not found." };

  const tempPassword = generateTempPassword();
  const email = toLoginIdentifier(hospital.code, username);
  const { data: authData, error: authErr } = await admin.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
  });
  if (authErr || !authData.user) {
    return { ok: false, error: authErr?.message ?? "Could not create user." };
  }

  const { error: profErr } = await admin.from("profiles").insert({
    user_id: authData.user.id,
    hospital_id: hospital.id,
    username,
    full_name: fullName,
    role: "hospital_admin",
    is_active: true,
    must_change_password: true,
    created_by: ctx.userId,
  });

  if (profErr) {
    await admin.auth.admin.deleteUser(authData.user.id);
    return { ok: false, error: profErr.message };
  }

  return { ok: true, username, tempPassword };
}

export async function resetHospitalAdminPassword(
  hospitalId: string,
  userId: string,
): Promise<ResetPasswordResult> {
  const ctx = await getSuperAdminContext();
  if (!ctx) return { ok: false, error: "Forbidden" };

  const admin = createSupabaseAdminClient(ctx.userId);
  const { data: profile } = await admin
    .from("profiles")
    .select("user_id, username, hospital_id, role")
    .eq("user_id", userId)
    .eq("hospital_id", hospitalId)
    .maybeSingle();

  if (!profile) return { ok: false, error: "User not found in this hospital." };

  const tempPassword = generateTempPassword();
  const { error: authErr } = await admin.auth.admin.updateUserById(userId, {
    password: tempPassword,
  });
  if (authErr) return { ok: false, error: authErr.message };

  await admin
    .from("profiles")
    .update({ must_change_password: true })
    .eq("user_id", userId);

  return { ok: true, username: profile.username, tempPassword };
}

export async function listPlatformAuditEvents(): Promise<PlatformAuditEvent[]> {
  const ctx = await getSuperAdminContext();
  if (!ctx) return [];

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("platform_audit_events")
    .select("id, occurred_at, action, table_name, actor_role, record_id, hospital_id")
    .order("occurred_at", { ascending: false })
    .limit(100);

  return data ?? [];
}
