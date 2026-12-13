import type { Context } from 'hono';
import { env } from '@server/config/env';
import { saleIsActive } from '@server/lib/pricing';
import { log } from '@server/lib/log';
import { settingsQueries } from '../settings/settings.queries';
import { seoQueries } from './seo.queries';
import { absoluteUrl, buildMerchantFeed, buildSitemap, renderPreviewPage, summarise, type PreviewMeta } from './seo.render';

const SITE_NAME = 'Bagstreet';
const DEFAULT_TITLE = 'Bagstreet - Luxury Handbags & Accessories';
const DEFAULT_DESCRIPTION = 'Shop curated luxury handbags, shoes, and cashmere scarves from Bagstreet.';

/** Public pages worth listing besides products and categories. Keep in step with storefront routes. */
const STATIC_PATHS = ['/', '/shop', '/gift-vouchers', '/delivery', '/returns', '/contact', '/privacy', '/terms'];

// Crawlers fetch these files rarely but can burst; a few minutes' staleness doesn't matter.
const FILE_TTL_MS = 5 * 60 * 1000;
const fileCache = new Map<string, { body: string; expires: number }>();

async function cached(key: string, build: () => Promise<string>): Promise<string> {
    const hit = fileCache.get(key);
    if (hit && hit.expires > Date.now()) return hit.body;
    const body = await build();
    fileCache.set(key, { body, expires: Date.now() + FILE_TTL_MS });
    return body;
}

const xml = (c: Context, body: string) =>
    c.body(body, 200, {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
    });

/**
 * Which storefront page a preview is for. Caddy sends the original path in X-Original-Path
 * (see deploy/Caddyfile); ?path= is for trying it by hand.
 */
function requestedPath(c: Context): string {
    const raw = c.req.header('x-original-path') ?? c.req.query('path') ?? '/';
    return raw.startsWith('/') ? (raw.split('?')[0] ?? '/') : '/';
}

async function previewFor(path: string): Promise<PreviewMeta> {
    const site = env.STOREFRONT_URL;
    const segments = path.split('/').filter(Boolean).map((part) => {
        try { return decodeURIComponent(part); } catch { return part; }
    });

    if (segments[0] === 'products' && segments[1]) {
        const product = await seoQueries.previewProduct(segments[1]);
        if (product) {
            const onSale = saleIsActive(product) && parseFloat(product.sale_price!) < parseFloat(product.price);
            return {
                siteName: SITE_NAME,
                title: product.name,
                description: summarise(product.description) || `Shop ${product.name} at ${SITE_NAME}.`,
                url: absoluteUrl(site, `/products/${product.slug}`),
                image: product.images[0] ?? null,
                imageAlt: product.name,
                type: 'product',
                price: { amount: onSale ? product.sale_price! : product.price, currency: env.CURRENCY },
                availability: product.in_stock ? 'instock' : 'oos',
            };
        }
    }

    if (segments[0] === 'shop' && segments[1]) {
        const category = await seoQueries.previewCategory(segments[1]);
        if (category) {
            return {
                siteName: SITE_NAME,
                title: category.name,
                description: summarise(category.description) || `Shop ${category.name.toLowerCase()} at ${SITE_NAME}.`,
                url: absoluteUrl(site, `/shop/${category.slug}`),
                image: category.image,
                imageAlt: category.name,
            };
        }
    }

    // Home, the shop index, policy pages and anything unknown: the shop's own card.
    const hero = await settingsQueries.getStorefrontHero().catch(() => null);
    return {
        siteName: SITE_NAME,
        title: DEFAULT_TITLE,
        description: DEFAULT_DESCRIPTION,
        url: absoluteUrl(site, segments.length === 0 ? '/' : path),
        image: hero?.image_url ?? null,
        imageAlt: SITE_NAME,
    };
}

export const seoHandlers = {
    sitemap: async (c: Context) => {
        const body = await cached('sitemap', async () => {
            const [products, categories] = await Promise.all([seoQueries.sitemapProducts(), seoQueries.sitemapCategories()]);
            return buildSitemap(env.STOREFRONT_URL, [
                ...STATIC_PATHS.map((path) => ({ path })),
                ...categories.map((category) => ({ path: `/shop/${category.slug}`, lastModified: category.updated_at })),
                ...products.map((product) => ({
                    path: `/products/${product.slug}`,
                    lastModified: product.updated_at,
                    images: product.images,
                })),
            ]);
        });
        return xml(c, body);
    },

    merchantFeed: async (c: Context) => {
        const body = await cached('merchant-feed', async () => buildMerchantFeed({
            siteUrl: env.STOREFRONT_URL,
            siteName: SITE_NAME,
            currency: env.CURRENCY,
            products: await seoQueries.feedProducts(),
        }));
        return xml(c, body);
    },

    preview: async (c: Context) => {
        const path = requestedPath(c);
        let meta: PreviewMeta;
        try {
            meta = await previewFor(path);
        } catch (error) {
            // A preview is never worth an error page: fall back to the shop's default card.
            log.warn('link preview lookup failed', { err: error, path });
            meta = { siteName: SITE_NAME, title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, url: absoluteUrl(env.STOREFRONT_URL, '/') };
        }
        return c.html(renderPreviewPage(meta), 200, { 'Cache-Control': 'public, max-age=300' });
    },
};
