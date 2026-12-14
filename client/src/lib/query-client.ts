import { MutationCache, QueryClient } from '@tanstack/react-query';

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      /** false for mutations that only read (e.g. a lookup), so they don't refetch every screen. */
      invalidates?: boolean;
    };
  }
}

/**
 * After any successful change, every cached query is marked stale: the ones on screen refetch now,
 * the rest refetch when next shown. Hooks still invalidate their own keys, but a change often
 * shows up elsewhere too (a new category in the product form's dropdown, stock in the product
 * list), and a missed key meant data stayed old until a page refresh. In an admin app with a
 * handful of users the extra requests are cheap; stale data is not.
 *
 * Not awaited, so dialogs close as soon as the change is saved.
 */
export function createQueryClient() {
  const queryClient: QueryClient = new QueryClient({
    mutationCache: new MutationCache({
      onSuccess: (_data, _variables, _context, mutation) => {
        if (mutation.meta?.invalidates === false) return;
        void queryClient.invalidateQueries();
      },
    }),
  });
  return queryClient;
}
