/** What a phone shows. Appears on the lock screen, so never put customer details in it. */
export interface PushMessage {
    title: string;
    body: string;
    /** Admin path to open when tapped. */
    link: string;
}

/**
 * How much of an alert may show on a lock screen. `title`: the body can name a customer or their
 * phone number, so it is left out. `none`: not worth a buzz; it stays under the bell.
 */
export type PushPolicy = 'full' | 'title' | 'none';

export function pushMessageFor(
    alert: { title: string; body: string; link: string; data?: Record<string, string> },
    policy: PushPolicy,
): PushMessage | null {
    if (policy === 'none') return null;
    const orderId = alert.link === '/orders' ? alert.data?.order_id : undefined;
    return {
        title: alert.title,
        body: policy === 'full' ? alert.body : 'Open the admin for details.',
        // The router reads search values as JSON, so a text id needs its quotes.
        link: orderId ? `/orders?order_id=${encodeURIComponent(JSON.stringify(orderId))}` : alert.link,
    };
}
