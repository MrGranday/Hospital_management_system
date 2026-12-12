import { describe, expect, it } from "vitest";

import {
  clinicalDocumentCreateSchema,
  clinicalDocumentTypeLabel,
} from "@/lib/opd/clinical-documents";

const patientId = "5f7b2c1e-5a65-4f6d-9d5e-0d9b1c8a7e64";
const visitId = "5f7b2c1e-5a65-4f6d-9d5e-0d9b1c8a7e65";

function input(overrides: Record<string, unknown> = {}) {
  return {
    patientId,
    visitId,
    documentType: "medical_certificate",
    issueDate: "2026-12-12",
    diagnosis: "Acute viral illness",
    ...overrides,
  };
}

describe("clinical document schema", () => {
  it("accepts a medical certificate with diagnosis", () => {
    const parsed = clinicalDocumentCreateSchema.parse(input());
    expect(parsed.patientId).toBe(patientId);
    expect(parsed.visitId).toBe(visitId);
    expect(parsed.documentType).toBe("medical_certificate");
    expect(parsed.diagnosis).toBe("Acute viral illness");
  });

  it("treats empty optional values as undefined and coerces rest days", () => {
    const parsed = clinicalDocumentCreateSchema.parse(
      input({
        documentType: "sick_leave",
        diagnosis: " ",
        clinicalSummary: "  Examined and stable.  ",
        visitId: "",
        fitStatus: "",
        restDays: "3",
      }),
    );
    expect(parsed.visitId).toBeUndefined();
    expect(parsed.diagnosis).toBeUndefined();
    expect(parsed.clinicalSummary).toBe("Examined and stable.");
    expect(parsed.fitStatus).toBeUndefined();
    expect(parsed.restDays).toBe(3);
  });

  it("requires a diagnosis or clinical summary", () => {
    const result = clinicalDocumentCreateSchema.safeParse(
      input({ diagnosis: "", clinicalSummary: "" }),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toContain("diagnosis or clinical summary");
    }
  });

  it("requires a referral facility or specialty", () => {
    const result = clinicalDocumentCreateSchema.safeParse(
      input({ documentType: "referral", diagnosis: "Suspected cardiac disease" }),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toContain("referral facility or specialty");
    }
  });

  it("requires rest days or a valid-until date for sick leave", () => {
    const result = clinicalDocumentCreateSchema.safeParse(
      input({ documentType: "sick_leave" }),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toContain("rest days or a valid-until date");
    }
  });

  it("rejects a valid-until date before valid-from", () => {
    const result = clinicalDocumentCreateSchema.safeParse(
      input({ documentType: "sick_leave", validFrom: "2026-12-15", validUntil: "2026-12-14" }),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toContain("on or after valid-from");
    }
  });

  it("validates rest day bounds and date formats", () => {
    expect(
      clinicalDocumentCreateSchema.safeParse(
        input({ documentType: "sick_leave", restDays: "366" }),
      ).success,
    ).toBe(false);
    expect(
      clinicalDocumentCreateSchema.safeParse(input({ issueDate: "12/12/2026" })).success,
    ).toBe(false);
  });

  it("labels each document type", () => {
    expect(clinicalDocumentTypeLabel("medical_certificate")).toBe("Medical certificate");
    expect(clinicalDocumentTypeLabel("sick_leave")).toBe("Sick leave certificate");
    expect(clinicalDocumentTypeLabel("referral")).toBe("Referral letter");
    expect(clinicalDocumentTypeLabel("unknown")).toBe("Clinical document");
  });
});
