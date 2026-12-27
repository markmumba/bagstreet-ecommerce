import type { ComponentType } from 'react';
import { LayoutDashboard, Tag, Package, ClipboardList, Users, Truck, BadgePercent, Scale, ShieldCheck, Gift, MessageSquareText } from 'lucide-react';
import { USER_ROLE } from 'shared';
import type { UserRole } from 'shared';

export type NavigationItem = {
  title: string;
  href: '/dashboard' | '/categories' | '/products' | '/orders' | '/gift-vouchers' | '/reviews' | '/reconciliation' | '/promotions' | '/shipping' | '/users' | '/compliance';
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  roles: UserRole[];
  /** Roles that get this page in the phone's bottom bar; for the others it's under More. */
  tabFor?: UserRole[];
  /** Shorter name for the bottom bar. */
  tabTitle?: string;
};

const { ADMIN, MANAGER } = USER_ROLE;

const navigation: NavigationItem[] = [
  { title: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, roles: [ADMIN], tabFor: [ADMIN], tabTitle: 'Home' },
  { title: 'Categories', href: '/categories', icon: Tag, roles: [ADMIN] },
  { title: 'Products', href: '/products', icon: Package, roles: [ADMIN], tabFor: [ADMIN] },
  { title: 'Orders', href: '/orders', icon: ClipboardList, roles: [ADMIN, MANAGER], tabFor: [ADMIN, MANAGER] },
  { title: 'Gift vouchers', href: '/gift-vouchers', icon: Gift, roles: [ADMIN, MANAGER], tabFor: [MANAGER], tabTitle: 'Vouchers' },
  { title: 'Reviews', href: '/reviews', icon: MessageSquareText, roles: [ADMIN] },
  { title: 'Reconciliation', href: '/reconciliation', icon: Scale, roles: [ADMIN] },
  { title: 'Promotions', href: '/promotions', icon: BadgePercent, roles: [ADMIN] },
  { title: 'Shipping', href: '/shipping', icon: Truck, roles: [ADMIN] },
  { title: 'Users', href: '/users', icon: Users, roles: [ADMIN] },
  { title: 'Compliance', href: '/compliance', icon: ShieldCheck, roles: [ADMIN] },
];

/** The pages a role can open, in sidebar order. */
export const navigationFor = (role?: UserRole) => navigation.filter((item) => role && item.roles.includes(role));

const TAB_ORDER: NavigationItem['href'][] = ['/dashboard', '/orders', '/products', '/gift-vouchers'];

/** The phone's bottom bar, before "More". */
export const tabsFor = (role?: UserRole) =>
  navigationFor(role)
    .filter((item) => role && item.tabFor?.includes(role))
    .sort((a, b) => TAB_ORDER.indexOf(a.href) - TAB_ORDER.indexOf(b.href));

/** Managers run the till: orders, walk-in sales and selling gift vouchers. */
export const isManagerPage = (pathname: string) => ['/orders', '/gift-vouchers', '/more'].includes(pathname);

export function getInitials(name?: string, email?: string) {
  const source = name?.trim() || email?.split('@')[0] || 'User';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}
