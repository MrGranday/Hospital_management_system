import { cache } from "react";
import { createSupabaseServerClient } from "@/server/supabase/server";
import { getAuthContext } from "@/server/auth/session";

export type HospitalSettings = {
  currency: string;
  taxRate: number;
  timezone: string;
  requirePaymentBeforeRelease: boolean;
  requireLabSecondVerifier: boolean;
  maxCashierDiscountPercent: number | null;
  notificationPreferences: Record<string, unknown>;
  numberFormats: Record<string, unknown>;
};

export const getHospitalSettings = cache(async (): Promise<HospitalSettings> => {
  const auth = await getAuthContext();
  if (!auth?.hospitalId) {
    return {
      currency: "AFN",
      taxRate: 0,
      timezone: "Asia/Kabul",
      requirePaymentBeforeRelease: true,
      requireLabSecondVerifier: false,
      maxCashierDiscountPercent: null,
      notificationPreferences: {},
      numberFormats: {},
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("hospital_settings")
    .select(
      "currency, tax_rate, timezone, require_payment_before_release, require_lab_second_verifier, max_cashier_discount_percent, notification_preferences, number_formats"
    )
    .eq("hospital_id", auth.hospitalId)
    .maybeSingle();

  if (error || !data) {
    return {
      currency: "AFN",
      taxRate: 0,
      timezone: "Asia/Kabul",
      requirePaymentBeforeRelease: true,
      requireLabSecondVerifier: false,
      maxCashierDiscountPercent: null,
      notificationPreferences: {},
      numberFormats: {},
    };
  }

  return {
    currency: data.currency?.trim() || "AFN",
    taxRate: Number(data.tax_rate ?? 0),
    timezone: data.timezone || "Asia/Kabul",
    requirePaymentBeforeRelease: Boolean(data.require_payment_before_release ?? true),
    requireLabSecondVerifier: Boolean(data.require_lab_second_verifier ?? false),
    maxCashierDiscountPercent: data.max_cashier_discount_percent ?? null,
    notificationPreferences: (data.notification_preferences ?? {}) as Record<string, unknown>,
    numberFormats: (data.number_formats ?? {}) as Record<string, unknown>,
  };
});

export async function getCurrency(): Promise<string> {
  const settings = await getHospitalSettings();
  return settings.currency;
}

export async function getTaxRate(): Promise<number> {
  const settings = await getHospitalSettings();
  return settings.taxRate;
}

export async function getRequirePaymentBeforeRelease(): Promise<boolean> {
  const settings = await getHospitalSettings();
  return settings.requirePaymentBeforeRelease;
}

export async function getRequireLabSecondVerifier(): Promise<boolean> {
  const settings = await getHospitalSettings();
  return settings.requireLabSecondVerifier;
}

export async function getMaxCashierDiscountPercent(): Promise<number | null> {
  const settings = await getHospitalSettings();
  return settings.maxCashierDiscountPercent;
}

export async function getNotificationPreferences(): Promise<Record<string, unknown>> {
  const settings = await getHospitalSettings();
  return settings.notificationPreferences;
}

export async function getNumberFormats(): Promise<Record<string, unknown>> {
  const settings = await getHospitalSettings();
  return settings.numberFormats;
}