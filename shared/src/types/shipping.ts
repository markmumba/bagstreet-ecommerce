export interface ShippingLocationResponse {
    id: string;
    name: string;
    price: number;
    is_active: boolean;
    /** Collected from the shop: checkout asks for no delivery address. */
    is_pickup: boolean;
    created_at: string;
    updated_at: string;
}

export interface ShippingLocationRequest {
    name: string;
    price: number;
    is_active?: boolean;
    is_pickup?: boolean;
}
