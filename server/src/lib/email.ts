import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { escapeHtml, renderEmailTemplate, type EmailTemplateName } from './template';
import { formatEmailMoney, orderTotalLines, renderOrderItems, renderOrderTotals, type EmailOrderItem, type OrderEmailTotals } from './email-format';
import type { RecoveryEmail } from '../features/cart-recovery/recovery.delivery';
import { recoveryAvailability, renderRecoveryItems } from './recovery-email-format';

async function createTransporter() {
    return nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
}

function emailDeliveryConfigured() {
    if (env.EMAIL_PROVIDER === 'resend') return Boolean(env.RESEND_API_KEY);
    return Boolean(env.SMTP_USER && env.SMTP_PASS);
}

async function sendWithSmtp(to: string, subject: string, html: string, text: string) {
    const transporter = await createTransporter();
    await transporter.sendMail({ from: env.EMAIL_FROM, to, subject, html, text });
}

async function sendWithResend(to: string, subject: string, html: string, text: string) {
    if (!env.RESEND_API_KEY) return;

    const response = await fetch(env.RESEND_API_URL, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            from: env.EMAIL_FROM,
            to: [to],
            subject,
            html,
            text,
        }),
    });

    if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`Resend email failed with ${response.status}: ${body.slice(0, 500)}`);
    }

    if (env.NODE_ENV !== 'production') {
        const data = await response.json().catch(() => null) as { id?: string } | null;
        console.log(`[email] Resend accepted ${subject} for ${to}${data?.id ? ` (${data.id})` : ''}`);
    }
}

async function send(to: string, subject: string, html: string, text: string) {
    if (!emailDeliveryConfigured()) return;
    const plainText = `${text}\n\nBagStreet\nWhatsApp: https://wa.me/254748096887\nEmail: bagstreetke@gmail.com\nImenti House, Bemack Exhibition, 1st Floor, Shop M2, Nairobi`;
    if (env.EMAIL_PROVIDER === 'resend') {
        await sendWithResend(to, subject, html, plainText);
        return;
    }
    await sendWithSmtp(to, subject, html, plainText);
}

function renderEmail(name: EmailTemplateName, vars: Record<string, string>, trustedHtml: Record<string, string> = {}) {
    return renderEmailTemplate(name, {
        year: String(new Date().getFullYear()),
        storefrontUrl: env.STOREFRONT_URL,
        ...vars,
    }, trustedHtml);
}

function buildAdminUrl(pathname: string, searchParams?: Record<string, string | number | undefined>) {
    const url = new URL(pathname, env.CLIENT_URL);
    for (const [key, value] of Object.entries(searchParams ?? {})) {
        if (value != null && value !== '') url.searchParams.set(key, String(value));
    }
    return url.toString();
}


export async function sendInviteEmail(to: string, name: string, inviteUrl: string) {
    if (!emailDeliveryConfigured()) {
        console.log(`[DEV] Invite for ${name} <${to}>`);
        console.log(`[DEV] ${inviteUrl}`);
        return;
    }
    const html = await renderEmail('invite', {
        title: "You've been invited to BagStreet",
        preheader: 'Join the team. Set your password to activate your staff account.',
        name,
        inviteUrl,
    });
    const text = `Hi ${name},\n\nYou've been invited to join the BagStreet team. Set your password to activate your staff account:\n${inviteUrl}\n\nThis invitation expires in 7 days and can be used once. If you weren't expecting it, you can safely ignore this email.`;
    await send(to, `You've been invited to Bagstreet`, html, text);
}

export async function sendCustomerAccountSetupEmail(to: string, name: string, setupUrl: string) {
    if (env.NODE_ENV !== 'production') {
        console.log(`[DEV] Customer account setup for ${name} <${to}>`);
        console.log(`[DEV] ${setupUrl}`);
    }

    if (!emailDeliveryConfigured()) return;

    const html = await renderEmail('customer-account-setup', {
        title: 'Set up your BagStreet account',
        preheader: 'Your account is one step away. Choose a password to get started.',
        name,
        setupUrl,
    });
    const text = `Hi ${name},\n\nChoose a password to activate your BagStreet account:\n${setupUrl}\n\nThis secure link expires in 24 hours and can be used once. You can still shop without an account. If you didn't request this account, ignore this email; it won't be activated.`;
    await send(to, `Set up your Bagstreet account`, html, text);
}

export async function sendOrderAgreementEmail(to: string, orderRef: string, agreement: string) {
    if (!emailDeliveryConfigured()) {
        console.log(`[DEV] Order agreement queued for ${orderRef}; configure email delivery before launch.`);
        return;
    }
    const html = await renderEmail('order-agreement', {
        title: `Your submitted order ${orderRef}`, preheader: 'Keep a copy of your order details and accepted policies. Payment confirmation follows separately.',
        orderRef, agreement,
    });
    await send(to, `Your BagStreet order ${orderRef} - agreement copy`, html, agreement);
}


export async function sendOrderConfirmationEmail(
    to: string,
    name: string,
    orderId: number,
    items: EmailOrderItem[],
    totalAmount: number,
    shippingAddress: { full_name: string; address_line1: string; city: string; county?: string; state?: string; is_pickup?: boolean },
    confirmReceivedUrl: string,
    providedOrderRef?: string,
    totals: OrderEmailTotals = {},
) {
    const orderRef = providedOrderRef ?? `#${String(orderId).padStart(6, '0').toUpperCase()}`;
    const totalLines = orderTotalLines(items, totalAmount, totals);
    // Jobs queued before the breakdown existed only know the total.
    const totalNote = totals.shipping == null ? 'Includes delivery and any applied discounts.' : '';

    const shippingRegion = shippingAddress.county ?? shippingAddress.state;
    const pickup = shippingAddress.is_pickup === true;
    // A store pick-up is collected, not delivered: its "address" is the pick-up point.
    const wording = pickup
        ? {
            intro: "We've received your payment and we'll call or WhatsApp you when it's ready to collect.",
            heading: 'Collect from',
            place: "We'll let you know when it's ready.",
            receivedHeading: "One last thing, once you've collected it.",
            receivedText: 'Once you have your order, let us know you received it. Only confirm after you collect it.',
            textIntro: "We'll call or WhatsApp you when it's ready to collect.",
            textReceived: "Only after you've collected it, confirm you've received it:",
        }
        : {
            intro: "We've received your payment and our team will be in touch to arrange delivery.",
            heading: 'Delivering to',
            place: shippingAddress.city + (shippingRegion ? `, ${shippingRegion}` : ''),
            receivedHeading: 'One last thing, when it arrives.',
            receivedText: 'Once you have your package, let us know it reached you safely. Only confirm after you receive it.',
            textIntro: 'Our team will be in touch to arrange delivery.',
            textReceived: "Only after your package arrives, confirm you've received it:",
        };
    const shippingCity = wording.place;

    if (!emailDeliveryConfigured()) {
        console.log(`[DEV] Order confirmation for ${name} <${to}> — Order ${orderRef}`);
        console.log(`[DEV] Confirm received: ${confirmReceivedUrl}`);
        return;
    }

    const html = await renderEmail('order-confirmation', {
        title: `Your BagStreet order ${orderRef} is confirmed`,
        preheader: `Payment received for ${orderRef}. Your order summary and ${pickup ? 'pick-up' : 'delivery'} details are inside.`,
        introText: wording.intro,
        shippingHeading: wording.heading,
        receivedHeading: wording.receivedHeading,
        receivedText: wording.receivedText,
        name,
        orderRef,
        totalNote,
        shippingName: shippingAddress.full_name,
        shippingAddress: shippingAddress.address_line1,
        shippingCity,
        confirmReceivedUrl,
    }, { itemsHtml: renderOrderItems(items), totalsHtml: renderOrderTotals(totalLines) });

    const itemLines = items.map((item) => {
        const variant = [item.variant_size, item.variant_color].filter(Boolean).join(' / ');
        return `${item.product_name}${variant ? ` (${variant})` : ''}\n${item.quantity} x ${formatEmailMoney(item.unit_price)} = ${formatEmailMoney(item.subtotal)}`;
    }).join('\n\n');
    const text = `Hi ${name},\n\nPayment for order ${orderRef} is confirmed. ${wording.textIntro}\n\n${itemLines}\n\n${totalLines.map((line) => `${line.label}: ${line.amount.replace('&minus;', '-')}`).join('\n')}${totalNote ? `\n${totalNote}` : ''}\n\n${wording.heading}:\n${shippingAddress.full_name}\n${shippingAddress.address_line1}\n${shippingCity}\n\n${wording.textReceived}\n${confirmReceivedUrl}`;
    await send(to, `Your Bagstreet order ${orderRef} is confirmed`, html, text);
}

export async function sendAdminOrderConfirmedEmail(
    to: string,
    name: string,
    orderId: number,
    providedOrderRef: string | undefined,
    customerName: string,
    customerPhone: string,
    totalAmount: number,
    itemCount: number
) {
    const orderRef = providedOrderRef ?? `#${String(orderId).padStart(6, '0').toUpperCase()}`;
    const subject = `Bagstreet order ${orderRef} confirmed`;
    const adminOrderUrl = buildAdminUrl('/orders', { order_id: providedOrderRef ?? orderId });

    if (!emailDeliveryConfigured()) {
        console.log(`[DEV] Admin order confirmation for ${name} <${to}> - ${orderRef}`);
        console.log(`[DEV] Open order: ${adminOrderUrl}`);
        return;
    }

    const html = await renderEmail('admin-order-confirmed', {
        title: `Order ${orderRef} is ready for fulfilment`,
        preheader: `${orderRef}: ${formatEmailMoney(totalAmount)} received. Open the order to arrange fulfilment.`,
        name,
        orderRef,
        customerName: customerName || 'Customer',
        customerPhone: customerPhone || 'No phone provided',
        itemCount: String(itemCount),
        totalAmount: formatEmailMoney(totalAmount),
        adminOrderUrl,
    });

    const text = `Hi ${name},\n\nOrder ${orderRef} is paid and ready for fulfilment.\nPayment received: ${formatEmailMoney(totalAmount)}\nCustomer: ${customerName || 'Customer'}\nPhone: ${customerPhone || 'No phone provided'}\nItems: ${itemCount}\n\nOpen the order for delivery details, items, notes and the payment receipt:\n${adminOrderUrl}\n\nMark it received only after delivery.`;
    await send(to, subject, html, text);
}

export async function sendPaymentFailedEmail(
    to: string,
    name: string,
    orderId: number,
    reason?: string | null,
    providedOrderRef?: string
) {
    const orderRef = providedOrderRef ?? `#${String(orderId).padStart(6, '0').toUpperCase()}`;
    const subject = `Payment not completed for Bagstreet order ${orderRef}`;

    if (!emailDeliveryConfigured()) {
        console.log(`[DEV] Payment failure email for ${name} <${to}> - ${orderRef}`);
        return;
    }

    const supportUrl = new URL('https://wa.me/254748096887');
    supportUrl.searchParams.set('text', `Hi BagStreet, I need help with payment for order ${orderRef}.`);
    const html = await renderEmail('payment-failed', {
        title: `Payment not confirmed for ${orderRef}`,
        preheader: `Let's check payment for ${orderRef}. If you already paid, contact us before trying again.`,
        name,
        orderRef,
        reason: reason || 'The payment provider has not confirmed a successful payment.',
        supportUrl: supportUrl.toString(),
    });

    const text = `Hi ${name},\n\nWe couldn't confirm payment for order ${orderRef}. Your order isn't confirmed yet.\n${reason || 'The payment provider has not confirmed a successful payment.'}\n\nIf you've already paid, don't pay again. Contact us with your order number and payment reference. Otherwise, return to checkout on the same device to review payment status.\n\nGet help with payment:\n${supportUrl.toString()}`;
    await send(to, subject, html, text);
}

export async function sendLowStockEmail(
    to: string,
    name: string,
    productName: string,
    variantLabel: string,
    stock: number,
    threshold: number
) {
    const subject = stock === 0
        ? `Bagstreet stock alert: ${productName} is out of stock`
        : `Bagstreet stock alert: ${productName} is low`;
    const productUrl = buildAdminUrl('/products');
    const stockLabel = stock === 0 ? 'Out of stock' : 'Low stock';
    const actionHint = stock === 0
        ? 'Deactivate the variant if it cannot be restocked immediately, or restock before selling again.'
        : 'Restock soon, or review the threshold if this variant is intentionally limited.';

    if (!emailDeliveryConfigured()) {
        console.log(`[DEV] Low stock email for ${name} <${to}> - ${productName} ${variantLabel}: ${stock}/${threshold}`);
        console.log(`[DEV] Open products: ${productUrl}`);
        return;
    }

    const html = await renderEmail('low-stock-alert', {
        title: `${stockLabel}: ${productName}`,
        preheader: `${productName}, ${variantLabel || 'Default variant'}: ${stock} units remaining. Threshold: ${threshold}.`,
        name,
        productName,
        variantLabel: variantLabel || 'Default variant',
        stock: String(stock),
        threshold: String(threshold),
        stockLabel,
        actionHint,
        productUrl,
    });
    const text = `Hi ${name},\n\n${stockLabel}: ${productName}\nVariant: ${variantLabel || 'Default variant'}\nUnits remaining: ${stock}\nAlert threshold: ${threshold}\n\n${actionHint}\n\nReview inventory:\n${productUrl}\n\nStock may have changed since this alert; check the dashboard before adjusting it.`;
    await send(to, subject, html, text);
}


/** The unpaid order expired and its items were released. */
export async function sendOrderExpiredEmail(to: string, name: string, orderRef: string) {
    if (!emailDeliveryConfigured()) {
        console.log(`[DEV] Order expired email for ${name} <${to}> - ${orderRef}`);
        return;
    }
    const shopUrl = new URL('/shop', env.STOREFRONT_URL).toString();
    const supportUrl = new URL('https://wa.me/254748096887');
    supportUrl.searchParams.set('text', `Hi BagStreet, I have a question about order ${orderRef}.`);
    const html = await renderEmail('order-expired', {
        title: `Your order ${orderRef} has expired`,
        preheader: `We didn't receive payment in time, so ${orderRef} was cancelled. You haven't been charged.`,
        name,
        orderRef,
        shopUrl,
        supportUrl: supportUrl.toString(),
    });
    const text = `Hi ${name},\n\nWe didn't receive payment for order ${orderRef} in time, so it has been cancelled and its items were released. You haven't been charged.\n\nStill want them? Place a new order whenever you're ready:\n${shopUrl}\n\nIf money did leave your account for this order, don't pay again: contact us with your order number.\n${supportUrl.toString()}`;
    await send(to, `Your Bagstreet order ${orderRef} has expired`, html, text);
}

/** The gift voucher itself, with its code: to the recipient, or to the buyer to hand over. */
export async function sendGiftVoucherEmail(job: {
    to: string; name: string; code: string; amount: number; expiresAt: string;
    fromName: string | null; message: string | null; forBuyer: boolean;
}) {
    if (!emailDeliveryConfigured()) {
        // Never log the code itself.
        console.log(`[DEV] Gift voucher email for ${job.name} <${job.to}> - ${formatEmailMoney(job.amount)} ····${job.code.slice(-4)}`);
        return;
    }
    const amount = formatEmailMoney(job.amount);
    const expiresOn = new Date(job.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Nairobi' });
    const shopUrl = new URL('/shop', env.STOREFRONT_URL).toString();
    const balanceUrl = new URL('/gift-vouchers/balance', env.STOREFRONT_URL).toString();
    const heading = job.forBuyer ? 'Your gift voucher<br />is ready.' : 'You\'ve been sent<br />a gift.';
    const intro = job.forBuyer
        ? `Here is the ${amount} Bagstreet gift voucher you bought. Print this email or pass the code on to whoever it's for.`
        : `${job.fromName ?? 'Someone'} has sent you a ${amount} Bagstreet gift voucher.`;
    const messageHtml = job.message
        ? `<p style="margin:0 0 24px;padding:16px;background:#f7f4ef;border-left:3px solid #842b3f;font-size:15px;line-height:1.7;font-style:italic;color:#232529;">&ldquo;${escapeHtml(job.message)}&rdquo;</p>`
        : '';
    const html = await renderEmail('gift-voucher', {
        title: job.forBuyer ? `Your ${amount} Bagstreet gift voucher` : `A ${amount} Bagstreet gift voucher for you`,
        preheader: job.forBuyer ? 'Your gift voucher code is inside.' : `${job.fromName ?? 'Someone'} sent you a Bagstreet gift voucher.`,
        name: job.name,
        amount,
        intro,
        code: job.code,
        expiresOn,
        shopUrl,
        balanceUrl,
    }, { heading, messageHtml });
    const text = `Hi ${job.name},\n\n${intro}${job.message ? `\n\n"${job.message}"` : ''}\n\nYour code: ${job.code}\n${amount}, valid until ${expiresOn}.\n\nEnter it at checkout or show it in our shop. Spend it over one order or several; it can't be exchanged for cash. Keep it private: anyone with the code can spend the balance.\n\nShop: ${shopUrl}\nCheck the balance: ${balanceUrl}`;
    await send(job.to, job.forBuyer ? `Your ${amount} Bagstreet gift voucher` : `${job.fromName ?? 'Someone'} sent you a Bagstreet gift voucher`, html, text);
}

/** The buyer's receipt when the voucher went to someone else (no code in it). */
export async function sendGiftVoucherReceiptEmail(to: string, name: string, orderRef: string, amount: number, recipient: string) {
    if (!emailDeliveryConfigured()) {
        console.log(`[DEV] Gift voucher receipt for ${name} <${to}> - ${orderRef}`);
        return;
    }
    const supportUrl = new URL('https://wa.me/254748096887');
    supportUrl.searchParams.set('text', `Hi BagStreet, I have a question about gift voucher order ${orderRef}.`);
    const html = await renderEmail('gift-voucher-receipt', {
        title: `Receipt for your Bagstreet gift voucher ${orderRef}`,
        preheader: `Your ${formatEmailMoney(amount)} gift voucher has been emailed to ${recipient}.`,
        name, orderRef, amount: formatEmailMoney(amount), recipient, supportUrl: supportUrl.toString(),
    });
    const text = `Hi ${name},\n\nThank you. We've received ${formatEmailMoney(amount)} for a Bagstreet gift voucher (order ${orderRef}) and emailed it to ${recipient}. For their security the code is only in their email.\n\nIf it doesn't arrive, ask them to check spam, then contact us with order ${orderRef} and we'll send a new code.\n${supportUrl.toString()}`;
    await send(to, `Receipt: Bagstreet gift voucher ${orderRef}`, html, text);
}

/** Asks a customer to review what they bought, a few days after the order was received. */
export async function sendReviewInviteEmail(to: string, name: string, orderRef: string, productNames: string[], reviewUrl: string) {
    if (!emailDeliveryConfigured()) {
        console.log(`[DEV] Review invitation for ${name} <${to}> - ${orderRef}`);
        return;
    }
    const products = productNames.length === 1
        ? productNames[0]!
        : productNames.length === 2 ? `${productNames[0]} and ${productNames[1]}` : `${productNames[0]} and the rest of your order`;
    const html = await renderEmail('review-invite', {
        title: `How was your Bagstreet order ${orderRef}?`,
        preheader: 'A short review helps other customers choose.',
        name, orderRef, products, reviewUrl,
    });
    const text = `Hi ${name},\n\nWe hope you're enjoying ${products}. A short review helps other customers choose, and helps us know what to keep and what to improve.\n\nWrite a review:\n${reviewUrl}\n\nReviews show your first name and last initial only. This is the only time we'll ask about this order.`;
    await send(to, `How was your Bagstreet order ${orderRef}?`, html, text);
}

/** A staff alert that needs someone to act (a held or reversed payment, a refund owed). */
export async function sendStaffAlertEmail(to: string, name: string, eyebrow: string, heading: string, message: string, linkPath: string) {
    const actionUrl = buildAdminUrl(linkPath);
    if (!emailDeliveryConfigured()) {
        console.log(`[DEV] Staff alert for ${name} <${to}> - ${heading}: ${message}`);
        return;
    }
    const html = await renderEmail('staff-alert', { title: heading, preheader: message, eyebrow, heading, message, name, actionUrl });
    const text = `Hi ${name},\n\n${heading}\n\n${message}\n\nOpen in the dashboard:\n${actionUrl}`;
    await send(to, `Bagstreet: ${heading}`, html, text);
}

export async function sendPasswordResetEmail(to: string, name: string, resetUrl: string) {
    if (!emailDeliveryConfigured()) {
        console.log(`[DEV] Password reset for ${name} <${to}>`);
        console.log(`[DEV] ${resetUrl}`);
        return;
    }
    const html = await renderEmail('password-reset', {
        title: 'Reset your BagStreet password',
        preheader: 'Choose a new password. This secure link expires in one hour.',
        name,
        resetUrl,
    });
    const text = `Hi ${name},\n\nReset your BagStreet password using this secure link:\n${resetUrl}\n\nIt expires in 1 hour and can be used once. If you didn't request this, your password hasn't changed and you can safely ignore this email.`;
    await send(to, `Reset your Bagstreet password`, html, text);
}

export async function sendCartRecoveryEmail(email: RecoveryEmail) {
    const subject = email.final ? 'One last look at your BagStreet bag' : 'Your BagStreet bag is worth another look';
    const intro = email.checkout
        ? "Your earlier checkout wasn't completed. Your stock reservation has ended, but you can review the items and start a new checkout at today's prices."
        : "You left a few things in your bag. Take another look whenever you're ready.";
    const html = await renderEmail('cart-recovery', {
        title: subject, preheader: 'Review your items at current prices and availability. No pressure, no reservation.',
        eyebrow: email.final ? 'A final reminder' : 'Saved for another look', intro,
        recoveryUrl: email.recoveryUrl, unsubscribeUrl: email.unsubscribeUrl,
    }, { itemsHtml: renderRecoveryItems(email.quote) });
    const items = email.quote.lines.map(line => {
        const price = line.purchasable_quantity > 0 && line.unit_price !== null ? `, ${formatEmailMoney(line.unit_price)} each` : '';
        return `${line.product_name ?? 'Unavailable item'} (qty ${line.requested_quantity}): ${recoveryAvailability(line).text}${price}`;
    }).join('\n');
    const text = `${intro}\n\n${items}\n\nItems aren't reserved. Prices and availability can change. Delivery and any valid promo code are calculated at checkout.\n\nReview your bag:\n${email.recoveryUrl}\n\nAlready paid? Don't pay again; contact our team.\n\nUnsubscribe from bag reminders (order confirmations and receipts are unaffected):\n${email.unsubscribeUrl}`;
    if (!emailDeliveryConfigured()) {
        console.log('[DEV] Cart recovery email prepared (delivery not configured)');
        return;
    }
    await send(email.to, subject, html, text);
}
