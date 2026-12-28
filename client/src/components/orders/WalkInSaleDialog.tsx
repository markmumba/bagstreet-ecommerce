import { useMemo, useState, useRef } from 'react';
import { Gift, Loader2, Minus, Plus, Search, ShoppingBag, Trash2, Wallet, X } from 'lucide-react';
import type { OrderResponse, WalkInCatalogItemResponse, WalkInPaymentMethod } from 'shared';
import { WALK_IN_PAYMENT_METHOD } from 'shared';
import { useCreateWalkInSale, useWalkInCatalog } from '@/hooks/useOrders';
import { useLookupGiftVoucher } from '@/hooks/useGiftVouchers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PhoneList } from '@/components/layout/phone';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { formatMoney as formatKes } from '@/lib/format';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useIsMobile } from '@/hooks/use-mobile';
import { ErrorNotice } from '@/components/ui/notice';

type CartItem = WalkInCatalogItemResponse & { quantity: number };

interface WalkInSaleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (order: OrderResponse) => void;
}

const paymentLabels: Record<WalkInPaymentMethod, string> = {
  [WALK_IN_PAYMENT_METHOD.CASH]: 'Cash',
  [WALK_IN_PAYMENT_METHOD.CARD]: 'Card',
  [WALK_IN_PAYMENT_METHOD.BANK_TRANSFER]: 'Bank transfer',
  [WALK_IN_PAYMENT_METHOD.MPESA]: 'M-Pesa',
  [WALK_IN_PAYMENT_METHOD.OTHER]: 'Other',
};

const formatMoney = (value: number) => formatKes(value);

function variantLabel(item: Pick<WalkInCatalogItemResponse, 'variant_size' | 'variant_color'>) {
  return [item.variant_size, item.variant_color].filter(Boolean).join(' / ') || 'Default variant';
}

export function WalkInSaleDialog({ open, onOpenChange, onCreated }: WalkInSaleDialogProps) {
  const isMobile = useIsMobile();
  // Phones take the sale in two screens: pick the items, then take payment.
  const [step, setStep] = useState<'items' | 'payment'>('items');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<WalkInPaymentMethod>(WALK_IN_PAYMENT_METHOD.CASH);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  // Sent again with the same key, the server returns the sale it already recorded.
  const saleKey = useRef<string>(undefined);
  // No answer came back, so the sale may have been recorded.
  const [unconfirmed, setUnconfirmed] = useState(false);
  // A gift voucher pays what it can; the payment method is for the rest.
  const [voucherCode, setVoucherCode] = useState('');
  const voucherLookup = useLookupGiftVoucher();
  const voucher = voucherLookup.data?.status === 'active' ? voucherLookup.data : null;

  const catalogQuery = useWalkInCatalog(search, open);
  const createSale = useCreateWalkInSale();
  const catalog = catalogQuery.data ?? [];
  const total = useMemo(
    () => cart.reduce((sum, item) => sum + item.unit_price * item.quantity, 0),
    [cart]
  );
  // The server prices the sale again; this is what staff see while building it.
  const voucherPays = voucher ? Math.min(voucher.balance, total) : 0;
  const takeAtCounter = Math.max(0, total - voucherPays);

  const itemCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const reset = () => {
    setStep('items');
    setSearch('');
    setCart([]);
    setPaymentMethod(WALK_IN_PAYMENT_METHOD.CASH);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setNotes('');
    setError('');
    saleKey.current = undefined;
    setUnconfirmed(false);
    setVoucherCode('');
    voucherLookup.reset();
  };

  // Esc, a tap outside or Cancel would throw away the cart: ask first when there's something in it.
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const close = (nextOpen: boolean) => {
    if (nextOpen) return onOpenChange(true);
    if (createSale.isPending) return;
    if (isMobile && step === 'payment') return setStep('items');
    if (cart.length > 0) return setConfirmDiscard(true);
    reset();
    onOpenChange(false);
  };
  const discard = async () => {
    reset();
    onOpenChange(false);
  };

  const addItem = (item: WalkInCatalogItemResponse) => {
    setError('');
    setCart((current) => {
      const existing = current.find((cartItem) => cartItem.variant_id === item.variant_id);
      if (!existing) return [...current, { ...item, quantity: 1 }];
      if (existing.quantity >= item.stock) return current;
      return current.map((cartItem) =>
        cartItem.variant_id === item.variant_id
          ? { ...cartItem, quantity: cartItem.quantity + 1 }
          : cartItem
      );
    });
  };

  const updateQuantity = (variantId: string, quantity: number) => {
    setCart((current) =>
      current.map((item) =>
        item.variant_id === variantId
          ? { ...item, quantity: Math.min(item.stock, Math.max(1, quantity)) }
          : item
      )
    );
  };

  /** While typing, the box may be empty (0); it becomes at least 1 when the field is left. */
  const typeQuantity = (variantId: string, raw: string) => {
    const digits = raw.replace(/\D/g, '');
    setCart((current) =>
      current.map((item) =>
        item.variant_id === variantId
          ? { ...item, quantity: digits === '' ? 0 : Math.min(item.stock, Number(digits)) }
          : item
      )
    );
  };

  const removeItem = (variantId: string) => {
    setCart((current) => current.filter((item) => item.variant_id !== variantId));
  };

  const completeSale = async () => {
    setError('');
    if (cart.length === 0) {
      setError('Add at least one item to record a walk-in sale.');
      return;
    }

    try {
      saleKey.current ??= crypto.randomUUID();
      const res = await createSale.mutateAsync({
        idempotency_key: saleKey.current,
        items: cart.map((item) => ({
          variant_id: Number(item.variant_id),
          quantity: Math.max(1, item.quantity),
        })),
        payment_method: paymentMethod,
        customer_name: customerName.trim() || undefined,
        customer_phone: customerPhone.trim() || undefined,
        customer_email: customerEmail.trim() || undefined,
        notes: notes.trim() || undefined,
        voucher_code: voucher ? voucherCode.trim() : undefined,
      });
      onCreated?.(res);
      reset();
      onOpenChange(false);
    } catch (err: any) {
      const noAnswer = err?.code !== 'OFFLINE' && !(err?.status >= 400 && err.status < 500);
      if (noAnswer || err?.status === 409) setUnconfirmed(true);
      else if (err?.code !== 'OFFLINE') setUnconfirmed(false);
      setError(noAnswer
        ? 'We couldn’t confirm the sale was saved. Tap Complete sale again when you have internet: it won’t be recorded twice.'
        : err?.message ?? 'Failed to record walk-in sale');
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent phone="page" className="phone-page-flush flex max-h-[92vh] flex-col overflow-hidden p-0 sm:max-w-[980px]">
        <DialogHeader className="border-b px-6 py-5">
          <DialogTitle className="flex items-center gap-2 text-xl">
            <ShoppingBag className="h-5 w-5 max-md:hidden" strokeWidth={1.8} />
            {isMobile && step === 'payment' ? 'Take payment' : 'New walk-in sale'}
          </DialogTitle>
          <DialogDescription>
            {!isMobile ? 'Record items bought at the shop counter. Stock and revenue are updated immediately.'
              : step === 'items' ? 'Step 1 of 2: pick the items' : 'Step 2 of 2: check and record the sale'}
          </DialogDescription>
        </DialogHeader>

        {/* Below lg the whole body scrolls as one page (catalogue, then cart and payment); on wide
            screens the two columns scroll on their own. */}
        <div key={isMobile ? step : undefined} className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] overflow-y-auto max-md:content-start max-md:overscroll-contain lg:grid-cols-[1fr_380px] lg:overflow-hidden">
          <section className={cn('border-b p-4 max-md:border-b-0 max-md:pt-0 sm:p-6 lg:min-h-0 lg:border-b-0 lg:border-r', isMobile && step !== 'items' && 'hidden')}>
            <Label htmlFor="walk-in-search" className="max-md:sr-only">Find item</Label>
            <div className="relative mt-2 max-md:sticky max-md:top-0 max-md:z-10 max-md:-mx-4 max-md:mt-0 max-md:bg-background max-md:p-4 max-md:[&>svg]:left-7">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.8} />
              <Input
                id="walk-in-search"
                type={isMobile ? 'search' : 'text'}
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                onKeyDown={(event) => { if (isMobile && event.key === 'Enter') event.currentTarget.blur(); }}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by product name or SKU…"
                className="pl-9"
              />
            </div>

            <div className="mt-4 max-h-[40vh] space-y-2 overflow-y-auto overscroll-contain pr-1 max-md:mt-0 max-md:max-h-none max-md:overflow-visible max-md:pr-0 lg:max-h-[52vh]">
              {catalogQuery.isLoading && (
                <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading inventory…
                </div>
              )}

              {!catalogQuery.isLoading && catalog.length === 0 && (
                <div className="rounded-lg border border-dashed p-8 text-center">
                  <p className="text-sm font-medium">No available variants found</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Try another product name or SKU.
                  </p>
                </div>
              )}

              {isMobile && catalog.length > 0 && (
                <PhoneList label="Items in stock">
                  {catalog.map((item) => {
                    const inSale = cart.find((entry) => entry.variant_id === item.variant_id)?.quantity ?? 0;
                    return (
                      <li key={item.variant_id} data-selected={inSale > 0 || undefined} className="flex items-center gap-3.5 px-4 py-4">
                        <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-muted ring-1 ring-border">
                          {item.image_url && <img src={item.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-[15px] font-medium leading-snug">{item.product_name}</p>
                          <p className="truncate text-sm text-muted-foreground">{variantLabel(item)} · {item.stock} in stock</p>
                          <p className="text-sm font-medium tabular-nums">{formatMoney(item.unit_price)}{item.is_on_sale && <span className="font-normal text-[var(--color-warning-text)]"> · sale</span>}</p>
                        </div>
                        <div className="flex shrink-0 items-center">
                          {inSale > 0 && (
                            <>
                              <Button variant="ghost" size="icon" className="rounded-full" aria-label={`One fewer ${item.product_name}, ${variantLabel(item)}`}
                                onClick={() => (inSale === 1 ? removeItem(item.variant_id) : updateQuantity(item.variant_id, inSale - 1))}><Minus /></Button>
                              <span aria-live="polite" className="w-6 text-center font-semibold tabular-nums">{inSale}</span>
                            </>
                          )}
                          <Button variant={inSale > 0 ? 'ghost' : 'outline'} size="icon" className="rounded-full" disabled={inSale >= item.stock}
                            aria-label={`Add ${item.product_name}, ${variantLabel(item)}`} onClick={() => addItem(item)}><Plus /></Button>
                        </div>
                      </li>
                    );
                  })}
                </PhoneList>
              )}

              {!isMobile && catalog.map((item) => {
                const cartItem = cart.find((entry) => entry.variant_id === item.variant_id);
                const quantityInCart = cartItem?.quantity ?? 0;
                const isMaxed = quantityInCart >= item.stock;

                return (
                  <div
                    key={item.variant_id}
                    className={cn(
                      'flex gap-3 rounded-lg border bg-card p-3 transition-colors hover:bg-muted/40',
                      isMaxed && 'border-[var(--color-warning-border)]'
                    )}
                  >
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md border bg-muted">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.product_name}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{item.product_name}</p>
                          <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
                            {item.variant_sku}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold tabular-nums">{formatMoney(item.unit_price)}</p>
                          {item.is_on_sale && <Badge variant="warning">sale</Badge>}
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs text-muted-foreground">{variantLabel(item)}</p>
                          <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                            {item.stock} in stock{quantityInCart > 0 ? ` · ${quantityInCart} in sale` : ''}
                          </p>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => addItem(item)} disabled={isMaxed}>
                          <Plus className="mr-1 h-3.5 w-3.5" />
                          Add
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className={cn('p-4 sm:p-6 lg:min-h-0 lg:overflow-y-auto', isMobile && step !== 'payment' && 'hidden')}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold">Sale cart</h3>
                <p className="text-xs text-muted-foreground">
                  {itemCount} item{itemCount !== 1 ? 's' : ''}
                </p>
              </div>
              <Badge variant={cart.length > 0 ? 'success' : 'neutral'}>{formatMoney(total)}</Badge>
            </div>

            <div className="mt-4 space-y-2">
              {cart.length === 0 ? (
                <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Add purchased items from the inventory list.
                </div>
              ) : (
                cart.map((item) => (
                  <div key={item.variant_id} className="rounded-lg border bg-card p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{item.product_name}</p>
                        <p className="mt-1 truncate text-xs text-muted-foreground">{variantLabel(item)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.variant_id)}
                        className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-destructive max-md:-m-2 max-md:p-3.5"
                        aria-label={`Remove ${item.product_name}`}
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.8} />
                      </button>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="flex items-center rounded-lg border">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 px-0"
                          onClick={() => updateQuantity(item.variant_id, item.quantity - 1)}
                          disabled={item.quantity <= 1}
                          aria-label={`Decrease ${item.product_name}`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </Button>
                        <Input
                          value={item.quantity === 0 ? '' : item.quantity}
                          onChange={(event) => typeQuantity(item.variant_id, event.target.value)}
                          onBlur={() => updateQuantity(item.variant_id, item.quantity)}
                          className="h-8 w-12 border-0 px-1 text-center tabular-nums"
                          inputMode="numeric"
                          aria-label={`${item.product_name} quantity`}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 px-0"
                          onClick={() => updateQuantity(item.variant_id, item.quantity + 1)}
                          disabled={item.quantity >= item.stock}
                          aria-label={`Increase ${item.product_name}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <p className="text-sm font-semibold tabular-nums">
                        {formatMoney(item.unit_price * item.quantity)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="mt-6 space-y-4 border-t pt-5">
              <div className="space-y-2">
                <Label htmlFor="walk-in-voucher">Gift voucher</Label>
                {voucher ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
                    <span className="flex min-w-0 items-start gap-2">
                      <Gift className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
                      <span className="min-w-0">
                        <span className="block">····{voucher.code_last4} pays <span className="font-semibold tabular-nums">{formatMoney(voucherPays)}</span></span>
                        <span className="block text-xs text-muted-foreground">{formatMoney(voucher.balance)} on the voucher</span>
                      </span>
                    </span>
                    <button type="button" aria-label="Remove gift voucher" className="rounded-md p-1 text-muted-foreground hover:bg-muted"
                      onClick={() => { setVoucherCode(''); voucherLookup.reset(); }}>
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Input id="walk-in-voucher" value={voucherCode} onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                      placeholder="Optional: BGST-…" className="font-mono" maxLength={40} autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} />
                    <Button type="button" variant="outline" disabled={!voucherCode.trim() || voucherLookup.isPending}
                      onClick={() => voucherLookup.mutate(voucherCode.trim())}>
                      Apply
                    </Button>
                  </div>
                )}
                {voucherLookup.isError && <p className="text-xs text-destructive">No voucher has that code.</p>}
                {voucherLookup.data && !voucher && (
                  <p className="text-xs text-destructive">
                    This voucher is {voucherLookup.data.status === 'used' ? 'used up' : voucherLookup.data.status === 'voided' ? 'cancelled' : 'expired'}.
                  </p>
                )}
              </div>

              {voucher && (
                <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2 text-sm">
                  <span>Take at the counter</span>
                  <span className="font-semibold tabular-nums">{formatMoney(takeAtCounter)}</span>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="walk-in-payment">{voucher ? 'Payment for the rest' : 'Payment'}</Label>
                <Select
                  value={paymentMethod}
                  onValueChange={(value) => setPaymentMethod(value as WalkInPaymentMethod)}
                >
                  <SelectTrigger id="walk-in-payment">
                    <Wallet className="mr-2 h-4 w-4" strokeWidth={1.8} />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.values(WALK_IN_PAYMENT_METHOD).map((method) => (
                      <SelectItem key={method} value={method}>
                        {paymentLabels[method]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="walk-in-customer-name">Customer name</Label>
                  <Input
                    id="walk-in-customer-name"
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                    placeholder="Optional"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="walk-in-phone">Phone</Label>
                  <Input
                    id="walk-in-phone"
                    type="tel"
                    autoComplete="off"
                    value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                    placeholder="Optional, e.g. 0712 345 678"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="walk-in-email">Email</Label>
                  <Input
                    id="walk-in-email"
                    type="email"
                    autoComplete="off"
                    spellCheck={false}
                    value={customerEmail}
                    onChange={(event) => setCustomerEmail(event.target.value)}
                    placeholder="Optional"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="walk-in-notes">Notes</Label>
                <Textarea
                  id="walk-in-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Optional sale note"
                  rows={3}
                />
              </div>

            </div>
          </section>
        </div>

        {/* Always visible: what to take at the counter, any error, and the buttons. */}
        <DialogFooter className="flex-col gap-3 border-t px-4 py-4 max-md:flex-wrap max-md:items-center max-md:justify-between sm:flex-row sm:items-center sm:justify-between sm:px-6">
          {isMobile && <ErrorNotice className="w-full">{error}</ErrorNotice>}
          <div className="min-w-0 max-md:flex-1 sm:mr-auto">
            {(cart.length > 0 || isMobile) && (
              <p className="text-sm">
                <span className="text-muted-foreground max-md:block max-md:text-xs">{voucher ? 'Take at the counter' : 'Total'}{isMobile && itemCount > 0 && ` · ${itemCount} item${itemCount === 1 ? '' : 's'}`} </span>
                <span className="font-semibold tabular-nums max-md:text-lg max-md:leading-tight">{formatMoney(voucher ? takeAtCounter : total)}</span>
              </p>
            )}
            {!isMobile && <ErrorNotice className="mt-2 sm:mt-1">{error}</ErrorNotice>}
          </div>
          <div className="flex gap-2 sm:justify-end">
            <Button variant="outline" className="max-md:hidden" onClick={() => close(false)} disabled={createSale.isPending}>
              Cancel
            </Button>
            {isMobile && step === 'items' ? (
              <Button className="h-12 px-6 text-base" onClick={() => setStep('payment')} disabled={cart.length === 0}>Continue</Button>
            ) : <Button className="max-md:h-12 max-md:px-6 max-md:text-base" onClick={completeSale} disabled={cart.length === 0 || createSale.isPending}>
              {createSale.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {createSale.isPending ? 'Recording sale…' : 'Complete sale'}
            </Button>}
          </div>
        </DialogFooter>
      </DialogContent>
      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title="Discard this sale?"
        description={unconfirmed
          ? 'This sale may already be recorded. Check Orders before you enter it again.'
          : `The ${itemCount} item${itemCount === 1 ? '' : 's'} in the cart will be cleared. Nothing has been recorded yet.`}
        confirmLabel="Discard sale"
        pendingLabel="Discarding…"
        destructive
        onConfirm={discard}
      />
    </Dialog>
  );
}
