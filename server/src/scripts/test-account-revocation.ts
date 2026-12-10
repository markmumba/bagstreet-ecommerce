/**
 * A deactivated account must stay deactivated: no old reset link, invite link or session may switch it
 * back on. Runs the real auth and user routes against disposable fixtures. Never sends email: links are
 * written straight to the database instead of going through forgot-password or invite.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import { sign } from 'hono/jwt';
import { password as bunPassword } from 'bun';
import { USER_ROLE } from 'shared/dist';
import { sql, closeDatabase } from '../lib/db';
import { env } from '../config/env';
import type { AppEnv } from '../lib/hono';
import { errorHandler } from '../middleware/error-handler';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import authRoutes from '../features/auth/auth.routes';
import userRoutes from '../features/users/user.routes';

if (env.NODE_ENV === 'production') throw new Error('Account revocation fixtures must not run in production');

const results: [string, boolean][] = [];
const check = (name: string, ok: boolean) => { results.push([name, ok]); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); };

const app = new Hono<AppEnv>();
app.onError(errorHandler);
app.route('/api/auth', authRoutes);
app.use('/api/users/*', requireAuth, requireRole(USER_ROLE.ADMIN));
app.route('/api/users', userRoutes);

const headers = { 'Content-Type': 'application/json', 'X-Bagstreet-App': 'admin', Origin: env.CORS_ORIGIN[0]! };
const hash = (raw: string) => createHash('sha256').update(raw).digest('hex');
const newPassword = () => `Test-only-${randomBytes(12).toString('hex')}`;
const userIds: number[] = [];

async function makeUser(role: string, isActive: boolean, pw = newPassword()) {
    const email = `zz-revoke-${randomUUID()}@example.invalid`;
    const [row] = await sql`
        INSERT INTO users(email, full_name, password_hash, role, is_active)
        VALUES (${email}, 'ZZ Revoke', ${await bunPassword.hash(pw)}, ${role}, ${isActive})
        RETURNING id
    `;
    const id = Number(row.id);
    userIds.push(id);
    return { id, email, password: pw };
}

async function accessToken(user: { id: number; email: string }, role: string) {
    const now = Math.floor(Date.now() / 1000);
    return sign({ sub: String(user.id), email: user.email, role, iat: now, exp: now + 300 }, env.JWT_SECRET, 'HS256');
}

async function resetLink(userId: number) {
    const raw = randomBytes(32).toString('hex');
    await sql`INSERT INTO password_reset_tokens(user_id, token_hash, expires_at) VALUES (${userId}, ${hash(raw)}, now() + interval '1 hour')`;
    return raw;
}

async function inviteLink(userId: number) {
    const raw = randomBytes(32).toString('hex');
    await sql`INSERT INTO user_invitations(user_id, token_hash, expires_at) VALUES (${userId}, ${hash(raw)}, now() + interval '7 days')`;
    return raw;
}

async function refreshSession(userId: number) {
    await sql`INSERT INTO refresh_tokens(user_id, token_hash, expires_at) VALUES (${userId}, ${hash(randomBytes(32).toString('hex'))}, now() + interval '7 days')`;
}

const isActive = async (id: number) => Boolean((await sql`SELECT is_active FROM users WHERE id = ${id}`)[0].is_active);
const count = async (table: 'refresh_tokens' | 'user_invitations' | 'password_reset_tokens', id: number) =>
    Number((await sql`SELECT count(*)::int AS n FROM ${sql(table)} WHERE user_id = ${id}`)[0].n);

const post = (path: string, body: unknown) => app.request(path, { method: 'POST', headers, body: JSON.stringify(body) });

try {
    const admin = await makeUser(USER_ROLE.ADMIN, true);
    const adminAuth = { ...headers, Authorization: `Bearer ${await accessToken(admin, USER_ROLE.ADMIN)}` };
    const deactivate = (id: number) => app.request(`/api/users/${id}`, {
        method: 'PATCH', headers: adminAuth, body: JSON.stringify({ is_active: false }),
    });

    // 1. A staff member asks for a reset link, then is dismissed before using it.
    const manager = await makeUser(USER_ROLE.MANAGER, true);
    const managerReset = await resetLink(manager.id);
    await refreshSession(manager.id);
    check('admin can deactivate a manager', (await deactivate(manager.id)).status === 200 && !await isActive(manager.id));
    check('deactivation deletes unused reset links', await count('password_reset_tokens', manager.id) === 0);
    check('deactivation signs out every session', await count('refresh_tokens', manager.id) === 0);
    const lateReset = await post('/api/auth/reset-password', { token: managerReset, password: newPassword() });
    check('a reset link sent before dismissal no longer works', lateReset.status === 400);
    check('the dismissed manager is still inactive', !await isActive(manager.id));

    // 2. Even a reset link that somehow exists for an inactive account must not switch it back on.
    const stray = await resetLink(manager.id);
    const strayReset = await post('/api/auth/reset-password', { token: stray, password: newPassword() });
    check('reset refuses an inactive account', strayReset.status === 400 && !await isActive(manager.id));

    // 3. An admin cancels a staff invite before it is accepted.
    const invitee = await makeUser(USER_ROLE.ADMIN, false);
    const invite = await inviteLink(invitee.id);
    check('cancelling a pending invite succeeds', (await deactivate(invitee.id)).status === 200);
    check('cancelling deletes the unused invite link', await count('user_invitations', invitee.id) === 0);
    const lateAccept = await post('/api/auth/accept-invite', { token: invite, password: newPassword() });
    check('a cancelled invite link no longer activates the account', lateAccept.status === 400 && !await isActive(invitee.id));

    // 4. The normal flows still work for active accounts.
    const active = await makeUser(USER_ROLE.MANAGER, true);
    const pw = newPassword();
    const goodReset = await post('/api/auth/reset-password', { token: await resetLink(active.id), password: pw });
    check('an active account can still reset its password', goodReset.status === 200 && await isActive(active.id));
    const login = await post('/api/auth/login', { email: active.email, password: pw });
    check('the new password signs in', login.status === 200);

    const profileChange = await app.request('/api/auth/profile', {
        method: 'PATCH',
        headers: { ...headers, Authorization: `Bearer ${await accessToken(active, USER_ROLE.MANAGER)}` },
        body: JSON.stringify({ current_password: pw, new_password: newPassword() }),
    });
    check('an active account can still change its password from the profile', profileChange.status === 200);

    const pending = await makeUser(USER_ROLE.MANAGER, false);
    const accept = await post('/api/auth/accept-invite', { token: await inviteLink(pending.id), password: newPassword() });
    check('an open invite still activates the account', accept.status === 200 && await isActive(pending.id));
} finally {
    if (userIds.length) {
        await sql`DELETE FROM audit_logs WHERE entity_type = 'user' AND entity_id IN ${sql(userIds.map(String))}`;
        await sql`DELETE FROM refresh_tokens WHERE user_id IN ${sql(userIds)}`;
        await sql`DELETE FROM user_invitations WHERE user_id IN ${sql(userIds)}`;
        await sql`DELETE FROM password_reset_tokens WHERE user_id IN ${sql(userIds)}`;
        await sql`DELETE FROM users WHERE id IN ${sql(userIds)}`;
    }
    await closeDatabase();
}

const failed = results.filter(([, ok]) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} account revocation checks passed`);
if (failed) process.exit(1);
