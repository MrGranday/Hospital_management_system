import { describe, expect, it } from "vitest";

import { auditFunctionalityForTable } from "@/lib/audit/format";
import { dayRangeInTimeZone, isValidIsoDate } from "@/lib/time/hospital-time";
import type { SessionClaims } from "@/lib/auth/claims";
import { isMfaSatisfied } from "@/lib/auth/mfa";
import { getAllowedPagesForRole, getNavForRole } from "@/lib/auth/roles";
import { resolveRoute } from "@/lib/auth/routing";
import { patientCreateSchema } from "@/lib/patients/schema";
import { hospitalCreateSchema } from "@/lib/platform/schema";
import { isSafeHospitalLogoPath, processHospitalLogo } from "@/server/hospital/logo-image";

function makeClaims(role: string, aal: string | null = "aal1"): SessionClaims {
  return {
    userId: "11111111-1111-4111-8111-111111111111",
    hospitalId: role === "super_admin" ? null : "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    role,
    permissions: [],
    modules: [],
    mustChangePassword: false,
    username: `user.${role}`,
    aal,
  };
}

describe("Every Tab & Functionality: Functional + Security Test Pairs", () => {
  describe("1. Platform / Super Admin (/platform)", () => {
    it("functional: super_admin with aal2 accesses /platform and validates AF/AFN hospital payload", () => {
      expect(resolveRoute(makeClaims("super_admin", "aal2"), "/platform")).toEqual({
        type: "pass",
      });
      const parsed = hospitalCreateSchema.safeParse({
        code: "kabul-clinic",
        nameEn: "Kabul Clinic",
        adminUsername: "admin",
        adminFullName: "Admin User",
      });
      expect(parsed.success).toBe(true);
    });

    it("security: non-super_admin and unverified MFA super_admin are blocked from /platform", () => {
      expect(isMfaSatisfied("super_admin", "aal1")).toBe(false);
      expect(resolveRoute(makeClaims("super_admin", "aal1"), "/platform")).toEqual({
        type: "redirect",
        target: "/mfa",
      });
      expect(resolveRoute(makeClaims("hospital_admin", "aal2"), "/platform")).toEqual({
        type: "redirect",
        target: "/app/dashboard",
      });
    });
  });

  describe("2. Dashboard (/app/dashboard)", () => {
    it("functional: every hospital role has access to /app/dashboard", () => {
      for (const role of [
        "hospital_admin",
        "receptionist",
        "doctor",
        "cashier",
        "pharmacist",
        "lab_technician",
        "ward_staff",
        "finance_manager",
      ]) {
        expect(getAllowedPagesForRole(role, true)).toContain("dashboard");
      }
    });

    it("security: unauthenticated or password-expired users cannot reach /app/dashboard", () => {
      expect(resolveRoute(null, "/app/dashboard")).toEqual({
        type: "redirect",
        target: "/login",
      });
      const expired = { ...makeClaims("doctor"), mustChangePassword: true };
      expect(resolveRoute(expired, "/app/dashboard")).toEqual({
        type: "redirect",
        target: "/change-password",
      });
    });
  });

  describe("3. Hospital Setup & Logo Upload (/app/settings)", () => {
    it("functional: hospital_admin accesses settings and valid 1x1 PNG logo is sanitized", async () => {
      expect(getAllowedPagesForRole("hospital_admin", true)).toContain("settings");
      const png1x1 = Uint8Array.from(
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
          "base64",
        ),
      );
      const res = await processHospitalLogo(png1x1);
      expect(res.ok).toBe(true);
    });

    it("security: non-admin cannot access settings; fake-PNG/HTML & path traversal are rejected", async () => {
      expect(getAllowedPagesForRole("receptionist", true)).not.toContain("settings");
      expect(getAllowedPagesForRole("doctor", true)).not.toContain("settings");

      const htmlPayload = new TextEncoder().encode("<script>alert(1)</script>");
      const res = await processHospitalLogo(htmlPayload);
      expect(res.ok).toBe(false);

      expect(isSafeHospitalLogoPath("hosp-a", "../hosp-b/logo.png")).toBe(false);
      expect(isSafeHospitalLogoPath("hosp-a", "hosp-b/logo.png")).toBe(false);
      expect(isSafeHospitalLogoPath("hosp-a", "hosp-a/logo-1.png")).toBe(true);
    });
  });

  describe("4. Staff Management (/app/staff)", () => {
    it("functional: hospital_admin accesses staff management", () => {
      expect(getAllowedPagesForRole("hospital_admin", true)).toContain("staff");
      expect(getNavForRole("hospital_admin", true).some((n) => n.page === "staff")).toBe(true);
    });

    it("security: non-admin roles cannot access /app/staff", () => {
      for (const role of ["receptionist", "doctor", "cashier", "pharmacist", "lab_technician", "ward_staff", "finance_manager"]) {
        expect(getAllowedPagesForRole(role, true)).not.toContain("staff");
      }
    });
  });

  describe("5. Activity Log (/app/activity-log)", () => {
    it("functional: hospital_admin accesses activity log with date/functionality mapping", () => {
      expect(getAllowedPagesForRole("hospital_admin", true)).toContain("activity-log");
      expect(auditFunctionalityForTable("public.patients").label).toBe("Patients");
      expect(isValidIsoDate("2026-12-29")).toBe(true);
      expect(dayRangeInTimeZone("2026-12-29", "Asia/Kabul").startIso).toBeTruthy();
    });

    it("security: non-admin roles cannot access /app/activity-log", () => {
      for (const role of ["receptionist", "doctor", "cashier", "pharmacist", "lab_technician", "ward_staff", "finance_manager"]) {
        expect(getAllowedPagesForRole(role, true)).not.toContain("activity-log");
      }
    });
  });

  describe("6. Patients (/app/patients)", () => {
    it("functional: receptionist & hospital_admin access patients and valid patient passes schema", () => {
      expect(getAllowedPagesForRole("receptionist", true)).toContain("patients");
      expect(getAllowedPagesForRole("hospital_admin", true)).toContain("patients");
      expect(
        patientCreateSchema.safeParse({
          fullName: "Ahmad",
          sex: "male",
          phone: "0700200001",
          address: "Kabul",
        }).success,
      ).toBe(true);
    });

    it("security: non-reception/non-admin roles cannot access /app/patients", () => {
      for (const role of ["doctor", "cashier", "pharmacist", "lab_technician", "ward_staff", "finance_manager"]) {
        expect(getAllowedPagesForRole(role, true)).not.toContain("patients");
      }
    });
  });

  describe("7. Appointments (/app/appointments)", () => {
    it("functional: receptionist & hospital_admin access appointments", () => {
      expect(getAllowedPagesForRole("receptionist", true)).toContain("appointments");
      expect(getAllowedPagesForRole("hospital_admin", true)).toContain("appointments");
    });

    it("security: non-reception/non-admin roles cannot access /app/appointments", () => {
      for (const role of ["doctor", "cashier", "pharmacist", "lab_technician", "ward_staff", "finance_manager"]) {
        expect(getAllowedPagesForRole(role, true)).not.toContain("appointments");
      }
    });
  });

  describe("8. Cashier (/app/cashier)", () => {
    it("functional: cashier & hospital_admin access cashier", () => {
      expect(getAllowedPagesForRole("cashier", true)).toContain("cashier");
      expect(getAllowedPagesForRole("hospital_admin", true)).toContain("cashier");
    });

    it("security: clinical & other non-cashier roles cannot access /app/cashier", () => {
      for (const role of ["receptionist", "doctor", "pharmacist", "lab_technician", "ward_staff", "finance_manager"]) {
        expect(getAllowedPagesForRole(role, true)).not.toContain("cashier");
      }
    });
  });

  describe("9. Doctor OPD (/app/opd)", () => {
    it("functional: doctor & hospital_admin access OPD", () => {
      expect(getAllowedPagesForRole("doctor", true)).toContain("opd");
      expect(getAllowedPagesForRole("hospital_admin", true)).toContain("opd");
    });

    it("security: non-doctor/non-admin roles cannot access /app/opd", () => {
      for (const role of ["receptionist", "cashier", "pharmacist", "lab_technician", "ward_staff", "finance_manager"]) {
        expect(getAllowedPagesForRole(role, true)).not.toContain("opd");
      }
    });
  });

  describe("10. Lab & Radiology (/app/lab)", () => {
    it("functional: lab_technician & hospital_admin access lab", () => {
      expect(getAllowedPagesForRole("lab_technician", true)).toContain("lab");
      expect(getAllowedPagesForRole("hospital_admin", true)).toContain("lab");
    });

    it("security: non-lab/non-admin roles cannot access /app/lab", () => {
      for (const role of ["receptionist", "doctor", "cashier", "pharmacist", "ward_staff", "finance_manager"]) {
        expect(getAllowedPagesForRole(role, true)).not.toContain("lab");
      }
    });
  });

  describe("11. Pharmacy (/app/pharmacy)", () => {
    it("functional: pharmacist & hospital_admin access pharmacy", () => {
      expect(getAllowedPagesForRole("pharmacist", true)).toContain("pharmacy");
      expect(getAllowedPagesForRole("hospital_admin", true)).toContain("pharmacy");
    });

    it("security: non-pharmacy/non-admin roles cannot access /app/pharmacy", () => {
      for (const role of ["receptionist", "doctor", "cashier", "lab_technician", "ward_staff", "finance_manager"]) {
        expect(getAllowedPagesForRole(role, true)).not.toContain("pharmacy");
      }
    });
  });

  describe("12. IPD / Wards & Beds (/app/ipd)", () => {
    it("functional: ward_staff & hospital_admin access IPD when has_ipd is true", () => {
      expect(getAllowedPagesForRole("ward_staff", true)).toContain("ipd");
      expect(getAllowedPagesForRole("hospital_admin", true)).toContain("ipd");
    });

    it("security: IPD is blocked for all roles in Clinic mode (has_ipd=false) and for non-ward roles", () => {
      expect(getAllowedPagesForRole("ward_staff", false)).not.toContain("ipd");
      expect(getAllowedPagesForRole("hospital_admin", false)).not.toContain("ipd");
      for (const role of ["receptionist", "doctor", "cashier", "pharmacist", "lab_technician", "finance_manager"]) {
        expect(getAllowedPagesForRole(role, true)).not.toContain("ipd");
      }
    });
  });

  describe("13. Finance (/app/finance)", () => {
    it("functional: finance_manager & hospital_admin access finance", () => {
      expect(getAllowedPagesForRole("finance_manager", true)).toContain("finance");
      expect(getAllowedPagesForRole("hospital_admin", true)).toContain("finance");
    });

    it("security: non-finance/non-admin roles cannot access /app/finance", () => {
      for (const role of ["receptionist", "doctor", "cashier", "pharmacist", "lab_technician", "ward_staff"]) {
        expect(getAllowedPagesForRole(role, true)).not.toContain("finance");
      }
    });
  });
});
