/**
 * Uploaded product photos are stored in three widths, named `<id>-thumb.webp`, `<id>-medium.webp`
 * and `<id>-large.webp` (server/src/services/image-upload.service.ts). The API returns the large
 * one; these pick a smaller file where the photo is shown small. Other URLs come back unchanged.
 */
const WIDTHS = { thumb: 160, medium: 640, large: 1200 } as const;
const LARGE = /-large\.webp$/;

export function photoUrl(url: string, size: keyof typeof WIDTHS): string {
  return url.replace(LARGE, `-${size}.webp`);
}

/** `srcset` letting the browser choose medium or large; undefined when there is only one file. */
export function photoSrcSet(url: string): string | undefined {
  if (!LARGE.test(url)) return undefined;
  return `${photoUrl(url, 'medium')} ${WIDTHS.medium}w, ${url} ${WIDTHS.large}w`;
}
