import type { ProductResponse } from 'shared';

/** Total stock, and a note only when something needs restocking. */
export function stockOf(product: ProductResponse) {
  const total = product.total_stock ?? product.stock;
  const soldOut = product.out_of_stock_variant_count ?? 0;
  const low = product.low_stock_variant_count ?? 0;
  const note = total === 0
    ? { text: 'Sold out', tone: 'danger' }
    : soldOut > 0
    ? { text: `${soldOut} size${soldOut === 1 ? '' : 's'} sold out`, tone: 'danger' }
    : low > 0
    ? { text: `${low} size${low === 1 ? '' : 's'} low`, tone: 'warning' }
    : null;
  return { total, note };
}

export const noteColor = (tone: string) => (tone === 'danger' ? 'text-[var(--color-danger-text)]' : 'text-[var(--color-warning-text)]');
