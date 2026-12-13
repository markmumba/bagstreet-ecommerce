/**
 * Pure builders for what search engines and link-preview bots read: the sitemap, the Google
 * Merchant Center feed, and a small HTML page carrying a page's title, description and photo.
 * No database or env access here, so it is all unit-tested in seo.render.test.ts.
 */
import { saleIsActive } from '@server/lib/pricing';

// XML 1.0 forbids most control characters, even escaped; drop them so one bad description
// can't make Google reject the whole file.
// eslint-disable-next-line no-control-regex
const INVALID_XML_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

export function escapeXml(text: string): string {
    return text
        .replace(INVALID_XML_CHARS, '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

/** The same escaping is safe for HTML text and attribute values. */
export const escapeHtml = escapeXml;

/** Collapses whitespace and cuts at a word boundary, for meta descriptions. */
export function summarise(text: string | null | undefined, maxLength = 200): string {
    const flat = (text ?? '').replace(/\s+/g, ' ').trim();
    if (flat.length <= maxLength) return flat;
    const cut = flat.slice(0, maxLength - 1);
    const lastSpace = cut.lastIndexOf(' ');
    return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function absoluteUrl(siteUrl: string, path: string): string {
    return new URL(path, siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`).toString();
}

const isoDate = (value: string | Date) => new Date(value).toISOString().slice(0, 10);

// ---------------------------------------------------------------------------------------------
// Sitemap

export interface SitemapEntry {
    path: string;
    lastModified?: string | Date | null;
    images?: string[];
}

export function buildSitemap(siteUrl: string, entries: SitemapEntry[]): string {
    const urls = entries.map((entry) => {
        const lines = [`    <loc>${escapeXml(absoluteUrl(siteUrl, entry.path))}</loc>`];
        if (entry.lastModified) lines.push(`    <lastmod>${isoDate(entry.lastModified)}</lastmod>`);
        for (const image of (entry.images ?? []).slice(0, 10)) {
            lines.push(`    <image:image><image:loc>${escapeXml(image)}</image:loc></image:image>`);
        }
        return `  <url>\n${lines.join('\n')}\n  </url>`;
    });
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
        ...urls,
        '</urlset>',
        '',
    ].join('\n');
}

// ---------------------------------------------------------------------------------------------
// Google Merchant Center feed (RSS 2.0 with the g: namespace)

export interface FeedProduct {
    id: string | number;
    slug: string;
    name: string;
    description: string | null;
    price: string | number;
    sale_price: string | number | null;
    sale_ends_at: string | Date | null;
    /** Primary image first. */
    images: string[];
    category_name: string;
    parent_category_name: string | null;
    in_stock: boolean;
}

const money = (value: string | number, currency: string) =>
    `${(typeof value === 'number' ? value : parseFloat(value)).toFixed(2)} ${currency}`;

/**
 * One item per product. Products without a photo are left out: Google rejects items without
 * image_link, and a rejected item only adds noise to the Merchant Center diagnostics.
 */
export function buildMerchantFeed(options: {
    siteUrl: string;
    siteName: string;
    currency: string;
    products: FeedProduct[];
    now?: number;
}): string {
    const { siteUrl, siteName, currency, products, now = Date.now() } = options;
    const items = products
        .filter((product) => product.images.length > 0 && product.slug)
        .map((product) => {
            const productType = product.parent_category_name
                ? `${product.parent_category_name} > ${product.category_name}`
                : product.category_name;
            const onSale = saleIsActive(product, now)
                && parseFloat(String(product.sale_price)) < parseFloat(String(product.price));
            const fields: [string, string][] = [
                ['g:id', String(product.id)],
                ['g:title', summarise(product.name, 150)],
                ['g:description', summarise(product.description || product.name, 5000)],
                ['g:link', absoluteUrl(siteUrl, `/products/${product.slug}`)],
                ['g:image_link', product.images[0]!],
                ...product.images.slice(1, 11).map((url): [string, string] => ['g:additional_image_link', url]),
                ['g:availability', product.in_stock ? 'in_stock' : 'out_of_stock'],
                ['g:price', money(product.price, currency)],
                ...(onSale ? [['g:sale_price', money(product.sale_price!, currency)] as [string, string]] : []),
                ['g:condition', 'new'],
                ['g:product_type', productType],
                // No GTINs or brand codes in the catalogue yet.
                ['g:identifier_exists', 'no'],
            ];
            const body = fields.map(([tag, value]) => `      <${tag}>${escapeXml(value)}</${tag}>`).join('\n');
            return `    <item>\n${body}\n    </item>`;
        });

    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
        '  <channel>',
        `    <title>${escapeXml(siteName)}</title>`,
        `    <link>${escapeXml(absoluteUrl(siteUrl, '/'))}</link>`,
        `    <description>${escapeXml(`${siteName} product feed`)}</description>`,
        ...items,
        '  </channel>',
        '</rss>',
        '',
    ].join('\n');
}

// ---------------------------------------------------------------------------------------------
// Link-preview page

export interface PreviewMeta {
    siteName: string;
    title: string;
    description: string;
    /** Absolute canonical URL of the page being shared. */
    url: string;
    image?: string | null;
    imageAlt?: string | null;
    type?: 'website' | 'product';
    price?: { amount: string | number; currency: string } | null;
    availability?: 'instock' | 'oos' | null;
}

/**
 * The page WhatsApp, Facebook, X and similar crawlers get instead of the app. They don't run
 * JavaScript, so without this every shared link shows the default title and no photo.
 * Search engines that render JavaScript (Google, Bing) get the normal app.
 */
export function renderPreviewPage(meta: PreviewMeta): string {
    const fullTitle = meta.title.includes(meta.siteName) ? meta.title : `${meta.title} - ${meta.siteName}`;
    const tags: string[] = [
        `<title>${escapeHtml(fullTitle)}</title>`,
        `<meta name="description" content="${escapeHtml(meta.description)}">`,
        `<link rel="canonical" href="${escapeHtml(meta.url)}">`,
        `<meta property="og:site_name" content="${escapeHtml(meta.siteName)}">`,
        `<meta property="og:type" content="${meta.type === 'product' ? 'product' : 'website'}">`,
        `<meta property="og:title" content="${escapeHtml(fullTitle)}">`,
        `<meta property="og:description" content="${escapeHtml(meta.description)}">`,
        `<meta property="og:url" content="${escapeHtml(meta.url)}">`,
        `<meta name="twitter:card" content="${meta.image ? 'summary_large_image' : 'summary'}">`,
        `<meta name="twitter:title" content="${escapeHtml(fullTitle)}">`,
        `<meta name="twitter:description" content="${escapeHtml(meta.description)}">`,
    ];
    if (meta.image) {
        tags.push(
            `<meta property="og:image" content="${escapeHtml(meta.image)}">`,
            `<meta name="twitter:image" content="${escapeHtml(meta.image)}">`,
        );
        if (meta.imageAlt) tags.push(`<meta property="og:image:alt" content="${escapeHtml(meta.imageAlt)}">`);
    }
    if (meta.price) {
        const amount = (typeof meta.price.amount === 'number' ? meta.price.amount : parseFloat(meta.price.amount)).toFixed(2);
        tags.push(
            `<meta property="product:price:amount" content="${amount}">`,
            `<meta property="product:price:currency" content="${escapeHtml(meta.price.currency)}">`,
        );
    }
    if (meta.availability) tags.push(`<meta property="product:availability" content="${meta.availability}">`);

    const image = meta.image ? `\n<img src="${escapeHtml(meta.image)}" alt="${escapeHtml(meta.imageAlt ?? meta.title)}">` : '';
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
${tags.join('\n')}
</head>
<body>
<h1>${escapeHtml(meta.title)}</h1>
<p>${escapeHtml(meta.description)}</p>${image}
<p><a href="${escapeHtml(meta.url)}">${escapeHtml(meta.url)}</a></p>
</body>
</html>
`;
}
