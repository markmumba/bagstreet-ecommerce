import { CheckCircle2, CircleAlert, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import type { RecommendationRail } from 'shared';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ErrorNotice, errorMessage } from '@/components/ui/notice';
import type { DashboardOverview, DashboardTopProduct, LaunchMetrics } from '@/hooks/useDashboard';
import { useRecommendationStats } from '@/hooks/useRecommendations';
import { formatMoney, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Bar, ReportSection } from './ReportSection';

const plural = (value: number, word: string) => `${formatNumber(value)} ${word}${value === 1 ? '' : 's'}`;

/** The goals for the first 90 days that the data can measure (docs/roadmap.md), each against its target. */
export function LaunchMetricsCard({ metrics }: { metrics: LaunchMetrics }) {
  const { payment_success: pay, checkout_completion: checkout, dispatch_minutes: dispatch } = metrics;
  const percent = (rate: number) => `${Math.round(rate * 100)}%`;
  const goals = [
    {
      label: 'Online orders that got paid',
      value: pay.rate == null ? null : percent(pay.rate),
      met: pay.rate != null && pay.rate >= pay.target,
      share: pay.rate ?? 0,
      mark: pay.target,
      target: `Goal: ${percent(pay.target)} or more`,
      detail: `${formatNumber(pay.paid)} of ${plural(pay.placed, 'order')}, last ${pay.window_days} days`,
    },
    {
      label: 'Checkouts that became orders',
      value: checkout.rate == null ? null : percent(checkout.rate),
      met: checkout.rate != null && checkout.rate >= checkout.target,
      share: checkout.rate ?? 0,
      mark: checkout.target,
      target: `Goal: ${percent(checkout.target)} or more`,
      detail: `${plural(checkout.placed, 'order')} from ${plural(checkout.started, 'bag')} saved at checkout, last ${checkout.window_days} days`,
    },
    {
      label: 'From payment to out for delivery',
      value: dispatch.median == null ? null : `${formatNumber(dispatch.median)} min`,
      met: dispatch.median != null && dispatch.median <= dispatch.target,
      // The goal sits halfway, so twice as slow fills the bar.
      share: (dispatch.median ?? 0) / (dispatch.target * 2),
      mark: 0.5,
      target: `Goal: ${dispatch.target} min or less`,
      // Once there are paid orders, a missing time means nobody pressed the button.
      hint: pay.paid > 0 ? 'Press “Out for delivery” on an order when the rider leaves.' : undefined,
      detail: `Typical time over ${plural(dispatch.dispatched, 'order')}, last ${dispatch.window_days} days`,
    },
  ];
  return (
    <ReportSection title="Goals" detail="For the shop’s first 90 days.">
      <ul className="grid gap-6 md:grid-cols-3 md:gap-8">
        {goals.map((goal) => {
          if (!goal.value) {
            return (
              <li key={goal.label}>
                <p className="flex items-baseline justify-between gap-3 text-[14px]">{goal.label}<span className="shrink-0 text-sm text-muted-foreground">No data yet</span></p>
                {goal.hint && <p className="mt-0.5 text-sm text-muted-foreground">{goal.hint}</p>}
              </li>
            );
          }
          const Icon = goal.met ? CheckCircle2 : CircleAlert;
          return (
            <li key={goal.label}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[14px]">{goal.label}</p>
                <p className="shrink-0 text-xl font-semibold tabular-nums">{goal.value}</p>
              </div>
              <div className="my-2.5"><Bar share={goal.share} target={goal.mark} /></div>
              <p className="flex items-center justify-between gap-3 text-sm">
                <span className="text-muted-foreground">{goal.target}</span>
                <span className={cn('flex shrink-0 items-center gap-1 font-medium', goal.met ? 'text-[var(--color-success-text)]' : 'text-[var(--color-warning-text)]')}>
                  <Icon className="size-4" aria-hidden="true" />{goal.met ? 'Reached' : 'Not yet'}
                </span>
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">{goal.detail}</p>
            </li>
          );
        })}
      </ul>
    </ReportSection>
  );
}

const RAIL_LABELS: Record<RecommendationRail, string> = {
  complete_the_look: 'Complete the look',
  similar: 'You may also like',
  bag: 'Bag suggestions',
  recently_viewed: 'Recently viewed',
};
const RAIL_ORDER: RecommendationRail[] = ['complete_the_look', 'similar', 'bag', 'recently_viewed'];

/** How often each recommendation rail on the shop was shown and clicked. */
export function RecommendationsCard() {
  const stats = useRecommendationStats(30);
  const rails = RAIL_ORDER.map((rail) => {
    const row = stats.data?.rails.find((r) => r.rail === rail);
    const shown = row?.impressions ?? 0;
    const clicks = row?.clicks ?? 0;
    return { rail, shown, clicks, rate: shown > 0 ? clicks / shown : 0 };
  });
  const seen = rails.filter((r) => r.shown > 0);
  const unseen = rails.filter((r) => r.shown === 0).map((r) => RAIL_LABELS[r.rail]);

  return (
    <ReportSection title="Suggested products" detail={`How often customers tap them when shown, last ${stats.data?.days ?? 30} days.`}>
      {stats.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : stats.error && !stats.data ? (
        <ErrorNotice>{errorMessage(stats.error, 'Suggestion counts could not be loaded. Check your connection, then try again.')}</ErrorNotice>
      ) : seen.length === 0 ? (
        <p className="text-sm text-muted-foreground">No data yet. Counting starts when customers see suggestions in the shop.</p>
      ) : (
        <>
        <ul className="grid gap-5 sm:grid-cols-2 sm:gap-x-8 xl:grid-cols-4">
          {seen.map((r) => (
            <li key={r.rail}>
              <p className="mb-1.5 flex justify-between gap-3 text-[14px]">
                <span>{RAIL_LABELS[r.rail]}</span>
                <span className="font-medium tabular-nums">{(Math.round(r.rate * 1000) / 10).toLocaleString('en-KE')}%</span>
              </p>
              <Bar share={r.rate} />
              <p className="mt-1.5 text-sm text-muted-foreground tabular-nums">{formatNumber(r.shown)} shown, {formatNumber(r.clicks)} tapped</p>
            </li>
          ))}
        </ul>
        {unseen.length > 0 && <p className="mt-4 text-sm text-muted-foreground">Not shown to anyone yet: {unseen.join(', ')}</p>}
        </>
      )}
    </ReportSection>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}

/** A small product photo, or a bag when there is none to show. */
export function ProductPhoto({ url }: { url?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground">
      {url && !failed
        ? <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} className="size-full object-cover" />
        : <ShoppingBag className="size-5" strokeWidth={1.6} aria-hidden="true" />}
    </span>
  );
}

export function TopProductsCard({ products }: { products: DashboardTopProduct[] }) {
  const most = Math.max(...products.map((product) => product.units_sold));
  return (
    <ReportSection title="Top sellers" detail={products.length > 0 ? 'By items sold, last 30 days.' : undefined}>
      {products.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing sold in the last 30 days.</p>
      ) : (
        <ol className="space-y-4">
          {products.map((product) => (
            <li key={product.product_id} className="flex items-center gap-3.5">
              <ProductPhoto url={product.image_url} />
              <div className="min-w-0 flex-1">
                <p className="flex justify-between gap-3 text-[14px] font-medium">
                  <span className="truncate">{product.product_name}</span>
                  <span className="shrink-0 tabular-nums">{formatNumber(product.units_sold)} sold</span>
                </p>
                <div className="my-1.5"><Bar share={product.units_sold / most} /></div>
                <p className="text-sm text-muted-foreground tabular-nums">{formatMoney(product.revenue, { whole: true })}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </ReportSection>
  );
}

/** How much of the catalogue can be sold. */
export function CatalogHealthCard({ summary }: { summary: DashboardOverview['summary'] }) {
  return (
    <Card>
      <CardHeader className="pb-0">
        <h2 data-slot="card-title" className="leading-none font-semibold text-base">Catalog health</h2>
        <p className="text-sm text-muted-foreground">A quick read on sellable products and inventory exposure.</p>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-border px-4 py-3">
            <p className="text-xs text-muted-foreground">Active products</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{formatNumber(summary.active_products)}</p>
          </div>
          <div className="rounded-lg border border-border px-4 py-3">
            <p className="text-xs text-muted-foreground">Low stock</p>
            <p className="mt-1 text-xl font-semibold text-[var(--color-warning-text)] tabular-nums">{formatNumber(summary.low_stock_variants)}</p>
          </div>
          <div className="rounded-lg border border-border px-4 py-3">
            <p className="text-xs text-muted-foreground">Out of stock</p>
            <p className="mt-1 text-xl font-semibold text-[var(--color-danger-text)] tabular-nums">{formatNumber(summary.out_of_stock_variants)}</p>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-[var(--color-info-bg)] px-3 py-2 text-sm text-[var(--color-info-text)]">
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.7} />
          <span>
            Revenue cards count paid orders only, so abandoned or failed checkouts do not inflate sales.
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
