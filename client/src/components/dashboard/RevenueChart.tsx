import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { DashboardOverview } from '@/hooks/useDashboard';
import { formatCompact, formatMoney, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Change, ReportSection } from './ReportSection';

const PERIODS = [7, 30] as const;

// The dates are plain calendar days, so no time zone may move them.
const dayFormat = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-KE', { ...options, timeZone: 'UTC' });
const weekday = dayFormat({ weekday: 'short' });
const dayMonth = dayFormat({ day: 'numeric', month: 'short' });
const fullDay = dayFormat({ weekday: 'long', day: 'numeric', month: 'long' });

/** The next round number up, for the top of the scale. */
function roundUp(value: number) {
  if (value <= 0) return 0;
  const size = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 4, 5, 10].find((step) => step * size >= value) ?? 10) * size;
}

/** Sales per day. Touching or pointing at a day shows its figures in place of the total. */
export function RevenueChart({ overview: { revenue_trend, summary } }: { overview: DashboardOverview }) {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(7);
  const [picked, setPicked] = useState<number | null>(null);

  const days = revenue_trend.slice(-period);
  const [total, before] = period === 7
    ? [summary.paid_revenue_7d, summary.paid_revenue_prev_7d]
    : [summary.paid_revenue_30d, summary.paid_revenue_prev_30d];
  const day = picked === null ? undefined : days[picked];
  const orders = day ? day.orders : days.reduce((sum, item) => sum + item.orders, 0);
  const top = roundUp(Math.max(...days.map((item) => item.revenue)));

  const pick = (index: number) => setPicked(Math.min(days.length - 1, Math.max(0, index)));
  const pickAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    pick(Math.floor(((event.clientX - box.left) / box.width) * days.length));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const from = picked ?? days.length - 1;
    const to = { ArrowLeft: picked === null ? from : from - 1, ArrowRight: from + 1, Home: 0, End: days.length - 1 }[event.key];
    if (event.key === 'Escape') setPicked(null);
    if (to === undefined) return;
    event.preventDefault();
    pick(to);
  };
  const describe = (item: (typeof days)[number]) =>
    `${fullDay.format(new Date(item.date))}: ${formatMoney(item.revenue, { whole: true })}, ${formatNumber(item.orders)} paid order${item.orders === 1 ? '' : 's'}`;

  return (
    <ReportSection title="Sales" action={
      <div role="group" aria-label="Period" className="flex rounded-full bg-muted p-1">
        {PERIODS.map((value) => (
          <button key={value} type="button" aria-pressed={period === value} onClick={() => { setPeriod(value); setPicked(null); }}
            className={cn('min-h-8 rounded-full px-3.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring max-md:min-h-10',
              period === value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground')}>
            {value} days
          </button>
        ))}
      </div>
    }>
      <p className="text-sm text-muted-foreground">{day ? fullDay.format(new Date(day.date)) : `Last ${period} days`}</p>
      <p className="text-3xl font-semibold leading-tight tracking-tight tabular-nums">{formatMoney(day ? day.revenue : total, { whole: true })}</p>
      <p className="flex min-h-5 flex-wrap items-center gap-x-2 text-sm text-muted-foreground tabular-nums">
        {formatNumber(orders)} paid order{orders === 1 ? '' : 's'}
        {!day && <Change now={total} before={before} label={`on the ${period} days before`} showLabel />}
      </p>

      {top > 0 ? (
        <div className="mt-5 flex gap-2">
          <div className="min-w-0 flex-1">
            <div className="relative h-44">
              {[0, 0.5, 1].map((line) => <div key={line} className="absolute inset-x-0 border-t border-border" style={{ bottom: `${line * 100}%` }} />)}
              <div
                role="slider" tabIndex={0} aria-label="Day" aria-valuemin={1} aria-valuemax={days.length} aria-valuenow={(picked ?? days.length - 1) + 1}
                aria-valuetext={describe(days[picked ?? days.length - 1])}
                className="absolute inset-0 flex cursor-default touch-pan-y select-none rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                onPointerDown={pickAt} onPointerMove={pickAt} onKeyDown={onKeyDown} onBlur={() => setPicked(null)}
                onPointerLeave={() => setPicked(null)} onPointerCancel={() => setPicked(null)}
              >
                {days.map((item, index) => (
                  <div key={item.date} className="flex h-full flex-1 items-end justify-center">
                    {/* A day with more refunded than sold has no bar; its figure still shows when picked. */}
                    <div className={cn('w-full bg-primary', period === 7 ? 'max-w-7 rounded-t-md' : 'max-w-3 rounded-t-[3px]', picked !== null && picked !== index && 'opacity-30')}
                      style={{ height: `${Math.max(0, item.revenue / top) * 100}%`, minHeight: item.revenue > 0 ? 3 : 0, marginInline: period === 7 ? 4 : 1 }} />
                  </div>
                ))}
              </div>
            </div>
            <div aria-hidden="true" className="mt-2 flex text-xs text-muted-foreground">
              {days.map((item, index) => (
                <span key={item.date} className="flex w-0 flex-1 justify-center whitespace-nowrap">
                  {period === 7 ? weekday.format(new Date(item.date)) : (days.length - 1 - index) % 7 === 0 ? dayMonth.format(new Date(item.date)) : ''}
                </span>
              ))}
            </div>
          </div>
          <div aria-hidden="true" className="relative h-44 w-9 text-xs tabular-nums text-muted-foreground">
            {[0, 0.5, 1].map((line) => <span key={line} className="absolute left-0 translate-y-1/2" style={{ bottom: `${line * 100}%` }}>{formatCompact(top * line)}</span>)}
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">Sales show up here once an order is paid.</p>
      )}
    </ReportSection>
  );
}
