export type PlatformPreset = {
  key: string;
  name: string;
  description: string;
  modules: string[];
};

export const PLATFORM_PRESETS: PlatformPreset[] = [
  {
    key: "pharmacy_only",
    name: "Pharmacy only",
    description: "Standalone dispensing counter, walk-in sales, stock and batches.",
    modules: ["pharmacy"],
  },
  {
    key: "diagnostic_center",
    name: "Diagnostic center",
    description: "Reception, laboratory, radiology and finance.",
    modules: ["reception", "lab", "radiology", "finance"],
  },
  {
    key: "small_clinic",
    name: "Small clinic",
    description: "Reception, outpatient visits, pharmacy and finance.",
    modules: ["reception", "opd", "pharmacy", "finance"],
  },
  {
    key: "doctor_clinic",
    name: "Doctor clinic",
    description: "Reception, outpatient consultation and finance.",
    modules: ["reception", "opd", "finance"],
  },
  {
    key: "hospital",
    name: "General hospital",
    description: "Outpatient, inpatient, diagnostics, pharmacy, stock, finance and reception.",
    modules: ["reception", "opd", "inpatient", "lab", "radiology", "pharmacy", "inventory", "finance"],
  },
  {
    key: "full",
    name: "Full suite",
    description: "Every available module, including HR.",
    modules: [
      "reception",
      "opd",
      "inpatient",
      "lab",
      "radiology",
      "pharmacy",
      "inventory",
      "finance",
      "hr",
    ],
  },
];

export function getPresetModules(key: string): string[] {
  return PLATFORM_PRESETS.find((preset) => preset.key === key)?.modules ?? [];
}
