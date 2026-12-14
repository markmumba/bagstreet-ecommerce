import { describe, expect, test } from 'bun:test';
import { createOrderSchema, shippingAddressProblem } from './orders.schema';

describe('shippingAddressProblem', () => {
    const full = { address_line1: 'Moi Avenue 12', city: 'Nairobi', county: 'Nairobi County' };

    test('a delivery needs street, city and county', () => {
        expect(shippingAddressProblem(full, false)).toBeNull();
        expect(shippingAddressProblem({ ...full, address_line1: '  ' }, false)).toBe('Street address is required');
        expect(shippingAddressProblem({ ...full, city: '' }, false)).toBe('Town / city is required');
        expect(shippingAddressProblem({ ...full, county: '' }, false)).toBe('County is required');
        expect(shippingAddressProblem({ ...full, county: '', state: 'Nairobi' }, false)).toBeNull();
    });

    test('a store pick-up needs no address', () => {
        expect(shippingAddressProblem({}, true)).toBeNull();
    });
});

test('an address with only a name passes the schema (the delivery area decides what else is required)', () => {
    const parsed = createOrderSchema.safeParse({
        items: [{ variant_id: 1, quantity: 1 }],
        shipping_address: { full_name: 'Wanjiru Kamau' },
        shipping_location_id: 4,
        phone: '0712345678',
    });
    const addressErrors = parsed.success ? [] : parsed.error.errors.filter((e) => e.path[0] === 'shipping_address');
    expect(addressErrors).toEqual([]);
});
