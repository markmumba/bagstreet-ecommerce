import { useState } from 'react';
import type { ProductResponse, ProductVariantResponse } from 'shared';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  useProductVariants,
  useCreateVariant,
  useUpdateVariant,
  useDeleteVariant,
  useAdjustStock,
  useStockHistory,
} from '@/hooks/useVariants';
import { formatDate, formatMoney } from '@/lib/format';
import { Boxes, History, Plus, Power, Trash2 } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { PhoneList, PhoneRow, PhoneRowMeta } from '@/components/layout/phone';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ErrorNotice, errorMessage } from '@/components/ui/notice';
import { toast } from '@/lib/toast';

interface VariantsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: ProductResponse | null;
}

interface NewVariantForm {
  size: string;
  color: string;
  stock: string;
  price_override: string;
  low_stock_threshold: string;
}

interface AdjustForm {
  delta: string;
  reason: 'ADMIN_ADJUSTMENT' | 'RESTOCK';
  note: string;
}

const emptyForm: NewVariantForm = {
  size: '', color: '', stock: '0', price_override: '', low_stock_threshold: '5',
};

const emptyAdjust: AdjustForm = { delta: '', reason: 'ADMIN_ADJUSTMENT', note: '' };

export function VariantsSheet({ open, onOpenChange, product }: VariantsSheetProps) {
  const productId = product?.id ?? '';
  const { data: variants = [], isLoading, isLoadingError, error: loadError } = useProductVariants(productId);
  const createMutation = useCreateVariant(productId);
  const updateMutation = useUpdateVariant(productId);
  const deleteMutation = useDeleteVariant(productId);
  const adjustMutation = useAdjustStock(productId);

  const [form, setForm] = useState<NewVariantForm>(emptyForm);
  const [error, setError] = useState('');
  const isMobile = useIsMobile();
  // Phones: the form for a new size or colour is a sheet of its own.
  const [addOpen, setAddOpen] = useState(false);
  const [adjustError, setAdjustError] = useState('');

  // Adjust stock dialog state
  const [adjustingVariant, setAdjustingVariant] = useState<ProductVariantResponse | null>(null);
  const [adjustForm, setAdjustForm] = useState<AdjustForm>(emptyAdjust);

  // History panel state
  const [historyVariant, setHistoryVariant] = useState<ProductVariantResponse | null>(null);
  const { data: history = [], isLoading: historyLoading } = useStockHistory(
    productId, historyVariant?.id ?? '', !!historyVariant
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.size.trim() && !form.color.trim()) {
      setError('Enter a size, a colour or both.');
      return;
    }
    try {
      await createMutation.mutateAsync({
        size: form.size.trim() || undefined,
        color: form.color.trim() || undefined,
        stock: parseInt(form.stock, 10) || 0,
        low_stock_threshold: parseInt(form.low_stock_threshold, 10) || 5,
        price_override: form.price_override ? parseFloat(form.price_override) : undefined,
        is_active: true,
      });
      setForm(emptyForm);
      setAddOpen(false);
    } catch (err) {
      setError(errorMessage(err, 'Could not add the variant. Check your connection and try again.'));
    }
  };

  const handleToggleActive = async (variant: ProductVariantResponse) => {
    try {
      await updateMutation.mutateAsync({
        variantId: variant.id,
        data: { is_active: !variant.is_active },
      });
    } catch (err) {
      toast.error(errorMessage(err, 'Could not change the variant status. Try again.'));
    }
  };

  const [deleteTarget, setDeleteTarget] = useState<ProductVariantResponse | null>(null);
  const handleDelete = (variant: ProductVariantResponse) => setDeleteTarget(variant);

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingVariant) return;
    setAdjustError('');
    const delta = parseInt(adjustForm.delta, 10);
    if (isNaN(delta) || delta === 0) {
      setAdjustError('Enter a whole number other than 0, e.g. 10 to add or -5 to remove.');
      return;
    }
    try {
      await adjustMutation.mutateAsync({
        variantId: adjustingVariant.id,
        data: {
          delta,
          reason: adjustForm.reason,
          note: adjustForm.note.trim() || undefined,
        },
      });
      setAdjustingVariant(null);
      setAdjustForm(emptyAdjust);
    } catch (err) {
      setAdjustError(errorMessage(err, 'Could not adjust the stock. Check your connection and try again.'));
    }
  };

  const variantLabel = (v: ProductVariantResponse) =>
    [v.size, v.color].filter(Boolean).join(' / ') || v.sku;

  const removing = adjustForm.delta.startsWith('-');
  const startAdjust = (v: ProductVariantResponse) => { setAdjustingVariant(v); setAdjustForm(emptyAdjust); setAdjustError(''); };
  const stopAdjust = () => { setAdjustingVariant(null); setAdjustError(''); };

  const historyBody = (
    <>
      {historyLoading && <p className="text-xs text-muted-foreground">Loading…</p>}
      {!historyLoading && history.length === 0 && (
        <p className="text-xs text-muted-foreground">No movements recorded yet.</p>
      )}
      {!isMobile && !historyLoading && history.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-muted-foreground text-left">
                <th className="py-1 pr-3">Date</th>
                <th className="py-1 pr-3">Delta</th>
                <th className="py-1 pr-3">Reason</th>
                <th className="py-1 pr-3">By</th>
                <th className="py-1">Note</th>
              </tr>
            </thead>
            <tbody>
              {history.map((m) => (
                <tr key={m.id} className="border-b last:border-0">
                  <td className="py-1 pr-3 text-muted-foreground whitespace-nowrap">
                    {formatDate(m.created_at)}
                  </td>
                  <td className={`py-1 pr-3 font-mono font-medium tabular-nums ${m.delta > 0 ? 'text-[var(--color-success-text)]' : 'text-[var(--color-danger-text)]'}`}>
                    {m.delta > 0 ? `+${m.delta}` : m.delta}
                  </td>
                  <td className="py-1 pr-3">{m.reason.replace(/_/g, ' ')}</td>
                  <td className="py-1 pr-3">{m.created_by_name ?? '—'}</td>
                  <td className="py-1 text-muted-foreground">{m.note ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {isMobile && history.length > 0 && (
        <ul className="divide-y">
          {history.map((m) => (
            <li key={m.id} className="flex items-start justify-between gap-3 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium first-letter:uppercase">{m.reason.replace(/_/g, ' ').toLowerCase()}</p>
                <p className="text-xs text-muted-foreground">{[formatDate(m.created_at), m.created_by_name].filter(Boolean).join(' · ')}</p>
                {m.note && <p className="mt-0.5 text-xs text-muted-foreground">{m.note}</p>}
              </div>
              <span className={cn('shrink-0 font-medium tabular-nums', m.delta > 0 ? 'text-[var(--color-success-text)]' : 'text-[var(--color-danger-text)]')}>
                {m.delta > 0 ? `+${m.delta}` : m.delta}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );

  const adjustFields = (
    <form onSubmit={handleAdjustSubmit} className="space-y-3">
      {isMobile && (
        <div role="group" aria-label="Add or take away" className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
          {[false, true].map((takeAway) => (
            <button key={String(takeAway)} type="button" aria-pressed={removing === takeAway}
              onClick={() => setAdjustForm(f => ({ ...f, delta: `${takeAway ? '-' : ''}${f.delta.replace('-', '')}` }))}
              className={cn('min-h-11 rounded-full text-sm font-medium', removing === takeAway ? 'bg-background shadow-sm' : 'text-muted-foreground')}>
              {takeAway ? 'Take away' : 'Add stock'}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
        <div className="space-y-1">
          <Label htmlFor="adjust-delta" className="text-xs">{isMobile ? 'How many' : 'Change in stock'}</Label>
          {isMobile ? (
            // A phone's number pad has no minus key, so adding or taking away is picked above.
            <Input
              id="adjust-delta" inputMode="numeric" autoComplete="off" placeholder="e.g. 10"
              value={adjustForm.delta.replace('-', '')}
              onChange={(e) => setAdjustForm(f => ({ ...f, delta: `${removing ? '-' : ''}${e.target.value.replace(/\D/g, '')}` }))}
              disabled={adjustMutation.isPending}
            />
          ) : <Input
            id="adjust-delta"
            type="number"
            step="1"
            placeholder="e.g. 10 or -5"
            value={adjustForm.delta}
            onChange={(e) => setAdjustForm(f => ({ ...f, delta: e.target.value }))}
            disabled={adjustMutation.isPending}
          />}
        </div>
        <div className="space-y-1">
          <Label htmlFor="adjust-reason" className="text-xs">Reason</Label>
          <Select
            value={adjustForm.reason}
            onValueChange={(value) => setAdjustForm(f => ({ ...f, reason: value as AdjustForm['reason'] }))}
            disabled={adjustMutation.isPending}
          >
            <SelectTrigger id="adjust-reason">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ADMIN_ADJUSTMENT">Admin adjustment</SelectItem>
              <SelectItem value="RESTOCK">Restock</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="adjust-note" className="text-xs">Note (optional)</Label>
        <Input
          id="adjust-note"
          placeholder="e.g. Damaged units removed"
          value={adjustForm.note}
          onChange={(e) => setAdjustForm(f => ({ ...f, note: e.target.value }))}
          disabled={adjustMutation.isPending}
        />
      </div>
      {isMobile && adjustingVariant && (
        <p aria-live="polite" className="text-sm tabular-nums text-muted-foreground">
          In stock now: {adjustingVariant.stock}. After this: {Math.max(0, adjustingVariant.stock + (parseInt(adjustForm.delta, 10) || 0))}
        </p>
      )}
      <ErrorNotice>{adjustError}</ErrorNotice>
      <Button type="submit" size="sm" className="max-md:h-12 max-md:w-full max-md:text-base" disabled={adjustMutation.isPending}>
        {adjustMutation.isPending ? 'Saving…' : 'Apply adjustment'}
      </Button>
    </form>
  );

  const addFields = (
    <form onSubmit={handleCreate} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor="v-size" className="text-xs">Size</Label>
          <Input
            id="v-size"
            placeholder="e.g. 38, S or One size"
            value={form.size}
            onChange={(e) => setForm(f => ({ ...f, size: e.target.value }))}
            disabled={createMutation.isPending}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="v-color" className="text-xs">Color</Label>
          <Input
            id="v-color"
            placeholder="e.g. Black or Tan"
            value={form.color}
            onChange={(e) => setForm(f => ({ ...f, color: e.target.value }))}
            disabled={createMutation.isPending}
          />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 max-md:grid-cols-2 max-md:[&>:last-child]:col-span-2">
        <div className="space-y-1">
          <Label htmlFor="v-stock" className="text-xs">Stock <span className="text-destructive">*</span></Label>
          <Input
            id="v-stock"
            type="number"
            inputMode="numeric"
            min="0"
            value={form.stock}
            onChange={(e) => setForm(f => ({ ...f, stock: e.target.value }))}
            disabled={createMutation.isPending}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="v-threshold" className="text-xs">Low stock alert at</Label>
          <Input
            id="v-threshold"
            type="number"
            inputMode="numeric"
            min="0"
            value={form.low_stock_threshold}
            onChange={(e) => setForm(f => ({ ...f, low_stock_threshold: e.target.value }))}
            disabled={createMutation.isPending}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="v-price" className="text-xs">Price override</Label>
          <Input
            id="v-price"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            placeholder="Leave blank = default"
            value={form.price_override}
            onChange={(e) => setForm(f => ({ ...f, price_override: e.target.value }))}
            disabled={createMutation.isPending}
          />
        </div>
      </div>
      <ErrorNotice>{error}</ErrorNotice>
      <Button type="submit" size="sm" className="max-md:h-12 max-md:w-full max-md:text-base" disabled={createMutation.isPending}>
        {createMutation.isPending ? 'Adding…' : 'Add variant'}
      </Button>
    </form>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto px-6 phone-page-padded">
        <SheetHeader className="pb-4">
          <SheetTitle>{isMobile ? 'Stock and sizes' : `${product?.name ?? 'Product'} — Variants`}</SheetTitle>
          <SheetDescription>
            {isMobile ? product?.name : 'Manage sizes, colors, stock, and thresholds for each variant.'}
          </SheetDescription>
        </SheetHeader>

        {/* Stock history panel */}
        {historyVariant && !isMobile && (
          <div className="mb-6 border rounded p-4 bg-muted/30">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-semibold">
                Stock history — {variantLabel(historyVariant)}
              </h4>
              <Button size="sm" variant="ghost" aria-label="Close stock history" onClick={() => setHistoryVariant(null)}>✕</Button>
            </div>
            {historyBody}
          </div>
        )}

        {/* Adjust stock form */}
        {adjustingVariant && !isMobile && (
          <div className="mb-6 border rounded p-4 bg-muted/30">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-semibold">
                Adjust stock — {variantLabel(adjustingVariant)}
                <span className="font-normal text-muted-foreground ml-2 tabular-nums">
                  (current: {adjustingVariant.stock})
                </span>
              </h4>
              <Button size="sm" variant="ghost" aria-label="Close stock adjustment" onClick={stopAdjust}>✕</Button>
            </div>
            {adjustFields}
          </div>
        )}

        {isLoading && (
          <div className="flex items-center justify-center py-8">
            <div role="status" aria-label="Loading variants" className="h-6 w-6 animate-spin rounded-full border-4 border-primary border-r-transparent" />
          </div>
        )}

        {isLoadingError && <ErrorNotice>{errorMessage(loadError, 'Sizes couldn’t be loaded. Close this and open it again.')}</ErrorNotice>}

        {!isLoading && !isLoadingError && variants.length === 0 && (
          <p className="text-sm text-muted-foreground py-4">{isMobile ? 'No sizes or colours yet. Add the first one to put this product in stock.' : 'No variants yet. Add one below.'}</p>
        )}

        {!isLoading && variants.length > 0 && isMobile && (
          <PhoneList label="Sizes and colours">
            {variants.map((v) => {
              const threshold = v.low_stock_threshold ?? 5;
              return (
                <PhoneRow
                  key={v.id}
                  title={variantLabel(v)}
                  end={
                    <span className={v.stock === 0 ? 'text-[var(--color-danger-text)]' : v.stock <= threshold ? 'text-[var(--color-warning-text)]' : undefined}>
                      {v.stock === 0 ? 'Out' : v.stock <= threshold ? `${v.stock} · low` : v.stock}
                    </span>
                  }
                  onOpen={() => startAdjust(v)}
                  menuLabel={variantLabel(v)}
                  menu={
                    <>
                      <DropdownMenuItem onSelect={() => startAdjust(v)}><Boxes />Change stock</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setHistoryVariant(v)}><History />Stock history</DropdownMenuItem>
                      <DropdownMenuItem disabled={updateMutation.isPending} onSelect={() => handleToggleActive(v)}><Power />{v.is_active ? 'Stop selling' : 'Sell again'}</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" disabled={deleteMutation.isPending} onSelect={() => handleDelete(v)}><Trash2 />Delete…</DropdownMenuItem>
                    </>
                  }
                >
                  <PhoneRowMeta>
                    {!v.is_active && <Badge variant="secondary" className="shrink-0">Not sold</Badge>}
                    <span className="truncate">
                      {[v.price_override != null && formatMoney(v.price_override), `Alert at ${threshold}`].filter(Boolean).join(' · ')}
                      {' · '}<span className="font-mono text-[11px]">{v.sku}</span>
                    </span>
                  </PhoneRowMeta>
                </PhoneRow>
              );
            })}
          </PhoneList>
        )}
        {isMobile && (
          <div className="phone-footer">
            <Button onClick={() => { setError(''); setAddOpen(true); }}><Plus className="size-5" />Add size or colour</Button>
          </div>
        )}

        {!isLoading && variants.length > 0 && !isMobile && (
          <div className="overflow-x-auto mb-6">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-muted-foreground text-left">
                  <th className="py-2 pr-3 font-medium">SKU</th>
                  <th className="py-2 pr-3 font-medium">Size/Color</th>
                  <th className="py-2 pr-3 font-medium">Stock</th>
                  <th className="py-2 pr-3 font-medium">Threshold</th>
                  <th className="py-2 pr-3 font-medium">Price</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {variants.map((v) => {
                  const threshold = v.low_stock_threshold ?? 5;
                  const isLow = v.stock <= threshold && v.stock > 0;
                  const isOut = v.stock === 0;
                  return (
                    <tr key={v.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono text-xs break-all">{v.sku}</td>
                      <td className="py-2 pr-3 text-xs">
                        {[v.size, v.color].filter(Boolean).join(' / ') || '—'}
                      </td>
                      <td className="py-2 pr-3 tabular-nums">
                        <span className={isOut ? 'text-destructive font-medium' : isLow ? 'text-[var(--color-warning-text)] font-medium' : ''}>
                          {v.stock}
                        </span>
                        {isOut && <span className="ml-1 text-xs text-destructive">(out)</span>}
                        {isLow && !isOut && <span className="ml-1 text-xs text-[var(--color-warning-text)]">(low)</span>}
                      </td>
                      <td className="py-2 pr-3 text-xs text-muted-foreground tabular-nums">{threshold}</td>
                      <td className="py-2 pr-3 text-xs">
                        {v.price_override != null
                          ? formatMoney(v.price_override)
                          : <span className="text-muted-foreground">default</span>}
                      </td>
                      <td className="py-2 pr-3">
                        <Badge
                          asChild
                          variant={v.is_active ? 'default' : 'secondary'}
                          className="cursor-pointer text-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        >
                          <button
                            type="button"
                            aria-pressed={v.is_active}
                            aria-label={`Active: ${variantLabel(v)}`}
                            title={v.is_active ? 'Click to mark inactive' : 'Click to mark active'}
                            onClick={() => handleToggleActive(v)}
                            disabled={updateMutation.isPending}
                          >
                            {v.is_active ? 'Active' : 'Inactive'}
                          </button>
                        </Badge>
                      </td>
                      <td className="py-2">
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs"
                            onClick={() => startAdjust(v)}
                          >
                            Adjust
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            onClick={() => setHistoryVariant(historyVariant?.id === v.id ? null : v)}
                          >
                            History
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs hover:text-destructive"
                            onClick={() => handleDelete(v)}
                            disabled={deleteMutation.isPending}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!isMobile && <div className="border-t pt-4">
          <h3 className="text-sm font-semibold mb-3">Add variant</h3>
          {addFields}
        </div>}
      </SheetContent>
      {isMobile && (
        <>
          <Dialog open={!!adjustingVariant} onOpenChange={(next) => { if (!next) stopAdjust(); }}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Change stock</DialogTitle>
                <DialogDescription>{adjustingVariant && variantLabel(adjustingVariant)}</DialogDescription>
              </DialogHeader>
              {adjustFields}
            </DialogContent>
          </Dialog>
          <Dialog open={!!historyVariant} onOpenChange={(next) => { if (!next) setHistoryVariant(null); }}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Stock history</DialogTitle>
                <DialogDescription>{historyVariant && variantLabel(historyVariant)}</DialogDescription>
              </DialogHeader>
              <div>{historyBody}</div>
            </DialogContent>
          </Dialog>
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add size or colour</DialogTitle>
                <DialogDescription>Fill in a size, a colour or both.</DialogDescription>
              </DialogHeader>
              {addFields}
            </DialogContent>
          </Dialog>
        </>
      )}
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete this variant?"
        description={<>SKU {deleteTarget?.sku} is removed for good. A variant that is in a bag or an order can’t be deleted: mark it inactive instead.</>}
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        destructive
        onConfirm={() => deleteMutation.mutateAsync(deleteTarget!.id)}
      />
    </Sheet>
  );
}
