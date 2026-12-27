import { useEffect, useLayoutEffect, useRef } from 'react';
import { useRouter, type RegisteredRouter } from '@tanstack/react-router';
import { useIsMobile } from '@/hooks/use-mobile';

/**
 * Makes the phone's Back button close the page or sheet on top instead of leaving the screen.
 *
 * Every open overlay is matched by one extra history entry for the same URL, counted in
 * `state.overlayDepth`. Opening adds entries and closing removes them, a moment later, so swapping
 * one overlay for another (a row's menu for the edit page) reuses the entry instead of racing.
 */
type Overlay = { requestClose: () => void };
type History = RegisteredRouter['history'];

const SETTLE_MS = 30;
const overlays: Overlay[] = [];
let attachedTo: History | null = null;
let last = { href: '', pathname: '', depth: 0 };
let settleTimer: number | undefined;
/** Set while our own history.go() is on its way, so it isn't taken for a press of Back. */
let ownPopTimer: number | undefined;

const read = (history: History) => ({
  href: history.location.href,
  pathname: history.location.pathname,
  depth: (history.location.state as { overlayDepth?: number }).overlayDepth ?? 0,
});

function settle(history: History) {
  window.clearTimeout(settleTimer);
  settleTimer = window.setTimeout(() => {
    if (ownPopTimer !== undefined) return;
    const { href, depth } = read(history);
    for (let next = depth + 1; next <= overlays.length; next++) {
      history.push(href, { overlayDepth: next });
      // The router merges pushes made in one go into a single entry; each overlay needs its own.
      history.flush();
    }
    if (depth > overlays.length) {
      ownPopTimer = window.setTimeout(() => { ownPopTimer = undefined; }, 500);
      history.go(overlays.length - depth);
    }
  }, SETTLE_MS);
}

function attach(history: History) {
  if (attachedTo === history) return;
  attachedTo = history;
  last = read(history);
  history.subscribe(({ action }) => {
    const before = last;
    last = read(history);
    if (action.type === 'PUSH' || action.type === 'REPLACE') return;

    // Filters chosen while a sheet was open changed the URL of the entry just left: keep them.
    if (last.pathname === before.pathname && last.depth < before.depth && last.href !== before.href) {
      history.replace(before.href, { overlayDepth: last.depth });
    }
    if (ownPopTimer !== undefined) {
      window.clearTimeout(ownPopTimer);
      ownPopTimer = undefined;
    } else if (overlays.length > last.depth) {
      overlays[overlays.length - 1]?.requestClose();
    }
    // An overlay that stayed open (unsaved changes, a request in flight) gets its entry back.
    settle(history);
  });
}

/** Call from anything that opens over a screen. Does nothing on wider screens. */
export function useOverlayHistory(open: boolean, requestClose: () => void) {
  const router = useRouter({ warn: false });
  const active = useIsMobile() && open;
  const latest = useRef(requestClose);
  useEffect(() => { latest.current = requestClose; });

  useLayoutEffect(() => {
    if (!active || !router) return;
    const { history } = router;
    attach(history);
    const overlay: Overlay = { requestClose: () => latest.current() };
    overlays.push(overlay);
    settle(history);
    return () => {
      overlays.splice(overlays.indexOf(overlay), 1);
      settle(history);
    };
  }, [active, router]);
}

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/**
 * Closes everything open over the screen, top first, before going somewhere else. False when
 * something stayed open: a form with unsaved changes is asking what to do with them.
 */
export async function closeOverlays(): Promise<boolean> {
  for (const overlay of [...overlays].reverse()) {
    overlay.requestClose();
    await wait(50);
    if (overlays.includes(overlay)) return false;
  }
  // Their history entries go a moment later. Leaving before that would undo the new page instead.
  for (let i = 0; i < 20 && attachedTo && read(attachedTo).depth > 0; i++) await wait(50);
  return true;
}
