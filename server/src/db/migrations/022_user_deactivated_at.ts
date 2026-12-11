import type { Migration } from './types';

/**
 * `is_active = false` meant two things: "signed up, hasn't set a password yet" and "switched off
 * by staff (or erased)". Registering again re-sends a setup link to the first kind, which also
 * worked for the second, letting a deactivated customer switch their own account back on.
 * `deactivated_at` marks the second kind; nothing but staff reactivation clears it.
 *
 * Backfill: an inactive account that once used an invite or reset link had a password, so it was
 * switched off rather than never set up. Inactive accounts with no such trace stay as pending setup.
 */
export const userDeactivatedAtMigration: Migration = {
    id: '022',
    name: 'user_deactivated_at',
    async up(sql) {
        await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ`;
        await sql`
            UPDATE users u SET deactivated_at = u.updated_at
            WHERE u.is_active = false AND u.deactivated_at IS NULL
              AND (EXISTS (SELECT 1 FROM user_invitations i WHERE i.user_id = u.id AND i.used_at IS NOT NULL)
                OR EXISTS (SELECT 1 FROM password_reset_tokens r WHERE r.user_id = u.id AND r.used_at IS NOT NULL)
                OR u.email LIKE 'deleted-%@example.invalid')
        `;
    },
};
