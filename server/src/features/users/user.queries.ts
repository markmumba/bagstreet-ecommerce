import { USER_ROLE, type User } from 'shared/dist';
import { sql } from '../../lib/db';

interface InvitationRow {
    id: number;
    user_id: number;
    token_hash: string;
    expires_at: Date;
    used_at: Date | null;
    created_at: Date;
}

export const UsersQueries = {
    findAll: async (
        page: number,
        limit: number,
        search: string,
        role: string | null,
        isActive: boolean | null
    ): Promise<User[]> => {
        const offset = (page - 1) * limit;
        const pattern = search.trim() !== '' ? `%${search.trim()}%` : null;
        return await sql<User[]>`
            SELECT id, email, full_name, role, is_active, created_at, updated_at FROM users
            WHERE (${pattern}::text IS NULL OR full_name ILIKE ${pattern}::text OR email ILIKE ${pattern}::text)
              AND (${role}::text IS NULL OR role = ${role}::text)
              AND (${isActive}::boolean IS NULL OR is_active = ${isActive}::boolean)
            ORDER BY created_at DESC
            LIMIT ${limit} OFFSET ${offset}
        `;
    },

    countAll: async (
        search: string,
        role: string | null,
        isActive: boolean | null
    ): Promise<number> => {
        const pattern = search.trim() !== '' ? `%${search.trim()}%` : null;
        const [result] = await sql<[{ count: string }]>`
            SELECT COUNT(*) as count FROM users
            WHERE (${pattern}::text IS NULL OR full_name ILIKE ${pattern}::text OR email ILIKE ${pattern}::text)
              AND (${role}::text IS NULL OR role = ${role}::text)
              AND (${isActive}::boolean IS NULL OR is_active = ${isActive}::boolean)
        `;
        return parseInt(result.count, 10);
    },

    findById: async (id: number): Promise<User | undefined> => {
        const [user] = await sql<User[]>`SELECT id, email, full_name, role, is_active, created_at, updated_at FROM users WHERE id = ${id}`;
        return user;
    },

    findByEmail: async (email: string): Promise<User | undefined> => {
        const [user] = await sql<User[]>`SELECT * FROM users WHERE email = ${email}`;
        return user;
    },

    findActiveAdmins: async (): Promise<User[]> => {
        return await sql<User[]>`
            SELECT id, email, full_name, role, is_active, created_at, updated_at
            FROM users
            WHERE role = ${USER_ROLE.ADMIN} AND is_active = true
            ORDER BY full_name ASC
        `;
    },

    findActiveOrderAlertRecipients: async (managerId: number | null): Promise<User[]> => {
        return await sql<User[]>`
            SELECT id, email, full_name, role, is_active, created_at, updated_at
            FROM users
            WHERE is_active = true
              AND (
                role = ${USER_ROLE.ADMIN}
                OR (${managerId}::int IS NOT NULL AND id = ${managerId}::int AND role = ${USER_ROLE.MANAGER})
              )
            ORDER BY role ASC, full_name ASC
        `;
    },

    create: async (data: {
        email: string;
        full_name: string;
        password_hash: string;
        role: string;
    }): Promise<User | undefined> => {
        const [user] = await sql<User[]>`
            INSERT INTO users(email, full_name, password_hash, role, is_active)
            VALUES (${data.email}, ${data.full_name}, ${data.password_hash}, ${data.role}, false)
            RETURNING id, email, full_name, role, is_active, created_at, updated_at
        `;
        return user;
    },

    update: async (id: number, data: { full_name?: string; role?: string; is_active?: boolean; deactivated_at?: Date | null }, db = sql): Promise<User | undefined> => {
        const [user] = await db<User[]>`
            UPDATE users SET ${sql(data)}, updated_at = CURRENT_TIMESTAMP
            WHERE id = ${id}
            RETURNING id, email, full_name, role, is_active, created_at, updated_at
        `;
        return user;
    },

    /**
     * Ends every way back into a deactivated account: signed-in sessions, and the unused invite and
     * password-reset links that would otherwise let the person set a password and switch it back on.
     */
    revokeAccess: async (userId: number, db = sql): Promise<void> => {
        await db`DELETE FROM refresh_tokens WHERE user_id = ${userId}`;
        await db`DELETE FROM user_invitations WHERE user_id = ${userId} AND used_at IS NULL`;
        await db`DELETE FROM password_reset_tokens WHERE user_id = ${userId} AND used_at IS NULL`;
        await db`DELETE FROM push_subscriptions WHERE user_id = ${userId}`;
    },

    /** Changes the password of an account that is still active. Never switches an account on. */
    setPasswordIfActive: async (userId: number, passwordHash: string, db = sql): Promise<User | undefined> => {
        const [user] = await db<User[]>`
            UPDATE users SET password_hash = ${passwordHash}, updated_at = CURRENT_TIMESTAMP
            WHERE id = ${userId} AND is_active = true
            RETURNING id, email, full_name, role, is_active, created_at, updated_at
        `;
        return user;
    },

    delete: async (id: number): Promise<void> => {
        await sql`DELETE FROM users WHERE id = ${id}`;
    },

    createInvitation: async (userId: number, tokenHash: string, expiresAt: Date): Promise<void> => {
        await sql`
            DELETE FROM user_invitations
            WHERE user_id = ${userId}
              AND used_at IS NULL
        `;
        await sql`
            INSERT INTO user_invitations(user_id, token_hash, expires_at)
            VALUES (${userId}, ${tokenHash}, ${expiresAt})
        `;
    },

    /** True when an unused invite / setup link was issued to this account within the last `seconds` (compared in the database's clock). */
    recentInvitationIssued: async (userId: number, seconds: number): Promise<boolean> => {
        const [row] = await sql<{ found: boolean }[]>`
            SELECT EXISTS(
                SELECT 1 FROM user_invitations
                WHERE user_id = ${userId} AND used_at IS NULL
                  AND created_at > CURRENT_TIMESTAMP - make_interval(secs => ${seconds})
            ) AS found
        `;
        return Boolean(row?.found);
    },

    findInvitationByTokenHash: async (hash: string): Promise<InvitationRow | undefined> => {
        const [row] = await sql<InvitationRow[]>`
            SELECT * FROM user_invitations
            WHERE token_hash = ${hash}
              AND expires_at > NOW()
              AND used_at IS NULL
        `;
        return row;
    },

    consumeInvitation: async (id: number): Promise<void> => {
        await sql`UPDATE user_invitations SET used_at = NOW() WHERE id = ${id}`;
    },

    activateWithPassword: async (userId: number, passwordHash: string): Promise<User | undefined> => {
        const [user] = await sql<User[]>`
            UPDATE users SET password_hash = ${passwordHash}, is_active = true, updated_at = CURRENT_TIMESTAMP
            WHERE id = ${userId} AND deactivated_at IS NULL
            RETURNING id, email, full_name, role, is_active, created_at, updated_at
        `;
        return user;
    },
};
