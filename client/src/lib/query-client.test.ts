import { describe, expect, test } from 'bun:test';
import { MutationObserver } from '@tanstack/react-query';
import { createQueryClient } from './query-client';

// The product form's category dropdown reads ['categories', 'tree'] with a 5-minute staleTime.
// Adding a category used to refresh only the category lists, so the dropdown missed it.
describe('createQueryClient', () => {
  test('a successful change marks other cached queries stale', async () => {
    const client = createQueryClient();
    client.setQueryData(['categories', 'tree'], [{ id: '1', name: 'Bags' }]);
    client.setQueryData(['products', 'list'], []);
    expect(client.getQueryState(['categories', 'tree'])?.isInvalidated).toBe(false);

    await new MutationObserver(client, { mutationFn: async () => ({ id: '2' }) }).mutate();

    expect(client.getQueryState(['categories', 'tree'])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['products', 'list'])?.isInvalidated).toBe(true);
  });

  test('read-only mutations can opt out', async () => {
    const client = createQueryClient();
    client.setQueryData(['categories', 'tree'], []);
    await new MutationObserver(client, { mutationFn: async () => null, meta: { invalidates: false } }).mutate();
    expect(client.getQueryState(['categories', 'tree'])?.isInvalidated).toBe(false);
  });

  test('a failed change invalidates nothing', async () => {
    const client = createQueryClient();
    client.setQueryData(['categories', 'tree'], []);
    await new MutationObserver(client, { mutationFn: async () => { throw new Error('no'); } }).mutate().catch(() => {});
    expect(client.getQueryState(['categories', 'tree'])?.isInvalidated).toBe(false);
  });

  test('a change in one tab marks the other tabs stale', async () => {
    const tabA = createQueryClient();
    const tabB = createQueryClient();
    tabB.setQueryData(['categories', 'tree'], []);

    await new MutationObserver(tabA, { mutationFn: async () => ({ id: '3' }) }).mutate();
    await new Promise((resolve) => setTimeout(resolve, 50)); // BroadcastChannel delivers asynchronously

    expect(tabB.getQueryState(['categories', 'tree'])?.isInvalidated).toBe(true);
  });
});
