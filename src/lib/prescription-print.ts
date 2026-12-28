export type PrescriptionTemplate = "classic" | "modern" | "compact" | "bilingual";

export type PrescriptionPrintHospital = {
  name: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  logoUrl?: string | null;
};

export type PrescriptionPrintDoctor = {
  name: string;
  title?: string | null;
  licenseNumber?: string | null;
};

export type PrescriptionPrintPatient = {
  name: string;
  mrn: string;
  age?: number | null;
  sex?: string | null;
  phone?: string | null;
};

export type PrescriptionPrintItem = {
  name: string;
  genericName?: string | null;
  dosage: string;
  frequency: string;
  duration?: string | null;
  quantity?: number | null;
  instructions?: string | null;
};

export type PrescriptionPrintAllergy = {
  allergen: string;
  reaction?: string | null;
  severity?: string | null;
};

export type PrescriptionPrintInput = {
  number: string;
  date: string;
  validUntil?: string | null;
  notes?: string | null;
  hospital: PrescriptionPrintHospital;
  doctor: PrescriptionPrintDoctor;
  patient: PrescriptionPrintPatient;
  items: PrescriptionPrintItem[];
  allergies?: PrescriptionPrintAllergy[];
  template?: PrescriptionTemplate;
};

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}

function text(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  return escapeHtml(value.trim());
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  const parsed = new Date(value);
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

function logoMarkup(hospital: PrescriptionPrintHospital, className: string): string {
  const logoUrl = safeLogoUrl(hospital.logoUrl);
  if (logoUrl) {
    return `<img class="${className}" src="${escapeHtml(logoUrl)}" alt="" />`;
  }
  const initials = hospital.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return `<div class="${className} logo-fallback">${escapeHtml(initials || "H")}</div>`;
}

function contactLine(hospital: PrescriptionPrintHospital): string {
  return [hospital.address, hospital.phone, hospital.email]
    .map((part) => (part ? text(part) : ""))
    .filter(Boolean)
    .join(" <span class=\"dot\">•</span> ");
}

function renderAllergies(allergies: PrescriptionPrintAllergy[], bilingual: boolean): string {
  const active = allergies.filter((allergy) => allergy.allergen.trim());
  if (!active.length) {
    return `<section class="allergy-box no-allergy"><strong>${bilingual ? "Allergies / الحساسية" : "Allergies"}</strong><span>${bilingual ? "No known allergies / لا توجد حساسية معروفة" : "No known allergies"}</span></section>`;
  }
  const rows = active
    .map((allergy) => {
      const details = [allergy.reaction, allergy.severity]
        .map((part) => (part ? text(part) : ""))
        .filter(Boolean)
        .join(" · ");
      return `<li><strong>${text(allergy.allergen)}</strong>${details ? ` <span>${details}</span>` : ""}</li>`;
    })
    .join("");
  return `<section class="allergy-box"><strong>${bilingual ? "Allergies / الحساسية" : "Allergies"}</strong><ul>${rows}</ul></section>`;
}

function renderItems(items: PrescriptionPrintItem[], bilingual: boolean): string {
  if (!items.length) {
    return `<p class="empty">${bilingual ? "No medications on this prescription. / لا توجد أدوية في هذه الوصفة." : "No medications on this prescription."}</p>`;
  }

  const headings = bilingual
    ? ["#", "Medication / الدواء", "Dosage / الجرعة", "Frequency / التكرار", "Qty / الكمية"]
    : ["#", "Medication", "Dosage", "Frequency", "Qty"];

  const rows = items
    .map((item, index) => {
      const name = text(item.name);
      const generic = item.genericName ? `<span class="generic" dir="auto">${text(item.genericName)}</span>` : "";
      const duration = item.duration ? `<span class="meta">${text(item.duration)}</span>` : "";
      const instructions = item.instructions
        ? `<div class="instructions" dir="auto"><strong>${bilingual ? "Instructions / التعليمات:" : "Instructions:"}</strong> ${text(item.instructions)}</div>`
        : "";
      return `<tr><td class="index">${index + 1}</td><td class="medication"><div dir="auto"><strong>${name}</strong></div>${generic}${duration}${instructions}</td><td dir="auto">${text(item.dosage)}</td><td dir="auto">${text(item.frequency)}</td><td class="qty">${item.quantity ?? "-"}</td></tr>`;
    })
    .join("");

  return `<table class="rx-table"><thead><tr>${headings.map((heading) => `<th>${heading}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>`;
}

function renderPatientDetails(patient: PrescriptionPrintPatient): string {
  const details = [
    patient.age !== null && patient.age !== undefined ? `${patient.age} yrs` : "",
    formatSex(patient.sex),
    patient.phone ? text(patient.phone) : "",
  ].filter(Boolean);
  return `<div class="patient-name" dir="auto">${text(patient.name)}</div><div class="patient-meta"><span>MRN: ${text(patient.mrn)}</span>${details.map((detail) => `<span>${detail}</span>`).join("")}</div>`;
}

function documentStyles(template: PrescriptionTemplate): string {
  return `
    *{box-sizing:border-box}
    html,body{margin:0;padding:0;background:#fff;color:#172033;font-family:"Segoe UI",Tahoma,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    body{font-size:12.5px;line-height:1.45;padding:28px}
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
    .rx-symbol{font-family:Georgia,"Times New Roman",serif;font-size:42px;line-height:1;font-weight:700;color:#0c5edc;margin:4px 0 12px}
    .summary-grid{display:grid;grid-template-columns:1.2fr 1fr;gap:12px;margin-bottom:14px}
    .panel{border:1px solid #d9e3f0;border-radius:10px;padding:11px 13px;background:#fbfdff}
    .panel-label{font-size:9.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#6b7c93;margin-bottom:5px}
    .patient-name{font-size:16px;font-weight:800;color:#16233a}
    .patient-meta{display:flex;flex-wrap:wrap;gap:6px 12px;margin-top:4px;color:#54657d;font-size:11px}
    .doctor-name{font-size:14px;font-weight:800;color:#16233a}
    .doctor-meta{color:#54657d;font-size:11px;margin-top:3px}
    .allergy-box{border:1px solid #f0d38c;border-left:4px solid #d99b13;background:#fffaf0;border-radius:8px;padding:9px 12px;margin:0 0 14px;font-size:11px;color:#5c4308}
    .allergy-box strong{margin-right:8px}
    .allergy-box ul{margin:4px 0 0 16px;padding:0}
    .allergy-box li{margin:2px 0}
    .allergy-box.no-allergy{display:flex;justify-content:space-between;gap:12px;border-color:#cfe8d8;border-left-color:#1f9d55;background:#f5fcf8;color:#1d6b42}
    .rx-table{width:100%;border-collapse:collapse;margin-top:4px}
    .rx-table th{background:#edf4ff;color:#31537d;font-size:9.5px;letter-spacing:.06em;text-transform:uppercase;text-align:left;padding:8px 9px;border-bottom:1.5px solid #cbdcf2}
    .rx-table th:first-child,.rx-table td:first-child{width:4%}
    .rx-table th:last-child,.rx-table td:last-child{width:8%}
    .rx-table td{padding:9px;border-bottom:1px solid #dde6f1;vertical-align:top}
    .rx-table .index{color:#7b8ba1;font-weight:700}
    .rx-table .qty{text-align:right;font-weight:700;white-space:nowrap}
    .generic{display:block;color:#6a7a90;font-size:10.5px;margin-top:1px}
    .meta{display:block;color:#6a7a90;font-size:10.5px;margin-top:2px}
    .instructions{font-size:10.5px;color:#4d5e75;margin-top:5px;padding-top:4px;border-top:1px dashed #e0e8f2}
    .notes{border:1px dashed #cfdae8;border-radius:8px;padding:10px 12px;margin-top:14px;font-size:11px;color:#43536a;white-space:pre-wrap}
    .validity{margin-top:12px;font-size:10.5px;color:#5b6b82}
    .signature-row{display:flex;justify-content:space-between;gap:40px;margin-top:42px}
    .signature{flex:1;border-top:1px solid #5b6b82;padding-top:6px;text-align:center;font-size:10.5px;color:#5b6b82}
    .footer{margin-top:24px;padding-top:10px;border-top:1px solid #e2e9f2;text-align:center;color:#8a99ad;font-size:9.5px}
    .empty{color:#6a7a90;font-size:11px}
    .dz{font-size:11px;color:#4d5e75;margin:4px 0 0}
    .rx-classic .doc-head{align-items:center}
    .rx-classic .brand{flex:1;justify-content:center;text-align:center}
    .rx-classic .logo{margin:0 auto}
    .rx-classic .brand{flex-direction:column;gap:7px}
    .rx-classic .doc-title{text-align:left}
    .rx-modern{padding:0}
    .rx-modern .doc-head{background:#0b3f8f;color:#fff;border:0;margin:0 0 20px;padding:22px 26px}
    .rx-modern .hospital-name{color:#fff}
    .rx-modern .hospital-contact,.rx-modern .doc-date{color:#cfe0ff}
    .rx-modern .doc-type{color:#cfe0ff}
    .rx-modern .logo{background:#fff;border-color:#fff}
    .rx-modern .panel{background:#f7faff;border-color:#d6e4f8}
    .rx-modern .rx-symbol{color:#0b3f8f}
    .rx-compact{font-size:11px;padding:18px}
    .rx-compact .doc-head{padding-bottom:10px;margin-bottom:12px}
    .rx-compact .logo{width:44px;height:44px}
    .rx-compact .hospital-name{font-size:17px}
    .rx-compact .rx-symbol{font-size:28px;margin-bottom:8px}
    .rx-compact .panel{padding:8px 10px}
    .rx-compact .rx-table th{padding:6px 7px}
    .rx-compact .rx-table td{padding:6px 7px}
    .rx-compact .signature-row{margin-top:26px}
    .rx-bilingual .rx-symbol{font-family:"Segoe UI",Tahoma,Arial,sans-serif;font-size:31px}
    .rx-bilingual .bilingual-title{display:flex;justify-content:space-between;gap:12px;align-items:baseline}
    .rx-bilingual .bilingual-title .ar{font-size:18px;font-weight:800;color:#0b3f8f}
    .rx-bilingual .panel-label .ar,.rx-bilingual .rx-table th .ar{font-weight:700;color:#0b3f8f}
    @page{size:A4;margin:12mm}
    @media print{body{padding:0}.print-button{display:none}.page{max-width:none}.rx-modern{padding:0}}
  `;
}

function renderHeader(input: PrescriptionPrintInput, bilingual: boolean): string {
  const template = input.template ?? "classic";
  const contact = contactLine(input.hospital);
  const title = bilingual
    ? `<div class="bilingual-title"><span>Prescription</span><span class="ar" dir="rtl">وصفة طبية</span></div>`
    : "Prescription";
  return `<header class="doc-head">
    <div class="brand">
      ${logoMarkup(input.hospital, "logo")}
      <div>
        <h1 class="hospital-name" dir="auto">${text(input.hospital.name)}</h1>
        ${contact ? `<p class="hospital-contact">${contact}</p>` : ""}
      </div>
    </div>
    <div class="doc-title">
      <div class="doc-type">${title}</div>
      <div class="doc-number">${text(input.number)}</div>
      <div class="doc-date">${bilingual ? "Date / التاريخ" : "Date"}: ${formatDate(input.date)}</div>
    </div>
  </header>`;
}

export function renderPrescriptionHtml(input: PrescriptionPrintInput): string {
  const template = input.template ?? "classic";
  const bilingual = template === "bilingual";
  const doctorTitle = input.doctor.title ? `<div class="doctor-meta" dir="auto">${text(input.doctor.title)}</div>` : "";
  const license = input.doctor.licenseNumber
    ? `<div class="doctor-meta">${bilingual ? "License / الترخيص" : "License"}: ${text(input.doctor.licenseNumber)}</div>`
    : "";
  const validity = input.validUntil
    ? `<p class="validity">${bilingual ? "Valid until / صالحة حتى" : "Valid until"}: ${formatDate(input.validUntil)}</p>`
    : "";
  const notes = input.notes
    ? `<div class="notes" dir="auto"><strong>${bilingual ? "Notes / ملاحظات:" : "Notes:"}</strong> ${text(input.notes)}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${bilingual ? "Prescription / وصفة طبية" : "Prescription"} ${text(input.number)}</title>
<style>${documentStyles(template)}</style>
</head>
<body class="rx-${template}">
<button class="print-button" type="button" onclick="window.print()">${bilingual ? "Print / طباعة" : "Print"}</button>
<main class="page">
  ${renderHeader(input, bilingual)}
  <div class="rx-symbol">℞</div>
  <section class="summary-grid">
    <div class="panel">
      <div class="panel-label">${bilingual ? "Patient / <span class=\"ar\" dir=\"rtl\">المريض</span>" : "Patient"}</div>
      ${renderPatientDetails(input.patient)}
    </div>
    <div class="panel">
      <div class="panel-label">${bilingual ? "Prescribed by / <span class=\"ar\" dir=\"rtl\">الطبيب</span>" : "Prescribed by"}</div>
      <div class="doctor-name" dir="auto">${text(input.doctor.name)}</div>
      ${doctorTitle}
      ${license}
    </div>
  </section>
  ${renderAllergies(input.allergies ?? [], bilingual)}
  ${renderItems(input.items, bilingual)}
  ${notes}
  ${validity}
  <div class="signature-row">
    <div class="signature">${bilingual ? "Patient signature / توقيع المريض" : "Patient signature"}</div>
    <div class="signature">${bilingual ? "Doctor signature / توقيع الطبيب" : "Doctor signature"}</div>
  </div>
  <footer class="footer">${bilingual ? "Computer-generated prescription. / وصفة طبية مولدة إلكترونياً." : "Computer-generated prescription."}<br />Generated by MediCore HMS on ${formatDate(new Date().toISOString())}</footer>
</main>
<script>setTimeout(function(){window.print()},400)</script>
</body>
</html>`;
}
