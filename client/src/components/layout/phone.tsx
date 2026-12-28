import { Fragment, useState, type ReactNode } from 'react';
import { Link, useLocation } from '@tanstack/react-router';
import { ArrowLeft, Menu, MoreHorizontal, Search, SlidersHorizontal } from 'lucide-react';
import { USER_ROLE } from 'shared';
import { useAuth } from '@/context/AuthContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuPhoneTitle, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { NotificationBell } from './NotificationBell';
import { OfflineNotice } from './OfflineNotice';
import { NewProductTab } from './NewProductTab';
import { tabsFor } from './navigation';

/*
 * Parts of the phone layout (below 768px). Each is hidden on wider screens, where the page's own
 * heading, toolbar and table show instead.
 */

/** Stays at the top of a page: its name, its main actions and the bell. Goes above the page's padding. */
export function PhoneHeader({ title, back = { to: '/more', title: 'More' }, children }: {
  title: string;
  /** The tab this page belongs under, when it isn't one itself. */
  back?: { to: '/more' | '/dashboard'; title: string };
  children?: ReactNode;
}) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const isTab = pathname === '/more' || tabsFor(user?.role).some((tab) => tab.href === pathname);
  if (!useIsMobile()) return null;
  return (
    <header className="phone-header">
      <div className="flex h-14 items-center gap-1 px-2">
        {!isTab && (
          <Link to={back.to} aria-label={`Back to ${back.title}`} className="nav-link flex size-11 shrink-0 items-center justify-center rounded-full active:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
            <ArrowLeft className="size-5" />
          </Link>
        )}
        <h1 className={cn('min-w-0 flex-1 truncate font-semibold', isTab ? 'pl-2 text-[22px] tracking-tight' : 'text-[18px]')}>{title}</h1>
        {children}
        <NotificationBell />
      </div>
      <OfflineNotice />
    </header>
  );
}

/** An icon in the phone header. */
export function PhoneHeaderButton({ label, className, ...props }: React.ComponentProps<typeof Button> & { label: string }) {
  return <Button variant="ghost" size="icon" aria-label={label} className={cn('rounded-full [&_svg]:size-5', className)} {...props} />;
}

/** Bottom bar with the pages used all day; everything else is under More. */
export function PhoneTabs() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const tabs = tabsFor(user?.role);
  // Reports open from Home.
  const current = pathname === '/reports' ? '/dashboard' : pathname;
  const onTab = tabs.some((tab) => tab.href === current);
  const items = [
    ...tabs.map((tab) => ({ href: tab.href, title: tab.tabTitle ?? tab.title, icon: tab.icon, active: current === tab.href })),
    { href: '/more' as const, title: 'More', icon: Menu, active: !onTab },
  ];
  return (
    <nav aria-label="Main" className="phone-tabs">
      {items.map((item, index) => (
        <Fragment key={item.href}>
          {index === 2 && user?.role === USER_ROLE.ADMIN && <NewProductTab />}
          <Link
            to={item.href}
            className="nav-link"
            aria-current={item.active ? 'page' : undefined}
            // Tapping the open tab goes back to the top of its list.
            onClick={(event) => {
              if (pathname !== item.href) return;
              event.preventDefault();
              window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
            }}
          >
            <item.icon className="size-[22px]" strokeWidth={item.active ? 2.2 : 1.6} />
            {item.title}
          </Link>
        </Fragment>
      ))}
    </nav>
  );
}

/** A list of PhoneRows, with a line between them. */
export function PhoneList({ label, children }: { label: string; children: ReactNode }) {
  return <ul aria-label={label} className="phone-list md:hidden">{children}</ul>;
}

/**
 * One row: tapping it opens the item, "⋯" lists everything else it can do.
 * `end` sits at the right edge, level with the title. It takes room from the title, so when names
 * are long put the value in a PhoneRowMeta instead.
 */
export function PhoneRow({ image, title, end, children, onOpen, menu, menuLabel, leading, selected }: {
  image?: ReactNode;
  title: ReactNode;
  end?: ReactNode;
  children?: ReactNode;
  onOpen?: () => void;
  menu?: ReactNode;
  /** What the menu applies to, as its heading. */
  menuLabel?: string;
  leading?: ReactNode;
  selected?: boolean;
}) {
  const body = (
    <>
      {image}
      <span className="block min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="line-clamp-2 min-w-0 text-[15px] font-medium leading-snug">{title}</span>
          {end && <span className="shrink-0 text-[15px] font-medium tabular-nums">{end}</span>}
        </span>
        {children}
      </span>
    </>
  );
  const bodyClass = cn('flex min-h-[76px] min-w-0 flex-1 items-center gap-3.5 py-4 text-left', leading ? 'pl-1' : 'pl-4', menu ? 'pr-1' : 'pr-4');
  return (
    <li className="flex items-stretch" data-selected={selected || undefined}>
      {leading}
      {onOpen
        ? <button type="button" onClick={onOpen} className={cn(bodyClass, 'active:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring')}>{body}</button>
        : <div className={bodyClass}>{body}</div>}
      {menu && (
        <div className="flex items-center pr-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="rounded-full hover:bg-transparent" aria-label={`Actions for ${menuLabel ?? 'this row'}`}>
                {/* Looks smaller than the 44px a finger needs. */}
                <span className="flex size-9 items-center justify-center rounded-full bg-background shadow-[0_2px_14px_rgb(0_0_0/0.1)]"><MoreHorizontal className="size-5" /></span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {menuLabel && <DropdownMenuPhoneTitle>{menuLabel}</DropdownMenuPhoneTitle>}
              {menu}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </li>
  );
}

/** Second line of a row. */
export function PhoneRowMeta({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('mt-1 flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground', className)}>{children}</span>;
}

/** Placeholder rows while a list loads. */
/** `photos` when the rows that follow have them. */
export function PhoneListLoading({ rows = 7, photos = false }: { rows?: number; photos?: boolean }) {
  return (
    <div role="status" aria-label="Loading" className="phone-list md:hidden">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={cn('flex items-center gap-3.5 px-4', photos ? 'h-24' : 'h-[76px]')}>
          {photos && <div className="skeleton size-16 rounded-xl" />}
          <div className="flex-1 space-y-2"><div className="skeleton h-4 w-2/3" /><div className="skeleton h-3 w-1/3" /></div>
        </div>
      ))}
    </div>
  );
}

/** Button that opens a list's filters in a sheet. */
export function PhoneFilters({ children, active, onClear, resultLabel, showLabel }: {
  children: ReactNode;
  /** How many filters are on. */
  active: number;
  onClear: () => void;
  /** e.g. "24 products", on the button that closes the filters. */
  resultLabel?: string;
  showLabel?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size={showLabel ? 'default' : 'icon'} className="relative shrink-0 rounded-xl bg-background md:hidden" onClick={() => setOpen(true)}
        aria-label={active ? `Filters, ${active} on` : 'Filters'}>
        <SlidersHorizontal className="size-[18px]" />
        {showLabel && 'Filters'}
        {active > 0 && (
          <span aria-hidden="true" className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">{active}</span>
        )}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Filters</DialogTitle>
            <DialogDescription className="sr-only">Choose what the list shows.</DialogDescription>
          </DialogHeader>
          <div className="space-y-5">{children}</div>
          <DialogFooter className="pt-2">
            <Button variant="outline" onClick={onClear} disabled={active === 0}>Clear all</Button>
            <Button onClick={() => setOpen(false)}>{resultLabel ? `Show ${resultLabel}` : 'Done'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Search box; `children` (usually PhoneFilters) sit beside it. */
export function PhoneSearch({ value, onChange, label, placeholder, children }: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex gap-2 md:hidden">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
          aria-label={label} placeholder={placeholder ?? label} value={value} onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          className="rounded-xl bg-background pl-10"
        />
      </div>
      {children}
    </div>
  );
}

/** One question in the filters sheet, answered by tapping a choice. */
export function PhoneFilterChoices<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}
            className={cn('min-h-11 rounded-full border px-4 text-sm active:opacity-70 focus-visible:outline-2 focus-visible:outline-ring',
              value === option.value ? 'border-primary bg-primary text-primary-foreground' : 'bg-card')}
          >
            {option.label}
            {option.count != null && <span className="ml-1.5 tabular-nums opacity-70">{option.count}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * A form that sits on the page on wider screens and is a full-screen page of its own on phones.
 * `open` and `onOpenChange` only matter on phones.
 */
export function PhoneFormPage({ open, onOpenChange, title, description, dirty, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  dirty?: boolean;
  children: ReactNode;
}) {
  if (!useIsMobile()) return children;
  return (
    <Dialog open={open} onOpenChange={onOpenChange} dirty={dirty}>
      <DialogContent phone="page">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={description ? undefined : 'sr-only'}>{description ?? title}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Previous and Next under a list; nothing when it fits on one page. */
export function PhonePager({ page, totalPages, onPageChange }: { page: number; totalPages: number; onPageChange: (page: number) => void }) {
  if (totalPages <= 1) return null;
  const go = (next: number) => { onPageChange(next); window.scrollTo(0, 0); };
  return (
    <div className="flex items-center justify-between gap-3 py-1 md:hidden">
      <Button variant="outline" onClick={() => go(page - 1)} disabled={page <= 1}>Previous</Button>
      <span className="text-sm tabular-nums text-muted-foreground">Page {page} of {totalPages}</span>
      <Button variant="outline" onClick={() => go(page + 1)} disabled={page >= totalPages}>Next</Button>
    </div>
  );
}

/** A message in place of a list with nothing in it. */
export function PhoneEmpty({ icon: Icon, title, hint, children }: { icon: React.ElementType; title: string; hint: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center text-muted-foreground md:hidden">
      <Icon className="size-7" strokeWidth={1.5} aria-hidden="true" />
      <div>
        <p className="font-medium text-foreground">{title}</p>
        <p className="mt-1 text-sm">{hint}</p>
      </div>
      {children}
    </div>
  );
}
