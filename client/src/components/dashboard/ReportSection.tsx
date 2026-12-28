import type { ReactNode } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

/** One report: a card on wider screens, straight on the white screen on phones. */
export function ReportSection({ title, detail, action, className, children }: { title: ReactNode; detail?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <Card className={cn('report-section', className)}>
      <CardHeader className={cn('flex flex-row justify-between gap-3', detail ? 'items-start' : 'items-center')}>
        <div className="min-w-0">
          <h2 data-slot="card-title" className="text-base font-semibold leading-snug max-md:text-xl">{title}</h2>
          {detail && <p className="mt-0.5 text-sm text-muted-foreground">{detail}</p>}
        </div>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** A few choices side by side, one of them on. */
export function Choices<T extends string | number>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex w-fit rounded-full bg-muted p-1">
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}
          className={cn('min-h-8 rounded-full px-3.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring max-md:min-h-10',
            value === option.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground')}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** How much more or less than before. Nothing when there is no fair comparison. */
export function Change({ now, before, label, showLabel = false }: { now: number; before: number; label: string; showLabel?: boolean }) {
  const change = before > 0 ? Math.round((now / before - 1) * 100) : 0;
  // After a period with next to no sales, the percentage says nothing.
  if (change === 0 || change >= 1000) return null;
  const Trend = change > 0 ? TrendingUp : TrendingDown;
  return (
    <span className="inline-flex items-center gap-1 tabular-nums">
      <Trend className="size-4" aria-hidden="true" />
      <span className="sr-only">{change > 0 ? 'up' : 'down'}</span>{formatNumber(Math.abs(change))}%
      <span className={showLabel ? undefined : 'sr-only'}>{label}</span>
    </span>
  );
}

/** A share of the full width, with an optional mark for the target. */
export function Bar({ share, target, className }: { share: number; target?: number; className?: string }) {
  const width = (value: number) => `${Math.min(1, Math.max(0, value)) * 100}%`;
  return (
    <span aria-hidden="true" className="relative block h-2 rounded-full bg-muted">
      <span className={cn('absolute inset-y-0 left-0 rounded-full bg-primary', className)} style={{ width: width(share), minWidth: share > 0 ? 8 : 0 }} />
      {target !== undefined && <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-background" style={{ left: width(target) }} />}
    </span>
  );
}
