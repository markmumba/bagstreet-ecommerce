import type { Migration } from './types';

/**
 * Phones and browsers where a staff member turned on notifications. The browser gives each one a
 * delivery address (endpoint) at Apple, Google or Mozilla, and keys to encrypt messages to it.
 * An endpoint belongs to one person: whoever turned it on last on that device.
 */
export const pushSubscriptionsMigration: Migration = {
    id: '025',
    name: 'push_subscriptions',
    async up(sql) {
        await sql`
            CREATE TABLE IF NOT EXISTS push_subscriptions (
                id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                endpoint TEXT NOT NULL UNIQUE,
                p256dh TEXT NOT NULL,
                auth TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        `;
        await sql`CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id)`;
    },
};
