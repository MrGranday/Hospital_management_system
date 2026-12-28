import { describe, expect, it } from "vitest";

import {
  renderPrescriptionHtml,
  type PrescriptionPrintInput,
  type PrescriptionTemplate,
} from "@/lib/prescription-print";

const baseInput: PrescriptionPrintInput = {
  number: "RX-2026-0001",
  date: "2026-12-07T09:30:00.000Z",
  hospital: {
    name: "Kabul General Hospital",
    address: "Street 10, Kabul",
    phone: "+93 20 000 0000",
    email: "info@example.test",
  },
  doctor: {
    name: "Dr. Amina Rahimi",
    title: "Consultant Physician",
    licenseNumber: "KBL-1234",
  },
  patient: {
    name: "Sara Ahmadi",
    mrn: "MRN-10001",
    age: 34,
    sex: "female",
    phone: "+93 70 000 0000",
  },
  items: [
    {
      name: "Amoxicillin",
      genericName: "Amoxicillin trihydrate",
      dosage: "500 mg",
      frequency: "Three times daily",
      duration: "7 days",
      quantity: 21,
      instructions: "Take after food.",
    },
  ],
  allergies: [{ allergen: "Penicillin", reaction: "Rash", severity: "moderate" }],
  template: "classic",
};

function render(overrides: Partial<PrescriptionPrintInput> = {}): string {
  return renderPrescriptionHtml({ ...baseInput, ...overrides });
}

describe("renderPrescriptionHtml", () => {
  it("renders all four templates", () => {
    const templates: PrescriptionTemplate[] = ["classic", "modern", "compact", "bilingual"];
    for (const template of templates) {
      const html = render({ template });
      expect(html).toContain(`class="rx-${template}"`);
      expect(html).toContain("Kabul General Hospital");
      expect(html).toContain("Sara Ahmadi");
      expect(html).toContain("Amoxicillin");
    }
  });

  it("includes hospital, doctor, patient, medication, allergy and validity details", () => {
    const html = render({ validUntil: "2027-01-06T00:00:00.000Z" });
    expect(html).toContain("Street 10, Kabul");
    expect(html).toContain("+93 20 000 0000");
    expect(html).toContain("info@example.test");
    expect(html).toContain("Dr. Amina Rahimi");
    expect(html).toContain("Consultant Physician");
    expect(html).toContain("KBL-1234");
    expect(html).toContain("MRN-10001");
    expect(html).toContain("Amoxicillin trihydrate");
    expect(html).toContain("Take after food.");
    expect(html).toContain("Penicillin");
    expect(html).toContain("Valid until");
  });

  it("escapes unsafe values in every dynamic field", () => {
    const injection = '<script>alert("x")</script>';
    const html = render({
      hospital: { name: injection },
      doctor: { name: injection, title: injection, licenseNumber: injection },
      patient: { name: injection, mrn: injection, phone: injection },
      items: [
        {
          name: injection,
          genericName: injection,
          dosage: injection,
          frequency: injection,
          duration: injection,
          quantity: 1,
          instructions: injection,
        },
      ],
      allergies: [{ allergen: injection, reaction: injection, severity: injection }],
      notes: injection,
      validUntil: injection,
    });
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("</script><");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  });

  it("renders bilingual labels with Arabic and safe bidirectional text", () => {
    const html = render({
      template: "bilingual",
      patient: { ...baseInput.patient, name: "سارة أحمدي" },
    });
    expect(html).toContain("وصفة طبية");
    expect(html).toContain("المريض");
    expect(html).toContain("الدواء");
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('dir="auto"');
    expect(html).toContain("سارة أحمدي");
  });

  it("shows a clear no-allergy state", () => {
    const html = render({ allergies: [] });
    expect(html).toContain("No known allergies");
  });

  it("rejects non-image logo URLs", () => {
    const html = render({
      hospital: { ...baseInput.hospital, logoUrl: "javascript:alert(1)" },
    });
    expect(html).not.toContain("javascript:alert");
    expect(html).toContain("logo-fallback");
  });
});
