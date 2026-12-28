import { z } from "zod";

export type PrintLanguage = "en" | "fa" | "ps";
export type PrintPaperSize = "A4" | "A5";

export type DoctorPrescriptionSettings = {
  qualificationEn: string;
  qualificationLocal: string;
  specialtyEn: string;
  specialtyLocal: string;
  licenseNo: string;
  phone: string;
  prescriptionHeader: string;
  prescriptionFooter: string;
  printPaperSize: PrintPaperSize;
  printLanguage: PrintLanguage;
  printShowComplaint: boolean;
  printShowHistory: boolean;
  printShowExamination: boolean;
  printShowDiagnosis: boolean;
  printShowTests: boolean;
  printShowAllergies: boolean;
};

export const DEFAULT_DOCTOR_PRESCRIPTION_SETTINGS: DoctorPrescriptionSettings = {
  qualificationEn: "",
  qualificationLocal: "",
  specialtyEn: "",
  specialtyLocal: "",
  licenseNo: "",
  phone: "",
  prescriptionHeader: "",
  prescriptionFooter: "",
  printPaperSize: "A4",
  printLanguage: "en",
  printShowComplaint: true,
  printShowHistory: true,
  printShowExamination: true,
  printShowDiagnosis: true,
  printShowTests: true,
  printShowAllergies: true,
};

export function isPrintLanguage(value: unknown): value is PrintLanguage {
  return value === "en" || value === "fa" || value === "ps";
}

export function isPrintPaperSize(value: unknown): value is PrintPaperSize {
  return value === "A4" || value === "A5";
}

const optionalText = (max: number) => z.string().trim().max(max).optional().default("");

export const doctorPrescriptionSettingsSchema = z.object({
  qualificationEn: optionalText(160),
  qualificationLocal: optionalText(160),
  specialtyEn: optionalText(160),
  specialtyLocal: optionalText(160),
  licenseNo: optionalText(80),
  phone: optionalText(40),
  prescriptionHeader: optionalText(300),
  prescriptionFooter: optionalText(300),
  printPaperSize: z.enum(["A4", "A5"]).default("A4"),
  printLanguage: z.enum(["en", "fa", "ps"]).default("en"),
  printShowComplaint: z.boolean().default(true),
  printShowHistory: z.boolean().default(true),
  printShowExamination: z.boolean().default(true),
  printShowDiagnosis: z.boolean().default(true),
  printShowTests: z.boolean().default(true),
  printShowAllergies: z.boolean().default(true),
});

export type DoctorProfileSettingsRow = {
  qualification_en?: string | null;
  qualification_local?: string | null;
  specialty_en?: string | null;
  specialty_local?: string | null;
  license_no?: string | null;
  phone?: string | null;
  prescription_header?: string | null;
  prescription_footer?: string | null;
  print_paper_size?: string | null;
  print_language?: string | null;
  print_show_complaint?: boolean | null;
  print_show_history?: boolean | null;
  print_show_examination?: boolean | null;
  print_show_diagnosis?: boolean | null;
  print_show_tests?: boolean | null;
  print_show_allergies?: boolean | null;
};

export function mapDoctorProfileSettings(
  row: DoctorProfileSettingsRow | null | undefined,
): DoctorPrescriptionSettings {
  if (!row) return { ...DEFAULT_DOCTOR_PRESCRIPTION_SETTINGS };
  return {
    qualificationEn: row.qualification_en ?? "",
    qualificationLocal: row.qualification_local ?? "",
    specialtyEn: row.specialty_en ?? "",
    specialtyLocal: row.specialty_local ?? "",
    licenseNo: row.license_no ?? "",
    phone: row.phone ?? "",
    prescriptionHeader: row.prescription_header ?? "",
    prescriptionFooter: row.prescription_footer ?? "",
    printPaperSize: isPrintPaperSize(row.print_paper_size) ? row.print_paper_size : "A4",
    printLanguage: isPrintLanguage(row.print_language) ? row.print_language : "en",
    printShowComplaint: row.print_show_complaint ?? true,
    printShowHistory: row.print_show_history ?? true,
    printShowExamination: row.print_show_examination ?? true,
    printShowDiagnosis: row.print_show_diagnosis ?? true,
    printShowTests: row.print_show_tests ?? true,
    printShowAllergies: row.print_show_allergies ?? true,
  };
}

export function settingsToDbRow(settings: DoctorPrescriptionSettings) {
  return {
    qualification_en: settings.qualificationEn,
    qualification_local: settings.qualificationLocal,
    specialty_en: settings.specialtyEn,
    specialty_local: settings.specialtyLocal,
    license_no: settings.licenseNo,
    phone: settings.phone,
    prescription_header: settings.prescriptionHeader,
    prescription_footer: settings.prescriptionFooter,
    print_paper_size: settings.printPaperSize,
    print_language: settings.printLanguage,
    print_show_complaint: settings.printShowComplaint,
    print_show_history: settings.printShowHistory,
    print_show_examination: settings.printShowExamination,
    print_show_diagnosis: settings.printShowDiagnosis,
    print_show_tests: settings.printShowTests,
    print_show_allergies: settings.printShowAllergies,
  };
}

export function parseDoctorSettingsFormData(formData: FormData): DoctorPrescriptionSettings {
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  const checked = (name: string) => formData.get(name) === "on" || formData.get(name) === "true";
  const paper = formData.get("printPaperSize");
  const language = formData.get("printLanguage");
  return doctorPrescriptionSettingsSchema.parse({
    qualificationEn: text("qualificationEn"),
    qualificationLocal: text("qualificationLocal"),
    specialtyEn: text("specialtyEn"),
    specialtyLocal: text("specialtyLocal"),
    licenseNo: text("licenseNo"),
    phone: text("phone"),
    prescriptionHeader: text("prescriptionHeader"),
    prescriptionFooter: text("prescriptionFooter"),
    printPaperSize: paper === "A5" ? "A5" : "A4",
    printLanguage: language === "fa" || language === "ps" ? language : "en",
    printShowComplaint: checked("printShowComplaint"),
    printShowHistory: checked("printShowHistory"),
    printShowExamination: checked("printShowExamination"),
    printShowDiagnosis: checked("printShowDiagnosis"),
    printShowTests: checked("printShowTests"),
    printShowAllergies: checked("printShowAllergies"),
  });
}
