import { z } from 'zod';

/**
 * The browsers' push services. The server sends requests to the address a browser gives it, so
 * anything else is refused: otherwise a signed-in user could aim our server at any host.
 */
const PUSH_HOSTS = [
    'fcm.googleapis.com', // Chrome, Edge on Android, Samsung Internet
    'push.apple.com', // Safari and iPhone home screen apps
    'push.services.mozilla.com', // Firefox
    'notify.windows.com', // Edge on Windows
];

export function isPushServiceUrl(value: string): boolean {
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        return false;
    }
    if (url.protocol !== 'https:' || url.port !== '' || url.username || url.password) return false;
    return PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
}

const endpoint = z.string().max(2000).refine(isPushServiceUrl, 'This browser\'s notification service is not supported');
const base64Url = z.string().regex(/^[A-Za-z0-9_-]+={0,2}$/);

/** What `PushSubscription.toJSON()` gives in the browser. */
export const subscriptionSchema = z.object({
    endpoint,
    keys: z.object({ p256dh: base64Url.min(80).max(100), auth: base64Url.min(20).max(30) }),
});

export const endpointSchema = z.object({ endpoint });
