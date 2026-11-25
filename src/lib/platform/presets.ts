export type PlatformPreset = {
  key: string;
  name: string;
  description: string;
  modules: string[];
};

export const PLATFORM_PRESETS: PlatformPreset[] = [
  {
    key: "small_clinic",
    name: "Small clinic",
    description: "Reception, outpatient visits and a dispensing pharmacy.",
    modules: ["opd", "pharmacy"],
  },
  {
    key: "clinic",
    name: "Clinic with diagnostics",
    description: "Outpatient care, pharmacy and laboratory diagnostics.",
    modules: ["opd", "pharmacy", "lab"],
  },
  {
    key: "hospital",
    name: "General hospital",
    description: "Outpatient, inpatient, diagnostics, pharmacy, stock and finance.",
    modules: ["opd", "inpatient", "lab", "radiology", "pharmacy", "inventory", "finance"],
  },
  {
    key: "full",
    name: "Full suite",
    description: "Every available module, including HR.",
    modules: [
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
