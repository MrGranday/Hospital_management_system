import sharp from "sharp";
import { describe, expect, it } from "vitest";

import {
  buildHospitalLogoPath,
  isSafeHospitalLogoPath,
  processHospitalLogo,
} from "./logo-image";

describe("hospital logo upload hardening", () => {
  it("builds tenant-scoped random paths that pass the safe-path check", async () => {
    const hospitalId = "11111111-1111-1111-1111-111111111111";
    const first = await buildHospitalLogoPath(hospitalId);
    const second = await buildHospitalLogoPath(hospitalId);
    expect(first.startsWith(`${hospitalId}/`)).toBe(true);
    expect(first.endsWith(".png")).toBe(true);
    expect(first).not.toBe(second);
    expect(isSafeHospitalLogoPath(hospitalId, first)).toBe(true);
  });

  it("rejects cross-tenant, traversal, and malformed logo paths", () => {
    const hospitalId = "11111111-1111-1111-1111-111111111111";
    const otherHospital = "22222222-2222-2222-2222-222222222222";
    expect(isSafeHospitalLogoPath(hospitalId, `${otherHospital}/logo.png`)).toBe(false);
    expect(isSafeHospitalLogoPath(hospitalId, `${hospitalId}/../${otherHospital}/logo.png`)).toBe(
      false,
    );
    expect(isSafeHospitalLogoPath(hospitalId, `${hospitalId}/sub/logo.png`)).toBe(false);
    expect(isSafeHospitalLogoPath(hospitalId, `${hospitalId}/logo.png\\..\\x`)).toBe(false);
    expect(isSafeHospitalLogoPath(hospitalId, `${hospitalId}/`)).toBe(false);
    expect(isSafeHospitalLogoPath(hospitalId, `${hospitalId}/${"a".repeat(121)}.png`)).toBe(false);
  });

  it("rejects empty, oversized, and spoofed non-image uploads", async () => {
    const empty = await processHospitalLogo(new Uint8Array());
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error).toContain("Choose");

    const oversized = await processHospitalLogo(new Uint8Array(2 * 1024 * 1024 + 1));
    expect(oversized.ok).toBe(false);
    if (!oversized.ok) expect(oversized.error).toContain("2 MB");

    const spoofed = await processHospitalLogo(
      new TextEncoder().encode("<script>alert(1)</script>"),
    );
    expect(spoofed.ok).toBe(false);
    if (!spoofed.ok) expect(spoofed.error).toContain("valid image");
  });

  it("re-encodes a real PNG to a bounded PNG output", async () => {
    const png = await sharp({
      create: {
        width: 2,
        height: 2,
        channels: 4,
        background: { r: 255, g: 0, b: 0, alpha: 1 },
      },
    })
      .png()
      .toBuffer();
    const result = await processHospitalLogo(new Uint8Array(png));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.bytes.byteLength).toBeGreaterThan(0);
      expect(Array.from(result.bytes.slice(0, 4))).toEqual([137, 80, 78, 71]);
    }
  });
});
