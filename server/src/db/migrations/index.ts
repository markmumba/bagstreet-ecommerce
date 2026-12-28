import { initialSchemaMigration } from './001_initial_schema';
import { paymentProviderRecordsMigration } from './002_payment_provider_records';
import { orderPaidAtMigration } from './003_order_paid_at';
import { auditLedgerIdempotencyMigration } from './004_audit_ledger_idempotency';
import { publicIdentifiersMigration } from './005_public_identifiers';
import { walkInSalesMigration } from './006_walk_in_sales';
import { unwrapJsonbStringsMigration } from './007_unwrap_jsonb_strings';
import { emailOutboxMigration } from './008_email_outbox';
import { cartRecoveryMigration } from './009_cart_recovery';
import { cartRecoveryOwnerMigration } from './010_cart_recovery_owner';
import { paymentStatusHeldReversedMigration } from './011_payment_status_held_reversed';
import { complianceControlsMigration } from './012_compliance_controls';
import { discountRequiresAccountMigration } from './013_discount_requires_account';
import { orderDispatchedAtMigration } from './014_order_dispatched_at';
import { refreshTokenReuseMigration } from './015_refresh_token_reuse';
import { giftVouchersMigration } from './016_gift_vouchers';
import { giftVoucherOrdersMigration } from './017_gift_voucher_orders';
import { productReviewsMigration } from './018_product_reviews';
import { recommendationsMigration } from './019_recommendations';
import { paystackReconciliationMigration } from './020_paystack_reconciliation';
import { unwrapProviderFeeMetadataMigration } from './021_unwrap_provider_fee_metadata';
import { userDeactivatedAtMigration } from './022_user_deactivated_at';
import { shippingLocationPickupMigration } from './023_shipping_location_pickup';
import { productImageColorMigration } from './024_product_image_color';
import { pushSubscriptionsMigration } from './025_push_subscriptions';
import { walkInSaleKeyMigration } from './026_walk_in_sale_key';
import { refreshTokenLostReplyMigration } from './027_refresh_token_lost_reply';
import type { Migration } from './types';

export const migrations: Migration[] = [
    initialSchemaMigration,
    paymentProviderRecordsMigration,
    orderPaidAtMigration,
    auditLedgerIdempotencyMigration,
    publicIdentifiersMigration,
    walkInSalesMigration,
    unwrapJsonbStringsMigration,
    emailOutboxMigration,
    cartRecoveryMigration,
    cartRecoveryOwnerMigration,
    paymentStatusHeldReversedMigration,
    complianceControlsMigration,
    discountRequiresAccountMigration,
    orderDispatchedAtMigration,
    refreshTokenReuseMigration,
    giftVouchersMigration,
    giftVoucherOrdersMigration,
    productReviewsMigration,
    recommendationsMigration,
    paystackReconciliationMigration,
    unwrapProviderFeeMetadataMigration,
    userDeactivatedAtMigration,
    shippingLocationPickupMigration,
    productImageColorMigration,
    pushSubscriptionsMigration,
    walkInSaleKeyMigration,
    refreshTokenLostReplyMigration,
];
