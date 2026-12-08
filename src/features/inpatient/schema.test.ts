import { describe, expect, it } from "vitest";

import {
  admissionCreateSchema,
  admissionTransferSchema,
  bedCreateSchema,
  dischargeSchema,
  emergencyAdmitSchema,
  emergencyCreateSchema,
  emergencyDisposeSchema,
  wardCreateSchema,
} from "@/features/inpatient/schema";

const patientId = "11111111-1111-4111-8111-111111111111";
const bedId = "22222222-2222-4222-8222-222222222222";
const wardId = "33333333-3333-4333-8333-333333333333";

describe("inpatient schemas", () => {
  it("normalizes ward input", () => {
    const parsed = wardCreateSchema.parse({ name: "  ICU North  ", wardType: "icu" });
    expect(parsed.name).toBe("ICU North");
  });

  it("rejects unknown ward types", () => {
    const parsed = wardCreateSchema.safeParse({ name: "Ward", wardType: "vip" });
    expect(parsed.success).toBe(false);
  });

  it("uppercases bed currency and accepts zero price", () => {
    const parsed = bedCreateSchema.parse({
      wardId,
      bedNumber: "B-01",
      dailyPriceMinor: "0",
      currency: "afn",
    });
    expect(parsed.currency).toBe("AFN");
    expect(parsed.dailyPriceMinor).toBe(0);
  });

  it("rejects negative bed prices", () => {
    const parsed = bedCreateSchema.safeParse({
      wardId,
      bedNumber: "B-01",
      dailyPriceMinor: "-1",
      currency: "AFN",
    });
    expect(parsed.success).toBe(false);
  });

  it("treats an empty expected stay as optional", () => {
    const parsed = admissionCreateSchema.parse({
      patientId,
      bedId,
      diagnosis: "Observation",
      condition: "observation",
      expectedStayDays: "",
      notes: "",
    });
    expect(parsed.expectedStayDays).toBeUndefined();
    expect(parsed.notes).toBeNull();
  });

  it("requires a valid triage level", () => {
    const parsed = emergencyCreateSchema.safeParse({
      patientId,
      arrivalMode: "ambulance",
      chiefComplaint: "Chest pain",
      triageLevel: "6",
    });
    expect(parsed.success).toBe(false);
  });

  it("accepts emergency intake without vitals", () => {
    const parsed = emergencyCreateSchema.parse({
      patientId,
      arrivalMode: "walk_in",
      chiefComplaint: "Head injury",
      triageLevel: "2",
      temperatureC: "",
      heartRate: "",
      oxygenSaturation: "",
    });
    expect(parsed.triageLevel).toBe(2);
    expect(parsed.heartRate).toBeUndefined();
  });

  it("requires an outcome note on disposition", () => {
    const parsed = emergencyDisposeSchema.safeParse({
      caseId: patientId,
      version: "1",
      status: "discharged",
      outcomeNotes: "",
    });
    expect(parsed.success).toBe(false);
  });

  it("requires a bed and diagnosis when admitting from emergency", () => {
    const parsed = emergencyAdmitSchema.safeParse({
      caseId: patientId,
      bedId: "",
      diagnosis: "",
      condition: "serious",
    });
    expect(parsed.success).toBe(false);
  });

  it("accepts a routine discharge and normalizes blank overrides", () => {
    const parsed = dischargeSchema.parse({
      admissionId: patientId,
      outcomeNotes: "",
      dischargeSummary: "  Stable on discharge  ",
      dischargeType: "routine",
      overrideReason: "",
    });
    expect(parsed.dischargeSummary).toBe("Stable on discharge");
    expect(parsed.dischargeType).toBe("routine");
    expect(parsed.overrideReason).toBeNull();
  });

  it("rejects unknown discharge types", () => {
    const parsed = dischargeSchema.safeParse({
      admissionId: patientId,
      dischargeType: "absconded",
    });
    expect(parsed.success).toBe(false);
  });

  it("requires a reason for bed transfers", () => {
    const parsed = admissionTransferSchema.safeParse({
      admissionId: patientId,
      toBedId: bedId,
      reason: "   ",
    });
    expect(parsed.success).toBe(false);
  });
});
