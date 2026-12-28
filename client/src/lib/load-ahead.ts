import type { QueryClient } from '@tanstack/react-query';
import { orderKeys } from '@/hooks/useOrders';
import { productKeys } from '@/hooks/useProducts';
import { categoryOptionsQuery } from '@/hooks/useCategories';
import { ordersService } from '@/services/orders.service';
import { productsService } from '@/services/products.service';
import type { AuthUser } from '@/services/auth.service';
import { USER_ROLE } from 'shared';

const RECENT_MS = 10 * 60 * 1000;
const PRODUCT_PAGES = 5;

/** The lists as their pages first open them, so these are the same saved copies. */
export const ORDERS_FIRST = { page: 1, limit: 20, status: undefined, payment_status: undefined, sort: 'date', dir: 'desc' } as const;
export const PRODUCTS_FIRST = { search: undefined, categoryId: undefined, view: undefined, sort: 'name_asc', page: 1, limit: 20 } as const;

/**
 * Phones: loads the newest orders and the products quietly after signing in, so they can be read
 * without internet even if nobody opened them while there was some.
 */
export async function loadAhead(queryClient: QueryClient, user: AuthUser): Promise<void> {
  if (!window.matchMedia('(max-width: 767px)').matches) return;
  await queryClient.prefetchQuery({ queryKey: orderKeys.list(ORDERS_FIRST), queryFn: () => ordersService.getAll(ORDERS_FIRST), staleTime: RECENT_MS });
  if (user.role !== USER_ROLE.ADMIN) return;
  await queryClient.prefetchQuery({ ...categoryOptionsQuery, staleTime: RECENT_MS });
  for (let page = 1, pages = 1; page <= Math.min(pages, PRODUCT_PAGES); page++) {
    const params = { ...PRODUCTS_FIRST, page };
    await queryClient.prefetchQuery({ queryKey: productKeys.list(params), queryFn: () => productsService.getAll(params), staleTime: RECENT_MS });
    const total = queryClient.getQueryData<{ total: number }>(productKeys.list(params))?.total ?? 0;
    pages = Math.ceil(total / PRODUCTS_FIRST.limit);
  }
}
