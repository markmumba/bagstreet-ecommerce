import { describe, expect, test } from 'bun:test';
import { createProductSchema, imageColorsSchema, updateProductSchema } from './products.schema';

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

describe('photo colour tags', () => {
    test('a blank colour means every colour', () => {
        const parsed = imageColorsSchema.parse({ images: [{ id: '4', color: '  ' }, { id: 5, color: 'Black' }] });
        expect(parsed.images).toEqual([{ id: 4, color: null }, { id: 5, color: 'Black' }]);
    });

    test('rejects a made-up photo id', () => {
        expect(imageColorsSchema.safeParse({ images: [{ id: 0, color: 'Black' }] }).success).toBe(false);
    });
});

describe('changing the category', () => {
    test('is optional and accepts the id as text', () => {
        expect(updateProductSchema.parse({ name: 'Bag' }).category_id).toBeUndefined();
        expect(updateProductSchema.parse({ category_id: '7' }).category_id).toBe(7);
    });

    test('rejects an empty or invalid category', () => {
        for (const category_id of ['', 0, 'shoes', null]) {
            expect(updateProductSchema.safeParse({ category_id }).success).toBe(false);
        }
    });
});
