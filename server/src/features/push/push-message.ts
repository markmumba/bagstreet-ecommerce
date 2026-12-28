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
    return {
        title: alert.title,
        body: policy === 'full' ? alert.body : 'Open the admin for details.',
        link: alertPath(alert),
    };
}

/** The admin page for an alert, opened at what it is about: the order, the product's stock, the day. */
export function alertPath({ link, data }: { link: string; data?: Record<string, string> }): string {
    // The router reads search values as JSON, so a text id needs its quotes.
    const text = (value: string) => encodeURIComponent(JSON.stringify(value));
    if (link === '/orders' && data?.order_id) return `/orders?order_id=${text(data.order_id)}`;
    if (link === '/products' && data?.product_id) return `/products?stock=${text(data.product_id)}`;
    if (link === '/reconciliation' && data?.day) return `/reconciliation?from=${data.day}&to=${data.day}`;
    return link;
}
