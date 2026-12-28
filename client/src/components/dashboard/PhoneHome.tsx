import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { ChartNoAxesColumn, Check, ChevronRight, Package, Plus, RefreshCw, ShoppingBag, TrendingDown, TrendingUp } from 'lucide-react';
import { ORDER_STATUS, ORDERS_TO_SEND } from 'shared';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PhoneHeader, PhoneHeaderButton } from '@/components/layout/phone';
import { WalkInSaleDialog } from '@/components/orders/WalkInSaleDialog';
import { Button } from '@/components/ui/button';
import { ErrorNotice, errorMessage } from '@/components/ui/notice';
import { useDashboardOverview, type DashboardOverview } from '@/hooks/useDashboard';
import { formatMoney, formatNumber, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';

const money = (value: number) => formatMoney(value, { whole: true });
const count = (value: number, word: string) => `${formatNumber(value)} ${word}${value === 1 ? '' : 's'}`;
// The dates are plain calendar days, so no time zone may move them.
const weekday = new Intl.DateTimeFormat('en-KE', { weekday: 'narrow', timeZone: 'UTC' });

/** Home on phones: today's sales, what is waiting, then what to do first. The rest is in Reports. */
export function PhoneHome() {
  const navigate = useNavigate();
  const { data, error, isLoading, isFetching, refetch } = useDashboardOverview();
  const [saleOpen, setSaleOpen] = useState(false);

  return (
    <DashboardLayout>
      <PhoneHeader title="Home">
        <PhoneHeaderButton label="Refresh" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw className={cn(isFetching && 'animate-spin')} />
        </PhoneHeaderButton>
      </PhoneHeader>
      <div className="flex flex-col gap-7 p-4">
        {data ? (
          <>
            <div className="flex flex-col gap-3">
              <SalesCard overview={data} onSale={() => setSaleOpen(true)} />
              <WaitingTiles overview={data} />
            </div>
            <SendNext orders={data.send_next} />
            {data.send_next.length === 0 && <Restock risks={data.stock_risks.slice(0, 3)} />}
            <TopSellers products={data.top_products.slice(0, 3)} />
            <Link to="/reports" className="nav-link flex min-h-16 items-center gap-3.5 rounded-2xl border px-4 active:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
              <ChartNoAxesColumn className="size-5 text-primary" strokeWidth={1.8} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-medium">Reports</span>
                <span className="block text-sm text-muted-foreground">Sales chart, targets, suggestions</span>
              </span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
            </Link>
          </>
        ) : isLoading ? (
          <div role="status" aria-label="Loading" className="flex flex-col gap-3">
            <div className="skeleton h-56 rounded-3xl!" />
            <div className="grid grid-cols-2 gap-3">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-20 rounded-2xl!" />)}</div>
          </div>
        ) : (
          <ErrorNotice>{errorMessage(error, 'Your sales couldn’t be loaded. Check your connection, then tap Refresh.')}</ErrorNotice>
        )}
      </div>
      <WalkInSaleDialog open={saleOpen} onOpenChange={setSaleOpen}
        onCreated={(order) => navigate({ to: '/orders', search: { order_id: order.id } })} />
    </DashboardLayout>
  );
}

function SalesCard({ overview: { summary, revenue_trend }, onSale }: { overview: DashboardOverview; onSale: () => void }) {
  const days = revenue_trend.slice(-7);
  const best = Math.max(...days.map((day) => day.revenue));
  const change = summary.paid_revenue_prev_7d > 0
    ? Math.round((summary.paid_revenue_7d / summary.paid_revenue_prev_7d - 1) * 100)
    : 0;
  const Trend = change > 0 ? TrendingUp : TrendingDown;
  return (
    <section aria-label="Sales" className="rounded-3xl bg-primary p-5 text-primary-foreground">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] text-primary-foreground/80">Sales today</h2>
        <Button needsInternet className="bg-background text-primary hover:bg-background" onClick={onSale}><Plus />Shop sale</Button>
      </div>
      <p className="mt-1 text-[34px] font-semibold leading-tight tracking-tight tabular-nums">{money(summary.paid_revenue_today)}</p>
      <p className="text-[15px] text-primary-foreground/80">
        {summary.paid_orders_today > 0 ? count(summary.paid_orders_today, 'paid order') : 'No sales yet today'}
      </p>
      {best > 0 && (
        <div aria-hidden="true" className="mt-5 flex gap-2">
          {days.map((day, index) => (
            <div key={day.date} className="flex flex-1 flex-col items-center gap-1.5 text-xs text-primary-foreground/80">
              <div className="flex h-12 w-full items-end">
                <div className={cn('w-full rounded-md', index === days.length - 1 ? 'bg-primary-foreground' : 'bg-primary-foreground/35')}
                  style={{ height: `${Math.max(6, (day.revenue / best) * 100)}%` }} />
              </div>
              {weekday.format(new Date(day.date))}
            </div>
          ))}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 border-t border-primary-foreground/20 pt-3.5 text-[15px]">
        <span className="text-primary-foreground/80">Last 7 days</span>
        <span className="flex items-center gap-2 font-medium tabular-nums">
          {money(summary.paid_revenue_7d)}
          {/* After a week with next to no sales, the percentage says nothing. */}
          {change !== 0 && change < 1000 && (
            <span className="flex items-center gap-1 text-sm font-normal">
              <Trend className="size-4" aria-hidden="true" />
              <span className="sr-only">{change > 0 ? 'up' : 'down'}</span>{formatNumber(Math.abs(change))}%
              <span className="sr-only">on the 7 days before</span>
            </span>
          )}
        </span>
      </div>
    </section>
  );
}

const tile = 'nav-link rounded-2xl border px-4 py-3 active:bg-muted focus-visible:outline-2 focus-visible:outline-ring';

/** Each number opens the list it counts. */
function WaitingTiles({ overview: { summary, status_counts } }: { overview: DashboardOverview }) {
  const pending = status_counts.find((row) => row.status === ORDER_STATUS.PENDING)?.count ?? 0;
  const body = (value: number, label: string, tone: string) => (
    <>
      <span className={cn('block text-2xl font-semibold tabular-nums', value > 0 ? tone : 'text-muted-foreground')}>{formatNumber(value)}</span>
      <span className="block text-sm text-muted-foreground">{label}</span>
    </>
  );
  return (
    <nav aria-label="Waiting for you" className="grid grid-cols-2 gap-3">
      <Link to="/orders" search={{ status: ORDERS_TO_SEND, dir: 'asc' }} className={tile}>{body(summary.orders_to_send, 'To send', 'text-primary')}</Link>
      <Link to="/orders" search={{ status: ORDER_STATUS.PENDING }} className={tile}>{body(pending, 'Awaiting payment', 'text-foreground')}</Link>
      <Link to="/products" search={{ view: 'out' } as never} className={tile}>{body(summary.out_of_stock_products, 'Out of stock', 'text-[var(--color-danger-text)]')}</Link>
      <Link to="/products" search={{ view: 'low' } as never} className={tile}>{body(summary.low_stock_products, 'Running low', 'text-[var(--color-warning-text)]')}</Link>
    </nav>
  );
}

function Section({ title, all, children }: { title: string; all?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="flex min-h-11 items-center justify-between">
        <h2 className="text-xl font-semibold">{title}</h2>
        {all}
      </div>
      <ul className="phone-list">{children}</ul>
    </section>
  );
}

const seeAll = 'nav-link flex min-h-11 items-center pl-4 text-[15px] font-medium text-primary focus-visible:outline-2 focus-visible:outline-ring';
const row = 'nav-link flex min-h-[72px] items-center gap-3.5 px-4 py-3 active:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring';

/** The two lines of a row, with a value at its right edge. */
function RowText({ title, detail, end, endTone }: { title: string; detail: string; end: string; endTone?: string }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] font-medium">{title}</span>
        <span className="block truncate text-sm text-muted-foreground">{detail}</span>
      </span>
      <span className={cn('shrink-0 text-[15px] font-medium tabular-nums', endTone)}>{end}</span>
    </>
  );
}

function Photo({ url }: { url?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground">
      {url && !failed
        ? <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} className="size-full object-cover" />
        : <ShoppingBag className="size-5" strokeWidth={1.6} aria-hidden="true" />}
    </span>
  );
}

function SendNext({ orders }: { orders: DashboardOverview['send_next'] }) {
  if (orders.length === 0) {
    return (
      <div className="flex items-center gap-3.5">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[var(--color-success-bg)] text-[var(--color-success-text)]"><Check className="size-5" aria-hidden="true" /></span>
        <div>
          <p className="text-[17px] font-medium">Nothing to send</p>
          <p className="text-sm text-muted-foreground">New paid orders show up here.</p>
        </div>
      </div>
    );
  }
  return (
    <Section title="Send next" all={<Link to="/orders" search={{ status: ORDERS_TO_SEND, dir: 'asc' }} className={seeAll}>See all</Link>}>
      {orders.map((order) => (
        <li key={order.id}>
          <Link to="/orders" search={{ order_id: order.id }} className={row}>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"><Package className="size-5" strokeWidth={1.6} aria-hidden="true" /></span>
            <RowText title={order.customer_name} detail={`${count(order.unit_count, 'item')}, paid ${formatRelative(order.paid_at ?? order.created_at)}`} end={money(order.total_amount)} />
          </Link>
        </li>
      ))}
    </Section>
  );
}

function Restock({ risks }: { risks: DashboardOverview['stock_risks'] }) {
  if (risks.length === 0) return null;
  return (
    <Section title="Restock" all={<Link to="/products" search={{ view: 'restock' } as never} className={seeAll}>See all</Link>}>
      {risks.map((risk) => (
        <li key={risk.variant_id}>
          <Link to="/products" search={{ q: risk.product_name } as never} className={row}>
            <Photo url={risk.image_url} />
            <RowText title={risk.product_name} detail={[risk.size, risk.color].filter(Boolean).join(', ') || 'One size'}
              end={risk.stock > 0 ? `${formatNumber(risk.stock)} left` : 'None left'}
              endTone={risk.stock > 0 ? 'text-[var(--color-warning-text)]' : 'text-[var(--color-danger-text)]'} />
          </Link>
        </li>
      ))}
    </Section>
  );
}

function TopSellers({ products }: { products: DashboardOverview['top_products'] }) {
  if (products.length === 0) return null;
  return (
    <Section title="Top sellers">
      {products.map((product) => (
        <li key={product.product_id}>
          <Link to="/products" search={{ q: product.product_name } as never} className={row}>
            <Photo url={product.image_url} />
            <RowText title={product.product_name} detail={`${formatNumber(product.units_sold)} sold in 30 days`} end={money(product.revenue)} />
          </Link>
        </li>
      ))}
    </Section>
  );
}
