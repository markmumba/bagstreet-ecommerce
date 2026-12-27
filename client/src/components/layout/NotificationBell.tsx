import { useRef, useState, useEffect } from 'react';
import { Bell } from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useIsMobile } from '@/hooks/use-mobile';
import { useNotifications, useMarkRead, useMarkAllRead } from '@/hooks/useNotifications';
import type { NotificationItem } from '@/services/notifications.service';
import { PushControl } from '@/components/notifications/PushControl';
import { formatRelative } from '@/lib/format';

type NotificationData = Exclude<NotificationItem['data'], string | null>;

const relativeTime = (dateStr: string) => formatRelative(dateStr);

const notificationTargets = new Set([
    '/dashboard',
    '/orders',
    '/gift-vouchers',
    '/reviews',
    '/reconciliation',
    '/products',
    '/categories',
    '/promotions',
    '/shipping',
    '/users',
    '/settings',
]);

function normalizeNotificationData(data: NotificationItem['data']): NotificationData | null {
    if (!data) return null;
    if (typeof data === 'string') {
        try {
            const parsed = JSON.parse(data);
            return parsed && typeof parsed === 'object' ? parsed as NotificationData : null;
        } catch {
            return null;
        }
    }
    return data;
}

export function NotificationBell() {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const navigate = useNavigate();
    const isMobile = useIsMobile();

    const { data: notifications = [] } = useNotifications();
    const markRead = useMarkRead();
    const markAllRead = useMarkAllRead();

    const unreadCount = notifications.filter((n) => !n.is_read).length;

    // Close on outside click
    useEffect(() => {
        function handleClick(e: MouseEvent) {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                setOpen(false);
            }
        }
        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === 'Escape') {
                setOpen(false);
                buttonRef.current?.focus();
            }
        }
        // On phones the list is a full-screen page that closes itself.
        if (open && !isMobile) {
            document.addEventListener('mousedown', handleClick);
            document.addEventListener('keydown', handleKeyDown);
        }
        return () => {
            document.removeEventListener('mousedown', handleClick);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [open, isMobile]);

    function handleNotifClick(notif: NotificationItem) {
        if (!notif.is_read) {
            markRead.mutate(notif.id);
        }
        setOpen(false);
        const data = normalizeNotificationData(notif.data);
        const target = typeof data?.link === 'string' ? data.link : notif.type === 'NEW_ORDER' ? '/orders' : '';
        if (notificationTargets.has(target)) {
            if (target === '/orders' && data?.order_id != null) {
                navigate({ to: '/orders', search: { order_id: String(data.order_id) } as any });
            } else {
                navigate({ to: target as any });
            }
        }
    }

    const list = notifications.length === 0 ? (
        <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
            No notifications
        </div>
    ) : (
        notifications.map((notif) => (
            <button
                key={notif.id}
                className="flex w-full items-start gap-3 border-b border-border px-4 py-3 text-left hover:bg-muted/50 last:border-0"
                onClick={() => handleNotifClick(notif)}
            >
                {/* Unread dot */}
                <span
                    aria-hidden="true"
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                        notif.is_read ? 'bg-transparent' : 'bg-primary'
                    }`}
                />
                <div className="min-w-0 flex-1">
                    <p className={`text-sm leading-snug ${notif.is_read ? 'text-muted-foreground' : 'font-medium text-foreground'}`}>
                        {!notif.is_read && <span className="sr-only">Unread: </span>}
                        {notif.title}
                    </p>
                    {notif.body && (
                        <p className="mt-0.5 text-xs text-muted-foreground truncate">{notif.body}</p>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground/70">
                        {relativeTime(notif.created_at)}
                    </p>
                </div>
            </button>
        ))
    );

    if (isMobile) {
        return (
            <>
                <Button variant="ghost" size="icon" className="relative rounded-full" onClick={() => setOpen(true)}
                    aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}>
                    <Bell className="size-5" />
                    {unreadCount > 0 && (
                        <span aria-hidden="true" className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
                            {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                    )}
                </Button>
                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogContent phone="page">
                        <DialogHeader>
                            <DialogTitle>Notifications</DialogTitle>
                            <DialogDescription>{unreadCount > 0 ? `${unreadCount} unread` : 'All read'}</DialogDescription>
                        </DialogHeader>
                        <div className="-mx-4 -mt-4 border-b border-border px-4 py-4 empty:hidden">
                            <PushControl />
                        </div>
                        <div className="-mx-4 -mt-4 flex-1">{list}</div>
                        {unreadCount > 0 && (
                            <div className="phone-footer">
                                <Button variant="outline" onClick={() => markAllRead.mutate()}>Mark all read</Button>
                            </div>
                        )}
                    </DialogContent>
                </Dialog>
            </>
        );
    }

    return (
        <div ref={ref} className="relative">
            <Button
                ref={buttonRef}
                variant="ghost"
                size="sm"
                className="relative h-8 w-8 p-0"
                onClick={() => setOpen((o) => !o)}
                aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
                aria-haspopup="true"
                aria-controls="notifications-panel"
                aria-expanded={open}
            >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                    <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-medium text-destructive-foreground">
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </Button>

            <div
                id="notifications-panel"
                inert={!open}
                data-state={open ? 'open' : 'closed'}
                className="ui-menu fixed inset-x-4 top-16 z-[100] rounded-md border border-border bg-background shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 sm:w-80"
            >
                {/* Header */}
                <div className="flex items-center justify-between border-b border-border px-4 py-2">
                    <span className="text-sm font-medium">Notifications</span>
                    {unreadCount > 0 && (
                        <button
                            className="text-xs text-muted-foreground hover:text-foreground"
                            onClick={() => markAllRead.mutate()}
                        >
                            Mark all read
                        </button>
                    )}
                </div>

                {/* List */}
                <div className="max-h-80 overflow-y-auto">
                    {list}
                </div>

                {/* Here (and on the phone page above) because managers can't open Settings. Nothing shows if push is off. */}
                <div className="border-t border-border px-4 py-3 empty:hidden">
                    <PushControl />
                </div>
            </div>
        </div>
    );
}
