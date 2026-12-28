import {
  escapeHtml,
  type PrescriptionPrintDoctor,
  type PrescriptionPrintHospital,
  type PrescriptionPrintPatient,
} from "@/lib/prescription-print";
import {
  clinicalDocumentTypeLabel,
  type ClinicalDocumentType,
} from "@/lib/opd/clinical-documents";

export type ClinicalDocumentPrintInput = {
  number: string;
  type: ClinicalDocumentType;
  issueDate: string;
  validFrom?: string | null;
  validUntil?: string | null;
  diagnosis?: string | null;
  clinicalSummary?: string | null;
  recommendations?: string | null;
  restDays?: number | null;
  fitStatus?: "fit" | "unfit" | "fit_with_restrictions" | null;
  referredTo?: string | null;
  referredSpecialty?: string | null;
  referralUrgency?: "routine" | "urgent" | "emergency" | null;
  notes?: string | null;
  hospital: PrescriptionPrintHospital;
  doctor: PrescriptionPrintDoctor;
  patient: PrescriptionPrintPatient;
};

function text(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  return escapeHtml(value.trim());
}

function hasText(value: string | null | undefined): boolean {
  return Boolean(value && value.trim());
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const parsed = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  if (Number.isNaN(parsed.getTime())) return escapeHtml(value);
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatSex(value: string | null | undefined): string {
  if (!value) return "";
  const labels: Record<string, string> = {
    male: "Male",
    female: "Female",
    other: "Other",
  };
  return escapeHtml(labels[value] ?? value);
}

function safeLogoUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(trimmed)) return trimmed;
  if (/^\/(?!\/)/.test(trimmed)) return trimmed;
  return null;
}

function logoMarkup(hospital: PrescriptionPrintHospital): string {
  const logoUrl = safeLogoUrl(hospital.logoUrl);
  if (logoUrl) {
    return `<img class="logo" src="${escapeHtml(logoUrl)}" alt="" />`;
  }
  const initials = hospital.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return `<div class="logo logo-fallback">${escapeHtml(initials || "H")}</div>`;
}

function contactLine(hospital: PrescriptionPrintHospital): string {
  return [hospital.address, hospital.phone, hospital.email]
    .map((part) => (part ? text(part) : ""))
    .filter(Boolean)
    .join(' <span class="dot">•</span> ');
}

function patientDetails(patient: PrescriptionPrintPatient): string {
  const details = [
    patient.age !== null && patient.age !== undefined ? `${patient.age} yrs` : "",
    formatSex(patient.sex),
    patient.phone ? text(patient.phone) : "",
  ].filter(Boolean);
  return `<div class="patient-name" dir="auto">${text(patient.name)}</div><div class="patient-meta"><span>MRN: ${text(patient.mrn)}</span>${details.map((detail) => `<span>${detail}</span>`).join("")}</div>`;
}

function field(label: string, value: string | null | undefined): string {
  if (!hasText(value)) return "";
  return `<div class="field"><div class="field-label">${label}</div><div class="field-value" dir="auto">${text(value)}</div></div>`;
}

function fitStatusLabel(value: ClinicalDocumentPrintInput["fitStatus"]): string {
  switch (value) {
    case "fit":
      return "Fit for work";
    case "unfit":
      return "Unfit for work";
    case "fit_with_restrictions":
      return "Fit with restrictions";
    default:
      return "";
  }
}

function urgencyLabel(value: ClinicalDocumentPrintInput["referralUrgency"]): string {
  switch (value) {
    case "urgent":
      return "Urgent";
    case "emergency":
      return "Emergency";
    case "routine":
      return "Routine";
    default:
      return "";
  }
}

function leaveStatement(input: ClinicalDocumentPrintInput): string {
  const parts: string[] = [];
  if (input.restDays !== null && input.restDays !== undefined) {
    parts.push(`${input.restDays} day${input.restDays === 1 ? "" : "s"} of rest`);
  }
  if (input.validFrom && input.validUntil) {
    parts.push(`from ${formatDate(input.validFrom)} to ${formatDate(input.validUntil)}`);
  } else if (input.validFrom) {
    parts.push(`from ${formatDate(input.validFrom)}`);
  } else if (input.validUntil) {
    parts.push(`until ${formatDate(input.validUntil)}`);
  }
  return parts.length ? ` and is advised ${parts.join(" ")}` : "";
}

function statement(input: ClinicalDocumentPrintInput): string {
  const patient = `<strong dir="auto">${text(input.patient.name)}</strong>`;
  if (input.type === "referral") {
    const target = input.referredTo
      ? `<strong dir="auto">${text(input.referredTo)}</strong>`
      : "";
    const specialty = input.referredSpecialty
      ? `${target ? " / " : ""}<strong dir="auto">${text(input.referredSpecialty)}</strong>`
      : "";
    return `This letter refers ${patient} to ${target || specialty || "the receiving facility"} for further evaluation and management.`;
  }
  if (input.type === "sick_leave") {
    return `This is to certify that ${patient} was examined on ${formatDate(input.issueDate)}${leaveStatement(input)}.`;
  }
  return `This is to certify that ${patient} was examined on ${formatDate(input.issueDate)}.`;
}

function detailFields(input: ClinicalDocumentPrintInput): string {
  return [
    field("Diagnosis", input.diagnosis),
    field("Clinical summary", input.clinicalSummary),
    field("Recommendations", input.recommendations),
    field(
      "Rest days",
      input.restDays !== null && input.restDays !== undefined
        ? String(input.restDays)
        : undefined,
    ),
    field("Valid from", input.validFrom ? formatDate(input.validFrom) : undefined),
    field("Valid until", input.validUntil ? formatDate(input.validUntil) : undefined),
    field("Fitness for work", fitStatusLabel(input.fitStatus)),
    field("Referred to", input.referredTo),
    field("Specialty", input.referredSpecialty),
    field("Urgency", urgencyLabel(input.referralUrgency)),
    field("Notes", input.notes),
  ].join("");
}

function doctorBlock(doctor: PrescriptionPrintDoctor): string {
  return `<div class="doctor-name" dir="auto">${text(doctor.name)}</div>${
    doctor.title ? `<div class="doctor-meta" dir="auto">${text(doctor.title)}</div>` : ""
  }${
    doctor.licenseNumber
      ? `<div class="doctor-meta">License: ${text(doctor.licenseNumber)}</div>`
      : ""
  }<div class="signature-line"></div><div class="signature-label">Doctor signature</div>`;
}

export function renderClinicalDocumentHtml(input: ClinicalDocumentPrintInput): string {
  const title = clinicalDocumentTypeLabel(input.type);
  const contact = contactLine(input.hospital);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)} ${text(input.number)}</title>
<style>
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;background:#fff;color:#172033;font-family:"Segoe UI",Tahoma,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font-size:12.5px;line-height:1.5;padding:28px}
  .page{max-width:820px;margin:0 auto}
  .print-button{position:fixed;top:18px;right:18px;z-index:20;border:0;border-radius:10px;background:#0c5edc;color:#fff;padding:10px 18px;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 8px 24px rgba(12,94,220,.28)}
  .doc-head{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding-bottom:16px;border-bottom:2px solid #0c5edc;margin-bottom:18px}
  .brand{display:flex;align-items:center;gap:12px;min-width:0}
  .logo{width:58px;height:58px;border-radius:12px;object-fit:contain;background:#f1f6ff;border:1px solid #dbe7fb;flex:none}
  .logo-fallback{display:flex;align-items:center;justify-content:center;color:#0c5edc;font-size:20px;font-weight:800;letter-spacing:.04em}
  .hospital-name{font-size:21px;line-height:1.15;font-weight:800;color:#0b3f8f;margin:0 0 4px}
  .hospital-contact{font-size:10.5px;color:#5b6b82;margin:0}
  .dot{padding:0 4px;color:#9fb0c6}
  .doc-title{text-align:right;flex:none}
  .doc-type{font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#0c5edc;font-weight:800}
  .doc-number{font-size:19px;font-weight:800;margin-top:3px}
  .doc-date{font-size:10.5px;color:#5b6b82;margin-top:3px}
  .panel{border:1px solid #d9e3f0;border-radius:10px;padding:11px 13px;background:#fbfdff;margin-bottom:12px}
  .panel-label{font-size:9.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#6b7c93;margin-bottom:5px}
  .patient-name{font-size:16px;font-weight:800;color:#16233a}
  .patient-meta{display:flex;flex-wrap:wrap;gap:6px 12px;margin-top:4px;color:#54657d;font-size:11px}
  .statement{font-size:13px;color:#26364e;margin:16px 0 18px}
  .field-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 16px;margin-bottom:16px}
  .field{border-bottom:1px solid #e2e9f2;padding-bottom:7px}
  .field-label{font-size:9.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#6b7c93;margin-bottom:3px}
  .field-value{font-size:12px;color:#1f2f45;white-space:pre-wrap;overflow-wrap:anywhere}
  .signature-row{display:flex;justify-content:flex-end;margin-top:44px}
  .signature{min-width:260px;text-align:left}
  .doctor-name{font-size:14px;font-weight:800;color:#16233a}
  .doctor-meta{color:#54657d;font-size:11px;margin-top:3px}
  .signature-line{border-top:1px solid #5b6b82;margin:24px 0 6px}
  .signature-label{text-align:center;font-size:10.5px;color:#5b6b82}
  .footer{margin-top:24px;padding-top:10px;border-top:1px solid #e2e9f2;text-align:center;color:#8a99ad;font-size:9.5px}
  @page{size:A4;margin:12mm}
  @media print{body{padding:0}.print-button{display:none}.page{max-width:none}}
</style>
</head>
<body>
<button class="print-button" type="button" onclick="window.print()">Print</button>
<main class="page">
  <header class="doc-head">
    <div class="brand">
      ${logoMarkup(input.hospital)}
      <div>
        <h1 class="hospital-name" dir="auto">${text(input.hospital.name)}</h1>
        ${contact ? `<p class="hospital-contact">${contact}</p>` : ""}
      </div>
    </div>
    <div class="doc-title">
      <div class="doc-type">${escapeHtml(title)}</div>
      <div class="doc-number">${text(input.number)}</div>
      <div class="doc-date">Date: ${formatDate(input.issueDate)}</div>
    </div>
  </header>
  <section class="panel">
    <div class="panel-label">Patient</div>
    ${patientDetails(input.patient)}
  </section>
  <p class="statement" dir="auto">${statement(input)}</p>
  <section class="field-grid">${detailFields(input)}</section>
  <div class="signature-row">
    <div class="signature">${doctorBlock(input.doctor)}</div>
  </div>
  <footer class="footer">Computer-generated document.<br />Generated by MediCore HMS on ${formatDate(new Date().toISOString())}</footer>
</main>
<script>setTimeout(function(){window.print()},400)</script>
</body>
</html>`;
}
