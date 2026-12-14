import { describe, expect, test } from 'bun:test';
import { createProductSchema, updateProductSchema } from './products.schema';

const base = { category_id: 1, name: 'Quilted bucket bag', price: 12000, is_active: true };

describe('product description limit', () => {
    test('accepts the 1000 characters the admin form allows', () => {
        const description = 'a'.repeat(1000);
        expect(createProductSchema.safeParse({ ...base, description }).success).toBe(true);
        expect(updateProductSchema.safeParse({ description }).success).toBe(true);
    });

    test('rejects longer descriptions with a readable message', () => {
        const result = createProductSchema.safeParse({ ...base, description: 'a'.repeat(1001) });
        expect(result.success).toBe(false);
        expect(result.error?.errors[0]?.message).toBe('Description must be 1000 characters or fewer');
    });
});
