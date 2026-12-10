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
  const context = await requirePermission("reception:patient:read");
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

export async function searchSuppliersAction(rawQuery: string): Promise<EntityOption[]> {
  const context = await requirePermission("inventory:supplier:read");
  if (!context.hospitalId) return [];

  const rate = checkRateLimit(`search:suppliers:${context.userId}`, {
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
    .from("suppliers")
    .select("id, name, contact_name, contact_phone, contact_email, is_active")
    .eq("hospital_id", context.hospitalId)
    .is("deleted_at", null)
    .or(`name.ilike.%${clean}%,contact_name.ilike.%${clean}%,contact_phone.ilike.${clean}%,contact_email.ilike.${clean}%`)
    .order("name", { ascending: true })
    .limit(parsed.data.limit);

  if (error || !data) return [];

  return data.map((row) => ({
    id: row.id,
    label: row.name,
    sublabel: row.contact_name ? `${row.contact_name} - ${maskPhoneLastFour(row.contact_phone)}` : maskPhoneLastFour(row.contact_phone),
    badge: row.is_active ? "active" : "inactive",
  }));
}

export async function searchMedicinesAction(rawQuery: string): Promise<EntityOption[]> {
  const context = await requirePermission("pharmacy:catalog:read");
  if (!context.hospitalId) return [];

  const rate = checkRateLimit(`search:medicines:${context.userId}`, {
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
    .from("items")
    .select("id, name, sku, category, unit")
    .eq("hospital_id", context.hospitalId)
    .is("deleted_at", null)
    .eq("is_active", true)
    .or(`name.ilike.%${clean}%,sku.ilike.${clean}%,generic_name.ilike.%${clean}%`)
    .order("name", { ascending: true })
    .limit(parsed.data.limit);

  if (error || !data) return [];

  return data.map((row) => ({
    id: row.id,
    label: row.name,
    sublabel: `${row.sku} · ${row.category} · ${row.unit}`,
    badge: row.category ?? undefined,
  }));
}

export async function searchServicesAction(rawQuery: string): Promise<EntityOption[]> {
  const context = await requirePermission("services:read");
  if (!context.hospitalId) return [];

  const rate = checkRateLimit(`search:services:${context.userId}`, {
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
    .from("services")
    .select("id, code, name, category, unit_price_minor, currency, is_taxable")
    .eq("hospital_id", context.hospitalId)
    .eq("is_active", true)
    .or(`name.ilike.%${clean}%,code.ilike.${clean}%,description.ilike.%${clean}%`)
    .order("name", { ascending: true })
    .limit(parsed.data.limit);

  if (error || !data) return [];

  return data.map((row) => ({
    id: row.id,
    label: row.name,
    sublabel: `${row.code} · ${row.category} · ${row.unit_price_minor / 100} ${row.currency}`,
    badge: row.category ?? undefined,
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
