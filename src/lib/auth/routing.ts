import { pagePath } from "@/lib/app-routes";
import type { SessionClaims } from "@/lib/auth/claims";
import { isMfaSatisfied } from "@/lib/auth/mfa";

export const PUBLIC_PATHS = new Set(["/", "/login", "/robots.txt", "/sitemap.xml", "/llms.txt"]);
const ALWAYS_PUBLIC_PATHS = new Set(["/api/health"]);
const MARKETING_PREFIXES = ["/website/"];

export type RouteDecision =
  | { type: "pass" }
  | { type: "redirect"; target: string };

function isPublicMarketingPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/llms.txt" ||
    MARKETING_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

export function resolveRoute(
  claims: SessionClaims | null,
  pathname: string,
): RouteDecision {
  if (ALWAYS_PUBLIC_PATHS.has(pathname) || isPublicMarketingPath(pathname)) {
    return { type: "pass" };
  }

  if (!claims) {
    return PUBLIC_PATHS.has(pathname)
      ? { type: "pass" }
      : { type: "redirect", target: "/login" };
  }

  if (claims.mustChangePassword) {
    return pathname === "/change-password"
      ? { type: "pass" }
      : { type: "redirect", target: "/change-password" };
  }

  const mfaSatisfied = isMfaSatisfied(claims.role, claims.aal);
  if (!mfaSatisfied) {
    return pathname === "/mfa"
      ? { type: "pass" }
      : { type: "redirect", target: "/mfa" };
  }

  const isSuperAdmin = claims.role === "super_admin";
  const homePath = isSuperAdmin ? "/platform" : pagePath("dashboard");

  if (pathname === "/mfa" || pathname === "/login" || pathname === "/change-password") {
    return { type: "redirect", target: homePath };
  }

  const isPlatformPath = pathname === "/platform" || pathname.startsWith("/platform/");

  if (isSuperAdmin && !isPlatformPath) {
    return { type: "redirect", target: "/platform" };
  }

  if (!isSuperAdmin && isPlatformPath) {
    return { type: "redirect", target: homePath };
  }

  return { type: "pass" };
}
