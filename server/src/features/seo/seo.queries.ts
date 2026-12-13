import { sql } from '@server/lib/db';
import type { FeedProduct } from './seo.render';

// Each query aggregates a product's image URLs joined by a newline (chr(10); no URL contains
// one) rather than as JSON, which bun:sql would hand back as a string. See lib/json-column.ts.
const splitImages = (joined: string | null) => (joined ? joined.split('\n').filter(Boolean) : []);

export const seoQueries = {
    sitemapProducts: async () => {
        const rows = await sql<{ slug: string; updated_at: Date; images: string | null }[]>`
            SELECT p.slug, p.updated_at, (
                SELECT string_agg(pi.url, chr(10) ORDER BY pi.is_primary DESC, pi.position, pi.id)
                FROM product_images pi WHERE pi.product_id = p.id
            ) AS images
            FROM products p
            WHERE p.is_active = true AND p.slug <> ''
            ORDER BY p.id
        `;
        return rows.map((row) => ({ ...row, images: splitImages(row.images) }));
    },

    sitemapCategories: async () => {
        return await sql<{ slug: string; updated_at: Date }[]>`
            SELECT slug, updated_at FROM categories ORDER BY parent_id NULLS FIRST, name
        `;
    },

    feedProducts: async (): Promise<FeedProduct[]> => {
        const rows = await sql<(Omit<FeedProduct, 'images'> & { images: string | null })[]>`
            SELECT p.id, p.slug, p.name, p.description, p.price, p.sale_price, p.sale_ends_at,
                   c.name AS category_name, parent.name AS parent_category_name,
                   (
                SELECT string_agg(pi.url, chr(10) ORDER BY pi.is_primary DESC, pi.position, pi.id)
                FROM product_images pi WHERE pi.product_id = p.id
            ) AS images,
                   EXISTS (
                       SELECT 1 FROM product_variants v
                       WHERE v.product_id = p.id AND v.is_active = true AND v.stock > 0
                   ) AS in_stock
            FROM products p
            JOIN categories c ON c.id = p.category_id
            LEFT JOIN categories parent ON parent.id = c.parent_id
            WHERE p.is_active = true
            ORDER BY p.id
        `;
        return rows.map((row) => ({ ...row, images: splitImages(row.images) }));
    },

    /** An active product by slug, or by number for old links. */
    previewProduct: async (ref: string) => {
        const id = /^\d+$/.test(ref) ? parseInt(ref, 10) : null;
        const [row] = await sql<{
            slug: string; name: string; description: string | null; price: string;
            sale_price: string | null; sale_ends_at: Date | null; images: string | null; in_stock: boolean;
        }[]>`
            SELECT p.slug, p.name, p.description, p.price, p.sale_price, p.sale_ends_at,
                   (
                SELECT string_agg(pi.url, chr(10) ORDER BY pi.is_primary DESC, pi.position, pi.id)
                FROM product_images pi WHERE pi.product_id = p.id
            ) AS images,
                   EXISTS (
                       SELECT 1 FROM product_variants v
                       WHERE v.product_id = p.id AND v.is_active = true AND v.stock > 0
                   ) AS in_stock
            FROM products p
            WHERE p.is_active = true AND (p.slug = ${ref} OR p.id = ${id})
        `;
        return row ? { ...row, images: splitImages(row.images) } : undefined;
    },

    /** A category by slug, with the newest photo from it or its subcategories. */
    previewCategory: async (slug: string) => {
        const [row] = await sql<{ name: string; slug: string; description: string | null; image: string | null }[]>`
            SELECT c.name, c.slug, c.description,
                   (
                       SELECT p.image_url FROM products p
                       JOIN categories pc ON pc.id = p.category_id
                       WHERE p.is_active = true AND p.image_url IS NOT NULL AND p.image_url <> ''
                         AND (pc.id = c.id OR pc.parent_id = c.id)
                       ORDER BY p.created_at DESC
                       LIMIT 1
                   ) AS image
            FROM categories c
            WHERE c.slug = ${slug}
        `;
        return row;
    },
};
