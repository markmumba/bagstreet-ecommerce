import { sql } from '../../lib/db';

export interface PushSubscriptionRow {
    id: number;
    user_id: number;
    endpoint: string;
    p256dh: string;
    auth: string;
}

export const pushQueries = {
    /** Turning notifications on again, or as someone else on the same device, replaces the old row. */
    save: async (userId: number, sub: { endpoint: string; keys: { p256dh: string; auth: string } }): Promise<void> => {
        await sql`
            INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
            VALUES (${userId}, ${sub.endpoint}, ${sub.keys.p256dh}, ${sub.keys.auth})
            ON CONFLICT (endpoint) DO UPDATE
            SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, updated_at = CURRENT_TIMESTAMP
        `;
    },

    findForUsers: async (userIds: number[]): Promise<PushSubscriptionRow[]> => {
        if (userIds.length === 0) return [];
        return await sql<PushSubscriptionRow[]>`
            SELECT id, user_id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id IN ${sql(userIds)}
        `;
    },

    findOwn: async (userId: number, endpoint: string): Promise<PushSubscriptionRow | undefined> => {
        const [row] = await sql<PushSubscriptionRow[]>`
            SELECT id, user_id, endpoint, p256dh, auth FROM push_subscriptions
            WHERE user_id = ${userId} AND endpoint = ${endpoint}
        `;
        return row;
    },

    removeOwn: async (userId: number, endpoint: string): Promise<void> => {
        await sql`DELETE FROM push_subscriptions WHERE user_id = ${userId} AND endpoint = ${endpoint}`;
    },

    remove: async (id: number): Promise<void> => {
        await sql`DELETE FROM push_subscriptions WHERE id = ${id}`;
    },

    removeAllForUser: async (userId: number, db = sql): Promise<void> => {
        await db`DELETE FROM push_subscriptions WHERE user_id = ${userId}`;
    },
};
