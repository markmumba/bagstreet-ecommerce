import { lazy, Suspense, useState } from 'react';
import { Plus } from 'lucide-react';
import type { ProductResponse } from 'shared';
import { useOffline } from '@/lib/connection';

const ProductDialog = lazy(() => import('@/components/products/ProductDialog').then((m) => ({ default: m.ProductDialog })));
const VariantsSheet = lazy(() => import('@/components/products/VariantsSheet').then((m) => ({ default: m.VariantsSheet })));

/** The plus in the phone's bottom bar: a new product, then its stock, over whatever page is open. */
export function NewProductTab() {
  const offline = useOffline();
  const [used, setUsed] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [created, setCreated] = useState<ProductResponse | null>(null);
  const [stockOpen, setStockOpen] = useState(false);
  return (
    <>
      <button type="button" aria-label="New product" aria-haspopup="dialog" disabled={offline} onClick={() => { setUsed(true); setFormOpen(true); }}>
        <span><Plus className="size-6" strokeWidth={2} /></span>
      </button>
      {used && (
        <Suspense>
          <ProductDialog open={formOpen} onOpenChange={setFormOpen} onOpenStock={(product) => { setCreated(product); setStockOpen(true); }} />
          <VariantsSheet open={stockOpen} onOpenChange={setStockOpen} product={created} />
        </Suspense>
      )}
    </>
  );
}
