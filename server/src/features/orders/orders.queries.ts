import { sql } from '../../lib/db';
import { assertRecoveryCheckoutUnpaid, attachRecoveryOrder } from '../cart-recovery/recovery.queries';
import { toJsonbParam } from '../../lib/json-column';
import { LEDGER_DIRECTION, ORDER_SOURCE, ORDER_STATUS, ORDERS_TO_SEND, PAYMENT_STATUS, LEGAL_POLICIES } from 'shared/dist';
import type { GiftVoucherDeliverTo, Order, OrderSource, OrderStatus, PaymentStatus, ShippingAddress } from 'shared/dist';
import { randomBytes } from 'node:crypto';
import { TooManyRequestsError } from '../../lib/errors';
import { orderLimitViolation, type CustomerOrderCounts } from './order-limits';
import type { OrderAgreementSnapshot } from '../compliance/order-agreement';
import { PAYMENT_ATTEMPT_STATUS } from '../payments/attempt-status';
import { LEDGER_ENTRY } from '../payments/order-balance';

export interface OrderRow extends Omit<Order, 'id' | 'created_at' | 'updated_at'> {
    id: number;
    public_id: string;
    order_number: string;
    user_id: number | null;
    order_source: OrderSource;
    payment_status: PaymentStatus;
    /** The gift voucher paying part or all of the total, and how much it pays (0 when none). */
    voucher_id: number | null;
    voucher_amount: string;
    voucher_last4: string | null;
    created_at: string;
    updated_at: string;
}

export const ORDER_SORT_FIELDS = ['date', 'total', 'order', 'customer'] as const;
export interface OrderSort { by: typeof ORDER_SORT_FIELDS[number]; dir: 'asc' | 'desc' }

export interface OrderItemRow {
    id: number;
    order_id: number;
    product_id: number;
    product_slug: string | null;
    product_name: string;
    variant_id: number | null;
    variant_sku: string | null;
    variant_size: string | null;
    variant_color: string | null;
    quantity: number;
    unit_price: string;
    subtotal: string;
    created_at: string;
    image_url: string | null;
}

function generateOrderNumber() {
    return `BS-${randomBytes(4).toString('hex').toUpperCase()}`;
}

async function uniqueOrderNumber(tx: typeof sql): Promise<string> {
    for (let attempt = 0; attempt < 8; attempt += 1) {
        const candidate = generateOrderNumber();
        const [existing] = await tx<{ id: number }[]>`
            SELECT id FROM orders WHERE order_number = ${candidate} LIMIT 1
        `;
        if (!existing) return candidate;
    }
    throw new Error('Failed to generate unique order number');
}

/**
 * Serialises checkouts for the same phone/email (transaction-scoped advisory locks, always taken in
 * the same order) and rejects the order if the customer is over their limits. Running inside the
 * order transaction means simultaneous requests can't all slip past the count.
 */
async function enforceCustomerOrderLimits(tx: typeof sql, phone: string, email: string | null) {
    const normalisedEmail = email?.trim().toLowerCase() || null;
    await tx`SELECT pg_advisory_xact_lock(hashtext(${'order-limit:phone:' + phone}))`;
    if (normalisedEmail) {
        await tx`SELECT pg_advisory_xact_lock(hashtext(${'order-limit:email:' + normalisedEmail}))`;
    }

    const [counts] = await tx<CustomerOrderCounts[]>`
        SELECT
            count(*) FILTER (
                WHERE status = ${ORDER_STATUS.PENDING} AND payment_status <> ${PAYMENT_STATUS.PAID}
            )::int AS "openUnpaid",
            count(*) FILTER (WHERE created_at > now() - interval '1 hour')::int AS "lastHour"
        FROM orders
        WHERE order_source IN (${ORDER_SOURCE.ONLINE}, ${ORDER_SOURCE.GIFT_VOUCHER})
          AND (customer_phone = ${phone} OR (${normalisedEmail}::text IS NOT NULL AND lower(customer_email) = ${normalisedEmail}))
    `;
    const violation = orderLimitViolation(counts ?? { openUnpaid: 0, lastHour: 0 });
    if (violation) throw new TooManyRequestsError(violation);
}

/** Everything about a new order except its state, which the Order lifecycle decides. */
export interface OrderDraft {
    userId: number | null;
    items: {
        variant_id: number;
        product_id: number;
        quantity: number;
        unit_price: number;
        variant_sku: string;
        variant_size: string | null;
        variant_color: string | null;
    }[];
    totalAmount: number;
    shippingAddress: ShippingAddress;
    shippingLocationId: number | null;
    shippingCost: number;
    notes?: string;
    discountCode: string | null;
    discountAmount: number;
    /** A gift voucher paying part or all of the total (held by the Order lifecycle when created). */
    voucher?: { id: number; amount: number; last4: string } | null;
    /** A gift voucher being bought (order source GIFT_VOUCHER): issued once the order is paid. */
    giftVoucherPurchase?: {
        amount: number;
        deliverTo: GiftVoucherDeliverTo;
        recipientName: string | null;
        recipientEmail: string | null;
        message: string | null;
    };
    customerName: string;
    customerPhone: string;
    customerEmail: string | null;
    orderSource?: OrderSource;
    recoverySessionHash?: string;
    recoverySourceOrderId?: number;
    policyAcceptance?: { accepted: true; version: string };
    /** Online checkout only: enforce per-customer order limits (see order-limits.ts). */
    customerLimits?: { phone: string; email: string | null };
    /** A walk-in sale's own key, so sending it twice records it once (see createWalkInSale). */
    sale?: { key: string; fingerprint: string };
    /** A walk-in sale's payment, recorded at the counter. */
    payment?: {
        provider: string;
        providerReference?: string | null;
        merchantReference: string;
        paymentMethod?: string | null;
        amount: number;
        currency: string;
        rawPayload?: unknown;
    };
}

export const ordersQueries = {
    /** One page of orders, sorted across all of them (not just the page): newest first by default. */
    findAll: async (
        page: number, limit: number, status: string | null, paymentStatus: string | null,
        sort: OrderSort = { by: 'date', dir: 'desc' },
    ): Promise<OrderRow[]> => {
        const offset = (page - 1) * limit;
        const { by, dir } = sort;
        return await sql<OrderRow[]>`
            SELECT * FROM orders
            WHERE (${status}::text IS NULL OR status = ${status}::text
                   OR (${status}::text = ${ORDERS_TO_SEND} AND payment_status = ${PAYMENT_STATUS.PAID}
                       AND status IN (${ORDER_STATUS.CONFIRMED}, ${ORDER_STATUS.PROCESSING})))
              AND (${paymentStatus}::text IS NULL OR payment_status = ${paymentStatus}::text)
            ORDER BY
                CASE WHEN ${by} = 'total' AND ${dir} = 'asc' THEN total_amount END ASC,
                CASE WHEN ${by} = 'total' AND ${dir} = 'desc' THEN total_amount END DESC,
                CASE WHEN ${by} = 'order' AND ${dir} = 'asc' THEN order_number END ASC,
                CASE WHEN ${by} = 'order' AND ${dir} = 'desc' THEN order_number END DESC,
                CASE WHEN ${by} = 'customer' AND ${dir} = 'asc' THEN lower(customer_name) END ASC,
                CASE WHEN ${by} = 'customer' AND ${dir} = 'desc' THEN lower(customer_name) END DESC,
                CASE WHEN ${by} = 'date' AND ${dir} = 'asc' THEN created_at END ASC,
                created_at DESC, id DESC
            LIMIT ${limit} OFFSET ${offset}
        `;
    },

    countAll: async (status: string | null, paymentStatus: string | null): Promise<number> => {
        const [result] = await sql<[{ count: string }]>`
            SELECT COUNT(*) as count FROM orders
            WHERE (${status}::text IS NULL OR status = ${status}::text
                   OR (${status}::text = ${ORDERS_TO_SEND} AND payment_status = ${PAYMENT_STATUS.PAID}
                       AND status IN (${ORDER_STATUS.CONFIRMED}, ${ORDER_STATUS.PROCESSING})))
              AND (${paymentStatus}::text IS NULL OR payment_status = ${paymentStatus}::text)
        `;
        return parseInt(result.count, 10);
    },

    findByUserId: async (userId: number, page: number, limit: number, status: string | null, paymentStatus: string | null): Promise<OrderRow[]> => {
        const offset = (page - 1) * limit;
        return await sql<OrderRow[]>`
            SELECT * FROM orders
            WHERE user_id = ${userId}
              AND (${status}::text IS NULL OR status = ${status}::text)
              AND (${paymentStatus}::text IS NULL OR payment_status = ${paymentStatus}::text)
            ORDER BY created_at DESC
            LIMIT ${limit} OFFSET ${offset}
        `;
    },

    countByUserId: async (userId: number, status: string | null, paymentStatus: string | null): Promise<number> => {
        const [result] = await sql<[{ count: string }]>`
            SELECT COUNT(*) as count FROM orders
            WHERE user_id = ${userId}
              AND (${status}::text IS NULL OR status = ${status}::text)
              AND (${paymentStatus}::text IS NULL OR payment_status = ${paymentStatus}::text)
        `;
        return parseInt(result.count, 10);
    },

    findById: async (id: number): Promise<OrderRow | undefined> => {
        const [order] = await sql<OrderRow[]>`SELECT * FROM orders WHERE id = ${id}`;
        return order;
    },

    findByReference: async (reference: string): Promise<OrderRow | undefined> => {
        const ref = reference.trim();
        if (/^\d+$/.test(ref)) {
            return ordersQueries.findById(Number(ref));
        }

        const [order] = await sql<OrderRow[]>`
            SELECT * FROM orders
            WHERE public_id::text = ${ref}
               OR order_number = ${ref.toUpperCase()}
            LIMIT 1
        `;
        return order;
    },

    /** The order a shop sale already made, if it was sent before. */
    findBySaleKey: async (key: string): Promise<(OrderRow & { sale_fingerprint: string }) | undefined> => {
        const [order] = await sql<(OrderRow & { sale_fingerprint: string })[]>`SELECT * FROM orders WHERE sale_key = ${key}`;
        return order;
    },

    /** The order's lines; a gift voucher purchase shows the voucher as its one line. */
    findItemsByOrderId: async (orderId: number): Promise<OrderItemRow[]> => {
        return await sql<OrderItemRow[]>`
            SELECT oi.id, oi.order_id, oi.product_id, oi.variant_id, oi.variant_sku, oi.variant_size, oi.variant_color,
                   oi.quantity, oi.unit_price, oi.subtotal, oi.created_at, p.name AS product_name, p.slug AS product_slug,
                   COALESCE(p.image_url, (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id
                                          ORDER BY pi.is_primary DESC, pi.position LIMIT 1)) AS image_url
            FROM order_items oi
            JOIN products p ON p.id = oi.product_id
            WHERE oi.order_id = ${orderId}
            UNION ALL
            SELECT 0 AS id, g.order_id, NULL AS product_id, NULL AS variant_id, NULL AS variant_sku, NULL AS variant_size,
                   NULL AS variant_color, 1 AS quantity, g.amount AS unit_price, g.amount AS subtotal, g.created_at,
                   'Gift voucher' || COALESCE(' for ' || g.recipient_name, '') AS product_name, NULL AS product_slug,
                   NULL AS image_url
            FROM gift_voucher_orders g
            WHERE g.order_id = ${orderId}
        `;
    },
    findProductInOrders: async (productId:number):Promise<boolean> => {
        interface QueryResult {
            is_in_order: boolean;
        }

        const result = await sql<QueryResult[]>`
            SELECT EXISTS (
                SELECT 1
                FROM order_items
                WHERE product_id = ${productId}
            ) AS is_in_order;
        `;
        return result[0]?.is_in_order ?? false;
    },

    /**
     * Stores a new order: the row in its starting state, its items, and the intake records that go with
     * it (policy acceptance, cart-recovery link, a walk-in's payment record). Only the Order lifecycle
     * calls this (`createOrder`): it decides the starting state, and in `applyEffects` takes the stock,
     * claims the discount and records any payment, all in this transaction.
     */
    insertOrder: async (
        draft: OrderDraft,
        start: { status: OrderStatus; payment: PaymentStatus },
        applyEffects: (tx: typeof sql, order: OrderRow, paymentTransactionId: number | null) => Promise<void>,
    ): Promise<OrderRow> => {
        const { userId, items, shippingAddress, customerEmail } = draft;
        return await sql.begin(async (tx: typeof sql) => {
            // Serialise account erasure with checkout so an already-authenticated request cannot recreate account data.
            if (userId != null) {
                const [active] = await tx`SELECT id FROM users WHERE id = ${userId} AND is_active = true FOR UPDATE`;
                if (!active) throw new Error('Active customer account not found');
            }
            if (draft.recoverySourceOrderId) {
                await assertRecoveryCheckoutUnpaid(tx, draft.recoverySourceOrderId);
            }
            if (draft.customerLimits) {
                await enforceCustomerOrderLimits(tx, draft.customerLimits.phone, draft.customerLimits.email);
            }
            const orderNumber = await uniqueOrderNumber(tx);
            const paidAt = start.payment === PAYMENT_STATUS.PAID ? new Date().toISOString() : null;

            const [order] = await tx<OrderRow[]>`
                INSERT INTO orders(
                    user_id, order_number, total_amount, shipping_address, shipping_location_id, shipping_cost,
                    notes, discount_code, discount_amount, customer_name, customer_phone, customer_email,
                    status, payment_status, order_source, paid_at, voucher_id, voucher_amount, voucher_last4, delivered_at,
                    sale_key, sale_fingerprint
                )
                VALUES (
                    ${userId}, ${orderNumber}, ${draft.totalAmount}, ${toJsonbParam(shippingAddress)}::jsonb,
                    ${draft.shippingLocationId}, ${draft.shippingCost}, ${draft.notes ?? null},
                    ${draft.discountCode}, ${draft.discountAmount}, ${draft.customerName}, ${draft.customerPhone}, ${customerEmail},
                    ${start.status}, ${start.payment}, ${draft.orderSource ?? ORDER_SOURCE.ONLINE}, ${paidAt},
                    ${draft.voucher?.id ?? null}, ${draft.voucher?.amount ?? 0}, ${draft.voucher?.last4 ?? null},
                    ${start.status === ORDER_STATUS.DELIVERED ? new Date().toISOString() : null},
                    ${draft.sale?.key ?? null}, ${draft.sale?.fingerprint ?? null}
                )
                RETURNING *
            `;
            if (!order) throw new Error('Failed to create order');

            if (draft.giftVoucherPurchase) {
                const purchase = draft.giftVoucherPurchase;
                await tx`
                    INSERT INTO gift_voucher_orders (order_id, amount, deliver_to, recipient_name, recipient_email, message)
                    VALUES (${order.id}, ${purchase.amount}, ${purchase.deliverTo}, ${purchase.recipientName}, ${purchase.recipientEmail}, ${purchase.message})
                `;
            }

            for (const item of items) {
                const subtotal = item.unit_price * item.quantity;
                await tx`
                    INSERT INTO order_items(order_id, product_id, variant_id, variant_sku, variant_size, variant_color, quantity, unit_price, subtotal)
                    VALUES (
                        ${order.id}, ${item.product_id}, ${item.variant_id},
                        ${item.variant_sku}, ${item.variant_size ?? null}, ${item.variant_color ?? null},
                        ${item.quantity}, ${item.unit_price}, ${subtotal}
                    )
                `;
            }

            if (draft.policyAcceptance) {
                const names = items.length ? await tx<{ id: number; name: string }[]>`SELECT id, name FROM products WHERE id IN ${tx(items.map(item => item.product_id))}` : [];
                const snapshot: OrderAgreementSnapshot = { policies: LEGAL_POLICIES, order: {
                    number: order.order_number, submitted_at: new Date(order.created_at).toISOString(), customer: draft.customerName, email: customerEmail,
                    address: { ...shippingAddress }, notes: draft.notes ?? null, total: draft.totalAmount, shipping: draft.shippingCost, discount: draft.discountAmount,
                    items: items.map(item => ({ name: names.find(product => Number(product.id) === item.product_id)?.name ?? item.variant_sku,
                        sku: item.variant_sku, size: item.variant_size, color: item.variant_color, quantity: item.quantity, unit_price: item.unit_price })),
                } };
                await tx`INSERT INTO order_policy_acceptances(order_id, policy_version, policy_snapshot)
                    VALUES (${order.id}, ${draft.policyAcceptance.version}, ${toJsonbParam(snapshot)}::jsonb)`;
            }

            if (draft.recoverySessionHash && customerEmail) {
                await attachRecoveryOrder(tx, draft.recoverySessionHash, customerEmail, Number(order.id));
            }

            let paymentTransactionId: number | null = null;
            if (draft.payment) {
                const [paymentTransaction] = await tx<{ id: number }[]>`
                    INSERT INTO payment_transactions(
                        order_id, provider, provider_reference, merchant_reference, checkout_url, amount, currency,
                        status, payment_method, confirmation_code, result_desc, raw_payload
                    )
                    VALUES (
                        ${order.id}, ${draft.payment.provider}, ${draft.payment.providerReference ?? null},
                        ${draft.payment.merchantReference}, ${null}, ${draft.payment.amount}, ${draft.payment.currency},
                        ${PAYMENT_ATTEMPT_STATUS.COMPLETED}, ${draft.payment.paymentMethod ?? null},
                        ${draft.payment.providerReference ?? draft.payment.merchantReference},
                        ${'Payment recorded at checkout counter'}, ${toJsonbParam(draft.payment.rawPayload)}::jsonb
                    )
                    ON CONFLICT (provider, merchant_reference) DO UPDATE
                    SET status = EXCLUDED.status, payment_method = EXCLUDED.payment_method,
                        confirmation_code = EXCLUDED.confirmation_code, raw_payload = EXCLUDED.raw_payload
                    RETURNING id
                `;
                paymentTransactionId = paymentTransaction ? Number(paymentTransaction.id) : null;
            }

            await applyEffects(tx, order, paymentTransactionId);
            return order;
        }) as unknown as OrderRow;
    },

    /** Online orders still unpaid after the payment window. */
    findExpiredUnpaid: async (createdBefore: Date, limit = 50): Promise<{ id: number; created_at: string }[]> => {
        return await sql<{ id: number; created_at: string }[]>`
            SELECT id, created_at FROM orders
            WHERE status = ${ORDER_STATUS.PENDING}
              AND payment_status IN (${PAYMENT_STATUS.UNPAID}, ${PAYMENT_STATUS.FAILED})
              -- Paid online: goods orders and gift voucher purchases (walk-ins are paid at the counter).
              AND order_source IN (${ORDER_SOURCE.ONLINE}, ${ORDER_SOURCE.GIFT_VOUCHER})
              AND created_at < ${createdBefore.toISOString()}
              -- Money already received (e.g. underpaid, held for review): staff resolve it, not the timer.
              AND NOT EXISTS (
                  SELECT 1 FROM payment_ledger_entries ple
                  WHERE ple.order_id = orders.id AND ple.entry_type = ${LEDGER_ENTRY.PAYMENT_CAPTURED}
              )
            ORDER BY created_at ASC
            LIMIT ${limit}
        `;
    },

    getStats: async (): Promise<{ dailyRevenue: { date: string; revenue: number }[]; statusCounts: { status: string; count: number }[] }> => {
        const daily = await sql<{ date: string; revenue: string }[]>`
            SELECT
                TO_CHAR((created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi')::date, 'YYYY-MM-DD') AS date,
                COALESCE(SUM(CASE WHEN direction = ${LEDGER_DIRECTION.CREDIT} THEN amount ELSE -amount END), 0) AS revenue
            FROM payment_ledger_entries
            WHERE entry_type IN ${sql([LEDGER_ENTRY.PAYMENT_CAPTURED, LEDGER_ENTRY.REFUND_ISSUED, LEDGER_ENTRY.PAYMENT_REVERSED])}
              AND created_at >= NOW() - INTERVAL '30 days'
            GROUP BY (created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi')::date
            ORDER BY (created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Nairobi')::date ASC
        `;

        const statusRows = await sql<{ status: string; count: string }[]>`
            SELECT status, COUNT(*) AS count FROM orders GROUP BY status
        `;

        return {
            dailyRevenue: daily.map((r) => ({ date: r.date, revenue: parseFloat(r.revenue) })),
            statusCounts: statusRows.map((r) => ({ status: r.status, count: parseInt(r.count, 10) })),
        };
    },
};
