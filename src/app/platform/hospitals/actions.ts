"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  HOSPITAL_LOGO_MAX_BYTES,
  logoExtensionForMime,
} from "@/lib/logo";
import {
  hospitalAdminCreateSchema,
  hospitalCreateSchema,
  hospitalStatusChangeSchema,
  hospitalUpdateSchema,
} from "@/lib/platform/schema";
import { getSuperAdminContext } from "@/server/platform/guard";
import {
  createHospitalAdmin,
  provisionHospital,
  resetHospitalAdminPassword,
  setHospitalStatus,
  updateHospital,
  uploadHospitalLogo,
} from "@/server/platform/hospitals";

const NOT_AUTHORIZED = "You do not have permission to manage hospitals.";

function readLogoFile(formData: FormData): { file: File | null; error?: string } {
  const raw = formData.get("logo");
  if (!(raw instanceof File) || raw.size === 0) return { file: null };
  if (!logoExtensionForMime(raw.type)) {
    return { file: null, error: "Logo must be a PNG, JPEG, or WebP image." };
  }
  if (raw.size > HOSPITAL_LOGO_MAX_BYTES) {
    return { file: null, error: "Logo must be 2 MB or smaller." };
  }
  return { file: raw };
}

export type CreateHospitalState =
  | { error: string }
  | {
      created: {
        hospitalId: string;
        code: string;
        username: string;
        tempPassword: string;
        logoWarning?: string;
      };
    }
  | undefined;

export async function createHospitalAction(
  _previous: CreateHospitalState,
  formData: FormData,
): Promise<CreateHospitalState> {
  const context = await getSuperAdminContext();
  if (!context) return { error: NOT_AUTHORIZED };

  const parsed = hospitalCreateSchema.safeParse({
    code: formData.get("code"),
    nameEn: formData.get("nameEn"),
    nameLocal: formData.get("nameLocal") ?? "",
    address: formData.get("address") ?? "",
    phones: formData.get("phones") ?? "",
    hasIpd: formData.get("hasIpd") === "true",
    timezone: formData.get("timezone") || "Asia/Kabul",
    currency: formData.get("currency") || "AFN",
    adminUsername: formData.get("adminUsername"),
    adminFullName: formData.get("adminFullName"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the hospital details." };
  }

  const logo = readLogoFile(formData);
  if (logo.error) return { error: logo.error };

  const result = await provisionHospital(parsed.data, context.userId);
  if (!result.ok) return { error: result.error };

  let logoWarning: string | undefined;
  if (logo.file) {
    const logoResult = await uploadHospitalLogo(result.hospitalId, logo.file);
    if (!logoResult.ok) logoWarning = `Hospital created, but logo upload failed: ${logoResult.error}`;
  }

  revalidatePath("/platform");
  revalidatePath("/platform/hospitals");
  revalidatePath("/platform/audit");

  return {
    created: {
      hospitalId: result.hospitalId,
      code: result.code,
      username: result.username,
      tempPassword: result.tempPassword,
      logoWarning,
    },
  };
}

export async function updateHospitalAction(formData: FormData): Promise<void> {
  const context = await getSuperAdminContext();
  if (!context) redirect("/login");

  const parsed = hospitalUpdateSchema.safeParse({
    hospitalId: formData.get("hospitalId"),
    nameEn: formData.get("nameEn"),
    nameLocal: formData.get("nameLocal") ?? "",
    address: formData.get("address") ?? "",
    phones: formData.get("phones") ?? "",
    hasIpd: formData.get("hasIpd") === "true",
    timezone: formData.get("timezone") || "Asia/Kabul",
    currency: formData.get("currency") || "AFN",
  });

  if (!parsed.success) {
    const hospitalId = z.string().uuid().safeParse(formData.get("hospitalId"));
    if (hospitalId.success) {
      redirect(
        `/platform/hospitals/${hospitalId.data}?error=${encodeURIComponent(
          parsed.error.issues[0]?.message ?? "Check the hospital details.",
        )}`,
      );
    }
    redirect("/platform/hospitals");
  }

  const logo = readLogoFile(formData);
  if (logo.error) {
    redirect(
      `/platform/hospitals/${parsed.data.hospitalId}?error=${encodeURIComponent(logo.error)}`,
    );
  }

  const result = await updateHospital(parsed.data);
  if (!result.ok) {
    redirect(
      `/platform/hospitals/${parsed.data.hospitalId}?error=${encodeURIComponent(result.error)}`,
    );
  }

  if (logo.file) {
    const logoResult = await uploadHospitalLogo(parsed.data.hospitalId, logo.file);
    if (!logoResult.ok) {
      redirect(
        `/platform/hospitals/${parsed.data.hospitalId}?error=${encodeURIComponent(
          `Details saved, but logo upload failed: ${logoResult.error}`,
        )}`,
      );
    }
  }

  revalidatePath("/platform");
  revalidatePath("/platform/hospitals");
  revalidatePath(`/platform/hospitals/${parsed.data.hospitalId}`);
  revalidatePath("/platform/audit");
  redirect(`/platform/hospitals/${parsed.data.hospitalId}`);
}

export async function setHospitalStatusAction(formData: FormData): Promise<void> {
  const context = await getSuperAdminContext();
  if (!context) redirect("/login");

  const parsed = hospitalStatusChangeSchema.safeParse({
    hospitalId: formData.get("hospitalId"),
    status: formData.get("status"),
    reason: formData.get("reason") ?? "",
  });

  if (!parsed.success) {
    redirect("/platform/hospitals");
  }

  const result = await setHospitalStatus(
    parsed.data.hospitalId,
    parsed.data.status,
    parsed.data.reason,
  );

  if (!result.ok) {
    redirect(
      `/platform/hospitals/${parsed.data.hospitalId}?error=${encodeURIComponent(result.error)}`,
    );
  }

  revalidatePath("/platform");
  revalidatePath("/platform/hospitals");
  revalidatePath(`/platform/hospitals/${parsed.data.hospitalId}`);
  revalidatePath("/platform/audit");
  redirect(`/platform/hospitals/${parsed.data.hospitalId}`);
}

export type ResetPasswordState =
  | { error: string }
  | { reset: { username: string; tempPassword: string } }
  | undefined;

export async function resetAdminPasswordAction(
  _previous: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  const context = await getSuperAdminContext();
  if (!context) return { error: NOT_AUTHORIZED };

  const hospitalId = z.string().uuid().safeParse(formData.get("hospitalId"));
  const userId = z.string().uuid().safeParse(formData.get("userId"));
  if (!hospitalId.success || !userId.success) {
    return { error: "Invalid hospital or administrator." };
  }

  const result = await resetHospitalAdminPassword(hospitalId.data, userId.data);
  if (!result.ok) return { error: result.error };

  revalidatePath(`/platform/hospitals/${hospitalId.data}`);
  revalidatePath("/platform/audit");
  return { reset: { username: result.username, tempPassword: result.tempPassword } };
}

export type CreateAdminState =
  | { error: string }
  | { created: { username: string; tempPassword: string } }
  | undefined;

export async function createHospitalAdminAction(
  _previous: CreateAdminState,
  formData: FormData,
): Promise<CreateAdminState> {
  const context = await getSuperAdminContext();
  if (!context) return { error: NOT_AUTHORIZED };

  const hospitalId = z.string().uuid().safeParse(formData.get("hospitalId"));
  if (!hospitalId.success) return { error: "Unknown hospital." };

  const parsed = hospitalAdminCreateSchema.safeParse({
    username: formData.get("username"),
    fullName: formData.get("fullName"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the administrator details." };
  }

  const result = await createHospitalAdmin(
    hospitalId.data,
    parsed.data.username,
    parsed.data.fullName,
  );
  if (!result.ok) return { error: result.error };

  revalidatePath(`/platform/hospitals/${hospitalId.data}`);
  revalidatePath("/platform");
  revalidatePath("/platform/audit");
  return { created: { username: result.username, tempPassword: result.tempPassword } };
}
