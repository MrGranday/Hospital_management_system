"use server";

import { toLoginUsername } from "@/lib/auth/identifier";
import {
  entitySearchQuerySchema,
  maskPhoneLastFour,
  sanitizeSearchTerm,
  type EntityOption,
} from "@/lib/search/entity-search-schema";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  requireAuthenticatedUser,
  requirePermission,
} from "@/server/auth/require-permission";
import { createSupabaseServerClient } from "@/server/supabase/server";

export async function searchPatientsAction(rawQuery: string): Promise<EntityOption[]> {
  const context = await requirePermission("patients:read");
  if (!context.hospitalId) return [];

  const rate = checkRateLimit(`search:patients:${context.userId}`, {
    limit: 60,
    windowMs: 60_000,
  });
  if (!rate.allowed) return [];

  const parsed = entitySearchQuerySchema.safeParse({ query: rawQuery, limit: 15 });
  if (!parsed.success) return [];

  const clean = sanitizeSearchTerm(parsed.data.query);
  if (clean.length < 2) return [];

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("patients")
    .select("id, mrn, full_name, phone, blood_group")
    .eq("hospital_id", context.hospitalId)
    .is("deleted_at", null)
    .is("merged_into_id", null)
    .or(`full_name.ilike.%${clean}%,mrn.ilike.${clean}%,phone.ilike.${clean}%`)
    .order("full_name", { ascending: true })
    .limit(parsed.data.limit);

  if (error || !data) return [];

  return data.map((row) => ({
    id: row.id,
    label: row.full_name,
    sublabel: `${row.mrn} - ${maskPhoneLastFour(row.phone)}`,
    badge: row.blood_group ?? undefined,
  }));
}

export async function searchProvidersAction(rawQuery: string): Promise<EntityOption[]> {
  const context = await requireAuthenticatedUser();
  if (!context.hospitalId) return [];

  const rate = checkRateLimit(`search:providers:${context.userId}`, {
    limit: 60,
    windowMs: 60_000,
  });
  if (!rate.allowed) return [];

  const parsed = entitySearchQuerySchema.safeParse({ query: rawQuery, limit: 15 });
  if (!parsed.success) return [];

  const clean = sanitizeSearchTerm(parsed.data.query);
  if (clean.length < 2) return [];

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("user_id, full_name, username")
    .eq("hospital_id", context.hospitalId)
    .eq("is_active", true)
    .or(`full_name.ilike.%${clean}%,username.ilike.%${clean}%`)
    .order("full_name", { ascending: true })
    .limit(parsed.data.limit);

  if (error || !data) return [];

  return data.map((row) => ({
    id: row.user_id,
    label: row.full_name,
    sublabel: row.username ? toLoginUsername(row.username) : undefined,
  }));
}
