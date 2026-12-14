import type { Migration } from './types';

/**
 * A delivery area can be "collect from the shop": checkout then asks for no street address, and
 * the order's address is the pick-up point. Existing free areas named like a pick-up are marked.
 */
export const shippingLocationPickupMigration: Migration = {
    id: '023',
    name: 'shipping_location_pickup',
    async up(sql) {
        await sql`ALTER TABLE shipping_locations ADD COLUMN IF NOT EXISTS is_pickup BOOLEAN NOT NULL DEFAULT false`;
        await sql`
            UPDATE shipping_locations SET is_pickup = true
            WHERE price = 0 AND (name ILIKE '%pick-up%' OR name ILIKE '%pick up%' OR name ILIKE '%pickup%')
        `;
    },
};
