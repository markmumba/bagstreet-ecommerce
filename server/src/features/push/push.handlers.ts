import type { AppContext } from '@server/lib/hono';
import { getRequiredUser } from '@server/lib/hono';
import { success } from '@server/lib/response';
import { BadRequestError, ValidationError } from '@server/lib/errors';
import { pushPublicKey, sendPush } from '@server/services/web-push';
import { pushQueries } from './push.queries';
import { endpointSchema, subscriptionSchema } from './push.schema';

async function readEndpoint(c: AppContext): Promise<string> {
    const parsed = endpointSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) throw new ValidationError('Invalid device', parsed.error.errors);
    return parsed.data.endpoint;
}

export const pushHandlers = {
    /** Null when push is not set up on this server: the admin then hides the switch. */
    key: async (c: AppContext) => success(c, { public_key: pushPublicKey() }),

    subscribe: async (c: AppContext) => {
        if (!pushPublicKey()) throw new BadRequestError('Phone notifications are not set up on the server yet.');
        const parsed = subscriptionSchema.safeParse(await c.req.json().catch(() => null));
        if (!parsed.success) throw new ValidationError(parsed.error.errors[0]?.message ?? 'Invalid device', parsed.error.errors);
        await pushQueries.save(Number(getRequiredUser(c).sub), parsed.data);
        return success(c, null, 'Notifications are on for this device');
    },

    unsubscribe: async (c: AppContext) => {
        await pushQueries.removeOwn(Number(getRequiredUser(c).sub), await readEndpoint(c));
        return success(c, null, 'Notifications are off for this device');
    },

    /** Whether alerts for this person still reach this address. If not, the device gets a new one. */
    check: async (c: AppContext) => {
        const sub = await pushQueries.findOwn(Number(getRequiredUser(c).sub), await readEndpoint(c));
        return success(c, { active: sub !== undefined });
    },

    /** `sent: false`: the address no longer works, so the device should get a new one and try again. */
    test: async (c: AppContext) => {
        const sub = await pushQueries.findOwn(Number(getRequiredUser(c).sub), await readEndpoint(c));
        if (!pushPublicKey()) throw new BadRequestError('Phone notifications are not set up on the server yet.');
        if (!sub) return success(c, { sent: false });
        const result = await sendPush(sub, {
            title: 'Bagstreet notifications are on',
            body: 'New orders and payment problems will show up like this.',
            link: '/orders',
        });
        if (result === 'failed') throw new BadRequestError('The test could not be sent. Try again in a minute.');
        return success(c, { sent: result === 'sent' });
    },
};
