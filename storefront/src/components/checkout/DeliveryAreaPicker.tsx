import { useId, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { formatPrice } from '@/lib/format';
import { searchDeliveryAreas, sortDeliveryAreas, type DeliveryArea } from '@/lib/delivery-areas';

/** Up to this many areas, the list is short enough to scan without a search box. */
const SEARCH_FROM = 8;

/**
 * The checkout's delivery areas as a visible list of radio rows, cheapest first, with a search box
 * when there are many. Each area names several places, so the search matches any of them.
 */
export function DeliveryAreaPicker({
  areas,
  value,
  onChange,
  freeDelivery,
}: {
  areas: DeliveryArea[];
  value: string;
  onChange: (id: string) => void;
  /** The order qualifies for free delivery: show each price struck through. */
  freeDelivery: boolean;
}) {
  const [query, setQuery] = useState('');
  const searchId = useId();
  const statusId = useId();

  const sorted = useMemo(() => sortDeliveryAreas(areas), [areas]);
  const searchable = sorted.length > SEARCH_FROM;
  const results = useMemo(() => (searchable ? searchDeliveryAreas(sorted, query) : sorted), [searchable, sorted, query]);

  // Keep the chosen area on screen while the customer searches for something else.
  const selected = sorted.find((area) => String(area.id) === value);
  const shown = selected && !results.includes(selected) ? [selected, ...results] : results;
  const searching = query.trim() !== '';

  return (
    <div className="mt-3">
      {searchable && (
        <div className="relative mb-2">
          <label htmlFor={searchId} className="sr-only">Find your delivery area</label>
          <Search aria-hidden="true" className="pointer-events-none absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-faint" />
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              // Enter picks the only match instead of submitting the checkout form.
              if (event.key !== 'Enter') return;
              event.preventDefault();
              if (results.length === 1) onChange(String(results[0]!.id));
            }}
            placeholder="Find your area, e.g. Ruaka"
            autoComplete="off"
            enterKeyHint="search"
            aria-describedby={statusId}
            className="w-full border-0 border-b border-stone bg-transparent py-2 pl-7 pr-8 text-[15px] font-light text-foreground placeholder:text-foreground-faint focus:border-foreground focus:outline-none focus:ring-0 [&::-webkit-search-cancel-button]:hidden"
          />
          {searching && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-0 top-1/2 -translate-y-1/2 p-1 text-foreground-muted hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <p id={statusId} role="status" className={searching ? 'py-2 text-[13px] text-foreground-muted' : 'sr-only'}>
        {results.length === 0
          ? `No delivery area lists “${query.trim()}”. Try a nearby town or estate, or contact us.`
          : searching
            ? `${results.length} ${results.length === 1 ? 'area' : 'areas'} found`
            : `${sorted.length} delivery areas`}
      </p>

      {shown.length > 0 && (
        <div
          className={`divide-y divide-border border-y border-border ${searchable ? 'max-h-[26rem] overflow-y-auto overscroll-contain' : ''}`}
        >
          {shown.map((area) => {
            const id = String(area.id);
            const checked = id === value;
            const price = Number(area.price);
            return (
              <label
                key={id}
                className={`flex cursor-pointer items-start justify-between gap-4 px-1 py-4 transition-colors duration-150 ${checked ? 'bg-[var(--surface)]' : 'hover:bg-[var(--surface)]/60'}`}
              >
                <span className="flex min-w-0 items-start gap-3">
                  <input
                    type="radio"
                    name="shipping_location"
                    value={id}
                    checked={checked}
                    onChange={() => onChange(id)}
                    required
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--espresso)]"
                  />
                  <span className="text-[15px] leading-6">
                    {area.name}
                    {area.is_pickup && <span className="block text-[13px] text-foreground-muted">Collect from the shop · no delivery address needed</span>}
                  </span>
                </span>
                <span className="shrink-0 pt-0.5 text-[14px] tabular-nums text-foreground-muted">
                  {price === 0 ? (
                    <span className="text-foreground">Free</span>
                  ) : freeDelivery ? (
                    <><span className="mr-2 line-through text-foreground-faint">{formatPrice(price)}</span>Free</>
                  ) : (
                    formatPrice(price)
                  )}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
