import { CheckCircle2 } from 'lucide-react';
import type { RecommendationRail } from 'shared';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ErrorNotice, errorMessage } from '@/components/ui/notice';
import type { DashboardOverview, DashboardTopProduct, LaunchMetrics } from '@/hooks/useDashboard';
import { useRecommendationStats } from '@/hooks/useRecommendations';
import { formatMoney, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

/** The PRD's 90-day success metrics that the data can measure, each against its target. */
export function LaunchMetricsCard({ metrics }: { metrics: LaunchMetrics }) {
  const { payment_success: pay, checkout_completion: checkout, dispatch_minutes: dispatch } = metrics;
  const percent = (rate: number | null) => (rate == null ? '—' : `${Math.round(rate * 100)}%`);
  const tiles = [
    {
      label: 'Payment success',
      value: percent(pay.rate),
      met: pay.rate == null ? null : pay.rate >= pay.target,
      target: `Target ${Math.round(pay.target * 100)}%`,
      detail: `${formatNumber(pay.paid)} of ${formatNumber(pay.placed)} online orders paid · last ${pay.window_days} days`,
    },
    {
      label: 'Checkout completion',
      value: percent(checkout.rate),
      met: checkout.rate == null ? null : checkout.rate >= checkout.target,
      target: `Target ${Math.round(checkout.target * 100)}%`,
      detail: `${formatNumber(checkout.placed)} orders from ${formatNumber(checkout.started)} bags saved at checkout · last ${checkout.window_days} days`,
    },
    {
      label: 'Payment to dispatch',
      value: dispatch.median == null ? '—' : `${formatNumber(dispatch.median)} min`,
      met: dispatch.median == null ? null : dispatch.median <= dispatch.target,
      target: `Target ≤ ${dispatch.target} min (median)`,
      detail: dispatch.dispatched > 0
        ? `${formatNumber(dispatch.dispatched)} orders marked "Out for delivery" · last ${dispatch.window_days} days`
        : 'Press "Out for delivery" on an order when the rider leaves',
    },
  ];
  return (
    <Card>
      <CardHeader className="pb-0">
        <h2 data-slot="card-title" className="leading-none font-semibold text-base">Launch metrics</h2>
        <p className="text-sm text-muted-foreground">The PRD's success targets for the first 90 days. Platform share of all orders is tracked by hand.</p>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 md:grid-cols-3">
          {tiles.map((tile) => (
            <div key={tile.label} className="rounded-lg border border-border px-4 py-3">
              <p className="text-xs text-muted-foreground">{tile.label}</p>
              <p className={cn(
                'mt-1 text-2xl font-semibold tabular-nums',
                tile.met === true && 'text-[var(--color-success-text)]',
                tile.met === false && 'text-[var(--color-warning-text)]',
              )}>
                {tile.value}
              </p>
              <p className="mt-1 text-xs font-medium">{tile.target}</p>
              <p className="mt-1 text-xs text-muted-foreground">{tile.detail}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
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
    return { rail, impressions: row?.impressions ?? 0, clicks: row?.clicks ?? 0 };
  });
  const hasData = rails.some((r) => r.impressions > 0 || r.clicks > 0);
  const rate = (clicks: number, impressions: number) =>
    impressions === 0 ? '—' : `${(Math.round((clicks / impressions) * 1000) / 10).toLocaleString('en-KE')}%`;

  return (
    <Card>
      <CardHeader className="pb-0">
        <h2 data-slot="card-title" className="leading-none font-semibold text-base">
          Recommendations (last {stats.data?.days ?? 30} days)
        </h2>
        <p className="text-sm text-muted-foreground">How often suggested products were shown to customers and clicked.</p>
      </CardHeader>
      <CardContent>
        {stats.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : stats.error ? (
          <ErrorNotice>{errorMessage(stats.error, 'Recommendation counts could not be loaded. Press Refresh to try again.')}</ErrorNotice>
        ) : !hasData ? (
          <EmptyState message="No data yet. Counts start when customers see recommendations." />
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {rails.map((r) => (
              <div key={r.rail} className="rounded-lg border border-border px-4 py-3">
                <p className="text-xs text-muted-foreground">{RAIL_LABELS[r.rail]}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{rate(r.clicks, r.impressions)}
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">click rate</span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  {formatNumber(r.impressions)} shown · {formatNumber(r.clicks)} clicked
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}

export function TopProductsCard({ products }: { products: DashboardTopProduct[] }) {
  return (
    <Card>
      <CardHeader className="pb-0">
        <h2 data-slot="card-title" className="leading-none font-semibold text-base">Top sellers</h2>
        <p className="text-sm text-muted-foreground">Paid order volume from the last 30 days.</p>
      </CardHeader>
      <CardContent>
        {products.length === 0 ? (
          <EmptyState message="No paid product sales in the last 30 days." />
        ) : (
          <div className="divide-y divide-border">
            {products.map((product, index) => (
              <div key={product.product_id} className="flex items-center gap-3 py-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-neutral-bg)] text-xs font-semibold text-[var(--color-neutral-text)] tabular-nums">
                  {index + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{product.product_name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatNumber(product.units_sold)} unit{product.units_sold === 1 ? '' : 's'} sold
                  </p>
                </div>
                <p className="text-right text-sm font-semibold tabular-nums">
                  {formatMoney(product.revenue, { whole: true })}
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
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
