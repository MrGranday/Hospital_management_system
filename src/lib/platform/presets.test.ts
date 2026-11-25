import { describe, expect, it } from "vitest";

import { PLATFORM_PRESETS, getPresetModules } from "@/lib/platform/presets";
import { getModules, validateModuleSelection } from "@/modules/registry";

describe("platform presets", () => {
  it("defines unique preset keys", () => {
    const keys = PLATFORM_PRESETS.map((preset) => preset.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("only references known modules", () => {
    const known = new Set(getModules().map((mod) => mod.key));
    for (const preset of PLATFORM_PRESETS) {
      for (const moduleKey of preset.modules) {
        expect(known.has(moduleKey)).toBe(true);
      }
    }
  });

  it("produces valid dependency selections for every preset", () => {
    for (const preset of PLATFORM_PRESETS) {
      const validation = validateModuleSelection(preset.modules);
      expect(validation.valid).toBe(true);
    }
  });

  it("returns an empty selection for an unknown preset", () => {
    expect(getPresetModules("missing")).toEqual([]);
  });
});
