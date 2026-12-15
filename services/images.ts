import sharp from 'sharp';

// Longest side, in pixels, of any stored image. Larger images are scaled down;
// smaller ones are never scaled up.
export const MAX_DIMENSION = 2000;
export const WEBP_QUALITY = 80;

// Formats that are stored exactly as uploaded: GIFs may be animated, and ICOs
// are favicons that browsers expect in their own format.
const PASSTHROUGH_EXTENSIONS = new Set(['.gif', '.ico']);

export function isPassthrough(extension: string): boolean {
  return PASSTHROUGH_EXTENSIONS.has(extension.toLowerCase());
}

// Animated images (e.g. animated WebP) have more than one page/frame. We only
// keep the first frame when converting, so animated files are left alone.
export async function isAnimated(input: Buffer | string): Promise<boolean> {
  const { pages } = await sharp(input).metadata();
  return (pages ?? 1) > 1;
}

// Resize and convert to WebP.
export async function toWebp(input: Buffer | string): Promise<Buffer> {
  return sharp(input)
    // Apply the EXIF orientation to the pixels: the metadata is dropped below,
    // so without this, phone photos taken in portrait would come out sideways.
    .rotate()
    .resize({
      width: MAX_DIMENSION,
      height: MAX_DIMENSION,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer();
}
