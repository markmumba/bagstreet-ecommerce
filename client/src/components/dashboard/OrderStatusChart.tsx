import { Link } from '@tanstack/react-router';
import { ORDER_STATUS } from 'shared';
import { formatNumber } from '@/lib/format';
import { Bar, ReportSection } from './ReportSection';

/** In the order an order goes through them. */
const STATUSES: [string, string][] = [
  [ORDER_STATUS.PENDING, 'Pending'],
  [ORDER_STATUS.CONFIRMED, 'Confirmed'],
  [ORDER_STATUS.PROCESSING, 'Processing'],
  [ORDER_STATUS.SHIPPED, 'Out for delivery'],
  [ORDER_STATUS.DELIVERED, 'Received'],
  [ORDER_STATUS.CANCELLED, 'Cancelled'],
  [ORDER_STATUS.REFUNDED, 'Refunded'],
];

/** Where every order stands. Each row opens those orders. */
export function OrderStatusChart({ data }: { data: { status: string; count: number }[] }) {
  const rows = STATUSES.map(([status, label]) => ({ status, label, count: data.find((row) => row.status === status)?.count ?? 0 })).filter((row) => row.count > 0);
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const most = Math.max(...rows.map((row) => row.count));
  return (
    <ReportSection title="Orders by status" detail={total > 0 ? `${formatNumber(total)} order${total === 1 ? '' : 's'} since the shop opened` : undefined}>
      {total === 0 ? <p className="text-sm text-muted-foreground">No orders yet.</p> : (
        <ul className="-my-1">
          {rows.map((row) => (
            <li key={row.status}>
              <Link to="/orders" search={{ status: row.status }} className="nav-link block rounded-lg py-2.5 focus-visible:outline-2 focus-visible:outline-ring">
                <span className="mb-1.5 flex justify-between gap-3 text-[14px]">
                  <span>{row.label}</span>
                  <span className="font-medium tabular-nums">{formatNumber(row.count)}</span>
                </span>
                <Bar share={row.count / most} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </ReportSection>
  );
}
