import { describe, expect, it } from "vitest";

import { moduleLoaders, prefetchModuleChunk } from "./module-prefetch";

describe("module-prefetch", () => {
  it("defines dynamic loaders for all primary modules", () => {
    expect(Object.keys(moduleLoaders)).toEqual(
      expect.arrayContaining([
        "dashboard",
        "patients",
        "appointments",
        "opd",
        "lab",
        "radiology",
        "pharmacy",
        "inventory",
        "finance",
        "hr",
        "ipd",
        "emergency",
        "settings",
      ]),
    );
  });

  it("handles prefetch calls without throwing", () => {
    expect(() => prefetchModuleChunk("finance")).not.toThrow();
    expect(() => prefetchModuleChunk("purchases")).not.toThrow();
    expect(() => prefetchModuleChunk("suppliers")).not.toThrow();
  });
});
