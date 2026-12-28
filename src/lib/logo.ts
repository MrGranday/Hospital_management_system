export const HOSPITAL_LOGO_BUCKET = "hospital-logos";
export const HOSPITAL_LOGO_MAX_BYTES = 2 * 1024 * 1024;

export function logoExtensionForMime(mimeType: string): "png" | "jpg" | "webp" | null {
  switch (mimeType) {
    case "image/png":
      return "png";
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
    default:
      return null;
  }
}
