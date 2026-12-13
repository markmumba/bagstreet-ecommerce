import { describe, expect, test } from 'bun:test';
import { buildMerchantFeed, buildSitemap, escapeXml, renderPreviewPage, summarise, type FeedProduct } from './seo.render';

const SITE = 'https://shop.example';

describe('escapeXml', () => {
    test('escapes markup and drops characters XML forbids', () => {
        expect(escapeXml(`<a href="x">Tom & Jerry's</a>\u0001`)).toBe('&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&apos;s&lt;/a&gt;');
    });
});

describe('summarise', () => {
    test('collapses whitespace', () => {
        expect(summarise('  Soft\n\n leather   tote ')).toBe('Soft leather tote');
    });
    test('cuts long text at a word boundary', () => {
        const text = 'word '.repeat(100);
        const result = summarise(text, 50);
        expect(result.length).toBeLessThanOrEqual(50);
        expect(result.endsWith('word…')).toBe(true);
    });
    test('handles null', () => {
        expect(summarise(null)).toBe('');
    });
});

describe('buildSitemap', () => {
    test('lists absolute URLs with dates and images', () => {
        const xml = buildSitemap(SITE, [
            { path: '/' },
            { path: '/products/brown-tote', lastModified: new Date('2026-12-01T10:00:00Z'), images: ['https://img.example/a.webp?x=1&y=2'] },
        ]);
        expect(xml).toContain('<loc>https://shop.example/</loc>');
        expect(xml).toContain('<loc>https://shop.example/products/brown-tote</loc>');
        expect(xml).toContain('<lastmod>2026-12-01</lastmod>');
        expect(xml).toContain('<image:loc>https://img.example/a.webp?x=1&amp;y=2</image:loc>');
        expect(xml.match(/<url>/g)).toHaveLength(2);
    });
});

describe('buildMerchantFeed', () => {
    const base: FeedProduct = {
        id: 7,
        slug: 'brown-tote',
        name: 'Brown Tote',
        description: 'Soft <b>leather</b>',
        price: '4500.00',
        sale_price: null,
        sale_ends_at: null,
        images: ['https://img.example/1.webp', 'https://img.example/2.webp'],
        category_name: 'Totes',
        parent_category_name: 'Bags',
        in_stock: true,
    };
    const feed = (products: FeedProduct[], now = Date.parse('2026-12-13T00:00:00Z')) =>
        buildMerchantFeed({ siteUrl: SITE, siteName: 'Shop', currency: 'KES', products, now });

    test('writes the required fields', () => {
        const xml = feed([base]);
        expect(xml).toContain('<g:id>7</g:id>');
        expect(xml).toContain('<g:link>https://shop.example/products/brown-tote</g:link>');
        expect(xml).toContain('<g:image_link>https://img.example/1.webp</g:image_link>');
        expect(xml).toContain('<g:additional_image_link>https://img.example/2.webp</g:additional_image_link>');
        expect(xml).toContain('<g:price>4500.00 KES</g:price>');
        expect(xml).toContain('<g:availability>in_stock</g:availability>');
        expect(xml).toContain('<g:product_type>Bags &gt; Totes</g:product_type>');
        expect(xml).toContain('<g:description>Soft &lt;b&gt;leather&lt;/b&gt;</g:description>');
        expect(xml).not.toContain('g:sale_price');
    });

    test('adds an active sale price, ignores an expired one', () => {
        expect(feed([{ ...base, sale_price: '3999', sale_ends_at: '2026-12-31T00:00:00Z' }])).toContain('<g:sale_price>3999.00 KES</g:sale_price>');
        expect(feed([{ ...base, sale_price: '3999', sale_ends_at: '2026-12-01T00:00:00Z' }])).not.toContain('g:sale_price');
    });

    test('marks sold-out products and skips ones without photos', () => {
        const xml = feed([{ ...base, in_stock: false }, { ...base, id: 8, images: [] }]);
        expect(xml).toContain('<g:availability>out_of_stock</g:availability>');
        expect(xml).not.toContain('<g:id>8</g:id>');
    });

    test('falls back to the name when there is no description', () => {
        expect(feed([{ ...base, description: null }])).toContain('<g:description>Brown Tote</g:description>');
    });
});

describe('renderPreviewPage', () => {
    test('carries Open Graph tags for a product', () => {
        const html = renderPreviewPage({
            siteName: 'Bagstreet',
            title: 'Brown "Tote"',
            description: 'Soft leather',
            url: 'https://shop.example/products/brown-tote',
            image: 'https://img.example/1.webp',
            type: 'product',
            price: { amount: '4500', currency: 'KES' },
            availability: 'instock',
        });
        expect(html).toContain('<title>Brown &quot;Tote&quot; - Bagstreet</title>');
        expect(html).toContain('<meta property="og:type" content="product">');
        expect(html).toContain('<meta property="og:image" content="https://img.example/1.webp">');
        expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
        expect(html).toContain('<meta property="product:price:amount" content="4500.00">');
        expect(html).toContain('<link rel="canonical" href="https://shop.example/products/brown-tote">');
    });

    test('cannot be broken out of by page text', () => {
        const html = renderPreviewPage({
            siteName: 'Bagstreet',
            title: '"><script>alert(1)</script>',
            description: 'x',
            url: 'https://shop.example/',
        });
        expect(html).not.toContain('<script>');
        expect(html).toContain('<meta name="twitter:card" content="summary">');
    });

    test('does not repeat the site name', () => {
        expect(renderPreviewPage({ siteName: 'Bagstreet', title: 'Bagstreet - Luxury', description: '', url: SITE }))
            .toContain('<title>Bagstreet - Luxury</title>');
    });
});
