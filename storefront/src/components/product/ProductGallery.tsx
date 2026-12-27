import { photoSrcSet, photoUrl } from '@/lib/image-sizes';
import { useEffect, useRef, useState } from 'react';
import type { GalleryPhoto } from '@/lib/gallery-photos';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * One large photo at a time: swipe (or trackpad) to move, arrows and thumbnails on desktop,
 * dashes on tablets, dots over the photo on phones, click to see it full screen. Never moves on its own.
 * When `photos` changes (a colour was picked) it goes back to the first photo.
 */
export function ProductGallery({ photos }: { photos: GalleryPhoto[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const photoKey = photos.map((photo) => photo.url).join('|');

  useEffect(() => {
    setIndex(0);
    trackRef.current?.scrollTo({ left: 0, behavior: 'auto' });
  }, [photoKey]);

  const goTo = (next: number) => {
    const target = Math.max(0, Math.min(photos.length - 1, next));
    const el = trackRef.current;
    if (el) el.scrollTo({ left: target * el.clientWidth, behavior: reducedMotion() ? 'auto' : 'smooth' });
    setIndex(target);
  };

  const onScroll = () => {
    const el = trackRef.current;
    if (el && el.clientWidth > 0) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowRight') { event.preventDefault(); goTo(index + 1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(index - 1); }
  };

  if (photos.length === 0) {
    return (
      <div className="product-photo flex items-center justify-center bg-surface sm:aspect-[4/5] text-label-caps text-foreground-faint">
        Image coming soon
      </div>
    );
  }

  const current = photos[Math.min(index, photos.length - 1)];
  const many = photos.length > 1;

  return (
    // On desktop, keep the 4:5 photo plus thumbnails within the window height.
    <div className="lg:mx-auto lg:max-w-[calc((100svh-260px)*0.8)]">
      <div className="group relative">
        <div
          ref={trackRef}
          onScroll={onScroll}
          onKeyDown={onKeyDown}
          tabIndex={many ? 0 : -1}
          role="region"
          aria-roledescription="carousel"
          aria-label={`Product photos, ${index + 1} of ${photos.length}`}
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground"
        >
          {photos.map((photo, i) => (
            <button
              key={`${photo.url}-${i}`}
              type="button"
              onClick={() => zoomRef.current?.showModal()}
              tabIndex={-1}
              aria-label={`View photo ${i + 1} full screen`}
              className="product-photo w-full shrink-0 snap-center sm:aspect-[4/5] overflow-hidden bg-surface cursor-zoom-in"
            >
              <img
                sizes="(min-width: 1024px) 58vw, 100vw"
                srcSet={photoSrcSet(photo.url)}
                src={photo.url}
                alt={i === 0 ? photo.alt : `${photo.alt}, view ${i + 1}`}
                loading={i === 0 ? 'eager' : 'lazy'}
                fetchPriority={i === 0 ? 'high' : 'auto'}
                decoding="async"
                draggable={false}
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>

        {many && (
          <>
            <ArrowButton side="left" disabled={index === 0} onClick={() => goTo(index - 1)} />
            <ArrowButton side="right" disabled={index >= photos.length - 1} onClick={() => goTo(index + 1)} />
            <p aria-hidden className="pointer-events-none absolute bottom-3 right-3 max-sm:hidden bg-background/85 px-2 py-1 text-[11px] tabular-nums tracking-wide text-foreground-muted">
              {index + 1} / {photos.length}
            </p>
            {/* Phones: above where the photo fades into the details, and to the side to keep off the product */}
            <div aria-hidden className="glass pointer-events-none absolute bottom-[84px] right-4 flex gap-1.5 rounded-full px-2.5 py-2 sm:hidden">
              {photos.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full transition-[width,background-color] duration-200 motion-reduce:transition-none ${
                  index === i ? 'w-4 bg-foreground' : 'w-1.5 bg-foreground/35'
                }`} />
              ))}
            </div>
          </>
        )}
      </div>

      {many && (
        <>
          {/* Desktop: thumbnails */}
          <div className="mt-3 hidden gap-2 overflow-x-auto [scrollbar-width:none] lg:flex" aria-label="Choose a photo">
            {photos.map((photo, i) => (
              <button
                key={`${photo.url}-thumb-${i}`}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Show photo ${i + 1} of ${photos.length}`}
                aria-current={i === index}
                className={`aspect-[4/5] w-[72px] shrink-0 overflow-hidden bg-surface border transition-[border-color,opacity] duration-150 motion-reduce:transition-none ${
                  i === index ? 'border-foreground opacity-100' : 'border-transparent opacity-70 hover:opacity-100'
                }`}
              >
                <img src={photoUrl(photo.url, 'thumb')} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>

          {/* Tablet: dashes */}
          <div className="mt-4 hidden items-center justify-center gap-2 sm:flex lg:hidden">
            {photos.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`View image ${i + 1} of ${photos.length}`}
                aria-current={index === i}
                className="flex h-6 w-8 items-center justify-center"
              >
                <span className={`h-px w-8 transition-[transform,background-color] duration-150 ease-[var(--motion-ease-out)] motion-reduce:transition-none ${
                  index === i ? 'scale-x-100 bg-foreground' : 'scale-x-50 bg-stone'
                }`} />
              </button>
            ))}
          </div>
        </>
      )}

      <dialog
        ref={zoomRef}
        onKeyDown={onKeyDown}
        onClick={(event) => { if (event.target === event.currentTarget) zoomRef.current?.close(); }}
        aria-label="Photo, full screen"
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-background p-0 backdrop:bg-background"
      >
        <div className="relative flex h-full w-full items-center justify-center">
          <img src={current.url} alt={current.alt} className="max-h-full max-w-full object-contain" />
          <button
            type="button"
            onClick={() => zoomRef.current?.close()}
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center bg-background/90 text-foreground"
            aria-label="Close full screen photo"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
          {many && (
            <>
              <ArrowButton side="left" disabled={index === 0} onClick={() => goTo(index - 1)} always />
              <ArrowButton side="right" disabled={index >= photos.length - 1} onClick={() => goTo(index + 1)} always />
              <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-[12px] tabular-nums text-foreground-muted">
                {index + 1} / {photos.length}
              </p>
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}

function ArrowButton({ side, disabled, onClick, always = false }: {
  side: 'left' | 'right';
  disabled: boolean;
  onClick: () => void;
  always?: boolean;
}) {
  if (disabled) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === 'left' ? 'Previous photo' : 'Next photo'}
      className={`absolute top-1/2 ${side === 'left' ? 'left-3' : 'right-3'} -translate-y-1/2 h-11 w-11 items-center justify-center bg-background/90 text-foreground
        transition-opacity duration-150 motion-reduce:transition-none
        ${always ? 'flex' : 'hidden lg:flex lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100'}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
        <path d={side === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
      </svg>
    </button>
  );
}
