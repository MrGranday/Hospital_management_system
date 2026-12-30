import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function readFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Endpoint & Server Action Security Audit", () => {
  it("every platform action enforces getSuperAdminContext()", () => {
    const src = readFile("src/app/platform/hospitals/actions.ts");
    const exports = [...src.matchAll(/export async function (\w+)/g)].map((m) => m[1]);
    expect(exports.length).toBeGreaterThanOrEqual(5);

    const guardCount = (src.match(/await getSuperAdminContext\(\)/g) ?? []).length;
    expect(guardCount).toBeGreaterThanOrEqual(exports.length);
  });

  it("every app server-action module has 'use server' and enforces permission checks", () => {
    const actionFiles = [
      "src/app/app/admin-actions.ts",
      "src/app/app/cashier-actions.ts",
      "src/app/app/finance-actions.ts",
      "src/app/app/ipd-actions.ts",
      "src/app/app/lab-actions.ts",
      "src/app/app/opd-actions.ts",
      "src/app/app/pharmacy-actions.ts",
      "src/app/app/reception-actions.ts",
    ];

    for (const file of actionFiles) {
      const src = readFile(file);
      expect(src.startsWith('"use server";')).toBe(true);
      // Every action file either calls requirePermission directly or delegates to src/server/hospital/*
      const hasDirectGuard = src.includes("requirePermission(");
      const delegatesToHospitalService = src.includes("@/server/hospital/");
      expect(hasDirectGuard || delegatesToHospitalService).toBe(true);
    }
  });

  it("every server/hospital service enforces requirePermission() and hospital_id scoping", () => {
    const services = [
      "src/server/hospital/admin-setup.ts",
      "src/server/hospital/cashier.ts",
      "src/server/hospital/finance.ts",
      "src/server/hospital/ipd.ts",
      "src/server/hospital/lab.ts",
      "src/server/hospital/opd.ts",
      "src/server/hospital/pharmacy.ts",
      "src/server/hospital/reception.ts",
    ];

    for (const file of services) {
      const src = readFile(file);
      expect(src).toContain('import "server-only"');
      expect(src).toContain("requirePermission(");
      expect(src).toContain("ctx.hospitalId");
    }
  });

  it("print endpoint enforces session auth and hospital_id filtering", () => {
    const src = readFile("src/app/app/print/[type]/[id]/page.tsx");
    expect(src).toContain("getAuthContext()");
    expect(src).toContain('redirect("/login")');
    expect(src).toContain('.eq("hospital_id", ctx.hospitalId)');
  });

  it("/api/health sets no-store headers and never leaks raw error objects", () => {
    const src = readFile("src/app/api/health/route.ts");
    expect(src).toContain("no-store");
    expect(src).not.toContain("JSON.stringify(error");
  });

  it("auth actions enforce login rate limiting and server-side validation", () => {
    const src = readFile("src/server/auth/actions.ts");
    expect(src).toContain("checkRateLimit");
    expect(src).toContain("loginInputSchema.safeParse");
  });
});
