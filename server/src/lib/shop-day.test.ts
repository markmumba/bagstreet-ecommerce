import { expect, test } from 'bun:test';
import { shopDay } from './shop-day';

test('a new day starts at midnight in Nairobi, not at 3am', () => {
    expect(shopDay(0, new Date('2026-12-27T20:59:59Z'))).toEqual({ date: '2026-12-27', start: '2026-12-26T21:00:00.000Z' });
    expect(shopDay(0, new Date('2026-12-27T21:00:00Z'))).toEqual({ date: '2026-12-28', start: '2026-12-27T21:00:00.000Z' });
});

test('counts days back across a month end', () => {
    expect(shopDay(29, new Date('2026-12-28T09:00:00Z')).date).toBe('2026-11-29');
});
