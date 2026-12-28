import { describe, expect, test } from 'bun:test';
import { pushMessageFor } from './push-message';
import { isPushServiceUrl, subscriptionSchema } from './push.schema';

describe('push service addresses', () => {
    test('accepts the browsers\' own services', () => {
        for (const url of [
            'https://fcm.googleapis.com/fcm/send/abc',
            'https://web.push.apple.com/QAbc',
            'https://updates.push.services.mozilla.com/wpush/v2/abc',
            'https://wns2-by3p.notify.windows.com/w/?token=abc',
        ]) expect(isPushServiceUrl(url)).toBe(true);
    });

    test('refuses anything else, so the server cannot be aimed at other hosts', () => {
        for (const url of [
            'http://fcm.googleapis.com/x',
            'https://localhost/x',
            'https://169.254.169.254/latest',
            'https://evilpush.apple.com.example.com/x',
            'https://notpush.apple.com/x'.replace('notpush.', 'not-push-'),
            'https://user:pw@fcm.googleapis.com/x',
            'https://fcm.googleapis.com:8443/x',
            'nonsense',
        ]) expect(isPushServiceUrl(url)).toBe(false);
    });

    test('needs both encryption keys', () => {
        const endpoint = 'https://web.push.apple.com/QAbc';
        const keys = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) };
        expect(subscriptionSchema.safeParse({ endpoint, keys }).success).toBe(true);
        expect(subscriptionSchema.safeParse({ endpoint, keys: { ...keys, auth: '' } }).success).toBe(false);
    });
});

describe('what a lock screen shows', () => {
    const alert = { title: 'Refund needed: BS-12', body: 'Contact Jane (0700 000 000)', link: '/orders', data: { order_id: '12' } };

    test('money alerts leave out the body, which can name the customer', () => {
        const message = pushMessageFor(alert, 'title')!;
        expect(message.title).toBe('Refund needed: BS-12');
        expect(JSON.stringify(message)).not.toContain('Jane');
        expect(JSON.stringify(message)).not.toContain('0700');
    });

    test('opens the order itself', () => {
        expect(pushMessageFor(alert, 'full')!.link).toBe('/orders?order_id=%2212%22');
        expect(pushMessageFor({ ...alert, link: '/products', data: undefined }, 'full')!.link).toBe('/products');
    });

    test('opens the product and the day an alert is about', () => {
        expect(pushMessageFor({ ...alert, link: '/products', data: { product_id: '7' } }, 'full')!.link).toBe('/products?stock=%227%22');
        expect(pushMessageFor({ ...alert, link: '/reconciliation', data: { day: '2026-12-28' } }, 'title')!.link).toBe('/reconciliation?from=2026-12-28&to=2026-12-28');
    });

    test('minor alerts are not sent', () => expect(pushMessageFor(alert, 'none')).toBeNull());
});
