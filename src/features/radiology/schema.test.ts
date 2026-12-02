import { describe, expect, it } from "vitest";

import {
  radiologyOrderCreateSchema,
  radiologyOrderUpdateSchema,
} from "@/features/radiology/schema";

const patientId = "11111111-1111-4111-8111-111111111111";
const orderId = "22222222-2222-4222-8222-222222222222";

describe("radiologyOrderCreateSchema", () => {
  it("accepts a complete imaging order", () => {
    const parsed = radiologyOrderCreateSchema.parse({
      patientId,
      examName: "  Chest X-Ray  ",
      modality: "X-Ray",
      bodyPart: " Chest ",
      priority: "urgent",
      clinicalNote: "  Suspected pneumonia  ",
    });

    expect(parsed.examName).toBe("Chest X-Ray");
    expect(parsed.bodyPart).toBe("Chest");
    expect(parsed.clinicalNote).toBe("Suspected pneumonia");
  });

  it("normalizes blank optional fields to null", () => {
    const parsed = radiologyOrderCreateSchema.parse({
      patientId,
      examName: "CT Abdomen",
      modality: "CT",
      bodyPart: "   ",
      priority: "routine",
      clinicalNote: "",
    });

    expect(parsed.bodyPart).toBeNull();
    expect(parsed.clinicalNote).toBeNull();
  });

  it("rejects a missing patient", () => {
    const result = radiologyOrderCreateSchema.safeParse({
      patientId: "",
      examName: "MRI Brain",
      modality: "MRI",
      priority: "stat",
    });

    expect(result.success).toBe(false);
  });

  it("rejects an unknown modality", () => {
    const result = radiologyOrderCreateSchema.safeParse({
      patientId,
      examName: "Scan",
      modality: "Ultrasound 3D",
      priority: "routine",
    });

    expect(result.success).toBe(false);
  });
});

describe("radiologyOrderUpdateSchema", () => {
  it("accepts a status update", () => {
    const parsed = radiologyOrderUpdateSchema.parse({
      orderId,
      version: "2",
      status: "in_progress",
    });

    expect(parsed.version).toBe(2);
    expect(parsed.status).toBe("in_progress");
  });

  it("accepts a report without a status", () => {
    const parsed = radiologyOrderUpdateSchema.parse({
      orderId,
      version: 1,
      report: "  No acute cardiopulmonary disease.  ",
    });

    expect(parsed.report).toBe("No acute cardiopulmonary disease.");
  });

  it("rejects an empty update", () => {
    const result = radiologyOrderUpdateSchema.safeParse({
      orderId,
      version: 1,
    });

    expect(result.success).toBe(false);
  });

  it("accepts a cancelled status", () => {
    const result = radiologyOrderUpdateSchema.safeParse({
      orderId,
      version: 1,
      status: "cancelled",
    });

    expect(result.success).toBe(true);
  });
});
