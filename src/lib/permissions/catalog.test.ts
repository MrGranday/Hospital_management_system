import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  LEGACY_PERMISSION_MAP,
  anyPermissionSatisfied,
  isCanonicalPermission,
  permissionSatisfied,
} from "@/lib/permissions/catalog";
import { getAllPermissions } from "@/modules/registry";

const CORE_PERMISSION_PREFIXES = new Set([
  "audit",
  "hospitals",
  "reports",
  "roles",
  "services",
  "settings",
  "users",
]);

const PERMISSION_KEY = /^[a-z_]+:[a-z_]+(?::[a-z_]+)?$/;
const PERMISSION_LITERAL = /["']([a-z_]+:[a-z_]+(?::[a-z_]+)?)["']/g;

const CALL_PATTERNS: readonly RegExp[] = [
  /\brequirePermission\(\s*["']([^"']+)["']/g,
  /\bhasPermission\(\s*[^,]+,\s*["']([^"']+)["']/g,
  /\bgetActor\(\s*["']([^"']+)["']/g,
  /\brequireModulePermission\(\s*[^,]+,\s*["']([^"']+)["']/g,
  /\bpermissionSatisfied\(\s*[^,]+,\s*["']([^"']+)["']/g,
  /\bpermission:\s*["']([^"']+)["']/g,
];

const ARRAY_CALL_PATTERN =
  /\b(?:requireAnyPermission|getActorWithAnyPermission|anyPermissionSatisfied)\(\s*\[([\s\S]*?)\]\s*\)/g;

function collectSourcePermissionLiterals(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      collectSourcePermissionLiterals(full, files);
    } else if (
      (full.endsWith(".ts") || full.endsWith(".tsx")) &&
      !full.endsWith(".test.ts") &&
      !full.endsWith(".test.tsx")
    ) {
      files.push(full);
    }
  }
  return files;
}

function collectSqlFiles(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      collectSqlFiles(full, files);
    } else if (full.endsWith(".sql")) {
      files.push(full);
    }
  }
  return files;
}

function sqlPermissionLiterals(): string[] {
  const keys = new Set<string>();
  for (const file of collectSqlFiles(join(process.cwd(), "supabase/migrations"))) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/\bhas_permission\(\s*'([a-z_:]+)'/g)) {
      keys.add(match[1] as string);
    }
  }
  return [...keys];
}

function usedPermissionLiterals(): string[] {
  const keys = new Set<string>();
  for (const file of collectSourcePermissionLiterals(join(process.cwd(), "src"))) {
    const source = readFileSync(file, "utf8");
    for (const pattern of CALL_PATTERNS) {
      for (const match of source.matchAll(pattern)) {
        const value = match[1] as string;
        if (PERMISSION_KEY.test(value)) keys.add(value);
      }
    }
    for (const match of source.matchAll(ARRAY_CALL_PATTERN)) {
      for (const permission of (match[1] as string).matchAll(PERMISSION_LITERAL)) {
        keys.add(permission[1] as string);
      }
    }
  }
  return [...keys];
}

describe("permission compatibility catalog", () => {
  const canonical = new Set(getAllPermissions().map((perm) => perm.key));

  it("maps only legacy keys to declared canonical keys", () => {
    for (const [legacy, targets] of Object.entries(LEGACY_PERMISSION_MAP)) {
      expect(isCanonicalPermission(legacy), legacy).toBe(false);
      expect(targets.length).toBeGreaterThan(0);
      for (const target of targets) {
        expect(isCanonicalPermission(target), `${legacy} -> ${target}`).toBe(true);
        expect(canonical.has(target), `${legacy} -> ${target}`).toBe(true);
      }
    }
  });

  it("has a known vocabulary for every permission literal used in source", () => {
    for (const key of usedPermissionLiterals()) {
      const known =
        canonical.has(key) ||
        key in LEGACY_PERMISSION_MAP ||
        CORE_PERMISSION_PREFIXES.has(key.split(":")[0] as string);
      expect(known, `Unknown permission key in source: ${key}`).toBe(true);
    }
  });

  it("keeps the RLS bridge map in sync with the catalog", () => {
    const bridgePairs = new Set<string>();
    for (const file of collectSqlFiles(join(process.cwd(), "supabase/migrations"))) {
      const source = readFileSync(file, "utf8");
      if (!source.includes("insert into private.permission_equivalents")) continue;
      for (const match of source.matchAll(
        /\(\s*'([a-z_]+:[a-z_]+)',\s*'([a-z_]+:[a-z_]+(?::[a-z_]+)?)'\s*\)/g
      )) {
        bridgePairs.add(`${match[1]}=>${match[2]}`);
      }
    }

    const catalogPairs = new Set<string>();
    for (const [legacy, targets] of Object.entries(LEGACY_PERMISSION_MAP)) {
      for (const target of targets) {
        catalogPairs.add(`${legacy}=>${target}`);
      }
    }

    expect([...bridgePairs].sort()).toEqual([...catalogPairs].sort());
  });

  it("has a known vocabulary for every permission literal used in migrations", () => {
    for (const key of sqlPermissionLiterals()) {
      const known =
        canonical.has(key) ||
        key in LEGACY_PERMISSION_MAP ||
        CORE_PERMISSION_PREFIXES.has(key.split(":")[0] as string);
      expect(known, `Unknown permission key in SQL: ${key}`).toBe(true);
    }
  });

  it("matches an exact granted permission", () => {
    expect(permissionSatisfied(["lab:order:read"], "lab:order:read")).toBe(true);
    expect(permissionSatisfied(["lab:order:read"], "lab:order:create")).toBe(false);
  });

  it("lets a legacy grant satisfy a canonical requirement", () => {
    expect(permissionSatisfied(["lab:create"], "lab:order:create")).toBe(true);
    expect(permissionSatisfied(["billing:collect"], "finance:payment:create")).toBe(true);
    expect(permissionSatisfied(["patients:read"], "lab:order:read")).toBe(false);
  });

  it("lets a canonical grant satisfy a one-to-one legacy requirement", () => {
    expect(permissionSatisfied(["finance:invoice:void"], "billing:void")).toBe(true);
    expect(permissionSatisfied(["reception:patient:read"], "patients:read")).toBe(true);
  });

  it("does not widen a coarse legacy permission in reverse", () => {
    expect(LEGACY_PERMISSION_MAP["emr:create"].length).toBeGreaterThan(1);
    expect(permissionSatisfied(["opd:note:create"], "emr:create")).toBe(false);
  });

  it("supports any-of checks", () => {
    expect(anyPermissionSatisfied(["patients:read"], ["billing:read", "patients:read"])).toBe(true);
    expect(anyPermissionSatisfied(["patients:read"], ["billing:read", "lab:read"])).toBe(false);
  });
});
