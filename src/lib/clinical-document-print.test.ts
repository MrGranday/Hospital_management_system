import { describe, expect, it } from "vitest";

import {
  renderClinicalDocumentHtml,
  type ClinicalDocumentPrintInput,
} from "@/lib/clinical-document-print";

function input(overrides: Partial<ClinicalDocumentPrintInput> = {}): ClinicalDocumentPrintInput {
  return {
    number: "CERT-2026-000001",
    type: "medical_certificate",
    issueDate: "2026-12-12",
    diagnosis: "Acute viral illness",
    hospital: {
      name: "MediCore General Hospital",
      address: "12 Health Avenue",
      phone: "+233 20 000 0000",
      email: "care@example.com",
      logoUrl: null,
    },
    doctor: {
      name: "Dr. Ama Mensah",
      title: "General Practitioner",
      licenseNumber: "MDC-12345",
    },
    patient: {
      name: "Kwame Boateng",
      mrn: "MRN-000123",
      age: 34,
      sex: "male",
      phone: "+233 24 000 0000",
    },
    ...overrides,
  };
}

describe("clinical document print renderer", () => {
  it("renders the document type, number, hospital, patient and doctor", () => {
    const html = renderClinicalDocumentHtml(input());
    expect(html).toContain("Medical certificate");
    expect(html).toContain("CERT-2026-000001");
    expect(html).toContain("MediCore General Hospital");
    expect(html).toContain("Kwame Boateng");
    expect(html).toContain("MRN: MRN-000123");
    expect(html).toContain("Dr. Ama Mensah");
    expect(html).toContain("License: MDC-12345");
    expect(html).toContain("Acute viral illness");
    expect(html).toContain("Doctor signature");
  });

  it("uses a referral statement and referral fields", () => {
    const html = renderClinicalDocumentHtml(
      input({
        type: "referral",
        diagnosis: "Suspected cardiac disease",
        referredTo: "Korle Bu Teaching Hospital",
        referredSpecialty: "Cardiology",
        referralUrgency: "urgent",
      }),
    );
    expect(html).toContain("Referral letter");
    expect(html).toContain("This letter refers");
    expect(html).toContain("Korle Bu Teaching Hospital");
    expect(html).toContain("Cardiology");
    expect(html).toContain("Urgent");
  });

  it("describes sick leave duration and fitness status", () => {
    const html = renderClinicalDocumentHtml(
      input({
        type: "sick_leave",
        restDays: 3,
        validFrom: "2026-12-12",
        validUntil: "2026-12-14",
        fitStatus: "unfit",
      }),
    );
    expect(html).toContain("Sick leave certificate");
    expect(html).toContain("3 days of rest");
    expect(html).toContain("Unfit for work");
    expect(html).toContain("12 Dec 2026");
    expect(html).toContain("14 Dec 2026");
  });

  it("escapes patient and clinical content", () => {
    const html = renderClinicalDocumentHtml(
      input({
        patient: {
          ...input().patient,
          name: '<script>alert("x")</script>',
        },
        diagnosis: "Fever <b>high</b>",
      }),
    );
    expect(html).not.toContain('<script>alert("x")</script>');
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("Fever <b>high</b>");
    expect(html).toContain("Fever &lt;b&gt;high&lt;/b&gt;");
  });

  it("only accepts safe hospital logo urls", () => {
    const withScript = renderClinicalDocumentHtml(
      input({
        hospital: { ...input().hospital, logoUrl: "javascript:alert(1)" },
      }),
    );
    expect(withScript).not.toContain("javascript:alert(1)");

    const withHttps = renderClinicalDocumentHtml(
      input({
        hospital: { ...input().hospital, logoUrl: "https://cdn.example.com/logo.png" },
      }),
    );
    expect(withHttps).toContain('src="https://cdn.example.com/logo.png"');
  });
});
