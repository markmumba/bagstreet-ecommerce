import { describe, expect, test } from 'bun:test';
import { judgeRefreshToken, type RefreshTokenState } from './refresh-policy';

const token = (state: Partial<RefreshTokenState>): RefreshTokenState =>
    ({ expired: false, used: false, recentlyUsed: false, superseded: false, replacementUnused: false, ...state });

describe('judgeRefreshToken', () => {
    test('an unknown token is refused', () => {
        expect(judgeRefreshToken(undefined)).toBe('invalid');
    });

    test('an expired token is refused, used or not', () => {
        expect(judgeRefreshToken(token({ expired: true, used: false, recentlyUsed: false }))).toBe('invalid');
        expect(judgeRefreshToken(token({ expired: true, used: true, recentlyUsed: false }))).toBe('invalid');
    });

    test('first use rotates', () => {
        expect(judgeRefreshToken(token({ expired: false, used: false, recentlyUsed: false }))).toBe('rotate');
    });

    test('a second use moments later is the same browser (two tabs)', () => {
        expect(judgeRefreshToken(token({ expired: false, used: true, recentlyUsed: true }))).toBe('concurrent');
    });

    test('a used token presented again later is reuse', () => {
        expect(judgeRefreshToken(token({ expired: false, used: true, recentlyUsed: false }))).toBe('reuse');
    });

    test('a used token whose replacement was never used lost its reply', () => {
        expect(judgeRefreshToken(token({ used: true, replacementUnused: true }))).toBe('lost_reply');
    });

    test('a superseded token is always reuse', () => {
        expect(judgeRefreshToken(token({ superseded: true }))).toBe('reuse');
        expect(judgeRefreshToken(token({ superseded: true, used: true, recentlyUsed: true }))).toBe('reuse');
    });
});
