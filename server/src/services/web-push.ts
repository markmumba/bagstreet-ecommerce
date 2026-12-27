/**
 * Sends notifications to staff phones through the browsers' push services (Apple, Google, Mozilla).
 * Best effort: the same alert is also under the bell and usually emailed, so a failed push is
 * logged and not retried here. The push service itself holds it while the phone is offline.
 *
 * Off unless VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are set (`bun run push:keys` makes a pair).
 */
import * as webpush from 'web-push';
import { env } from '../config/env';
import { log } from '../lib/log';
import type { PushMessage } from '../features/push/push-message';
import { pushQueries, type PushSubscriptionRow } from '../features/push/push.queries';

const TIMEOUT_MS = 10_000;
/** How long a push service keeps trying a phone that is off. */
const TTL_SECONDS = 24 * 60 * 60;

export type PushResult = 'sent' | 'gone' | 'failed';

/** The public key browsers need to subscribe, or null when push is not set up. */
export function pushPublicKey(): string | null {
    return env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY ? env.VAPID_PUBLIC_KEY : null;
}

export async function sendPush(sub: PushSubscriptionRow, message: PushMessage): Promise<PushResult> {
    const host = new URL(sub.endpoint).hostname;
    try {
        const request = webpush.generateRequestDetails(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            JSON.stringify(message),
            {
                TTL: TTL_SECONDS,
                urgency: 'high',
                vapidDetails: {
                    // Lets a push service reach us about problems. It must be https: or mailto:.
                    subject: env.CLIENT_URL.startsWith('https://') ? env.CLIENT_URL : 'mailto:dev@example.test',
                    publicKey: env.VAPID_PUBLIC_KEY!,
                    privateKey: env.VAPID_PRIVATE_KEY!,
                },
            },
        );
        const response = await fetch(request.endpoint, {
            method: 'POST',
            headers: request.headers as Record<string, string>,
            body: new Uint8Array(request.body as Buffer),
            redirect: 'error',
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (response.ok) return 'sent';
        if (response.status === 404 || response.status === 410) {
            // The app was removed or notifications were blocked on that device.
            await pushQueries.remove(sub.id);
            log.info('push device removed: it no longer accepts notifications', { host, status: response.status, user_id: sub.user_id });
            return 'gone';
        }
        log.warn('push notification refused', { host, status: response.status, reason: (await response.text()).slice(0, 200) });
        return 'failed';
    } catch (error) {
        log.warn('push notification failed', { host, reason: error instanceof Error ? error.message : String(error) });
        return 'failed';
    }
}

/** Sends to every device these staff turned notifications on for. Never throws. */
export async function pushToPhones(userIds: number[], message: PushMessage): Promise<void> {
    if (!pushPublicKey()) return;
    try {
        const subs = await pushQueries.findForUsers(userIds);
        await Promise.all(subs.map((sub) => sendPush(sub, message)));
    } catch (error) {
        log.warn('push notifications could not be sent', { reason: error instanceof Error ? error.message : String(error) });
    }
}
