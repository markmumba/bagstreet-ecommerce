import { z } from 'zod';
import { ORDER_STATUS, WALK_IN_PAYMENT_METHOD, POLICY_VERSION } from 'shared/dist';

const shippingAddressSchema = z.object({
    full_name: z.string().trim().min(2).max(200),
    email: z.string().trim().email().optional(),
    // Street, city and county are checked once the delivery area is known (see
    // `shippingAddressProblem`): a store pick-up needs none of them.
    address_line1: z.string().trim().max(200).optional().default(''),
    address_line2: z.string().max(200).optional(),
    city: z.string().trim().max(100).optional().default(''),
    state: z.string().trim().max(100).optional(),
    county: z.string().trim().max(100).optional(),
    postal_code: z.string().trim().max(20).optional().default(''),
    country: z.string().trim().min(2).max(100).optional().default('Kenya'),
    phone: z.string().trim().max(20).optional(),
});

/** Why a delivery address is incomplete, or null. Pick-ups are collected from the shop: no address. */
export function shippingAddressProblem(
    address: { address_line1?: string; city?: string; state?: string; county?: string },
    isPickup: boolean,
): string | null {
    if (isPickup) return null;
    if (!address.address_line1?.trim()) return 'Street address is required';
    if (!address.city?.trim()) return 'Town / city is required';
    if (!address.state?.trim() && !address.county?.trim()) return 'County is required';
    return null;
}

export const createOrderSchema = z.object({
    policy_acceptance: z.object({ accepted: z.literal(true), version: z.literal(POLICY_VERSION) }),
    items: z
        .array(
            z.object({
                variant_id: z.number().int().positive(),
                quantity: z.number().int().positive('Quantity must be at least 1'),
            })
        )
        .min(1, 'Order must have at least one item'),
    shipping_address: shippingAddressSchema,
    shipping_location_id: z.number().int().positive(),
    phone: z.string().min(9).max(15),
    email: z.string().trim().email().optional(),
    discount_code: z.string().max(50).optional(),
    voucher_code: z.string().trim().max(40).optional(),
    notes: z.string().max(500).optional(),
});

export const updateOrderStatusSchema = z.object({
    status: z.enum([
        ORDER_STATUS.CONFIRMED,
        ORDER_STATUS.SHIPPED,
        ORDER_STATUS.DELIVERED,
        ORDER_STATUS.CANCELLED,
        ORDER_STATUS.REFUNDED,
    ]),
    reason: z.string().trim().max(500).optional(),
});

export const writeOffSchema = z.object({
    note: z.string().trim().min(3, 'Say why it is being written off').max(1000),
});

export const createWalkInSaleSchema = z.object({
    // Optional: an admin page opened before this existed doesn't send one.
    idempotency_key: z.string().min(8).max(100).optional(),
    items: z
        .array(
            z.object({
                variant_id: z.number().int().positive(),
                quantity: z.number().int().positive('Quantity must be at least 1'),
            })
        )
        .min(1, 'Sale must have at least one item'),
    payment_method: z.enum([
        WALK_IN_PAYMENT_METHOD.CASH,
        WALK_IN_PAYMENT_METHOD.CARD,
        WALK_IN_PAYMENT_METHOD.BANK_TRANSFER,
        WALK_IN_PAYMENT_METHOD.MPESA,
        WALK_IN_PAYMENT_METHOD.OTHER,
    ]),
    customer_name: z.string().trim().max(100).optional(),
    customer_phone: z.string().trim().max(20).optional(),
    customer_email: z
        .union([z.string().trim().email(), z.literal('')])
        .optional()
        .transform((value) => value || undefined),
    notes: z.string().trim().max(500).optional(),
    voucher_code: z.string().trim().max(40).optional(),
});
