import { z } from "zod";

export const createProductSchema = z.object({
    category_id: z.coerce.number().int().positive('Category is required'),
    name: z.string().min(1,"Name is required").max(200,'Name must be 200 characters or fewer'),
    description: z.string().max(1000,'Description must be 1000 characters or fewer').optional().nullable(),
    price: z.coerce.number().min(0,'Price must be greater than 0'),
    stock: z.coerce.number().min(0,'Stock cannot be negative').optional().nullable(),
    image_file: z.instanceof(File).optional(),
    is_active: z.boolean().default(true),
});

export const updateProductSchema = z.object({
    category_id: z.coerce.number().int().positive('Choose a category').optional(),
    name: z.string().min(1,"Name is required").max(200,'Name must be 200 characters or fewer').optional(),
    description: z.string().max(1000,'Description must be 1000 characters or fewer').optional(),
    price: z.number().min(0,'Price must be greater than 0').optional(),
    sale_price: z.number().min(0).nullable().optional(),
    sale_ends_at: z.string().datetime().nullable().optional(),
    is_featured: z.boolean().optional(),
    is_active: z.boolean().optional(),
})

/** Body of PUT /api/products/:id/images/colors. A blank colour means the photo shows every colour. */
export const imageColorsSchema = z.object({
    images: z.array(z.object({
        id: z.coerce.number().int().positive(),
        color: z.string().trim().max(50, 'Colour must be 50 characters or fewer').nullable()
            .transform((value) => (value ? value : null)),
    })).max(50),
});
