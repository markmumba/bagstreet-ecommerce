import { describe, expect, test } from 'bun:test';
import { kes } from './money';

describe('kes', () => {
    test('whole amounts have no cents', () => expect(kes(3900)).toBe('KES 3,900'));
    test('cents show when there are some', () => expect(kes(1250.5)).toBe('KES 1,250.50'));
    test('zeros inside the amount stay', () => expect(kes(100000)).toBe('KES 100,000'));
});
