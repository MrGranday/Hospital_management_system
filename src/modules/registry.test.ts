import { describe, expect, it } from "vitest";

import {
  getAllPermissions,
  getCoreModuleKeys,
  getModule,
  getModules,
  resolveModuleSelection,
  validateDependencies,
  validateModuleSelection,
} from "@/modules/registry";

describe("Module Registry", () => {
  it("registers all core and feature modules defined in the specification", () => {
    const modules = getModules();
    const keys = modules.map((m) => m.key);

    expect(keys).toContain("reception");
    expect(keys).toContain("opd");
    expect(keys).toContain("lab");
    expect(keys).toContain("radiology");
    expect(keys).toContain("pharmacy");
    expect(keys).toContain("inventory");
    expect(keys).toContain("finance");
    expect(keys).toContain("hr");
    expect(keys).toContain("inpatient");
  });

  it("ensures each module has required metadata and permissions", () => {
    const modules = getModules();
    for (const mod of modules) {
      expect(mod.key).toBeTruthy();
      expect(mod.name).toBeTruthy();
      expect(Array.isArray(mod.nav)).toBe(true);
      expect(Array.isArray(mod.permissions)).toBe(true);
      expect(Array.isArray(mod.dashboardWidgets)).toBe(true);
    }
  });

  it("allows every module to be enabled standalone without hard module-to-module dependencies", () => {
    const inpatient = getModule("inpatient");
    expect(inpatient?.requires).toEqual([]);
    expect(inpatient?.softRequires).toContain("opd");

    for (const mod of getModules()) {
      const check = validateDependencies([mod.key]);
      expect(check.valid).toBe(true);
    }

    const pharmacyOnly = validateModuleSelection(["pharmacy"]);
    expect(pharmacyOnly.valid).toBe(true);
    expect(resolveModuleSelection(["pharmacy"])).toContain("pharmacy");

    const clinicCombo = validateModuleSelection(["reception", "pharmacy", "finance"]);
    expect(clinicCombo.valid).toBe(true);
    expect(resolveModuleSelection(["reception", "pharmacy", "finance"])).toEqual(
      expect.arrayContaining(["reception", "pharmacy", "finance"]),
    );
  });

  it("marks reception as the only core module", () => {
    expect(getCoreModuleKeys()).toEqual(["reception"]);
  });

  it("always includes core modules in resolved selections", () => {
    const resolved = resolveModuleSelection(["inpatient"]);
    expect(resolved).toContain("reception");
    expect(resolved).toContain("inpatient");
  });

  it("rejects unknown modules and resolves known dependencies", () => {
    const unknown = validateModuleSelection(["not_a_module"]);
    expect(unknown.valid).toBe(false);
    expect(unknown.errors[0]).toContain("Unknown module");

    const resolved = validateModuleSelection(["inpatient"]);
    expect(resolved.valid).toBe(true);
    expect(resolved.errors).toEqual([]);
  });

  it("collects all permissions across all modules", () => {
    const allPerms = getAllPermissions();
    expect(allPerms.length).toBeGreaterThan(0);

    const permKeys = allPerms.map((p) => p.key);
    expect(permKeys).toContain("reception:patient:read");
    expect(permKeys).toContain("opd:note:create");
    expect(permKeys).toContain("lab:result:verify");
    expect(permKeys).toContain("pharmacy:dispense:create");
    expect(permKeys).toContain("finance:invoice:read");
  });
});
