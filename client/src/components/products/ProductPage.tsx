import { useState, type ReactNode } from 'react';
import type { ProductResponse } from 'shared';
import { Boxes, ChevronRight, Eye, ImageIcon, Link2, MoreHorizontal, Pencil, Star, Tag } from 'lucide-react';
import { useProducts } from '@/hooks/useProducts';
import { useProductVariants } from '@/hooks/useVariants';
import { useIsMobile } from '@/hooks/use-mobile';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuPhoneTitle, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { formatDate, formatMoney } from '@/lib/format';
import { noteColor, stockOf } from '@/lib/product-stock';
import { useOffline } from '@/lib/connection';
import { cn } from '@/lib/utils';
import { MenuItems, type ProductRowActions } from './ProductsDataTable';

interface ProductPageProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: ProductResponse;
  categoryName: (categoryId: string) => string;
  actions: ProductRowActions;
}

/**
 * Phones: one product at a glance, with its photos on top. Everything on it opens the screen that
 * changes it. Wider screens go straight to the editor.
 */
export function ProductPage({ open, onOpenChange, ...details }: ProductPageProps) {
  const isMobile = useIsMobile();
  const [scrolled, setScrolled] = useState(false);
  return (
    <Dialog open={open && isMobile} onOpenChange={onOpenChange}>
      <DialogContent phone="page" className="product-page" onScroll={(e) => {
        // Scrolling the photos sideways arrives here too.
        if (e.target === e.currentTarget) setScrolled(e.currentTarget.scrollTop > window.innerWidth * 0.6);
      }}>
        <Details {...details} scrolled={scrolled} />
      </DialogContent>
    </Dialog>
  );
}

function Details({ product: listed, categoryName, actions, scrolled }: Omit<ProductPageProps, 'open' | 'onOpenChange'> & { scrolled: boolean }) {
  // An edit can move the product out of the filtered list behind this page, so it is looked up by itself.
  const { data } = useProducts({ search: listed.sku, page: 1, limit: 5 });
  const product = data?.items.find((p) => p.id === listed.id) ?? listed;
  const { data: variants } = useProductVariants(product.id);
  const { total, note } = stockOf(product);
  const onSale = product.sale_price != null;

  return (
    <>
      <div className="phone-page-back justify-end">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-11 rounded-full" aria-label={`Actions for ${product.name}`}><MoreHorizontal className="size-5" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuPhoneTitle>{product.name}</DropdownMenuPhoneTitle>
            <MenuItems product={product} actions={actions} />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="product-page-fade" data-on={scrolled || undefined} />

      <Photos product={product} />

      <div className="product-page-details">
        <div className="space-y-5 px-4 pb-2 pt-6">
          <div>
            <DialogTitle className="text-[26px] leading-tight">{product.name}</DialogTitle>
            <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[15px] text-muted-foreground">
              <span aria-hidden="true" className={cn('size-2.5 rounded-full', product.is_active ? 'bg-[oklch(0.65_0.17_148)]' : 'bg-muted-foreground/50')} />
              {[
                product.is_active ? 'In the shop' : 'Hidden from the shop',
                categoryName(product.category_id),
                product.rating_count ? `★ ${product.rating_average} (${product.rating_count})` : null,
              ].filter(Boolean).join(' · ')}
            </p>
          </div>

          <div className="grid grid-cols-[auto_1fr_auto] divide-x">
            <Fact label={onSale ? <>Was <s>{formatMoney(product.price)}</s></> : 'Price'}>{formatMoney(product.sale_price ?? product.price)}</Fact>
            <Fact label={note ? <span className={cn('font-medium', noteColor(note.tone))}>{note.text}</span> : 'In stock'}>{total}</Fact>
            <Fact label="Options">{variants?.length ?? '–'}</Fact>
          </div>

          <Description text={product.description} />
        </div>

        <ul className="phone-list mx-0! pb-4">
          <Row icon={Boxes} title="Stock and sizes" value={`${total} in stock`} onOpen={() => actions.openStock(product)} />
          <Row needsInternet icon={Tag} title="Sale price" onOpen={() => actions.openSale(product)}
            value={!onSale ? 'Not on sale' : product.sale_ends_at ? `Until ${formatDate(product.sale_ends_at)}` : 'On sale'} />
          <Row needsInternet icon={Link2} title="Goes well with" onOpen={() => actions.openPairings(product)} />
          <SwitchRow icon={Eye} title="Show in the shop" on={product.is_active} onChange={() => actions.toggleVisible(product)} />
          <SwitchRow icon={Star} title="Feature on the homepage" on={product.is_featured} onChange={() => actions.toggleFeatured(product)} />
        </ul>
      </div>

      <div className="phone-footer">
        <Button needsInternet onClick={() => actions.edit(product)}><Pencil />Edit details</Button>
        <Button variant="secondary" onClick={() => actions.openStock(product)}><Boxes />Stock</Button>
      </div>
    </>
  );
}

/** The gallery, one photo at a time; swipe for the next. */
function Photos({ product }: { product: ProductResponse }) {
  const [shown, setShown] = useState(0);
  const photos = product.images?.length ? product.images : product.image_url ? [{ id: 'primary', url: product.image_url }] : [];
  return (
    <div className="product-page-photo">
      {photos.length === 0 && (
        <div className="flex h-full items-center justify-center text-muted-foreground"><ImageIcon className="size-8" strokeWidth={1.4} aria-hidden="true" /></div>
      )}
      <div className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
        onScroll={(e) => setShown(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {photos.map((photo, index) => (
          <img key={photo.id} src={photo.url} alt={`Photo ${index + 1} of ${photos.length}`} loading={index === 0 ? 'eager' : 'lazy'}
            className={cn('h-full w-full shrink-0 snap-center object-cover', !product.is_active && 'opacity-60 grayscale')} />
        ))}
      </div>
      {photos.length > 1 && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-10 flex justify-center">
          <span className="flex gap-1.5 rounded-full bg-black/35 px-2.5 py-1.5">
            {photos.map((photo, index) => <span key={photo.id} className={cn('size-1.5 rounded-full', index === shown ? 'bg-white' : 'bg-white/45')} />)}
          </span>
        </div>
      )}
    </div>
  );
}

function Fact({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0 px-4 first:pl-0 last:pr-0">
      <p className="whitespace-nowrap text-[17px] font-semibold tabular-nums">{children}</p>
      <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{label}</p>
    </div>
  );
}

function Description({ text }: { text: string }) {
  const [all, setAll] = useState(false);
  const long = text.length > 140 || text.split('\n').length > 3;
  return (
    <div>
      <DialogDescription className={cn('whitespace-pre-line text-[15px] leading-relaxed', text && 'text-foreground', long && !all && 'line-clamp-3')}>
        {text || 'No description yet.'}
      </DialogDescription>
      {long && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="-mb-2 min-h-11 text-[15px] font-medium underline underline-offset-4">
          {all ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  );
}

const rowClass = 'flex min-h-14 w-full items-center gap-3.5 px-4 text-left active:bg-muted disabled:opacity-40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring';

function Row({ icon: Icon, title, value, needsInternet, onOpen }: { icon: React.ElementType; title: string; value?: string; needsInternet?: boolean; onOpen: () => void }) {
  const offline = useOffline();
  return (
    <li>
      <button type="button" disabled={needsInternet && offline} onClick={onOpen} className={rowClass}>
        <Icon className="size-5 text-muted-foreground" strokeWidth={1.6} aria-hidden="true" />
        <span className="flex-1 text-base">{title}</span>
        {value && <span className="text-[15px] tabular-nums text-muted-foreground">{value}</span>}
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
      </button>
    </li>
  );
}

function SwitchRow({ icon: Icon, title, on, onChange }: { icon: React.ElementType; title: string; on: boolean; onChange: () => void }) {
  const offline = useOffline();
  return (
    <li>
      <button type="button" role="switch" disabled={offline} aria-checked={on} onClick={onChange} className={rowClass}>
        <Icon className="size-5 text-muted-foreground" strokeWidth={1.6} aria-hidden="true" />
        <span className="flex-1 text-base">{title}</span>
        <span aria-hidden="true" className={cn('h-[30px] w-[50px] rounded-full p-0.5 transition-colors', on ? 'bg-[oklch(0.65_0.17_148)]' : 'bg-[var(--color-border-strong)]')}>
          <span className={cn('ui-toggle-thumb block size-[26px] rounded-full bg-white shadow-sm', on && 'translate-x-5')} />
        </span>
      </button>
    </li>
  );
}
