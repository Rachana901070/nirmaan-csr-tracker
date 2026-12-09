// Cleans an uploaded photo before it is stored (Task 19e, P5).
// - Checks it really is an image by decoding it (the file name and the browser's type are not trusted).
// - Turns it upright, then re-encodes it as JPEG. sharp keeps NO metadata unless asked, so GPS location,
//   camera model, owner name and timestamps in EXIF/XMP/IPTC are all dropped.
// - Makes a full image (max 2000 px) and a small preview (max 480 px).
import "server-only";
import sharp from "sharp";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // the phone shrinks photos first; Vercel functions accept ~4.5 MB
export const MAX_PIXELS = 50_000_000; // refuses "decompression bomb" images
const ALLOWED = new Set(["jpeg", "png", "webp", "heif", "avif"]);

export class EvidenceFileError extends Error {}

export type CleanImage = { full: Buffer; thumb: Buffer; width: number; height: number };

export async function cleanImage(input: Uint8Array): Promise<CleanImage> {
  if (input.byteLength === 0) throw new EvidenceFileError("The file is empty.");
  if (input.byteLength > MAX_UPLOAD_BYTES) throw new EvidenceFileError("The photo is too large. Use one under 4 MB.");
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    meta = await sharp(input, { limitInputPixels: MAX_PIXELS }).metadata();
  } catch {
    throw new EvidenceFileError("That file isn't a photo we can read. Use a JPEG, PNG or WebP image.");
  }
  if (!meta.format || !ALLOWED.has(meta.format)) throw new EvidenceFileError("Use a JPEG, PNG or WebP photo.");

  const base = () => sharp(input, { limitInputPixels: MAX_PIXELS }).rotate(); // apply the camera's orientation, then forget it
  const { data: full, info } = await base()
    .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  const thumb = await base().resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer();
  return { full, thumb, width: info.width, height: info.height };
}
