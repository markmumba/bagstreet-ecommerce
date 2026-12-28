import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PhoneFormPage, PhoneHeader, PhoneHeaderButton, PhoneList, PhoneListLoading, PhoneRow, PhoneRowMeta } from '@/components/layout/phone';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    useShippingLocations,
    useCreateShippingLocation,
    useUpdateShippingLocation,
    useDeleteShippingLocation,
    useImportShippingCsv,
} from '@/hooks/useShipping';
import type { ShippingLocationResponse } from 'shared';
import { Eye, EyeOff, MoreHorizontal, Plus, Truck, Pencil, Trash2, Upload } from 'lucide-react';
import { CsvImportDialog } from '@/components/import/CsvImportDialog';
import { useIsMobile } from '@/hooks/use-mobile';
import { formatMoney } from '@/lib/format';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorNotice, errorMessage } from '@/components/ui/notice';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/lib/toast';

export const Route = createFileRoute('/shipping')({
    component: ShippingPage,
});

const formatPrice = (price: number) => formatMoney(price);

function ShippingPage() {
    const isMobile = useIsMobile();
    const { data: locations = [], isLoading } = useShippingLocations();
    const createMutation = useCreateShippingLocation();
    const updateMutation = useUpdateShippingLocation();
    const deleteMutation = useDeleteShippingLocation();
    const importMutation = useImportShippingCsv();

    const [showForm, setShowForm] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState({ name: '', price: '', is_active: true, is_pickup: false });
    const [formError, setFormError] = useState('');

    const resetForm = () => {
        setForm({ name: '', price: '', is_active: true, is_pickup: false });
        setFormError('');
        setEditingId(null);
        setShowForm(false);
    };

    const startCreate = () => { resetForm(); setShowForm(true); };
    const editing = locations.find((loc) => loc.id === editingId);
    const formDirty = form.name !== (editing?.name ?? '') || form.price !== (editing ? String(editing.price) : '')
        || form.is_active !== (editing?.is_active ?? true) || form.is_pickup !== (editing?.is_pickup ?? false);

    const startEdit = (loc: ShippingLocationResponse) => {
        setForm({ name: loc.name, price: String(loc.price), is_active: loc.is_active, is_pickup: loc.is_pickup });
        setEditingId(loc.id);
        setShowForm(true);
        setFormError('');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const price = parseFloat(form.price);
        if (!form.name.trim()) { setFormError('Enter a name for this delivery area.'); return; }
        if (isNaN(price) || price < 0) { setFormError('Enter a price of 0 or more.'); return; }

        try {
            if (editingId) {
                await updateMutation.mutateAsync({ id: editingId, data: { name: form.name, price, is_active: form.is_active, is_pickup: form.is_pickup } });
            } else {
                await createMutation.mutateAsync({ name: form.name, price, is_active: form.is_active, is_pickup: form.is_pickup });
            }
            resetForm();
        } catch (err) {
            setFormError(errorMessage(err, 'Could not save this delivery area. Check your connection and try again.'));
        }
    };

    const [deleteTarget, setDeleteTarget] = useState<ShippingLocationResponse | null>(null);
    const handleDelete = (loc: ShippingLocationResponse) => setDeleteTarget(loc);

    const handleToggleActive = async (loc: ShippingLocationResponse) => {
        try {
            await updateMutation.mutateAsync({ id: loc.id, data: { is_active: !loc.is_active } });
            toast.success(`${loc.name} is now ${loc.is_active ? 'hidden from' : 'available at'} checkout.`);
        } catch (err) {
            toast.error(errorMessage(err, `${loc.name} could not be updated. Try again.`));
        }
    };

    const formFields = (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-md:gap-5">
            <div className="space-y-1.5">
                <Label htmlFor="shipping-name" className="text-xs">Name</Label>
                <Input
                    id="shipping-name"
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Nairobi CBD"
                    autoComplete="off"
                    required
                />
            </div>
            <div className="space-y-1.5">
                <Label htmlFor="shipping-price" className="text-xs">Price (KES)</Label>
                <Input
                    id="shipping-price"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    value={form.price}
                    onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                    placeholder="e.g. 150"
                    className="tabular-nums"
                    required
                />
            </div>
            <div className="flex items-end gap-2 max-md:flex-col max-md:items-start max-md:[&>label]:min-h-11 max-md:[&>label]:pb-0 max-md:[&>label]:text-base">
                <label htmlFor="shipping-active" className="flex items-center gap-2 text-sm cursor-pointer pb-2">
                    <input
                        id="shipping-active"
                        type="checkbox"
                        checked={form.is_active}
                        onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                        className="h-4 w-4 rounded border-input accent-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    />
                    Offer at checkout
                </label>
                <label htmlFor="shipping-pickup" className="flex items-center gap-2 text-sm cursor-pointer pb-2" title="Customers collect from the shop, so checkout doesn't ask for an address">
                    <input
                        id="shipping-pickup"
                        type="checkbox"
                        checked={form.is_pickup}
                        onChange={(e) => setForm((f) => ({ ...f, is_pickup: e.target.checked }))}
                        className="h-4 w-4 rounded border-input accent-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    />
                    Store pick-up (no address)
                </label>
            </div>
            <ErrorNotice className="col-span-full">{formError}</ErrorNotice>
            <div className="phone-footer col-span-full flex gap-2">
                <Button
                    type="submit"
                    disabled={createMutation.isPending || updateMutation.isPending}
                >
                    {createMutation.isPending || updateMutation.isPending ? 'Saving…' : editingId ? 'Update' : 'Create'}
                </Button>
                <Button type="button" variant="outline" className="max-md:hidden" onClick={resetForm}>
                    Cancel
                </Button>
            </div>
        </form>
    );

    return (
        <DashboardLayout>
            <PhoneHeader title="Shipping">
                <PhoneHeaderButton needsInternet label="Add location" onClick={startCreate}><Plus /></PhoneHeaderButton>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild><PhoneHeaderButton label="More actions"><MoreHorizontal /></PhoneHeaderButton></DropdownMenuTrigger>
                    <DropdownMenuContent>
                        <DropdownMenuItem onSelect={() => setImportOpen(true)}><Upload />Import CSV</DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </PhoneHeader>
            <div className="p-4 sm:p-6 space-y-6 max-md:space-y-3">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 max-md:hidden">
                    <div className="flex items-center gap-3">
                        <Truck className="h-6 w-6 text-muted-foreground" />
                        <div>
                            <h1 className="text-2xl font-semibold leading-tight">Shipping locations</h1>
                            <p className="text-sm text-muted-foreground">
                                Manage delivery areas and flat-rate prices
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button variant="outline" onClick={() => setImportOpen(true)}>
                            <Upload className="h-4 w-4" />
                            Import CSV
                        </Button>
                        <Button onClick={startCreate}>
                            <Plus className="h-4 w-4" />
                            Add location
                        </Button>
                    </div>
                </div>

                {/* Inline form */}
                {isMobile ? (
                    <PhoneFormPage open={showForm} onOpenChange={(open) => { if (!open) resetForm(); }} dirty={formDirty}
                        title={editingId ? 'Edit location' : 'New location'} description="Delivery area and its flat price">
                        {formFields}
                    </PhoneFormPage>
                ) : showForm && (
                    <div className="space-y-4 rounded-xl border border-border bg-card p-5">
                        <h2 className="font-semibold text-sm">
                            {editingId ? 'Edit location' : 'New location'}
                        </h2>
                        {formFields}
                    </div>
                )}

                {/* Table */}
                {isLoading && <PhoneListLoading />}
                {locations.length > 0 && (
                    <PhoneList label="Shipping locations">
                        {locations.map((loc) => (
                            <PhoneRow key={loc.id} title={loc.name} onOpen={() => startEdit(loc)} menuLabel={loc.name}
                                menu={
                                    <>
                                        <DropdownMenuItem onSelect={() => startEdit(loc)}><Pencil />Edit</DropdownMenuItem>
                                        <DropdownMenuItem disabled={updateMutation.isPending} onSelect={() => handleToggleActive(loc)}>
                                            {loc.is_active ? <><EyeOff />Hide at checkout</> : <><Eye />Offer at checkout</>}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem variant="destructive" disabled={deleteMutation.isPending} onSelect={() => handleDelete(loc)}><Trash2 />Delete…</DropdownMenuItem>
                                    </>
                                }>
                                <PhoneRowMeta>
                                    <span className="shrink-0 font-medium tabular-nums text-foreground">{loc.price > 0 ? formatPrice(loc.price) : 'Free'}</span>
                                    <span className="truncate">· {[loc.is_active ? 'Offered at checkout' : 'Hidden at checkout', loc.is_pickup && 'store pick-up'].filter(Boolean).join(' · ')}</span>
                                </PhoneRowMeta>
                            </PhoneRow>
                        ))}
                    </PhoneList>
                )}
                {isLoading ? (
                    <div className="rounded-xl border bg-card p-6 max-md:hidden">
                        <div className="space-y-3">
                            <div className="skeleton h-8 w-36" />
                            <div className="skeleton h-4 w-52" />
                            <div className="skeleton h-28 w-full" />
                        </div>
                    </div>
                ) : locations.length === 0 ? (
                    <div className="flex h-[200px] flex-col items-center justify-center gap-3 rounded-xl border bg-card text-sm text-muted-foreground">
                        <Truck className="h-6 w-6" strokeWidth={1.5} />
                        <div className="text-center">
                            <p className="font-medium text-foreground">No shipping locations yet</p>
                            <p className="mt-1">Add a delivery area and flat-rate price.</p>
                        </div>
                        <Button onClick={startCreate}>Add location</Button>
                    </div>
                ) : (
                    <div className="overflow-x-auto rounded-xl border border-border bg-card max-md:hidden">
                        <table className="w-full text-[13px]">
                            <thead className="sticky top-0 z-10 bg-card">
                                <tr>
                                    <th className="table-header px-4 py-2.5 text-left">Name</th>
                                    <th className="table-header px-4 py-2.5 text-right">Price</th>
                                    <th className="table-header px-4 py-2.5 text-left">Status</th>
                                    <th className="table-header px-4 py-2.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {locations.map((loc) => (
                                    <tr key={loc.id} className="transition-colors hover:bg-[var(--color-bg-hover)]">
                                        <td className="px-4 py-2.5 font-medium">
                                            {loc.name}
                                            {loc.is_pickup && <Badge variant="neutral" className="ml-2 align-middle">pick-up</Badge>}
                                        </td>
                                        <td className="px-4 py-2.5 text-right font-medium tabular-nums">{formatPrice(loc.price)}</td>
                                        <td className="px-4 py-2.5">
                                            <button
                                                type="button"
                                                onClick={() => handleToggleActive(loc)}
                                                disabled={updateMutation.isPending}
                                                aria-pressed={loc.is_active}
                                                aria-label={`Offer ${loc.name} at checkout`}
                                                title={loc.is_active ? 'Click to hide at checkout' : 'Click to offer at checkout'}
                                                className="cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                                            >
                                                <Badge variant={loc.is_active ? 'success' : 'neutral'}>
                                                    {loc.is_active ? 'active' : 'inactive'}
                                                </Badge>
                                            </button>
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <div className="flex items-center justify-end gap-2">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => startEdit(loc)}
                                                    aria-label={`Edit ${loc.name}`}
                                                    title="Edit"
                                                >
                                                    <Pencil className="h-3.5 w-3.5" />
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => handleDelete(loc)}
                                                    disabled={deleteMutation.isPending}
                                                    aria-label={`Delete ${loc.name}`}
                                                    title="Delete"
                                                    className="text-destructive hover:text-destructive"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
            <CsvImportDialog
                open={importOpen}
                onOpenChange={setImportOpen}
                title="Import shipping locations"
                description="Upload delivery areas and flat-rate prices. Set is_pickup to true for collect-from-shop options. Duplicate location names are skipped."
                templateFilename="bagstreet-shipping-locations-template.csv"
                templateCsv={'name,price,is_active,is_pickup\nStore pick-up,0,true,true\nNairobi CBD,150,true,false\nWestlands,250,true,false\n'}
                onImport={async (file) => {
                    return importMutation.mutateAsync(file);
                }}
            />
            <ConfirmDialog
                open={!!deleteTarget}
                onOpenChange={(open) => !open && setDeleteTarget(null)}
                title="Delete delivery area?"
                description={<>“{deleteTarget?.name}” will no longer be offered at checkout. Past orders keep their delivery details.</>}
                confirmLabel="Delete"
                pendingLabel="Deleting…"
                destructive
                onConfirm={() => deleteMutation.mutateAsync(deleteTarget!.id)}
            />
        </DashboardLayout>
    );
}
