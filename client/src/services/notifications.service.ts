import { apiClient } from './api';

export interface NotificationItem {
    id: string;
    type: string;
    title: string;
    body: string | null;
    data: { link?: unknown; order_id?: string | number; product_id?: string | number; day?: string } | string | null;
    is_read: boolean;
    created_at: string;
}

export const notificationsService = {
    /** Newest first; `before` is the last one already shown. */
    getAll: async ({ before, unreadOnly }: { before?: string; unreadOnly?: boolean } = {}) => {
        return apiClient.getPage<NotificationItem>('/api/notifications', { limit: 20, before, unread: unreadOnly || undefined });
    },

    getUnreadCount: async () => (await apiClient.get<{ unread: number }>('/api/notifications/unread-count')).unread,

    markRead: async (id: string) => {
        return apiClient.patch<{ id: string }>(`/api/notifications/${id}/read`);
    },

    markAllRead: async () => {
        return apiClient.patch<null>('/api/notifications/read-all');
    },
};
