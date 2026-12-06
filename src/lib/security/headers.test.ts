import { describe, expect, it } from "vitest";

import { buildContentSecurityPolicy, buildSecurityHeaders } from "./headers";

describe("security headers", () => {
  it("omits unsafe-eval and includes HSTS in production", () => {
    const headers = buildSecurityHeaders({ isDev: false });
    const map = new Map(headers.map((h) => [h.key, h.value]));

    expect(map.get("X-Frame-Options")).toBe("DENY");
    expect(map.get("X-Content-Type-Options")).toBe("nosniff");
    expect(map.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(map.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
    expect(map.get("Strict-Transport-Security")).toContain("max-age=63072000");

    const csp = map.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it("allows unsafe-eval only in dev and omits HSTS", () => {
    const headers = buildSecurityHeaders({ isDev: true });
    const map = new Map(headers.map((h) => [h.key, h.value]));

    expect(map.has("Strict-Transport-Security")).toBe(false);
    expect(buildContentSecurityPolicy(true)).toContain("'unsafe-eval'");
  });
});
