import { describe, expect, it } from "vitest";

import {
  admissionCreateSchema,
  bedCreateSchema,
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
});
