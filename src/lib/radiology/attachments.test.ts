import { describe, expect, it } from "vitest";

import {
  radiologyAttachmentInfo,
  safeRadiologyFileName,
} from "@/lib/radiology/attachments";

describe("radiology attachment helpers", () => {
  it("maps supported MIME types to an extension and kind", () => {
    expect(radiologyAttachmentInfo("application/pdf")).toEqual({
      extension: "pdf",
      kind: "report_pdf",
    });
    expect(radiologyAttachmentInfo("image/png")).toEqual({
      extension: "png",
      kind: "image",
    });
  });

  it("rejects unsupported MIME types", () => {
    expect(radiologyAttachmentInfo("text/html")).toBeNull();
    expect(radiologyAttachmentInfo("application/zip")).toBeNull();
  });

  it("sanitises file names and keeps a fallback", () => {
    expect(safeRadiologyFileName("  chest/xray\\scan.png  ")).toBe("chest xray scan.png");
    expect(safeRadiologyFileName("\u0000  ")).toBe("attachment");
    expect(safeRadiologyFileName("a".repeat(200))).toHaveLength(160);
  });
});
