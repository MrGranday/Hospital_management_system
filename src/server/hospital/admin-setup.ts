import "server-only";

import { randomBytes } from "node:crypto";

import { toLoginIdentifier } from "@/lib/auth/identifier";
import { isHospitalRole } from "@/lib/auth/roles";
import { HOSPITAL_LOGO_BUCKET } from "@/lib/logo";
import {
  mapDoctorProfileSettings,
  type DoctorPrescriptionSettings,
} from "@/lib/print/doctor-settings";
import type { CalendarSystem } from "@/lib/time/hospital-time";
import { requirePermission } from "@/server/auth/require-permission";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type AdminSetupData = {
  hospital: {
    id: string;
    code: string;
    nameEn: string;
    nameLocal: string;
    address: string;
    phones: string[];
    hasIpd: boolean;
    logoUrl: string | null;
    calendar: CalendarSystem;
    printLanguage: "en" | "fa" | "ps";
  };
  departments: Array<{ id: string; name: string }>;
  doctors: Array<{
    user_id: string;
    full_name: string;
    username: string;
    department_id: string | null;
    consultation_fee_minor: number;
    settings: DoctorPrescriptionSettings;
  }>;
  services: Array<{ id: string; name: string; price_minor: number }>;
  expenseCategories: Array<{ id: string; name: string }>;
  wards: Array<{
    id: string;
    name: string;
    beds: Array<{ id: string; bed_number: string; daily_price_minor: number; status: string }>;
  }>;
};

export async function getAdminSetupData(): Promise<AdminSetupData> {
  const ctx = await requirePermission("settings:manage");
  const hospitalId = ctx.hospitalId;
  if (!hospitalId) throw new Error("Hospital context required");

  const supabase = await createSupabaseServerClient();

  const [
    { data: hospital },
    { data: settings },
    { data: departments },
    { data: doctorUsers },
    { data: doctorProfiles },
    { data: services },
    { data: expenseCategories },
    { data: wards },
    { data: beds },
  ] = await Promise.all([
    supabase
      .from("hospitals")
      .select("id, code, name_en, name_local, address, phones, has_ipd, logo_path")
      .eq("id", hospitalId)
      .single(),
    supabase
      .from("hospital_settings")
      .select("calendar, print_language")
      .eq("hospital_id", hospitalId)
      .maybeSingle(),
    supabase
      .from("departments")
      .select("id, name")
      .eq("hospital_id", hospitalId)
      .order("name"),
    supabase
      .from("profiles")
      .select("user_id, full_name, username")
      .eq("hospital_id", hospitalId)
      .eq("role", "doctor")
      .eq("is_active", true)
      .order("full_name"),
    supabase
      .from("doctor_profiles")
      .select(
        "user_id, department_id, consultation_fee_minor, prescription_header, prescription_footer, qualification_en, qualification_local, specialty_en, specialty_local, license_no, phone, print_paper_size, print_language, print_show_complaint, print_show_history, print_show_examination, print_show_diagnosis, print_show_tests, print_show_allergies",
      )
      .eq("hospital_id", hospitalId),
    supabase
      .from("services")
      .select("id, name, price_minor")
      .eq("hospital_id", hospitalId)
      .order("name"),
    supabase
      .from("expense_categories")
      .select("id, name")
      .eq("hospital_id", hospitalId)
      .order("name"),
    supabase
      .from("wards")
      .select("id, name")
      .eq("hospital_id", hospitalId)
      .order("name"),
    supabase
      .from("beds")
      .select("id, ward_id, bed_number, daily_price_minor, status")
      .eq("hospital_id", hospitalId)
      .order("bed_number"),
  ]);

  const profileMap = new Map(
    (doctorProfiles ?? []).map((dp) => [dp.user_id, dp]),
  );

  const doctors = (doctorUsers ?? []).map((u) => {
    const dp = profileMap.get(u.user_id);
    return {
      user_id: u.user_id,
      full_name: u.full_name,
      username: u.username,
      department_id: dp?.department_id ?? null,
      consultation_fee_minor: dp?.consultation_fee_minor ?? 0,
      settings: mapDoctorProfileSettings(dp),
    };
  });

  const bedsByWard = new Map<
    string,
    Array<{ id: string; bed_number: string; daily_price_minor: number; status: string }>
  >();
  for (const b of beds ?? []) {
    const list = bedsByWard.get(b.ward_id) ?? [];
    list.push({
      id: b.id,
      bed_number: b.bed_number,
      daily_price_minor: b.daily_price_minor,
      status: b.status,
    });
    bedsByWard.set(b.ward_id, list);
  }

  return {
    hospital: {
      id: hospital?.id ?? hospitalId,
      code: hospital?.code ?? "",
      nameEn: hospital?.name_en ?? "",
      nameLocal: hospital?.name_local ?? "",
      address: hospital?.address ?? "",
      phones: hospital?.phones ?? [],
      hasIpd: hospital?.has_ipd ?? false,
      logoUrl: hospital?.logo_path
        ? supabase.storage.from(HOSPITAL_LOGO_BUCKET).getPublicUrl(hospital.logo_path).data
            .publicUrl
        : null,
      calendar:
        settings?.calendar === "gregorian" || settings?.calendar === "hijri"
          ? settings.calendar
          : "jalali",
      printLanguage:
        settings?.print_language === "fa" || settings?.print_language === "ps"
          ? settings.print_language
          : "en",
    },
    departments: departments ?? [],
    doctors,
    services: services ?? [],
    expenseCategories: expenseCategories ?? [],
    wards: (wards ?? []).map((w) => ({
      id: w.id,
      name: w.name,
      beds: bedsByWard.get(w.id) ?? [],
    })),
  };
}

export type StaffMember = {
  user_id: string;
  username: string;
  full_name: string;
  role: string;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
};

export async function listHospitalStaff(): Promise<StaffMember[]> {
  const ctx = await requirePermission("users:manage");
  if (!ctx.hospitalId) return [];

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("profiles")
    .select("user_id, username, full_name, role, is_active, must_change_password, created_at")
    .eq("hospital_id", ctx.hospitalId)
    .order("created_at", { ascending: false });

  return data ?? [];
}

export async function createHospitalStaffUser(input: {
  username: string;
  fullName: string;
  role: string;
}): Promise<{ ok: true; username: string; tempPassword: string } | { ok: false; error: string }> {
  const ctx = await requirePermission("users:manage");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  if (!isHospitalRole(input.role)) {
    return { ok: false, error: "Invalid fixed role." };
  }

  const admin = createSupabaseAdminClient();
  const { data: hospital } = await admin
    .from("hospitals")
    .select("code")
    .eq("id", ctx.hospitalId)
    .single();
  if (!hospital) return { ok: false, error: "Hospital not found." };

  const tempPassword = randomBytes(12).toString("base64url");
  const email = toLoginIdentifier(hospital.code, input.username);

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
    hospital_id: ctx.hospitalId,
    username: input.username,
    full_name: input.fullName,
    role: input.role,
    is_active: true,
    must_change_password: true,
    created_by: ctx.userId,
  });

  if (profErr) {
    await admin.auth.admin.deleteUser(authData.user.id);
    return { ok: false, error: profErr.message };
  }

  return { ok: true, username: input.username, tempPassword };
}

export async function toggleHospitalStaffActive(
  targetUserId: string,
  isActive: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requirePermission("users:manage");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  if (targetUserId === ctx.userId && !isActive) {
    return { ok: false, error: "You cannot deactivate your own account." };
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("profiles")
    .update({ is_active: isActive })
    .eq("user_id", targetUserId)
    .eq("hospital_id", ctx.hospitalId);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function resetHospitalStaffPassword(
  targetUserId: string,
): Promise<{ ok: true; username: string; tempPassword: string } | { ok: false; error: string }> {
  const ctx = await requirePermission("users:manage");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("username")
    .eq("user_id", targetUserId)
    .eq("hospital_id", ctx.hospitalId)
    .maybeSingle();

  if (!profile) return { ok: false, error: "Staff user not found." };

  const tempPassword = randomBytes(12).toString("base64url");
  const { error: authErr } = await admin.auth.admin.updateUserById(targetUserId, {
    password: tempPassword,
  });
  if (authErr) return { ok: false, error: authErr.message };

  await admin
    .from("profiles")
    .update({ must_change_password: true })
    .eq("user_id", targetUserId)
    .eq("hospital_id", ctx.hospitalId);

  return { ok: true, username: profile.username, tempPassword };
}

export async function listHospitalAuditLog(limit = 100) {
  const ctx = await requirePermission("audit:read");
  if (!ctx.hospitalId) return [];

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .schema("audit")
    .from("events")
    .select("id, occurred_at, action, table_name, actor_role, record_id, reason")
    .eq("hospital_id", ctx.hospitalId)
    .order("occurred_at", { ascending: false })
    .limit(limit);

  return data ?? [];
}
