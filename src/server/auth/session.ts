import "server-only";

import { cache } from "react";

import { parseSessionClaims } from "@/lib/auth/claims";
import { createSupabaseServerClient } from "@/server/supabase/server";

export type AuthContext = {
  userId: string;
  hospitalId: string | null;
  role: string;
  permissions: readonly string[];
  modules: readonly string[];
  mustChangePassword: boolean;
  username: string;
  fullName: string;
  aal: string | null;
};

type FreshAccess = {
  role: string;
  permissions: string[];
  modules: string[];
};

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function parseFreshAccess(value: unknown): FreshAccess | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.role !== "string" || record.role.length === 0) return null;
  return {
    role: record.role,
    permissions: readStringArray(record.permissions),
    modules: readStringArray(record.modules),
  };
}

export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data) return null;

  const claims = parseSessionClaims(data.claims);
  if (!claims) return null;

  const [{ data: profile }, accessResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("username, full_name, must_change_password")
      .eq("user_id", claims.userId)
      .maybeSingle(),
    claims.role === "super_admin"
      ? Promise.resolve({ data: null, error: null })
      : supabase.rpc("current_user_access"),
  ]);

  const fresh = accessResult.error ? null : parseFreshAccess(accessResult.data);

  return {
    userId: claims.userId,
    hospitalId: claims.hospitalId,
    role: fresh?.role ?? claims.role,
    permissions: fresh?.permissions ?? claims.permissions,
    modules: fresh?.modules ?? claims.modules,
    mustChangePassword: profile?.must_change_password ?? claims.mustChangePassword,
    username: profile?.username ?? claims.username,
    fullName: profile?.full_name ?? claims.username,
    aal: claims.aal,
  };
});
