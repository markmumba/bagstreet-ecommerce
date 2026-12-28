/**
 * What the admin last loaded, kept on this device (IndexedDB) so it can be read without internet.
 * Only the lists below, only for a week, and only while signed in: signing out deletes it.
 * The service worker never keeps any of this; it doesn't know who is signed in.
 */
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import type { AuthUser } from '@/services/auth.service';
import { hasSessionHint } from '@/services/api';

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const SAVE_AFTER_MS = 1_000;
const OPEN_TIMEOUT_MS = 1_000;
// Changes with every build: data saved by another version may have another shape.
const BUILD = import.meta.url;

/** How many of each list to keep, newest first. Orders hold customers' phones and addresses. */
const KEEP: Record<string, number> = {
  dashboard: 5,
  products: 20,
  variants: 40,
  categories: 10,
  shipping: 5,
  orders: 15,
};

interface Saved {
  build: string;
  user: AuthUser;
  /** When the server last confirmed this person is signed in. */
  confirmedAt: number;
  queries: { key: QueryKey; data: unknown; updatedAt: number }[];
}

let signedIn: Pick<Saved, 'user' | 'confirmedAt'> | null = null;
let database: Promise<IDBDatabase> | undefined;

function store<T>(mode: IDBTransactionMode, run: (saved: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('bagstreet-admin', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('saved');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database.then((db) => new Promise((resolve, reject) => {
    const request = run(db.transaction('saved', mode).objectStore('saved'));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
}

const isFresh = (time: number) => Date.now() - time < KEEP_MS;

export function isKept(key: QueryKey): boolean {
  return String(key[0]) in KEEP && key[1] !== 'walk-in-catalog';
}

function save(queryClient: QueryClient) {
  // Another tab may have signed out.
  if (!signedIn || !hasSessionHint()) return;
  const left = { ...KEEP };
  const queries = queryClient.getQueryCache().getAll()
    .filter((query) => isKept(query.queryKey) && query.state.data !== undefined && isFresh(query.state.dataUpdatedAt))
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
    .filter((query) => left[String(query.queryKey[0])]-- > 0)
    .map((query) => ({ key: query.queryKey, data: query.state.data, updatedAt: query.state.dataUpdatedAt }));
  const saved: Saved = { build: BUILD, ...signedIn, queries };
  store('readwrite', (all) => all.put(saved, 'current')).catch(() => {}); // Full or blocked: works as before, online.
}

/** Reads what was saved, before the first screen is drawn. Never holds the app up for long. */
export async function openSavedData(queryClient: QueryClient): Promise<void> {
  for (const name of Object.keys(KEEP)) queryClient.setQueryDefaults([name], { gcTime: KEEP_MS });

  if (hasSessionHint()) {
    const read = store<Saved | undefined>('readonly', (all) => all.get('current')).catch(() => undefined);
    const saved = await Promise.race([read, new Promise<undefined>((resolve) => setTimeout(resolve, OPEN_TIMEOUT_MS))]);
    if (saved && isFresh(saved.confirmedAt)) {
      signedIn = { user: saved.user, confirmedAt: saved.confirmedAt };
      if (saved.build === BUILD) {
        for (const { key, data, updatedAt } of saved.queries) if (isFresh(updatedAt)) queryClient.setQueryData(key, data, { updatedAt });
      }
    }
  } else {
    void forgetSavedData(queryClient);
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const saveNow = () => { clearTimeout(timer); timer = undefined; save(queryClient); };
  queryClient.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'success' && isKept(event.query.queryKey)) timer ??= setTimeout(saveNow, SAVE_AFTER_MS);
  });
  // A phone may close the app without another word.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) saveNow(); });
}

/** Who was signed in here last, for opening the admin before (or without) an answer from the server. */
export const savedUser = () => signedIn?.user ?? null;

/** The server confirmed who is signed in. Another person's data goes. */
export function keepSignedIn(user: AuthUser, queryClient: QueryClient) {
  if (signedIn && signedIn.user.id !== user.id) queryClient.clear();
  signedIn = { user, confirmedAt: Date.now() };
  save(queryClient);
}

/** Signed out: nothing stays on the device or on screen. */
export async function forgetSavedData(queryClient: QueryClient): Promise<void> {
  signedIn = null;
  queryClient.clear();
  await store('readwrite', (all) => all.clear()).catch(() => {});
}
