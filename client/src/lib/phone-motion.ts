import type { ParsedLocation } from '@tanstack/react-router';

/*
 * How phone screens change (styles: "Phone motion" in index.css). A page under a tab slides over it
 * like the full-screen editing pages do, going back slides it away, and tabs change at once.
 */

const isPhone = window.matchMedia('(max-width: 767px)');
const reducesMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/**
 * Swiping back on an iPhone already slides the screen. Ours would play a second time, so
 * `data-swiped` switches it off for that one change.
 */
let swipedTimer: number | undefined;
window.addEventListener('popstate', (event) => {
  if (!(event as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition) return;
  const root = document.documentElement;
  root.dataset.swiped = '';
  window.clearTimeout(swipedTimer);
  swipedTimer = window.setTimeout(() => { delete root.dataset.swiped; }, 500);
}, { capture: true });

const isTab = (path: string) => document.querySelector(`.phone-tabs a[href="${CSS.escape(path)}"]`) !== null;

type PageChange = { fromLocation?: ParsedLocation; toLocation: ParsedLocation; pathChanged: boolean };

const pageChange = {
  types: ({ fromLocation, toLocation, pathChanged }: PageChange): string[] | false => {
    if (!isPhone.matches || reducesMotion.matches || !fromLocation || !pathChanged) return false;
    if ('swiped' in document.documentElement.dataset) return false;
    if (!document.querySelector('.phone-tabs') || toLocation.pathname === '/login') return ['fade'];
    const from = isTab(fromLocation.pathname);
    const to = isTab(toLocation.pathname);
    return from !== to && [from ? 'forward' : 'back'];
  },
};

/** Browsers that can't tell the kinds apart change screens at once, as before. */
export const phonePageTransition = CSS.supports('selector(:active-view-transition-type(forward))') ? pageChange : false;

let shownPath: string | undefined;

/**
 * A new page starts at the top; Back returns to where it was. Setting the position as the page
 * changes also matters to the slide: Safari would otherwise picture a shorter page scrolled past
 * its end, with nothing below it.
 */
export const pageScroll = {
  // Filters and open items are in the address too, and must not move the page.
  scrollRestoration: ({ location }: { location: ParsedLocation }) => {
    const changed = location.pathname !== shownPath;
    shownPath = location.pathname;
    return changed;
  },
  // On phones each tab keeps its place, however it is reached.
  getScrollRestorationKey: (location: ParsedLocation) =>
    isPhone.matches && isTab(location.pathname) ? location.href : location.state.__TSR_key ?? location.href,
};
