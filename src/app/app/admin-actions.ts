"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { usernameSchema } from "@/lib/auth/identifier";
import { isHospitalRole } from "@/lib/auth/roles";
import {
  HOSPITAL_LOGO_BUCKET,
  HOSPITAL_LOGO_MAX_BYTES,
  logoExtensionForMime,
} from "@/lib/logo";
import {
  buildHospitalLogoPath,
  isSafeHospitalLogoPath,
  processHospitalLogo,
} from "@/server/hospital/logo-image";
import {
  parseDoctorSettingsFormData,
  settingsToDbRow,
} from "@/lib/print/doctor-settings";
import { requirePermission } from "@/server/auth/require-permission";
import { invalidateHospitalMetaCache } from "@/server/hospital/cache";
import { saveOwnPrescriptionSettings } from "@/server/hospital/opd";
import {
  createHospitalStaffUser,
  resetHospitalStaffPassword,
  toggleHospitalStaffActive,
} from "@/server/hospital/admin-setup";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type ActionResult<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export async function updateHospitalSetupAction(formData: FormData): Promise<ActionResult> {
  const ctx = await requirePermission("settings:manage");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const schema = z.object({
    nameEn: z.string().trim().min(2, "English name is required.").max(120),
    nameLocal: z.string().trim().max(120).default(""),
    address: z.string().trim().max(200).default(""),
    phones: z.string().trim().max(200).default(""),
    calendar: z.enum(["jalali", "gregorian", "hijri"]),
    printLanguage: z.enum(["en", "fa", "ps"]),
  });

  const parsed = schema.safeParse({
    nameEn: formData.get("nameEn"),
    nameLocal: formData.get("nameLocal") ?? "",
    address: formData.get("address") ?? "",
    phones: formData.get("phones") ?? "",
    calendar: formData.get("calendar") || "jalali",
    printLanguage: formData.get("printLanguage") || "en",
  });

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid hospital settings." };
  }

  const phones = parsed.data.phones
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  const supabase = await createSupabaseServerClient();
  const { error: hErr } = await supabase
    .from("hospitals")
    .update({
      name_en: parsed.data.nameEn,
      name_local: parsed.data.nameLocal,
      address: parsed.data.address,
      phones,
    })
    .eq("id", ctx.hospitalId);

  if (hErr) return { ok: false, error: hErr.message };

  const { error: sErr } = await supabase
    .from("hospital_settings")
    .upsert({
      hospital_id: ctx.hospitalId,
      calendar: parsed.data.calendar,
      print_language: parsed.data.printLanguage,
      created_by: ctx.userId,
    });

  if (sErr) return { ok: false, error: sErr.message };

  invalidateHospitalMetaCache(ctx.hospitalId);
  revalidatePath("/app/settings");
  return { ok: true };
}

export async function uploadHospitalLogoAction(formData: FormData): Promise<ActionResult> {
  const ctx = await requirePermission("settings:manage");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const logo = formData.get("logo");
  if (!(logo instanceof File) || logo.size === 0) {
    return { ok: false, error: "Choose a logo image file." };
  }
  const ext = logoExtensionForMime(logo.type);
  if (!ext) return { ok: false, error: "Use a PNG, JPEG, or WebP image." };
  if (logo.size > HOSPITAL_LOGO_MAX_BYTES) {
    return { ok: false, error: "Logo must be 2 MB or smaller." };
  }

  const processed = await processHospitalLogo(new Uint8Array(await logo.arrayBuffer()));
  if (!processed.ok) return { ok: false, error: processed.error };

  const admin = createSupabaseAdminClient(ctx.userId);
  const { data: hospital } = await admin
    .from("hospitals")
    .select("logo_path")
    .eq("id", ctx.hospitalId)
    .maybeSingle();
  if (!hospital) return { ok: false, error: "Hospital not found." };

  const path = await buildHospitalLogoPath(ctx.hospitalId);
  const { error: uploadErr } = await admin.storage
    .from(HOSPITAL_LOGO_BUCKET)
    .upload(path, processed.bytes, { contentType: "image/png", upsert: false });
  if (uploadErr) return { ok: false, error: uploadErr.message };

  const { error: updateErr } = await admin
    .from("hospitals")
    .update({ logo_path: path })
    .eq("id", ctx.hospitalId);
  if (updateErr) {
    await admin.storage.from(HOSPITAL_LOGO_BUCKET).remove([path]);
    return { ok: false, error: updateErr.message };
  }

  if (
    hospital.logo_path &&
    hospital.logo_path !== path &&
    isSafeHospitalLogoPath(ctx.hospitalId, hospital.logo_path)
  ) {
    await admin.storage.from(HOSPITAL_LOGO_BUCKET).remove([hospital.logo_path]);
  }

  revalidatePath("/app/settings");
  return { ok: true };
}

export async function addDepartmentAction(formData: FormData): Promise<ActionResult> {
  const ctx = await requirePermission("settings:manage");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2) return { ok: false, error: "Enter department name." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("departments").insert({
    hospital_id: ctx.hospitalId,
    name,
    created_by: ctx.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePath("/app/settings");
  return { ok: true };
}

export async function saveDoctorProfileAction(formData: FormData): Promise<ActionResult> {
  const ctx = await requirePermission("settings:manage");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const schema = z.object({
    userId: z.string().uuid(),
    departmentId: z.string().uuid().nullable(),
    feeAfn: z.coerce.number().int().min(0).max(1_000_000),
  });

  const deptRaw = String(formData.get("departmentId") ?? "").trim();
  const parsed = schema.safeParse({
    userId: formData.get("userId"),
    departmentId: deptRaw || null,
    feeAfn: formData.get("feeAfn"),
  });

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid doctor setup." };
  }

  let settings;
  try {
    settings = parseDoctorSettingsFormData(formData);
  } catch {
    return { ok: false, error: "Invalid doctor prescription settings." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("doctor_profiles").upsert(
    {
      hospital_id: ctx.hospitalId,
      user_id: parsed.data.userId,
      department_id: parsed.data.departmentId,
      consultation_fee_minor: parsed.data.feeAfn,
      ...settingsToDbRow(settings),
      created_by: ctx.userId,
    },
    { onConflict: "hospital_id,user_id" },
  );

  if (error) return { ok: false, error: error.message };
  revalidatePath("/app/settings");
  return { ok: true };
}

export async function saveOwnDoctorSettingsAction(formData: FormData): Promise<ActionResult> {
  let settings;
  try {
    settings = parseDoctorSettingsFormData(formData);
  } catch {
    return { ok: false, error: "Invalid doctor prescription settings." };
  }
  const result = await saveOwnPrescriptionSettings(settings);
  if (!result.ok) return result;
  revalidatePath("/app/opd");
  revalidatePath("/app/settings");
  return { ok: true };
}

export async function saveServiceAction(formData: FormData): Promise<ActionResult> {
  const ctx = await requirePermission("settings:manage");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const schema = z.object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(2, "Enter service name.").max(120),
    priceAfn: z.coerce.number().int().min(0).max(10_000_000),
  });

  const idRaw = String(formData.get("id") ?? "").trim();
  const parsed = schema.safeParse({
    id: idRaw || undefined,
    name: formData.get("name"),
    priceAfn: formData.get("priceAfn"),
  });

  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid service." };
  }

  const supabase = await createSupabaseServerClient();
  if (parsed.data.id) {
    const { error } = await supabase
      .from("services")
      .update({ name: parsed.data.name, price_minor: parsed.data.priceAfn })
      .eq("id", parsed.data.id)
      .eq("hospital_id", ctx.hospitalId);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await supabase.from("services").insert({
      hospital_id: ctx.hospitalId,
      name: parsed.data.name,
      price_minor: parsed.data.priceAfn,
      created_by: ctx.userId,
    });
    if (error) return { ok: false, error: error.message };
  }

  revalidatePath("/app/settings");
  return { ok: true };
}

export async function addWardAction(formData: FormData): Promise<ActionResult> {
  const ctx = await requirePermission("settings:manage");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2) return { ok: false, error: "Enter ward name." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("wards").insert({
    hospital_id: ctx.hospitalId,
    name,
    created_by: ctx.userId,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/app/settings");
  revalidatePath("/app/ipd");
  return { ok: true };
}

export async function addBedAction(formData: FormData): Promise<ActionResult> {
  const ctx = await requirePermission("settings:manage");
  if (!ctx.hospitalId) return { ok: false, error: "Hospital context missing." };

  const schema = z.object({
    wardId: z.string().uuid(),
    bedNumber: z.string().trim().min(1, "Enter bed number.").max(40),
    dailyPriceAfn: z.coerce.number().int().min(0).max(1_000_000),
  });

  const parsed = schema.safeParse({
    wardId: formData.get("wardId"),
    bedNumber: formData.get("bedNumber"),
    dailyPriceAfn: formData.get("dailyPriceAfn"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid bed." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("beds").insert({
    hospital_id: ctx.hospitalId,
    ward_id: parsed.data.wardId,
    bed_number: parsed.data.bedNumber,
    daily_price_minor: parsed.data.dailyPriceAfn,
    status: "free",
    created_by: ctx.userId,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/app/settings");
  revalidatePath("/app/ipd");
  return { ok: true };
}

export async function createStaffAction(
  formData: FormData,
): Promise<ActionResult<{ username: string; tempPassword: string }>> {
  const usernameParsed = usernameSchema.safeParse(formData.get("username"));
  const fullName = String(formData.get("fullName") ?? "").trim();
  const role = String(formData.get("role") ?? "").trim();

  if (!usernameParsed.success) {
    return { ok: false, error: usernameParsed.error.issues[0]?.message ?? "Invalid username." };
  }
  if (fullName.length < 2) {
    return { ok: false, error: "Enter full name." };
  }
  if (!isHospitalRole(role)) {
    return { ok: false, error: "Select a valid fixed role." };
  }

  const res = await createHospitalStaffUser({
    username: usernameParsed.data,
    fullName,
    role,
  });
  if (!res.ok) return res;

  revalidatePath("/app/staff");
  revalidatePath("/app/settings");
  return { ok: true, username: res.username, tempPassword: res.tempPassword };
}

export async function toggleStaffActiveAction(formData: FormData): Promise<ActionResult> {
  const userId = String(formData.get("userId") ?? "");
  const nextActive = formData.get("nextActive") === "true";
  const res = await toggleHospitalStaffActive(userId, nextActive);
  if (!res.ok) return res;
  revalidatePath("/app/staff");
  return { ok: true };
}

export async function resetStaffPasswordAction(
  formData: FormData,
): Promise<ActionResult<{ username: string; tempPassword: string }>> {
  const userId = String(formData.get("userId") ?? "");
  const res = await resetHospitalStaffPassword(userId);
  if (!res.ok) return res;
  revalidatePath("/app/staff");
  return { ok: true, username: res.username, tempPassword: res.tempPassword };
}
