export interface GalleryPhoto {
  url: string;
  alt: string;
  /** The colour this photo shows; empty = every colour. */
  color?: string | null;
}

const key = (colour: string | null | undefined) => (colour ?? '').trim().toLowerCase();

/**
 * Which photos to show for the chosen colour.
 * - No colour chosen: every photo, in the owner's order.
 * - A colour chosen: that colour's photos first, then the untagged ones (group shots, close-ups).
 *   Photos of the other colours are hidden.
 * - A tag naming a colour the product no longer sells counts as untagged.
 * - If the chosen colour has no photos and there are no untagged ones, every photo shows.
 */
export function photosForColour(photos: GalleryPhoto[], colour: string | null, colours: string[]): GalleryPhoto[] {
  if (!colour) return photos;
  const live = new Set(colours.map(key));
  const chosen = key(colour);
  const tagged = photos.filter((photo) => key(photo.color) === chosen);
  const general = photos.filter((photo) => !photo.color || !live.has(key(photo.color)));
  const shown = [...tagged, ...general];
  return shown.length > 0 ? shown : photos;
}
