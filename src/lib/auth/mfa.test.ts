import { describe, expect, it } from "vitest";

import {
  isMfaRequiredForRole,
  isMfaSatisfied,
  mfaCodeSchema,
  mfaVerifySchema,
  MFA_REQUIRED_ROLES,
  parseQrCodeSvg,
} from "./mfa";

describe("MFA policy", () => {
  it("requires MFA only for super_admin", () => {
    expect(isMfaRequiredForRole("super_admin")).toBe(true);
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
      expect(isMfaRequiredForRole(role)).toBe(false);
    }
  });

  it("does not require MFA for clinical and front-desk roles", () => {
    for (const role of ["doctor", "nurse", "receptionist", "cashier", "lab_technician"]) {
      expect(isMfaRequiredForRole(role)).toBe(false);
    }
    expect(isMfaRequiredForRole("")).toBe(false);
  });

  it("is satisfied only at AAL2 for privileged roles", () => {
    expect(isMfaSatisfied("super_admin", "aal1")).toBe(false);
    expect(isMfaSatisfied("super_admin", null)).toBe(false);
    expect(isMfaSatisfied("super_admin", "aal2")).toBe(true);
    expect(isMfaSatisfied("doctor", "aal1")).toBe(true);
  });

  it("validates a six-digit authenticator code", () => {
    expect(mfaCodeSchema.safeParse(" 123456 ").success).toBe(true);
    expect(mfaCodeSchema.safeParse("12345").success).toBe(false);
    expect(mfaCodeSchema.safeParse("12345a").success).toBe(false);
    expect(mfaCodeSchema.safeParse("").success).toBe(false);
  });

  it("rejects a malformed factor id", () => {
    const valid = mfaVerifySchema.safeParse({
      factorId: "3b3a1c1e-5a6f-4c1d-8e2f-7a8b9c0d1e2f",
      code: "123456",
    });
    expect(valid.success).toBe(true);
    expect(mfaVerifySchema.safeParse({ factorId: "nope", code: "123456" }).success).toBe(false);
  });

  it("keeps the MFA role set closed to super_admin", () => {
    expect([...MFA_REQUIRED_ROLES]).toEqual(["super_admin"]);
  });
});
