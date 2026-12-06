import { beforeEach, describe, expect, it } from "vitest";

import { checkRateLimit, getClientIp, resetRateLimitStore } from "./rate-limit";

describe("rate-limit", () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  it("allows requests up to the limit and blocks after", () => {
    const opts = { limit: 3, windowMs: 10_000 };
    expect(checkRateLimit("k1", opts, 1000).allowed).toBe(true);
    expect(checkRateLimit("k1", opts, 2000).allowed).toBe(true);
    expect(checkRateLimit("k1", opts, 3000)).toMatchObject({ allowed: true, remaining: 0 });
    expect(checkRateLimit("k1", opts, 4000)).toMatchObject({ allowed: false, remaining: 0 });
  });

  it("resets after the window expires", () => {
    const opts = { limit: 1, windowMs: 5_000 };
    expect(checkRateLimit("k2", opts, 1000).allowed).toBe(true);
    expect(checkRateLimit("k2", opts, 2000).allowed).toBe(false);
    expect(checkRateLimit("k2", opts, 6001).allowed).toBe(true);
  });

  it("extracts client IP from forwarded headers", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.10, 10.0.0.1" });
    expect(getClientIp(headers)).toBe("203.0.113.10");

    const realIpHeaders = new Headers({ "x-real-ip": "198.51.100.4" });
    expect(getClientIp(realIpHeaders)).toBe("198.51.100.4");

    expect(getClientIp(new Headers())).toBe("unknown");
  });
});
