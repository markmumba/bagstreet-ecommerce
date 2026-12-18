import type { Migration } from './types';

/**
 * A photo can show one colour of the product (e.g. the Black bag). Picking that colour on the
 * product page shows its photos; photos with no colour show for every colour.
 */
export const productImageColorMigration: Migration = {
    id: '024',
    name: 'product_image_color',
    async up(sql) {
        await sql`ALTER TABLE product_images ADD COLUMN IF NOT EXISTS color VARCHAR(50)`;
    },
};
