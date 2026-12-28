/**
 * Whether the server can be reached. Phones often say they are online when nothing gets through
 * (no data bundle, weak signal), so a request that got no answer is checked too.
 */
import { useSyncExternalStore } from 'react';

const HEALTH_URL = `${import.meta.env.VITE_SERVER_URL || 'http://localhost:3000'}/health`;
const CHECK_TIMEOUT_MS = 5_000;
const CHECK_AGAIN_MS = 10_000;

let offline = !navigator.onLine;
let check: Promise<void> | null = null;
let again: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: boolean) {
  clearTimeout(again);
  if (next) again = setTimeout(() => { if (document.visibilityState === 'visible') void checkConnection(); }, CHECK_AGAIN_MS);
  if (next === offline) return;
  offline = next;
  listeners.forEach((listener) => listener());
}

export function checkConnection(): Promise<void> {
  check ??= fetch(HEALTH_URL, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) })
    .then(() => set(false), () => set(true))
    .finally(() => { check = null; });
  return check;
}

/** The server answered a request. */
export function serverAnswered() { if (offline) set(false); }

export const isOffline = () => offline;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const useOffline = () => useSyncExternalStore(subscribe, isOffline);

/** Calls back each time the connection returns. */
export function onBackOnline(callback: () => void) {
  return subscribe(() => { if (!offline) callback(); });
}

// Tests run without a window.
if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => set(true));
  window.addEventListener('online', () => void checkConnection());
  document.addEventListener('visibilitychange', () => { if (offline && document.visibilityState === 'visible') void checkConnection(); });
}
if (offline) set(true);
