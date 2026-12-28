/**
 * How long after a refresh token is used a second use still counts as the same browser (two tabs
 * loading at once both send the cookie) rather than a stolen copy.
 */
export const REFRESH_REUSE_GRACE_SECONDS = 30;

/** What the database knows about a presented refresh token, judged against the clock in SQL. */
export interface RefreshTokenState {
    expired: boolean;
    used: boolean;
    /** Used within the last REFRESH_REUSE_GRACE_SECONDS. */
    recentlyUsed: boolean;
    /** Its reply was lost, and another token was issued in its place. */
    superseded: boolean;
    /** It was swapped for another, and no replacement has ever been used. */
    replacementUnused: boolean;
}

/**
 * - `rotate`: first use. Mark it used and issue the next token.
 * - `concurrent`: a second use moments after the first, e.g. two tabs. Issue a token, keep it used.
 * - `lost_reply`: a used token presented again later, whose replacement nobody ever used: the reply
 *   with the replacement got lost on the way. Issue another and supersede the lost one. If this was
 *   a thief instead, the real browser presents the superseded token next, and that is `reuse`.
 * - `reuse`: a used token presented again after its replacement was used, or a superseded one.
 *   Two hold a copy: sign out every session.
 * - `invalid`: unknown or expired. Refuse.
 */
export type RefreshVerdict = 'rotate' | 'concurrent' | 'lost_reply' | 'reuse' | 'invalid';

export function judgeRefreshToken(token: RefreshTokenState | undefined): RefreshVerdict {
    if (!token || token.expired) return 'invalid';
    if (token.superseded) return 'reuse';
    if (!token.used) return 'rotate';
    if (token.recentlyUsed) return 'concurrent';
    return token.replacementUnused ? 'lost_reply' : 'reuse';
}
