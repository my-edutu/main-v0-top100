import sharp from "sharp";
import { validateUpload } from "@/lib/uploads/validate";
export async function prepareImpactPhoto(bytes: Buffer): Promise<Buffer> {
  const image = sharp(bytes, { limitInputPixels: 24_000_000 });
  const metadata = await image.metadata();
  if (!metadata.format || !["jpeg", "png", "webp"].includes(metadata.format))
    throw new Error("Unsupported photo format");
  return image
    .rotate()
    .resize({
      width: 1600,
      height: 1600,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toBuffer();
}

export class ImpactPhotoError extends Error {}

export async function readImpactPhoto(file: FormDataEntryValue | null): Promise<Buffer | null> {
  if (!(file instanceof File) || file.size === 0) return null;
  const validation = validateUpload(file);
  if (!validation.ok) throw new ImpactPhotoError(validation.reason);
  try {
    return await prepareImpactPhoto(Buffer.from(await file.arrayBuffer()));
  } catch {
    throw new ImpactPhotoError("That file could not be read as an image.");
  }
}
