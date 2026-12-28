import type { Migration } from './types';

/**
 * On a weak connection the reply with a browser's next refresh token can get lost, and it comes back
 * with the old one. Each token now knows which one it replaced (parent_id), so that can be told apart
 * from a stolen copy. The lost one is marked superseded_at: nobody should ever present it.
 */
export const refreshTokenLostReplyMigration: Migration = {
    id: '027',
    name: 'refresh_token_lost_reply',
    async up(sql) {
        await sql`ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS parent_id INTEGER REFERENCES refresh_tokens(id) ON DELETE SET NULL`;
        await sql`ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS superseded_at TIMESTAMP`;
        await sql`CREATE INDEX IF NOT EXISTS idx_refresh_tokens_parent ON refresh_tokens(parent_id)`;
    },
};
