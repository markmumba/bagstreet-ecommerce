import { sql } from '@server/lib/db';
import { LEDGER_DIRECTION, ORDER_SOURCE, ORDER_STATUS, PAYMENT_STATUS } from 'shared/dist';
import { env } from '@server/config/env';
import { shopDay } from '@server/lib/shop-day';
import { LEDGER_ENTRY } from '../payments/order-balance';
import { productsQueries } from '../products/products.queries';

/** Ledger entries that make up revenue: money in for an order, and money given back. */
const MONEY_IN_ENTRY_TYPES = [LEDGER_ENTRY.PAYMENT_CAPTURED, LEDGER_ENTRY.VOUCHER_REDEEMED];
const REVENUE_ENTRY_TYPES = [...MONEY_IN_ENTRY_TYPES, LEDGER_ENTRY.REFUND_ISSUED, LEDGER_ENTRY.PAYMENT_REVERSED];

/** Paid and still in the shop: the same orders as the list's "To send" filter. */
const TO_SEND_STATUSES: string[] = [ORDER_STATUS.CONFIRMED, ORDER_STATUS.PROCESSING];

type Numeric = number | string | null | undefined;

export interface DashboardOverview {
    generated_at: string;
    summary: {
        paid_revenue_today: number;
        paid_revenue_7d: number;
        /** The 7 days before those, up to this time of day so both are as long. */
        paid_revenue_prev_7d: number;
        paid_revenue_30d: number;
        paid_revenue_prev_30d: number;
        paid_orders_today: number;
        orders_to_fulfill: number;
        /** `orders_to_fulfill` without the ones already out for delivery. */
        orders_to_send: number;
        unpaid_pending_orders: number;
        failed_payment_orders: number;
        low_stock_variants: number;
        out_of_stock_variants: number;
        active_products: number;
        /** Products with at least one size or colour sold out, or running low. */
        out_of_stock_products: number;
        low_stock_products: number;
    };
    revenue_trend: { date: string; revenue: number; orders: number }[];
    status_counts: { status: string; count: number }[];
    fulfillment_queue: DashboardOrderItem[];
    /** The paid orders waiting longest to be sent. */
    send_next: DashboardOrderItem[];
    payment_issues: DashboardOrderItem[];
    stock_risks: DashboardStockRisk[];
    top_products: DashboardTopProduct[];
    launch_metrics: LaunchMetrics;
}

/** The PRD's MVP success metrics that the data can measure (see docs/roadmap.md). */
export interface LaunchMetrics {
    /** Online orders past their payment window, last 30 days: how many were paid. Target 80%. */
    payment_success: { placed: number; paid: number; rate: number | null; window_days: number; target: number };
    /** Orders placed vs bags saved at checkout, last 7 days (saved bags are kept 7 days). Target 60%. */
    checkout_completion: { started: number; placed: number; rate: number | null; window_days: number; target: number };
    /** Median minutes from payment to "Out for delivery", last 30 days. Target 15. */
    dispatch_minutes: { median: number | null; dispatched: number; window_days: number; target: number };
}

export interface DashboardOrderItem {
    id: string;
    order_number?: string;
    customer_name: string;
    customer_email?: string;
    customer_phone?: string;
    status: string;
    payment_status: string;
    total_amount: number;
    item_count: number;
    unit_count: number;
    created_at: string;
    paid_at?: string;
}

export interface DashboardStockRisk {
    variant_id: string;
    product_id: string;
    product_name: string;
    image_url?: string;
    sku: string;
    size?: string;
    color?: string;
    stock: number;
    low_stock_threshold: number;
    severity: 'out' | 'low';
}

export interface DashboardTopProduct {
    product_id: string;
    product_name: string;
    image_url?: string;
    units_sold: number;
    revenue: number;
}

function toNumber(value: Numeric): number {
    return Number.parseFloat(String(value ?? 0));
}

function toInt(value: Numeric): number {
    return Number.parseInt(String(value ?? 0), 10);
}

function toOrderItem(row: any): DashboardOrderItem {
    return {
        id: String(row.id),
        order_number: row.order_number ?? undefined,
        customer_name: row.customer_name ?? 'Guest customer',
        customer_email: row.customer_email ?? undefined,
        customer_phone: row.customer_phone ?? undefined,
        status: row.status,
        payment_status: row.payment_status,
        total_amount: toNumber(row.total_amount),
        item_count: toInt(row.item_count),
        unit_count: toInt(row.unit_count),
        created_at: row.created_at,
        paid_at: row.paid_at ?? undefined,
    };
}

export const dashboardQueries = {
    overview: async (): Promise<DashboardOverview> => {
        const today = shopDay();
        const [summary] = await sql<{
            paid_revenue_today: string;
            paid_revenue_7d: string;
            paid_revenue_prev_7d: string;
            paid_revenue_30d: string;
            paid_revenue_prev_30d: string;
            paid_orders_today: string;
            orders_to_fulfill: string;
            orders_to_send: string;
            unpaid_pending_orders: string;
            failed_payment_orders: string;
        }[]>`
            SELECT
                (
                    SELECT COALESCE(SUM(CASE WHEN direction = ${LEDGER_DIRECTION.CREDIT} THEN amount ELSE -amount END), 0)
                    FROM payment_ledger_entries
                    WHERE entry_type IN ${sql(REVENUE_ENTRY_TYPES)}
                      AND NOT EXISTS (SELECT 1 FROM orders vo WHERE vo.id = order_id AND vo.order_source = ${ORDER_SOURCE.GIFT_VOUCHER})
                      AND created_at >= ${today.start}::timestamp
                ) AS paid_revenue_today,
                (
                    SELECT COALESCE(SUM(CASE WHEN direction = ${LEDGER_DIRECTION.CREDIT} THEN amount ELSE -amount END), 0)
                    FROM payment_ledger_entries
                    WHERE entry_type IN ${sql(REVENUE_ENTRY_TYPES)}
                      AND NOT EXISTS (SELECT 1 FROM orders vo WHERE vo.id = order_id AND vo.order_source = ${ORDER_SOURCE.GIFT_VOUCHER})
                      AND created_at >= ${shopDay(6).start}::timestamp
                ) AS paid_revenue_7d,
                (
                    SELECT COALESCE(SUM(CASE WHEN direction = ${LEDGER_DIRECTION.CREDIT} THEN amount ELSE -amount END), 0)
                    FROM payment_ledger_entries
                    WHERE entry_type IN ${sql(REVENUE_ENTRY_TYPES)}
                      AND NOT EXISTS (SELECT 1 FROM orders vo WHERE vo.id = order_id AND vo.order_source = ${ORDER_SOURCE.GIFT_VOUCHER})
                      AND created_at >= ${shopDay(13).start}::timestamp
                      AND created_at < NOW() - INTERVAL '7 days'
                ) AS paid_revenue_prev_7d,
                (
                    SELECT COALESCE(SUM(CASE WHEN direction = ${LEDGER_DIRECTION.CREDIT} THEN amount ELSE -amount END), 0)
                    FROM payment_ledger_entries
                    WHERE entry_type IN ${sql(REVENUE_ENTRY_TYPES)}
                      AND NOT EXISTS (SELECT 1 FROM orders vo WHERE vo.id = order_id AND vo.order_source = ${ORDER_SOURCE.GIFT_VOUCHER})
                      AND created_at >= ${shopDay(29).start}::timestamp
                ) AS paid_revenue_30d,
                (
                    SELECT COALESCE(SUM(CASE WHEN direction = ${LEDGER_DIRECTION.CREDIT} THEN amount ELSE -amount END), 0)
                    FROM payment_ledger_entries
                    WHERE entry_type IN ${sql(REVENUE_ENTRY_TYPES)}
                      AND NOT EXISTS (SELECT 1 FROM orders vo WHERE vo.id = order_id AND vo.order_source = ${ORDER_SOURCE.GIFT_VOUCHER})
                      AND created_at >= ${shopDay(59).start}::timestamp
                      AND created_at < NOW() - INTERVAL '30 days'
                ) AS paid_revenue_prev_30d,
                COUNT(*) FILTER (
                    WHERE payment_status = ${PAYMENT_STATUS.PAID}
                      AND status NOT IN (${ORDER_STATUS.CANCELLED}, ${ORDER_STATUS.REFUNDED})
                      AND order_source <> ${ORDER_SOURCE.GIFT_VOUCHER}
                      AND paid_at >= ${today.start}::timestamp
                ) AS paid_orders_today,
                COUNT(*) FILTER (
                    WHERE payment_status = ${PAYMENT_STATUS.PAID}
                      AND status IN (${ORDER_STATUS.CONFIRMED}, ${ORDER_STATUS.PROCESSING}, ${ORDER_STATUS.SHIPPED})
                ) AS orders_to_fulfill,
                COUNT(*) FILTER (
                    WHERE payment_status = ${PAYMENT_STATUS.PAID} AND status IN ${sql(TO_SEND_STATUSES)}
                ) AS orders_to_send,
                COUNT(*) FILTER (
                    WHERE payment_status = ${PAYMENT_STATUS.UNPAID}
                      AND status = ${ORDER_STATUS.PENDING}
                ) AS unpaid_pending_orders,
                COUNT(*) FILTER (
                    WHERE payment_status = ${PAYMENT_STATUS.FAILED}
                      AND status NOT IN (${ORDER_STATUS.CANCELLED}, ${ORDER_STATUS.REFUNDED})
                ) AS failed_payment_orders
            FROM orders
        `;

        const [stockSummary] = await sql<{
            low_stock_variants: string;
            out_of_stock_variants: string;
        }[]>`
            SELECT
                COUNT(*) FILTER (WHERE pv.stock > 0 AND pv.stock <= pv.low_stock_threshold) AS low_stock_variants,
                COUNT(*) FILTER (WHERE pv.stock = 0) AS out_of_stock_variants
            FROM product_variants pv
            JOIN products p ON p.id = pv.product_id
            WHERE pv.is_active = true
              AND p.is_active = true
              AND pv.stock <= pv.low_stock_threshold
        `;

        const [productSummary] = await sql<{ active_products: string }[]>`
            SELECT COUNT(*) AS active_products
            FROM products
            WHERE is_active = true
        `;

        const productCounts = await productsQueries.adminViewCounts({ search: '', categoryId: null });

        const revenueRows = await sql<{ date: string; revenue: string; orders: string }[]>`
            WITH days AS (
                SELECT generate_series(${shopDay(29).date}::date, ${today.date}::date, INTERVAL '1 day')::date AS day
            )
            SELECT
                TO_CHAR(days.day, 'YYYY-MM-DD') AS date,
                COALESCE(SUM(CASE WHEN ple.direction = ${LEDGER_DIRECTION.CREDIT} THEN ple.amount ELSE -ple.amount END), 0) AS revenue,
                COUNT(DISTINCT CASE WHEN ple.entry_type IN ${sql(MONEY_IN_ENTRY_TYPES)} THEN ple.order_id END) AS orders
            FROM days
            LEFT JOIN payment_ledger_entries ple
              ON (ple.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi')::date = days.day
             AND ple.entry_type IN ${sql(REVENUE_ENTRY_TYPES)}
             -- A voucher sale is money owed to the holder, not revenue: it counts when the voucher is spent.
             AND NOT EXISTS (SELECT 1 FROM orders vo WHERE vo.id = ple.order_id AND vo.order_source = ${ORDER_SOURCE.GIFT_VOUCHER})
            GROUP BY days.day
            ORDER BY days.day ASC
        `;

        const statusRows = await sql<{ status: string; count: string }[]>`
            SELECT status, COUNT(*) AS count
            FROM orders
            GROUP BY status
            ORDER BY status ASC
        `;

        const paidOrders = (statuses: string[], limit: number) => sql<any[]>`
            SELECT
                o.id,
                o.order_number,
                COALESCE(o.customer_name, (o.shipping_address->>'full_name'), 'Guest customer') AS customer_name,
                o.customer_email,
                o.customer_phone,
                o.status,
                o.payment_status,
                o.total_amount,
                o.created_at,
                o.paid_at,
                COUNT(oi.id) AS item_count,
                COALESCE(SUM(oi.quantity), 0) AS unit_count
            FROM orders o
            LEFT JOIN order_items oi ON oi.order_id = o.id
            WHERE o.payment_status = ${PAYMENT_STATUS.PAID}
              AND o.status IN ${sql(statuses)}
            GROUP BY o.id
            ORDER BY COALESCE(o.paid_at, o.created_at) ASC
            LIMIT ${limit}
        `;
        const fulfillmentRows = await paidOrders([...TO_SEND_STATUSES, ORDER_STATUS.SHIPPED], 8);
        const sendNextRows = await paidOrders(TO_SEND_STATUSES, 3);

        const paymentIssueRows = await sql<any[]>`
            SELECT
                o.id,
                o.order_number,
                COALESCE(o.customer_name, (o.shipping_address->>'full_name'), 'Guest customer') AS customer_name,
                o.customer_email,
                o.customer_phone,
                o.status,
                o.payment_status,
                o.total_amount,
                o.created_at,
                o.paid_at,
                COUNT(oi.id) AS item_count,
                COALESCE(SUM(oi.quantity), 0) AS unit_count
            FROM orders o
            LEFT JOIN order_items oi ON oi.order_id = o.id
            WHERE o.status = ${ORDER_STATUS.PENDING}
              AND o.payment_status IN (${PAYMENT_STATUS.UNPAID}, ${PAYMENT_STATUS.FAILED})
            GROUP BY o.id
            ORDER BY o.created_at ASC
            LIMIT 8
        `;

        const stockRows = await sql<any[]>`
            SELECT
                pv.id AS variant_id,
                p.id AS product_id,
                p.name AS product_name,
                p.image_url,
                pv.sku,
                pv.size,
                pv.color,
                pv.stock,
                pv.low_stock_threshold,
                CASE WHEN pv.stock = 0 THEN 'out' ELSE 'low' END AS severity
            FROM product_variants pv
            JOIN products p ON p.id = pv.product_id
            WHERE pv.is_active = true
              AND p.is_active = true
              AND pv.stock <= pv.low_stock_threshold
            ORDER BY
                CASE WHEN pv.stock = 0 THEN 0 ELSE 1 END,
                pv.stock ASC,
                p.name ASC
            LIMIT 10
        `;

        const topProductRows = await sql<any[]>`
            SELECT
                p.id AS product_id,
                p.name AS product_name,
                p.image_url,
                COALESCE(SUM(oi.quantity), 0) AS units_sold,
                COALESCE(SUM(oi.subtotal), 0) AS revenue
            FROM order_items oi
            JOIN orders o ON o.id = oi.order_id
            JOIN products p ON p.id = oi.product_id
            WHERE o.payment_status = ${PAYMENT_STATUS.PAID}
              AND o.status NOT IN (${ORDER_STATUS.CANCELLED}, ${ORDER_STATUS.REFUNDED})
              AND o.paid_at >= NOW() - INTERVAL '30 days'
            GROUP BY p.id, p.name, p.image_url
            ORDER BY units_sold DESC, revenue DESC
            LIMIT 5
        `;

        const [metrics] = await sql<{ placed: string; paid: string; started: string; placed_7d: string; dispatched: string; median_dispatch: string | null }[]>`
            SELECT
                (SELECT count(*) FROM orders WHERE order_source = ${ORDER_SOURCE.ONLINE}
                    AND created_at >= now() - interval '30 days'
                    AND created_at < now() - (${env.UNPAID_ORDER_TTL_MINUTES} * interval '1 minute')) AS placed,
                (SELECT count(*) FROM orders WHERE order_source = ${ORDER_SOURCE.ONLINE} AND paid_at IS NOT NULL
                    AND created_at >= now() - interval '30 days'
                    AND created_at < now() - (${env.UNPAID_ORDER_TTL_MINUTES} * interval '1 minute')) AS paid,
                (SELECT count(*) FROM cart_recovery_snapshots WHERE created_at >= now() - interval '7 days') AS started,
                (SELECT count(*) FROM orders WHERE order_source = ${ORDER_SOURCE.ONLINE} AND created_at >= now() - interval '7 days') AS placed_7d,
                (SELECT count(*) FROM orders WHERE dispatched_at >= now() - interval '30 days' AND paid_at IS NOT NULL) AS dispatched,
                (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM dispatched_at - paid_at) / 60)
                    FROM orders WHERE dispatched_at >= now() - interval '30 days' AND paid_at IS NOT NULL) AS median_dispatch
        `;
        const rate = (part: number, whole: number) => (whole > 0 ? Math.min(1, part / whole) : null);
        const placed = toInt(metrics?.placed), paid = toInt(metrics?.paid);
        const started = toInt(metrics?.started), placed7d = toInt(metrics?.placed_7d);

        return {
            generated_at: new Date().toISOString(),
            launch_metrics: {
                payment_success: { placed, paid, rate: rate(paid, placed), window_days: 30, target: 0.8 },
                checkout_completion: { started, placed: placed7d, rate: rate(placed7d, started), window_days: 7, target: 0.6 },
                dispatch_minutes: {
                    median: metrics?.median_dispatch != null ? Math.round(Number(metrics.median_dispatch)) : null,
                    dispatched: toInt(metrics?.dispatched),
                    window_days: 30,
                    target: 15,
                },
            },
            summary: {
                paid_revenue_today: toNumber(summary?.paid_revenue_today),
                paid_revenue_7d: toNumber(summary?.paid_revenue_7d),
                paid_revenue_prev_7d: toNumber(summary?.paid_revenue_prev_7d),
                paid_revenue_30d: toNumber(summary?.paid_revenue_30d),
                paid_revenue_prev_30d: toNumber(summary?.paid_revenue_prev_30d),
                paid_orders_today: toInt(summary?.paid_orders_today),
                orders_to_fulfill: toInt(summary?.orders_to_fulfill),
                orders_to_send: toInt(summary?.orders_to_send),
                unpaid_pending_orders: toInt(summary?.unpaid_pending_orders),
                failed_payment_orders: toInt(summary?.failed_payment_orders),
                low_stock_variants: toInt(stockSummary?.low_stock_variants),
                out_of_stock_variants: toInt(stockSummary?.out_of_stock_variants),
                active_products: toInt(productSummary?.active_products),
                out_of_stock_products: productCounts.out,
                low_stock_products: productCounts.low,
            },
            revenue_trend: revenueRows.map((row) => ({
                date: row.date,
                revenue: toNumber(row.revenue),
                orders: toInt(row.orders),
            })),
            status_counts: statusRows.map((row) => ({
                status: row.status,
                count: toInt(row.count),
            })),
            fulfillment_queue: fulfillmentRows.map(toOrderItem),
            send_next: sendNextRows.map(toOrderItem),
            payment_issues: paymentIssueRows.map(toOrderItem),
            stock_risks: stockRows.map((row) => ({
                variant_id: String(row.variant_id),
                product_id: String(row.product_id),
                product_name: row.product_name,
                image_url: row.image_url ?? undefined,
                sku: row.sku,
                size: row.size ?? undefined,
                color: row.color ?? undefined,
                stock: toInt(row.stock),
                low_stock_threshold: toInt(row.low_stock_threshold),
                severity: row.severity,
            })),
            top_products: topProductRows.map((row) => ({
                product_id: String(row.product_id),
                product_name: row.product_name,
                image_url: row.image_url ?? undefined,
                units_sold: toInt(row.units_sold),
                revenue: toNumber(row.revenue),
            })),
        };
    },
};
