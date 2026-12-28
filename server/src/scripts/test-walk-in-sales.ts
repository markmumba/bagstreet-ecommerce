/** A shop sale sent twice is recorded once, through the real route. Disposable fixtures only. */
import { randomBytes, randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import { password as bunPassword } from 'bun';
import { USER_ROLE, WALK_IN_PAYMENT_METHOD } from 'shared/dist';
import { sql, closeDatabase } from '../lib/db';
import { env } from '../config/env';
import type { AppEnv } from '../lib/hono';
import { errorHandler } from '../middleware/error-handler';
import authRoutes from '../features/auth/auth.routes';
import ordersRoutes from '../features/orders/orders.routes';

if (env.NODE_ENV === 'production') throw new Error('Sale fixtures must not run in production');

const tag = randomUUID().slice(0, 8);
const email = `zz-sale-${tag}@example.invalid`;
const password = `Test-only-${randomBytes(12).toString('hex')}`;
let failed = 0;
const check = (name: string, ok: boolean, detail?: unknown) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` - ${JSON.stringify(detail)}`}`); };

const app = new Hono<AppEnv>();
app.onError(errorHandler);
app.route('/api/auth', authRoutes);
app.route('/api/orders', ordersRoutes);
const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-Bagstreet-App': 'admin', Origin: env.CORS_ORIGIN[0]! };

const [user] = await sql`INSERT INTO users(email, full_name, password_hash, role, is_active) VALUES (${email}, 'ZZ Sale', ${await bunPassword.hash(password)}, ${USER_ROLE.ADMIN}, true) RETURNING id`;
const [category] = await sql`INSERT INTO categories(name, slug, description) VALUES (${`ZZ ${tag}`}, ${`zz-${tag}`}, '') RETURNING id`;
const [product] = await sql`INSERT INTO products(category_id, sku, name, slug, description, price, stock, image_url, is_active) VALUES (${category.id}, ${`ZZ-${tag}`}, 'ZZ Sale', ${`zz-sale-${tag}`}, '', 1000, 0, '', true) RETURNING id`;
// Never low on stock, so no alert reaches staff.
const [variant] = await sql`INSERT INTO product_variants(product_id, sku, stock, low_stock_threshold, is_active) VALUES (${product.id}, ${`ZZ-V-${tag}`}, 20, 0, true) RETURNING id`;
const stock = async () => Number((await sql`SELECT stock FROM product_variants WHERE id = ${variant.id}`)[0].stock);
const sales = async () => Number((await sql`SELECT count(DISTINCT order_id)::int AS n FROM order_items WHERE variant_id = ${variant.id}`)[0].n);

try {
    const login: any = await (await app.request('/api/auth/login', { method: 'POST', headers, body: JSON.stringify({ email, password }) })).json();
    const sell = async (idempotency_key?: string, quantity = 1) => {
        const res = await app.request('/api/orders/walk-in', {
            method: 'POST', headers: { ...headers, Authorization: `Bearer ${login.data.access_token}` },
            body: JSON.stringify({ idempotency_key, items: [{ variant_id: Number(variant.id), quantity }], payment_method: WALK_IN_PAYMENT_METHOD.CASH }),
        });
        const body: any = await res.json();
        return { status: res.status, id: body.data?.id, message: body.message };
    };

    const key = randomUUID();
    const first = await sell(key);
    const again = await sell(key);
    check('sending a sale again returns the same order', first.status === 201 && again.status === 200 && again.id === first.id, { first, again });
    check('and takes the stock once', (await stock()) === 19 && (await sales()) === 1, [await stock(), await sales()]);

    const changed = await sell(key, 2);
    check('a sale changed after it was recorded is refused', changed.status === 409 && (await stock()) === 19, changed);

    const together = randomUUID();
    const both = await Promise.all([sell(together), sell(together), sell(together)]);
    check('copies arriving together make one order', new Set(both.map((sale) => sale.id)).size === 1 && both[0]!.id && (await stock()) === 18, both);

    const [a, b] = [await sell(), await sell()];
    check('sales without a key (older admin pages) still work', a.status === 201 && b.status === 201 && a.id !== b.id, [a, b]);
} finally {
    const ids = (await sql`SELECT DISTINCT order_id FROM order_items WHERE variant_id = ${variant.id}`).map((row: any) => Number(row.order_id));
    if (ids.length) {
        await sql`DELETE FROM audit_logs WHERE entity_type = 'order' AND entity_id IN ${sql(ids.map(String))}`;
        await sql`DELETE FROM payment_ledger_entries WHERE order_id IN ${sql(ids)}`;
        await sql`DELETE FROM payment_transactions WHERE order_id IN ${sql(ids)}`;
        await sql`DELETE FROM orders WHERE id IN ${sql(ids)}`;
    }
    await sql`DELETE FROM inventory_movements WHERE variant_id = ${variant.id}`;
    await sql`DELETE FROM products WHERE id = ${product.id}`;
    await sql`DELETE FROM categories WHERE id = ${category.id}`;
    await sql`DELETE FROM audit_logs WHERE user_id = ${user.id}`.catch(() => {});
    await sql`DELETE FROM users WHERE id = ${user.id}`;
    await closeDatabase();
}
process.exit(failed ? 1 : 0);
