import { sql } from '../../lib/db';
import { toJsonbParam } from '../../lib/json-column';

export interface NotificationRow {
    id: number;
    recipient_id: number;
    type: string;
    title: string;
    body: string | null;
    data: Record<string, unknown> | null;
    is_read: boolean;
    created_at: string;
    /** The product a stock alert is about. */
    product_id?: number | null;
}

export const notificationsQueries = {
    /** Newest first. `before` continues after the last one shown, so new arrivals don't shift the pages. */
    findByRecipient: async (
        userId: number,
        { limit, offset = 0, before = null, unreadOnly = false }: { limit: number; offset?: number; before?: number | null; unreadOnly?: boolean },
    ): Promise<NotificationRow[]> => {
        // Stock alerts only name the size and colour: add the product, so they can open it.
        return await sql<NotificationRow[]>`
            SELECT n.*, (SELECT v.product_id FROM product_variants v WHERE v.id::text = n.data->>'variant_id') AS product_id
            FROM in_app_notifications n
            WHERE n.recipient_id = ${userId}
              AND (${before}::int IS NULL OR n.id < ${before}::int)
              AND (${unreadOnly} = false OR n.is_read = false)
            ORDER BY n.id DESC
            LIMIT ${limit} OFFSET ${offset}
        `;
    },

    countByRecipient: async (userId: number, unreadOnly = false): Promise<number> => {
        const [result] = await sql<[{ count: string }]>`
            SELECT COUNT(*) as count FROM in_app_notifications
            WHERE recipient_id = ${userId} AND (${unreadOnly} = false OR is_read = false)
        `;
        return parseInt(result.count, 10);
    },

    countUnread: (userId: number): Promise<number> => notificationsQueries.countByRecipient(userId, true),

    markAsRead: async (id: number, userId: number): Promise<boolean> => {
        const [row] = await sql<{ id: number }[]>`
            UPDATE in_app_notifications SET is_read = true
            WHERE id = ${id} AND recipient_id = ${userId}
            RETURNING id
        `;
        return !!row;
    },

    markAllRead: async (userId: number): Promise<void> => {
        await sql`
            UPDATE in_app_notifications SET is_read = true WHERE recipient_id = ${userId} AND is_read = false
        `;
    },

    create: async (
        rows: { recipient_id: number; type: string; title: string; body: string; data: object }[],
        db: typeof sql = sql,
    ): Promise<NotificationRow[]> => {
        const result: NotificationRow[] = [];
        for (const row of rows) {
            const [notif] = await db<NotificationRow[]>`
                INSERT INTO in_app_notifications(recipient_id, type, title, body, data)
                VALUES (${row.recipient_id}, ${row.type}, ${row.title}, ${row.body}, ${toJsonbParam(row.data)}::jsonb)
                RETURNING *
            `;
            if (notif) result.push(notif);
        }
        return result;
    },

};
