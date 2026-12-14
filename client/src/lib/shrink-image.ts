/**
 * Shrinks a photo in the browser before it is uploaded. A phone photo is 2-5 MB and 4000+ px wide;
 * the server keeps at most 1200 px for products (2400 px for the hero banner), so sending the
 * original only makes uploads slow on mobile data and can push a gallery past the 10 MB body limit.
 *
 * Returns a JPEG no larger than maxDimension on its longest side. Small images, and anything the
 * browser can't decode (the server will still check it), are returned unchanged.
 */
export async function shrinkImage(
  file: File,
  { maxDimension, quality = 0.86 }: { maxDimension: number; quality?: number },
): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') return file;

  let bitmap: ImageBitmap;
  try {
    // Applies the EXIF rotation, so portrait phone photos stay upright.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file;
  }

  try {
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 1_000_000) return file;

    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob || blob.size >= file.size) return file;

    const name = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return new File([blob], `${name}.jpg`, { type: 'image/jpeg', lastModified: file.lastModified });
  } finally {
    bitmap.close();
  }
}

/** Product photos: the server's largest copy is 1200 px wide; 2000 px leaves room for its crop. */
export const PRODUCT_PHOTO = { maxDimension: 2000 } as const;
/** Hero banner: the server's largest copy is 2400 px wide. */
export const BANNER_PHOTO = { maxDimension: 2600 } as const;
