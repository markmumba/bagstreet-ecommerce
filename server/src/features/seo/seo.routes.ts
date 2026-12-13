import { Hono } from 'hono';
import type { AppEnv } from '@server/lib/hono';
import { seoHandlers } from './seo.handlers';

/**
 * Mounted at /seo, outside /api. Caddy serves these on the shop's own domain:
 * /sitemap.xml, /merchant-feed.xml, and the preview page for link-preview bots.
 */
const seoRoutes = new Hono<AppEnv>();

seoRoutes.get('/sitemap.xml', seoHandlers.sitemap);
seoRoutes.get('/merchant-feed.xml', seoHandlers.merchantFeed);
seoRoutes.get('/preview', seoHandlers.preview);

export default seoRoutes;
