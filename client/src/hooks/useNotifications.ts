import { useEffect } from 'react';
import { useInfiniteQuery, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { notificationsService } from '@/services/notifications.service';
import { apiClient } from '@/services/api';
import { onBackOnline } from '@/lib/connection';

export const notificationKeys = {
    all: ['notifications'] as const,
    list: (unreadOnly: boolean) => [...notificationKeys.all, 'list', unreadOnly] as const,
    unread: () => [...notificationKeys.all, 'unread'] as const,
};

export function useNotifications(unreadOnly = false) {
    return useInfiniteQuery({
        queryKey: notificationKeys.list(unreadOnly),
        queryFn: ({ pageParam }) => notificationsService.getAll({ before: pageParam, unreadOnly }),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (last, pages) => {
            const shown = pages.reduce((sum, page) => sum + page.items.length, 0);
            return last.items.length === last.limit && shown < last.total ? last.items.at(-1)?.id : undefined;
        },
        staleTime: 0,
    });
}

/** The number on the bell: all of them, not only the ones loaded. */
export function useUnreadCount() {
    return useQuery({
        queryKey: notificationKeys.unread(),
        queryFn: () => notificationsService.getUnreadCount(),
        staleTime: 0,
    });
}

export function useMarkRead() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => notificationsService.markRead(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: notificationKeys.all });
        },
    });
}

export function useMarkAllRead() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: () => notificationsService.markAllRead(),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: notificationKeys.all });
        },
    });
}

export function useNotificationStream() {
    const queryClient = useQueryClient();

    useEffect(() => {
        const baseUrl = import.meta.env.VITE_SERVER_URL || 'http://localhost:3000';
        let es: EventSource | null = null;
        let retry: ReturnType<typeof setTimeout> | undefined;
        let stopped = false;

        const onNotification = () => {
            queryClient.invalidateQueries({ queryKey: notificationKeys.all });
        };

        // The server ends the stream when the access token expires, so reconnect with a fresh one.
        const connect = (token: string | null) => {
            if (stopped || !token) return;
            es = new EventSource(`${baseUrl}/api/notifications/stream?token=${encodeURIComponent(token)}`);
            es.addEventListener('notification', onNotification);
            es.addEventListener('init', onNotification);
            es.onerror = () => {
                es?.close();
                retry = setTimeout(reconnect, 5000);
            };
        };
        // Without internet there is nothing to do until it is back.
        const reconnect = () => { apiClient.refreshSession().then(connect).catch(() => {}); };
        const start = () => { apiClient.restoreSession().then(() => connect(apiClient.getAuthToken())).catch(() => {}); };

        start();
        const stopWaiting = onBackOnline(() => {
            clearTimeout(retry);
            es?.close();
            start();
        });

        return () => {
            stopped = true;
            stopWaiting();
            clearTimeout(retry);
            es?.close();
        };
    }, [queryClient]);
}
