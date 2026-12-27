/**
 * Notifications on this device while the admin is closed (web push). The browser holds the
 * subscription; the server keeps a copy so it can send to it. public/sw.js shows them.
 */
import { pushService } from '@/services/push.service';

export type PushSupport =
  | 'supported'
  /** iPhone or iPad in the browser: Apple only allows it from the home screen icon. */
  | 'needs-home-screen'
  | 'unsupported';

export function pushSupport(): PushSupport {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'supported';
  // iPads say they are Macs, but Macs have no touch screen.
  const isApplePhoneOrTablet = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
  const isInstalled = window.matchMedia('(display-mode: standalone)').matches;
  return isApplePhoneOrTablet && !isInstalled ? 'needs-home-screen' : 'unsupported';
}

const SUBSCRIBE_TIMEOUT_MS = 45_000;

async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'supported') return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

function usesKey(subscription: PushSubscription, publicKey: string): boolean {
  const used = subscription.options.applicationServerKey;
  if (!used) return true;
  const expected = keyBytes(publicKey);
  const actual = new Uint8Array(used);
  return actual.length === expected.length && actual.every((byte, i) => byte === expected[i]);
}

/** The browser asks Apple or Google for an address here; on a bad connection it can wait forever. */
function withTimeLimit<T>(request: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Your phone took too long to connect. Try again.')), SUBSCRIBE_TIMEOUT_MS);
    request.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** `renew`: the current address stopped working, so ask the browser for a new one. */
async function subscribe(publicKey: string, renew = false): Promise<PushSubscription> {
  await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  // The server's keys were changed: the old subscription can never receive again.
  if (subscription && (renew || !usesKey(subscription, publicKey))) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await withTimeLimit(
    registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }),
  );
  await pushService.subscribe(subscription.toJSON());
  return subscription;
}

export async function isPushOn(): Promise<boolean> {
  return pushSupport() === 'supported' && Notification.permission === 'granted' && (await currentSubscription()) !== null;
}

/** Call straight from a tap: iPhones only show the permission question then. */
export async function turnPushOn(publicKey: string): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error(BLOCKED_MESSAGE);
  await subscribe(publicKey);
}

export const BLOCKED_MESSAGE =
  'Notifications are blocked for the admin. Allow them in your phone or browser settings, then try again.';

/** Stops them on this device, for the server and for the browser. */
export async function turnPushOff(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  // The browser side alone is enough to stop them, so do it even if the server can't be reached.
  try {
    await pushService.unsubscribe(subscription.endpoint);
  } finally {
    await subscription.unsubscribe();
  }
}

export async function sendTestPush(publicKey: string): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) throw new Error('Turn alerts on first.');
  if (await pushService.test(subscription.endpoint)) return;
  const renewed = await subscribe(publicKey, true);
  if (!(await pushService.test(renewed.endpoint))) {
    throw new Error('This device is not accepting alerts. Turn them off and on again.');
  }
}

/**
 * After sign-in or a page load: reconnects a device that has them on but that the server no longer
 * sends to. Its address was rejected by Apple or Google, or a password reset cleared it.
 */
export async function refreshPush(): Promise<void> {
  try {
    const subscription = (await isPushOn()) ? await currentSubscription() : null;
    if (!subscription) return;
    const publicKey = await pushService.getKey();
    if (!publicKey) return;
    if (usesKey(subscription, publicKey) && (await pushService.isActive(subscription.endpoint))) return;
    await subscribe(publicKey, true);
  } catch {
    // Tried again on the next page load.
  }
}

/** Opens the page of a tapped notification when the admin is already open. */
export function onNotificationTap(open: (link: string) => void): void {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
    if (event.data?.type === 'bagstreet:open' && typeof event.data.link === 'string') open(event.data.link);
  });
}
