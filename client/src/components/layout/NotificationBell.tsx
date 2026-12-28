import { useRef, useState, useEffect } from 'react';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useIsMobile } from '@/hooks/use-mobile';
import { useUnreadCount } from '@/hooks/useNotifications';
import { useIsPushOn, usePushKey } from '@/hooks/usePush';
import { NotificationList } from '@/components/notifications/NotificationList';
import { PushControl } from '@/components/notifications/PushControl';

/** On phones: the alerts, with the switch for this phone on top only while it still needs turning on. */
function PhoneNotifications({ onOpenPage }: { onOpenPage: () => void }) {
    const { data: pushOn } = useIsPushOn();
    const { data: pushKey } = usePushKey();
    // On top while it is off. Decided on opening, so nothing moves when it is flipped or answers late.
    const [onTop] = useState(pushOn === false && Boolean(pushKey));

    return (
        <>
            {onTop && <div className="-mx-4 -mt-4 border-b border-border px-4 py-4 empty:hidden"><PushControl /></div>}
            <div className="-mx-4 -mt-4 flex-1"><NotificationList onOpenPage={onOpenPage} /></div>
            {!onTop && <div className="-mx-4 border-t border-border px-4 py-4 empty:hidden"><PushControl /></div>}
        </>
    );
}

export function NotificationBell() {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const isMobile = useIsMobile();

    const { data: unreadCount = 0 } = useUnreadCount();
    // Asked before the page opens, which needs both answers to lay itself out.
    useIsPushOn();
    usePushKey();
    // The list loads the first time the panel opens.
    const [hasOpened, setHasOpened] = useState(false);
    if (open && !hasOpened) setHasOpened(true);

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

    if (isMobile) {
        return (
            <>
                <Button variant="ghost" size="icon" className="relative rounded-full" onClick={() => setOpen(true)}
                    aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}>
                    <Bell className="size-5" />
                    {unreadCount > 0 && (
                        <span aria-hidden="true" className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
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
                        <PhoneNotifications onOpenPage={() => setOpen(false)} />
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
                    <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-medium text-white">
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </Button>

            <div
                id="notifications-panel"
                inert={!open}
                data-state={open ? 'open' : 'closed'}
                className="ui-menu fixed inset-x-4 top-16 z-[100] rounded-xl border border-border bg-card shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 sm:w-[26rem]"
            >
                <h2 className="px-4 pt-3 text-base font-semibold">Notifications</h2>
                <div className="max-h-[min(32rem,70vh)] overflow-y-auto">
                    {hasOpened && <NotificationList onOpenPage={() => setOpen(false)} />}
                </div>

                {/* Here (and on the phone page above) because managers can't open Settings. Nothing shows if push is off. */}
                <div className="border-t border-border px-4 py-3 empty:hidden">
                    <PushControl />
                </div>
            </div>
        </div>
    );
}
