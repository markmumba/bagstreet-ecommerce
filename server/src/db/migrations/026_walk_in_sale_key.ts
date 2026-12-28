import type { Migration } from './types';

/**
 * A shop sale can be sent twice: the connection drops before the answer arrives and staff try again.
 * The admin gives each sale its own key, so the second one finds the order the first one made.
 * The fingerprint tells a retry of the same sale from one that was changed in between.
 */
export const walkInSaleKeyMigration: Migration = {
    id: '026',
    name: 'walk_in_sale_key',
    async up(sql) {
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS sale_key TEXT`;
        await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS sale_fingerprint TEXT`;
        await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_sale_key ON orders(sale_key) WHERE sale_key IS NOT NULL`;
    },
};
