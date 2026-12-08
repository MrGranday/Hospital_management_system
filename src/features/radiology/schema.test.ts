import { describe, expect, it } from "vitest";

import {
  imagingExamSchema,
  radiologyCatalogOrderCreateSchema,
  radiologyOrderCreateSchema,
  radiologyOrderUpdateSchema,
  radiologyReportSchema,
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

describe("radiologyCatalogOrderCreateSchema", () => {
  it("accepts a catalog exam order", () => {
    const parsed = radiologyCatalogOrderCreateSchema.parse({
      patientId,
      examId: orderId,
      priority: "urgent",
      clinicalNote: "  Rule out pneumonia  ",
    });

    expect(parsed.examId).toBe(orderId);
    expect(parsed.clinicalNote).toBe("Rule out pneumonia");
  });

  it("rejects a missing exam", () => {
    const result = radiologyCatalogOrderCreateSchema.safeParse({
      patientId,
      priority: "routine",
    });

    expect(result.success).toBe(false);
  });
});

describe("radiologyReportSchema", () => {
  it("requires findings", () => {
    const result = radiologyReportSchema.safeParse({
      orderId,
      findings: "   ",
      finalize: false,
    });

    expect(result.success).toBe(false);
  });

  it("accepts a finalized amendment with reason", () => {
    const parsed = radiologyReportSchema.parse({
      orderId,
      findings: "No acute abnormality.",
      impression: "Normal.",
      finalize: true,
      amendReason: "Corrected typo.",
    });

    expect(parsed.finalize).toBe(true);
    expect(parsed.amendReason).toBe("Corrected typo.");
  });
});

describe("imagingExamSchema", () => {
  it("rejects a negative price", () => {
    const result = imagingExamSchema.safeParse({
      code: "CXR",
      name: "Chest X-Ray",
      modality: "X-Ray",
      priceMinor: -1,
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
