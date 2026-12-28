import { useState, useEffect, useRef } from 'react';
import type { ProductResponse } from 'shared';
import { Boxes, ChevronRight, ImageIcon, Plus, Star, X } from 'lucide-react';
import { useCreateProduct, useSetImageColors, useUpdateProduct, useUpdateProductForm } from '@/hooks/useProducts';
import { useProductVariants } from '@/hooks/useVariants';
import { useCategoryTree } from '@/hooks/useCategories';
import type { CategoryTreeNode } from 'shared';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ErrorNotice, errorMessage } from '@/components/ui/notice';
import { PRODUCT_PHOTO, shrinkImage } from '@/lib/shrink-image';

type Product = ProductResponse;

interface ProductDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product?: Product | null;
  /** Phones: goes on to the product's stock and sizes. */
  onOpenStock: (product: Product) => void;
}

const maxImageSizeMb = 15;
const maxImageCount = 8;
const maxImageSizeBytes = maxImageSizeMb * 1024 * 1024;

function formatFileSize(size: number) {
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(size / 1024))} KB`;
}

export function ProductDialog({ open, onOpenChange, product, onOpenStock }: ProductDialogProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviewUrls, setImagePreviewUrls] = useState<string[]>([]);
  const [imageInputKey, setImageInputKey] = useState(0);
  const [imageError, setImageError] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saveError, setSaveError] = useState('');
  // Saved photo id -> colour it shows ('' = every colour).
  const [photoColors, setPhotoColors] = useState<Record<string, string>>({});
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const { data: categoryTree } = useCategoryTree();
  const createMutation = useCreateProduct();
  const updateMutation = useUpdateProduct();
  const updateFormMutation = useUpdateProductForm();
  const setImageColorsMutation = useSetImageColors();
  const { data: variants = [] } = useProductVariants(product?.id ?? '');
  const colourOptions = [...new Set(variants.map((variant) => variant.color?.trim()).filter(Boolean))] as string[];
  const savedImages = product?.images ?? [];
  const changedPhotoColors = savedImages.filter((image) => (photoColors[image.id] ?? '') !== (image.color ?? ''));

  const isEditing = !!product;
  const isMobile = useIsMobile();
  const savedCategoryId = product?.category_id?.toString() ?? '';
  const categoryChanged = categoryId !== savedCategoryId;
  const dirty = name !== (product?.name ?? '')
    || description !== (product?.description ?? '')
    || price !== (product?.price.toString() ?? '')
    || categoryChanged
    || isActive !== (product?.is_active ?? true)
    || imageFiles.length > 0
    || changedPhotoColors.length > 0;
  const isLoading = createMutation.isPending || updateMutation.isPending || updateFormMutation.isPending || setImageColorsMutation.isPending;

  useEffect(() => {
    setSaveError('');
    if (product) {
      setName(product.name);
      setDescription(product.description || '');
      setPrice(product.price.toString());
      setCategoryId(product.category_id?.toString() || '');
      setImageFiles([]);
      setImageInputKey((key) => key + 1);
      setImageError('');
      setIsActive(product.is_active);
      setPhotoColors(Object.fromEntries((product.images ?? []).map((image) => [image.id, image.color ?? ''])));
    } else {
      setName('');
      setDescription('');
      setPrice('');
      setCategoryId('');
      setImageFiles([]);
      setImageInputKey((key) => key + 1);
      setImageError('');
      setIsActive(true);
    }
  }, [product, open]);

  useEffect(() => {
    const urls = imageFiles.map((file) => URL.createObjectURL(file));
    setImagePreviewUrls(urls);

    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [imageFiles]);

  const clearSelectedImages = () => {
    setImageFiles([]);
    setImageInputKey((key) => key + 1);
  };

  const handleImageChange = (files: FileList | null) => {
    setImageError('');
    const incomingFiles = Array.from(files ?? []);

    if (incomingFiles.length === 0) {
      return;
    }

    const duplicateKeys = new Set(imageFiles.map((file) => `${file.name}-${file.size}-${file.lastModified}`));
    const nextFiles = incomingFiles.filter((file) => !duplicateKeys.has(`${file.name}-${file.size}-${file.lastModified}`));

    if (nextFiles.length === 0) {
      setImageInputKey((key) => key + 1);
      return;
    }

    const remainingSlots = maxImageCount - imageFiles.length;
    if (nextFiles.length > remainingSlots) {
      setImageInputKey((key) => key + 1);
      setImageError(
        remainingSlots > 0
          ? `You can add ${remainingSlots} more image${remainingSlots === 1 ? '' : 's'}.`
          : `Choose up to ${maxImageCount} product images.`
      );
      return;
    }

    const oversizedFile = nextFiles.find((file) => file.size > maxImageSizeBytes);
    if (oversizedFile) {
      setImageInputKey((key) => key + 1);
      setImageError(`Image must be ${maxImageSizeMb}MB or smaller.`);
      return;
    }

    setImageFiles((currentFiles) => [...currentFiles, ...nextFiles]);
    setImageInputKey((key) => key + 1);
  };

  const removeSelectedImage = (indexToRemove: number) => {
    setImageFiles((files) => {
      const nextFiles = files.filter((_, index) => index !== indexToRemove);
      if (nextFiles.length === 0) setImageInputKey((key) => key + 1);
      return nextFiles;
    });
  };

  const makePrimaryImage = (primaryIndex: number) => {
    setImageFiles((files) => {
      const selected = files[primaryIndex];
      if (!selected) return files;
      return [selected, ...files.filter((_, index) => index !== primaryIndex)];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    setSaveError('');
    e.preventDefault();

    const missing: string[] = [];
    if (!name.trim()) missing.push('a name');
    if (!categoryId) missing.push('a category');
    const priceValue = Number(price);
    if (!price.trim() || !Number.isFinite(priceValue) || priceValue < 0) missing.push('a price of 0 or more');
    if (!isEditing && imageFiles.length === 0) missing.push('at least one image');
    if (missing.length > 0) {
      const list = missing.length === 1
        ? missing[0]
        : `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}`;
      setSaveError(`Add ${list} to save this product.`);
      return;
    }

    try {
      // Phone photos are several MB; shrink them first so uploads finish on mobile data.
      const uploads = await Promise.all(imageFiles.map((file) => shrinkImage(file, PRODUCT_PHOTO)));
      if (isEditing) {
        if (uploads.length > 0) {
          // Image selected: use multipart update.
          const formData = new FormData();
          formData.append('name', name.trim());
          formData.append('description', description.trim());
          formData.append('price', price);
          formData.append('is_active', String(isActive));
          if (categoryChanged) formData.append('category_id', categoryId);
          uploads.forEach((file) => formData.append('image_files', file));
          await updateFormMutation.mutateAsync({ id: product.id, data: formData });
        } else {
          await updateMutation.mutateAsync({
            id: product.id,
            data: {
              name: name.trim(),
              description: description.trim(),
              price: parseFloat(price),
              is_active: isActive,
              ...(categoryChanged && { category_id: categoryId }),
            },
          });
          // New photos replace the gallery, so colour tags only apply to the photos already saved.
          if (changedPhotoColors.length > 0) {
            await setImageColorsMutation.mutateAsync({
              id: product.id,
              images: changedPhotoColors.map((image) => ({ id: image.id, color: photoColors[image.id] || null })),
            });
          }
        }
      } else {
        const formData = new FormData();
        formData.append('name', name.trim());
        formData.append('description', description.trim());
        formData.append('price', price);
        formData.append('stock', '0');
        formData.append('category_id', categoryId);
        formData.append('is_active', String(isActive));
        uploads.forEach((file) => formData.append('image_files', file));
        const created = await createMutation.mutateAsync(formData);
        // A new product has no stock yet; on a phone, go straight on to adding it.
        if (isMobile && created) {
          resetForm();
          onOpenChange(false);
          onOpenStock(created);
          return;
        }
      }

      resetForm();
      onOpenChange(false);
    } catch (error) {
      setSaveError(errorMessage(error, 'The product could not be saved. Check the details and try again.'));
    }
  };

  const resetForm = () => {
    setName('');
    setDescription('');
    setPrice('');
    setCategoryId('');
    clearSelectedImages();
    setImageError('');
    setIsActive(true);
  };

  const submitLabel = isLoading
    ? imageFiles.length > 0
      ? imageFiles.length === 1 ? 'Optimizing image…' : 'Optimizing images…'
      : 'Saving…'
    : isEditing
      ? isMobile ? 'Save' : 'Update'
      : 'Create';
  const canAddImages = imageFiles.length < maxImageCount;

  return (
    <Dialog open={open} onOpenChange={onOpenChange} dirty={dirty}>
      <DialogContent phone="page" className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl">
            {isEditing ? 'Edit product' : 'Create product'}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update the product details below.'
              : 'Add a new product to your inventory.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="space-y-6 mt-4">
          <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1 max-md:gap-6">
            <div className="space-y-2">
              <Label htmlFor="name">
                Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Product name"
                required
                maxLength={200}
                disabled={isLoading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="category">
                Category <span className="text-destructive">*</span>
              </Label>
              <Select
                value={categoryId}
                onValueChange={setCategoryId}
                disabled={isLoading}
              >
                <SelectTrigger id="category">
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {(categoryTree ?? []).map((parent: CategoryTreeNode) => (
                    parent.children.length > 0 ? (
                      <div key={parent.id}>
                        <div className="px-2 py-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          {parent.name}
                        </div>
                        {/* Normally only subcategories can be picked; show the parent if the product is in it now. */}
                        {String(parent.id) === savedCategoryId && (
                          <SelectItem value={savedCategoryId}>{parent.name}</SelectItem>
                        )}
                        {parent.children.map((child) => (
                          <SelectItem key={child.id} value={child.id}>
                            › {child.name}
                          </SelectItem>
                        ))}
                      </div>
                    ) : (
                      <SelectItem key={parent.id} value={parent.id}>
                        {parent.name}
                      </SelectItem>
                    )
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe this product…"
              rows={3}
              maxLength={1000}
              disabled={isLoading}
            />
            <p className="text-xs text-muted-foreground">
              {description.length}/1000 characters
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="price">
              Price <span className="text-destructive">*</span>
            </Label>
            <Input
              id="price"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0.00"
              required
              disabled={isLoading}
            />
          </div>

          {product && (
            <button type="button" disabled={isLoading} onClick={() => onOpenStock(product)}
              className="flex min-h-14 w-full items-center gap-3 rounded-xl border bg-card px-4 text-left active:bg-muted focus-visible:outline-2 focus-visible:outline-ring md:hidden">
              <Boxes className="size-5 text-muted-foreground" strokeWidth={1.6} />
              <span className="flex-1 text-[14px] font-medium">Stock and sizes</span>
              <span className="text-sm tabular-nums text-muted-foreground">{product.total_stock ?? product.stock} in stock</span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
            </button>
          )}

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="imageFile">
                Product images {!isEditing && <span className="text-destructive">*</span>}
              </Label>
              <p className="text-xs text-muted-foreground">
                Add up to {maxImageCount} images. The first image is used as the main product image.
                {isEditing ? ' Selecting new images replaces the current gallery (and its colour tags).' : ''}
              </p>
            </div>

            {isEditing && (product?.images?.length || product?.image_url) && imageFiles.length === 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Current gallery</p>
                {colourOptions.length > 0 && savedImages.length > 0 ? (
                  <>
                    <p className="text-xs text-muted-foreground">
                      Pick the colour each photo shows. On the shop, choosing that colour shows its photos.
                      Leave group shots and close-ups on “All colours”.
                    </p>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {savedImages.map((image, index) => (
                        <div key={image.id} className="overflow-hidden rounded-lg border bg-background">
                          <div className="relative aspect-square bg-muted">
                            <img
                              src={image.url}
                              alt={`Photo ${index + 1} of ${product.name}`}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                            {index === 0 && (
                              <span className="absolute left-1.5 top-1.5 rounded-md bg-background/90 px-1.5 py-0.5 text-[10px] font-medium text-foreground shadow-sm">
                                Main
                              </span>
                            )}
                          </div>
                          <div className="p-2">
                            <label htmlFor={`photo-colour-${image.id}`} className="sr-only">
                              Colour shown in photo {index + 1}
                            </label>
                            <select
                              id={`photo-colour-${image.id}`}
                              value={photoColors[image.id] ?? ''}
                              onChange={(e) => setPhotoColors((current) => ({ ...current, [image.id]: e.target.value }))}
                              disabled={isLoading}
                              className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                            >
                              <option value="">All colours</option>
                              {colourOptions.map((colour) => (
                                <option key={colour} value={colour}>{colour}</option>
                              ))}
                              {photoColors[image.id] && !colourOptions.includes(photoColors[image.id]) && (
                                <option value={photoColors[image.id]}>{photoColors[image.id]} (no longer a colour)</option>
                              )}
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="flex gap-2 overflow-x-auto rounded-lg border bg-muted/30 p-2">
                    {(product.images?.length ? product.images : [{ id: 'primary', url: product.image_url }]).map((image, index) => (
                      <div key={image.id} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                        <img
                          src={image.url}
                          alt={`Photo ${index + 1} of ${product.name}`}
                          width={80}
                          height={80}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        {index === 0 && (
                          <span className="absolute left-1.5 top-1.5 rounded-md bg-background/90 px-1.5 py-0.5 text-[10px] font-medium text-foreground shadow-sm">
                            Main
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {colourOptions.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Add colours under Variants to match photos to colours.
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Input
                ref={imageInputRef}
                key={imageInputKey}
                id="imageFile"
                type="file"
                accept="image/jpeg,image/png,image/jpg,image/webp,image/heic,image/heif"
                multiple
                onChange={(e) => handleImageChange(e.target.files)}
                className="sr-only"
                disabled={isLoading || !canAddImages}
              />
              <Button
                type="button"
                variant="outline"
                className="max-md:h-12 max-md:flex-1"
                onClick={() => imageInputRef.current?.click()}
                disabled={isLoading || !canAddImages}
              >
                <Plus className="h-4 w-4" strokeWidth={1.8} />
                {imageFiles.length > 0 ? 'Add images' : 'Choose images'}
              </Button>
              <p className="text-xs text-muted-foreground">
                {imageFiles.length}/{maxImageCount} selected
              </p>
            </div>

            {imageFiles.length > 0 && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {imageFiles.map((file, index) => (
                  <div
                    key={`${file.name}-${file.size}-${file.lastModified}`}
                    className={cn(
                      'group relative overflow-hidden rounded-lg border bg-background',
                      index === 0 && 'border-primary shadow-sm'
                    )}
                  >
                    <div className="aspect-square bg-muted">
                      {imagePreviewUrls[index] ? (
                        <img
                          src={imagePreviewUrls[index]}
                          alt={`New photo ${index + 1}: ${file.name}`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                          <ImageIcon className="h-5 w-5" strokeWidth={1.7} />
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => removeSelectedImage(index)}
                      className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-background/95 text-muted-foreground shadow-sm transition hover:text-destructive max-md:size-10"
                      aria-label={`Remove ${file.name}`}
                      disabled={isLoading}
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.9} />
                    </button>

                    {index === 0 ? (
                      <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-md bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground shadow-sm">
                        <Star className="h-3 w-3 fill-current" strokeWidth={1.7} />
                        Main
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => makePrimaryImage(index)}
                        aria-label={`Make photo ${index + 1} the main photo`}
                        className="absolute left-1.5 top-1.5 rounded-md bg-background/95 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground shadow-sm reveal-on-hover hover:text-foreground max-md:min-h-10 max-md:px-2.5 max-md:text-xs"
                        disabled={isLoading}
                      >
                        Make main
                      </button>
                    )}

                    <div className="space-y-0.5 p-2">
                      <p className="truncate text-xs font-medium text-foreground" title={file.name}>
                        {file.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{formatFileSize(file.size)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {imageError && <p role="alert" className="text-xs text-destructive">{imageError}</p>}
          </div>

          <div className="flex items-center space-x-2 max-md:min-h-11">
            <input
              type="checkbox"
              id="isActive"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              disabled={isLoading}
              className="h-4 w-4 rounded border-input accent-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            />
            <Label htmlFor="isActive" className="font-normal">
              Product is active and available for sale
            </Label>
          </div>

          <ErrorNotice>{saveError}</ErrorNotice>

          <div className="phone-footer flex justify-end gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              className="max-md:hidden"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading}
            >
              {submitLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
