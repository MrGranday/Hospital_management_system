"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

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
} from "@/server/platform/hospitals";

const NOT_AUTHORIZED = "You do not have permission to manage hospitals.";

const moduleListSchema = z.array(z.string()).max(50);

function parseModules(value: FormDataEntryValue | null): string[] {
  if (typeof value !== "string" || value.trim() === "") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    const result = moduleListSchema.safeParse(parsed);
    return result.success ? result.data : [];
  } catch {
    return [];
  }
}

export type CreateHospitalState =
  | { error: string }
  | {
      created: {
        hospitalId: string;
        code: string;
        username: string;
        tempPassword: string;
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
    name: formData.get("name"),
    country: formData.get("country"),
    timezone: formData.get("timezone"),
    currency: formData.get("currency"),
    taxRate: formData.get("taxRate"),
    address: formData.get("address"),
    phone: formData.get("phone"),
    logoPath: formData.get("logoPath"),
    modules: parseModules(formData.get("modules")),
    adminUsername: formData.get("adminUsername"),
    adminFullName: formData.get("adminFullName"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the hospital details." };
  }

  const result = await provisionHospital(parsed.data, context.userId);
  if (!result.ok) return { error: result.error };

  revalidatePath("/platform");
  revalidatePath("/platform/hospitals");
  revalidatePath("/platform/audit");

  return {
    created: {
      hospitalId: result.hospitalId,
      code: result.code,
      username: result.username,
      tempPassword: result.tempPassword,
    },
  };
}

export async function updateHospitalAction(formData: FormData): Promise<void> {
  const context = await getSuperAdminContext();
  if (!context) redirect("/login");

  const parsed = hospitalUpdateSchema.safeParse({
    hospitalId: formData.get("hospitalId"),
    name: formData.get("name"),
    country: formData.get("country"),
    timezone: formData.get("timezone"),
    currency: formData.get("currency"),
    taxRate: formData.get("taxRate"),
    address: formData.get("address") ?? "",
    phone: formData.get("phone") ?? "",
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

  const result = await updateHospital(parsed.data);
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

export async function setHospitalStatusAction(formData: FormData): Promise<void> {
  const context = await getSuperAdminContext();
  if (!context) redirect("/login");

  const parsed = hospitalStatusChangeSchema.safeParse({
    hospitalId: formData.get("hospitalId"),
    status: formData.get("status"),
    reason: formData.get("reason") ?? "",
  });

  if (!parsed.success) {
    const hospitalId = z.string().uuid().safeParse(formData.get("hospitalId"));
    if (hospitalId.success) {
      redirect(
        `/platform/hospitals/${hospitalId.data}?error=${encodeURIComponent(
          parsed.error.issues[0]?.message ?? "Invalid status change.",
        )}`,
      );
    }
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
  if (!hospitalId.success) return { error: "Unknown hospital." };

  const userIdValue = formData.get("userId");
  const userId =
    typeof userIdValue === "string" && userIdValue.length > 0
      ? z.string().uuid().safeParse(userIdValue)
      : null;
  if (userId && !userId.success) return { error: "Unknown administrator." };

  const result = await resetHospitalAdminPassword(
    hospitalId.data,
    userId?.success ? userId.data : undefined,
  );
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

  const result = await createHospitalAdmin(hospitalId.data, parsed.data);
  if (!result.ok) return { error: result.error };

  revalidatePath(`/platform/hospitals/${hospitalId.data}`);
  revalidatePath("/platform");
  revalidatePath("/platform/audit");

  return { created: { username: result.username, tempPassword: result.tempPassword } };
}
