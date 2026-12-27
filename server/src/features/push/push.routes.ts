import { Hono } from 'hono';
import { USER_ROLE } from 'shared/dist';
import type { AppEnv } from '@server/lib/hono';
import { requireAuth, requireRole } from '../../middleware/auth.middleware';
import { pushHandlers } from './push.handlers';

const pushRoutes = new Hono<AppEnv>();
pushRoutes.use('*', requireAuth, requireRole(USER_ROLE.ADMIN, USER_ROLE.MANAGER));

pushRoutes.get('/key', pushHandlers.key);
pushRoutes.post('/subscriptions', pushHandlers.subscribe);
pushRoutes.delete('/subscriptions', pushHandlers.unsubscribe);
pushRoutes.post('/subscriptions/check', pushHandlers.check);
pushRoutes.post('/test', pushHandlers.test);

export default pushRoutes;
