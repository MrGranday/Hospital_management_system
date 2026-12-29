import "server-only";

import { randomBytes } from "node:crypto";
import sharp from "sharp";

import { HOSPITAL_LOGO_MAX_BYTES } from "@/lib/logo";

const MAX_LOGO_PIXELS = 25_000_000;
const MAX_LOGO_DIMENSION = 1024;

export async function buildHospitalLogoPath(
  hospitalId: string,
): Promise<string> {
  return `${hospitalId}/logo-${Date.now()}-${randomBytes(6).toString("hex")}.png`;
}

export async function processHospitalLogo(
  bytes: Uint8Array,
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; error: string }> {
  if (bytes.byteLength === 0) {
    return { ok: false, error: "Choose a logo image file." };
  }
  if (bytes.byteLength > HOSPITAL_LOGO_MAX_BYTES) {
    return { ok: false, error: "Logo must be 2 MB or smaller." };
  }

  try {
    const image = sharp(bytes, {
      failOn: "error",
      limitInputPixels: MAX_LOGO_PIXELS,
      animated: false,
    });
    const metadata = await image.metadata();
    if (
      !metadata.format ||
      !["jpeg", "png", "webp"].includes(metadata.format) ||
      !metadata.width ||
      !metadata.height
    ) {
      return { ok: false, error: "Use a PNG, JPEG, or WebP image." };
    }

    const output = await image
      .rotate()
      .resize({
        width: MAX_LOGO_DIMENSION,
        height: MAX_LOGO_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png({ compressionLevel: 9 })
      .toBuffer();

    if (output.byteLength > HOSPITAL_LOGO_MAX_BYTES) {
      return { ok: false, error: "Logo must be 2 MB or smaller." };
    }

    return { ok: true, bytes: new Uint8Array(output) };
  } catch {
    return { ok: false, error: "The uploaded file is not a valid image." };
  }
}

export function isSafeHospitalLogoPath(
  hospitalId: string,
  logoPath: string,
): boolean {
  const prefix = `${hospitalId}/`;
  if (!logoPath.startsWith(prefix)) return false;
  const filename = logoPath.slice(prefix.length);
  return (
    filename.length > 0 &&
    filename.length <= 120 &&
    !filename.includes("/") &&
    !filename.includes("\\") &&
    !filename.includes("..") &&
    /^[A-Za-z0-9._-]+$/.test(filename)
  );
}
