import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Banknote, Gift, MailWarning, Package, ShoppingBag, Star, type LucideIcon } from 'lucide-react';
import { Choices } from '@/components/dashboard/ReportSection';
import { navigationFor } from '@/components/layout/navigation';
import { Button } from '@/components/ui/button';
import { ErrorNotice, errorMessage } from '@/components/ui/notice';
import { useAuth } from '@/context/AuthContext';
import { useMarkAllRead, useMarkRead, useNotifications, useUnreadCount } from '@/hooks/useNotifications';
import { formatRelative, formatShortDate, formatTime, nairobiDay } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { NotificationItem } from '@/services/notifications.service';

type Details = Exclude<NotificationItem['data'], string | null>;

const ORDER = 'bg-emerald-50 text-emerald-700';
const PROBLEM = 'bg-red-50 text-red-700';
const STOCK = 'bg-amber-50 text-amber-800';
const OTHER = 'bg-muted text-muted-foreground';

/** What an alert is about, at a glance. */
function lookOf(type: string): { icon: LucideIcon; colour: string } {
  if (type === 'NEW_ORDER') return { icon: ShoppingBag, colour: ORDER };
  if (type === 'LOW_STOCK' || type === 'OUT_OF_STOCK') return { icon: Package, colour: STOCK };
  if (type === 'REVIEW_PENDING') return { icon: Star, colour: OTHER };
  if (type === 'EMAIL_FAILED') return { icon: MailWarning, colour: OTHER };
  if (type.includes('VOUCHER')) return { icon: Gift, colour: OTHER };
  // The rest is money: payments that failed, didn't match or went back, and refunds to make.
  return { icon: Banknote, colour: PROBLEM };
}

function detailsOf(data: NotificationItem['data']): Details {
  if (typeof data !== 'string') return data ?? {};
  try {
    const parsed = JSON.parse(data);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** The page an alert opens, at the order, product or day it is about. */
function targetOf(item: NotificationItem): { to: string; search?: Record<string, string> } | null {
  // Its text says all there is; no page has more about it.
  if (item.type === 'EMAIL_FAILED') return null;
  const data = detailsOf(item.data);
  const to = typeof data.link === 'string' ? data.link : item.type === 'NEW_ORDER' ? '/orders' : '';
  if (to === '/orders' && data.order_id != null) return { to, search: { order_id: String(data.order_id) } };
  if (to === '/products' && data.product_id != null) return { to, search: { stock: String(data.product_id) } };
  if (to === '/reconciliation' && data.day) return { to, search: { from: data.day, to: data.day } };
  return to ? { to } : null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Newest first, under Today, Yesterday and Earlier (days in Nairobi). */
function byDay(items: NotificationItem[]) {
  const today = nairobiDay();
  const yesterday = nairobiDay(Date.now() - DAY_MS);
  const groups = [
    { title: 'Today', items: [] as NotificationItem[], time: (value: string) => formatRelative(value) },
    { title: 'Yesterday', items: [] as NotificationItem[], time: formatTime },
    { title: 'Earlier', items: [] as NotificationItem[], time: formatShortDate },
  ];
  for (const item of items) {
    const day = nairobiDay(item.created_at);
    groups[day >= today ? 0 : day === yesterday ? 1 : 2]!.items.push(item);
  }
  return groups.filter((group) => group.items.length > 0);
}

export function NotificationList({ onOpenPage }: { onOpenPage: () => void }) {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: unread = 0 } = useUnreadCount();
  const list = useNotifications(unreadOnly);
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();

  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  const pages = new Set<string>(navigationFor(user?.role).map((page) => page.href));

  const open = (item: NotificationItem) => {
    if (!item.is_read) markRead.mutate(item.id);
    const target = targetOf(item);
    // Managers get stock alerts too, but can't open Products.
    if (!target || !pages.has(target.to)) return;
    onOpenPage();
    navigate(target as never);
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <Choices label="Show" value={unreadOnly ? 'unread' : 'all'} onChange={(value) => setUnreadOnly(value === 'unread')}
          options={[{ value: 'all', label: 'All' }, { value: 'unread', label: unread > 0 ? `Unread ${unread}` : 'Unread' }]} />
        {unread > 0 && (
          <Button variant="ghost" size="sm" className="-mr-2 text-primary" disabled={markAllRead.isPending} onClick={() => markAllRead.mutate()}>
            Mark all read
          </Button>
        )}
      </div>

      {list.isLoadingError && <div className="px-4 pb-4"><ErrorNotice>{errorMessage(list.error, 'Couldn’t load notifications. Check your connection and try again.')}</ErrorNotice></div>}
      {list.isLoading && (
        <div className="space-y-3 px-4 pb-4" aria-label="Loading notifications">
          {[0, 1, 2].map((i) => <div key={i} className="skeleton h-14 rounded-xl" />)}
        </div>
      )}
      {list.isSuccess && items.length === 0 && (
        <p className="px-4 py-12 text-center text-sm text-muted-foreground">
          {unreadOnly ? 'You’ve read everything.' : 'New orders, payment problems and low stock will show here.'}
        </p>
      )}

      {byDay(items).map((group) => (
        <section key={group.title}>
          <h3 className="px-4 pb-1 pt-4 text-sm font-medium text-muted-foreground">{group.title}</h3>
          <ul className="divide-y divide-border px-4">
            {group.items.map((item) => <Row key={item.id} item={item} time={group.time(item.created_at)} onClick={() => open(item)} />)}
          </ul>
        </section>
      ))}

      {list.hasNextPage && (
        <div className="p-4">
          <Button variant="outline" className="w-full" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
            {list.isFetchingNextPage ? 'Loading…' : 'Show older'}
          </Button>
        </div>
      )}
    </div>
  );
}

function Row({ item, time, onClick }: { item: NotificationItem; time: string; onClick: () => void }) {
  const { icon: Icon, colour } = lookOf(item.type);
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full items-start gap-3 py-3.5 text-left focus-visible:outline-2 focus-visible:outline-ring">
        <span aria-hidden="true" className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', colour)}><Icon className="size-[18px]" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-3">
            <span className={cn('min-w-0 text-[15px] leading-snug [overflow-wrap:anywhere]', item.is_read ? 'text-foreground' : 'font-semibold')}>
              {!item.is_read && <span className="sr-only">Unread: </span>}{item.title}
            </span>
            <span className="flex shrink-0 items-center gap-1.5 pt-0.5 text-xs text-muted-foreground">
              {time}
              {!item.is_read && <span aria-hidden="true" className="size-2 rounded-full bg-primary" />}
            </span>
          </span>
          {item.body && <span className="mt-0.5 line-clamp-4 whitespace-pre-line text-sm text-muted-foreground [overflow-wrap:anywhere]">{item.body}</span>}
        </span>
      </button>
    </li>
  );
}
