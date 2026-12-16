export const RADIOLOGY_ATTACHMENT_MIME_TYPES = {
  "application/pdf": { extension: "pdf", kind: "report_pdf" },
  "image/jpeg": { extension: "jpg", kind: "image" },
  "image/png": { extension: "png", kind: "image" },
  "image/webp": { extension: "webp", kind: "image" },
} as const;

export type RadiologyAttachmentKind = "report_pdf" | "image" | "dicom" | "other";

export function radiologyAttachmentInfo(
  mimeType: string,
): { extension: string; kind: RadiologyAttachmentKind } | null {
  const match = RADIOLOGY_ATTACHMENT_MIME_TYPES[mimeType as keyof typeof RADIOLOGY_ATTACHMENT_MIME_TYPES];
  return match ?? null;
}

export function safeRadiologyFileName(name: string): string {
  const cleaned = name.replace(/[\\/\u0000-\u001f]/g, " ").trim().slice(0, 160);
  return cleaned || "attachment";
}
