import { describe, expect, it } from "vitest";

import { PLATFORM_PRESETS } from "@/lib/platform/presets";
import { getAllPermissions, getModules, validateModuleSelection } from "@/modules/registry";

const PERMISSION_KEY_PATTERN = /^[a-z_]+:[a-z_]+(:[a-z_]+)?$/;

describe("Permission catalog & module independence consistency", () => {
  it("uses valid canonical permission key format with no duplicates across modules", () => {
    const all = getAllPermissions();
    const seen = new Set<string>();

    for (const perm of all) {
      expect(perm.key).toMatch(PERMISSION_KEY_PATTERN);
      expect(seen.has(perm.key)).toBe(false);
      seen.add(perm.key);
    }
  });

  it("allows every platform preset (including pharmacy_only) to validate independently", () => {
    for (const preset of PLATFORM_PRESETS) {
      const result = validateModuleSelection(preset.modules);
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    }
  });

  it("ensures every module has zero hard module-to-module requirements", () => {
    for (const mod of getModules()) {
      expect(mod.requires).toEqual([]);
    }
  });
});
