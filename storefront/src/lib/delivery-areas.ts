/**
 * Ordering and search for the checkout's delivery areas. Each area's name is a list of places
 * ("Kahawa Sukari, Runda, Ruaka"), so customers search for their place anywhere in the name.
 */

export interface DeliveryArea {
  id: string | number;
  name: string;
  price: string | number;
  /** Collected from the shop rather than delivered. */
  is_pickup?: boolean;
}

const price = (area: DeliveryArea) => Number(area.price);

/** Free options (store pick-up) first, then cheapest to dearest, then by name. */
export function sortDeliveryAreas<T extends DeliveryArea>(areas: T[]): T[] {
  return [...areas].sort((a, b) => price(a) - price(b) || a.name.localeCompare(b.name));
}

/** Lowercase, apostrophes dropped (Murang'a = Muranga), other punctuation as spaces. */
export function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Areas whose name contains every word typed, each as the start of a word in the name: "ruaka"
 * matches "Kahawa Sukari, Runda, Ruaka", "south b" matches "South B & C", "ru" matches Ruiru, Runda
 * and Ruaka but not "Kariokor". An empty query returns every area.
 */
export function searchDeliveryAreas<T extends DeliveryArea>(areas: T[], query: string): T[] {
  const words = normalise(query).split(' ').filter(Boolean);
  if (words.length === 0) return areas;
  return areas.filter((area) => {
    const nameWords = normalise(area.name).split(' ');
    return words.every((word) => nameWords.some((nameWord) => nameWord.startsWith(word)));
  });
}
