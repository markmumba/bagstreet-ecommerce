/*
 * The admin opens from files kept on the device (public/sw.js), so a new version has to be fetched
 * and switched to. It is looked for whenever the admin is opened or returned to. The switch reloads
 * the page, so it only happens right after opening or once the admin is out of sight, and never
 * over something half done. Otherwise the new version is there the next time the admin is opened.
 */

const JUST_OPENED_MS = 10_000;

export function keepUpToDate({ onPageChange, isSaving }: {
  /** Calls back when another page is opened: whatever was typed before is gone. */
  onPageChange: (callback: () => void) => void;
  isSaving: () => boolean;
}): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const { serviceWorker } = navigator;

  let touched = false;
  let typed = false;
  let switching = false;
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => { touched = true; }, { capture: true, once: true });
  window.addEventListener('input', () => { typed = true; }, { capture: true });
  onPageChange(() => { typed = false; });

  serviceWorker.addEventListener('controllerchange', () => { if (switching) window.location.reload(); });

  const start = async () => {
    const registration = await serviceWorker.register('/sw.js');

    const switchOver = () => {
      const isBusy = typed || isSaving() || document.querySelector('[role="dialog"]') !== null;
      if (switching || isBusy || !registration.waiting) return;
      switching = true;
      registration.waiting.postMessage({ type: 'bagstreet:use-update' });
    };
    const switchIfJustOpened = () => { if (!touched && performance.now() < JUST_OPENED_MS) switchOver(); };

    switchIfJustOpened();
    registration.addEventListener('updatefound', () => {
      const next = registration.installing;
      next?.addEventListener('statechange', () => { if (next.state === 'installed') switchIfJustOpened(); });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') switchOver();
      else registration.update().catch(() => {}); // Offline: asked again next time.
    });
  };
  // Without it the admin still works, straight from the server.
  start().catch(() => {});
}
