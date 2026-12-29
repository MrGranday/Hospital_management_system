import "server-only";

import { revalidateTag, unstable_cache } from "next/cache";

import { createSupabaseAdminClient } from "@/server/supabase/admin";

export type CachedHospitalMeta = {
  id: string;
  code: string;
  nameEn: string;
  nameLocal: string;
  address: string;
  phones: string[];
  logoPath: string | null;
  hasIpd: boolean;
  timezone: string;
  currency: string;
  calendar: "jalali" | "gregorian";
  printLanguage: "en" | "fa" | "ps";
};

export function hospitalMetaTag(hospitalId: string): string {
  return `hospital-meta-${hospitalId}`;
}

export function invalidateHospitalMetaCache(hospitalId: string): void {
  revalidateTag(hospitalMetaTag(hospitalId), "max");
}

export async function getCachedHospitalMeta(
  hospitalId: string,
): Promise<CachedHospitalMeta | null> {
  const fetchMeta = unstable_cache(
    async (): Promise<CachedHospitalMeta | null> => {
      const admin = createSupabaseAdminClient();
      const [{ data: hospital }, { data: settings }] = await Promise.all([
        admin
          .from("hospitals")
          .select("id, code, name_en, name_local, address, phones, logo_path, has_ipd, timezone, currency")
          .eq("id", hospitalId)
          .maybeSingle(),
        admin
          .from("hospital_settings")
          .select("calendar, print_language")
          .eq("hospital_id", hospitalId)
          .maybeSingle(),
      ]);

      if (!hospital) return null;

      return {
        id: hospital.id,
        code: hospital.code,
        nameEn: hospital.name_en,
        nameLocal: hospital.name_local,
        address: hospital.address,
        phones: hospital.phones ?? [],
        logoPath: hospital.logo_path,
        hasIpd: hospital.has_ipd,
        timezone: hospital.timezone,
        currency: hospital.currency,
        calendar: settings?.calendar === "gregorian" ? "gregorian" : "jalali",
        printLanguage:
          settings?.print_language === "fa" || settings?.print_language === "ps"
            ? settings.print_language
            : "en",
      };
    },
    ["hospital-meta", hospitalId],
    {
      revalidate: 300,
      tags: [hospitalMetaTag(hospitalId)],
    },
  );

  return fetchMeta();
}
