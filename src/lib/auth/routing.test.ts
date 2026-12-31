import { describe, expect, it } from "vitest";

import type { SessionClaims } from "./claims";
import { resolveRoute } from "./routing";

const superAdminClaims: SessionClaims = {
  userId: "cde2f6fb-b267-4029-84be-c6ffb0e6323e",
  hospitalId: null,
  role: "super_admin",
  permissions: ["audit:read", "hospitals:manage", "hospitals:read"],
  modules: [],
  mustChangePassword: false,
  username: "admin",
  aal: "aal1",
};

const hospitalAdminClaims: SessionClaims = {
  userId: "243d7ba0-0c1f-4c6d-91d7-b3fe3a5304d9",
  hospitalId: "a35023d7-05ad-494d-8499-460f71c301c9",
  role: "hospital_admin",
  permissions: ["users:read", "patients:read"],
  modules: ["reception", "opd"],
  mustChangePassword: false,
  username: "ahmadshah",
  aal: "aal1",
};

const doctorClaims: SessionClaims = {
  userId: "55555555-0c1f-4c6d-91d7-b3fe3a5304d9",
  hospitalId: "a35023d7-05ad-494d-8499-460f71c301c9",
  role: "doctor",
  permissions: ["patients:read"],
  modules: ["reception", "opd"],
  mustChangePassword: false,
  username: "doctor1",
  aal: "aal1",
};

describe("resolveRoute", () => {
  describe("unauthenticated", () => {
    it("allows access to public paths like /login and the marketing website", () => {
      expect(resolveRoute(null, "/login")).toEqual({ type: "pass" });
      expect(resolveRoute(null, "/")).toEqual({ type: "pass" });
      expect(resolveRoute(null, "/website/css/site.css")).toEqual({ type: "pass" });
      expect(resolveRoute(null, "/robots.txt")).toEqual({ type: "pass" });
      expect(resolveRoute(null, "/sitemap.xml")).toEqual({ type: "pass" });
      expect(resolveRoute(null, "/llms.txt")).toEqual({ type: "pass" });
    });

    it("allows unauthenticated access to the health endpoint", () => {
      expect(resolveRoute(null, "/api/health")).toEqual({ type: "pass" });
    });

    it("redirects protected paths to /login", () => {
      expect(resolveRoute(null, "/platform")).toEqual({ type: "redirect", target: "/login" });
      expect(resolveRoute(null, "/mfa")).toEqual({ type: "redirect", target: "/login" });
      expect(resolveRoute(null, "/patients")).toEqual({ type: "redirect", target: "/login" });
      expect(resolveRoute(null, "/app/dashboard")).toEqual({ type: "redirect", target: "/login" });
    });
  });

  describe("must change password", () => {
    const claims = { ...superAdminClaims, mustChangePassword: true };

    it("allows access to /change-password", () => {
      expect(resolveRoute(claims, "/change-password")).toEqual({ type: "pass" });
    });

    it("redirects protected paths to /change-password", () => {
      expect(resolveRoute(claims, "/platform")).toEqual({ type: "redirect", target: "/change-password" });
      expect(resolveRoute(claims, "/mfa")).toEqual({ type: "redirect", target: "/change-password" });
      expect(resolveRoute(claims, "/app/dashboard")).toEqual({
        type: "redirect",
        target: "/change-password",
      });
    });

    it("keeps the public marketing website readable", () => {
      expect(resolveRoute(claims, "/")).toEqual({ type: "pass" });
      expect(resolveRoute(claims, "/llms.txt")).toEqual({ type: "pass" });
    });
  });

  describe("MFA required but not satisfied", () => {
    it("allows super_admin on /mfa without redirecting back to /platform (no loop)", () => {
      expect(resolveRoute(superAdminClaims, "/mfa")).toEqual({ type: "pass" });
    });

    it("redirects super_admin from /platform or protected routes to /mfa", () => {
      expect(resolveRoute(superAdminClaims, "/platform")).toEqual({ type: "redirect", target: "/mfa" });
      expect(resolveRoute(superAdminClaims, "/platform/hospitals")).toEqual({ type: "redirect", target: "/mfa" });
      expect(resolveRoute(superAdminClaims, "/login")).toEqual({ type: "redirect", target: "/mfa" });
    });

    it("does not require MFA for hospital_admin", () => {
      expect(resolveRoute(hospitalAdminClaims, "/mfa")).toEqual({
        type: "redirect",
        target: "/app/dashboard",
      });
      expect(resolveRoute(hospitalAdminClaims, "/")).toEqual({ type: "pass" });
      expect(resolveRoute(hospitalAdminClaims, "/app/settings")).toEqual({ type: "pass" });
    });
  });

  describe("MFA satisfied or not required", () => {
    const superAdminAal2: SessionClaims = { ...superAdminClaims, aal: "aal2" };
    const hospitalAdminAal2: SessionClaims = { ...hospitalAdminClaims, aal: "aal2" };

    it("super_admin with aal2 goes to /platform and stays in /platform", () => {
      expect(resolveRoute(superAdminAal2, "/platform")).toEqual({ type: "pass" });
      expect(resolveRoute(superAdminAal2, "/platform/hospitals")).toEqual({ type: "pass" });
      expect(resolveRoute(superAdminAal2, "/mfa")).toEqual({ type: "redirect", target: "/platform" });
      expect(resolveRoute(superAdminAal2, "/login")).toEqual({ type: "redirect", target: "/platform" });
      expect(resolveRoute(superAdminAal2, "/")).toEqual({ type: "pass" });
    });

    it("hospital_admin with aal2 stays in hospital routes and is blocked from /platform", () => {
      expect(resolveRoute(hospitalAdminAal2, "/")).toEqual({ type: "pass" });
      expect(resolveRoute(hospitalAdminAal2, "/patients")).toEqual({ type: "pass" });
      expect(resolveRoute(hospitalAdminAal2, "/mfa")).toEqual({
        type: "redirect",
        target: "/app/dashboard",
      });
      expect(resolveRoute(hospitalAdminAal2, "/login")).toEqual({
        type: "redirect",
        target: "/app/dashboard",
      });
      expect(resolveRoute(hospitalAdminAal2, "/platform")).toEqual({
        type: "redirect",
        target: "/app/dashboard",
      });
      expect(resolveRoute(hospitalAdminAal2, "/platform/hospitals")).toEqual({
        type: "redirect",
        target: "/app/dashboard",
      });
    });

    it("doctor does not require MFA and stays in hospital routes", () => {
      expect(resolveRoute(doctorClaims, "/")).toEqual({ type: "pass" });
      expect(resolveRoute(doctorClaims, "/patients")).toEqual({ type: "pass" });
      expect(resolveRoute(doctorClaims, "/mfa")).toEqual({
        type: "redirect",
        target: "/app/dashboard",
      });
      expect(resolveRoute(doctorClaims, "/platform")).toEqual({
        type: "redirect",
        target: "/app/dashboard",
      });
    });

    it("keeps the health endpoint public for signed-in users", () => {
      expect(resolveRoute(hospitalAdminAal2, "/api/health")).toEqual({ type: "pass" });
      expect(resolveRoute({ ...superAdminClaims, mustChangePassword: true }, "/api/health")).toEqual({
        type: "pass",
      });
    });
  });
});
