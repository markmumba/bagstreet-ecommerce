import { MutationCache, QueryClient } from '@tanstack/react-query';
import { isOffline } from '@/lib/connection';

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      /** false for mutations that only read (e.g. a lookup), so they don't refetch every screen. */
      invalidates?: boolean;
    };
  }
}

/**
 * The longest the admin trusts cached catalogue data (categories, products, pairings); most other
 * queries refetch whenever they're shown. Short, because staff edit the same catalogue from more
 * than one device: a tab refetches anything older than this when it's focused again.
 */
export const ADMIN_STALE_MS = 30_000;

/** Other admin tabs in this browser hear about saves here and refresh too. */
const CHANNEL_NAME = 'bagstreet-admin-cache';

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
  // A channel never receives its own messages, so a tab doesn't refetch twice.
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME);

  const queryClient: QueryClient = new QueryClient({
    defaultOptions: {
      // Always try, and fail at once without internet: by default React Query waits for a connection,
      // which leaves a page looking empty and sends a tapped "Save" whenever it returns.
      // AuthContext refetches when the connection is back (lib/connection.ts).
      queries: {
        networkMode: 'always',
        refetchOnReconnect: false,
        retry: (failures) => failures < 3 && !isOffline(),
      },
      mutations: { networkMode: 'always' },
    },
    mutationCache: new MutationCache({
      onSuccess: (_data, _variables, _context, mutation) => {
        if (mutation.meta?.invalidates === false) return;
        void queryClient.invalidateQueries();
        channel?.postMessage('changed');
      },
    }),
  });

  channel?.addEventListener('message', () => {
    void queryClient.invalidateQueries();
  });
  return queryClient;
}
