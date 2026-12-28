import type { ReactNode } from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { ChevronRight, LogOut, Settings } from 'lucide-react';
import { USER_ROLE } from 'shared';
import { useAuth } from '@/context/AuthContext';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PhoneHeader } from '@/components/layout/phone';
import { getInitials, navigationFor, tabsFor, type NavigationItem } from '@/components/layout/navigation';

export const Route = createFileRoute('/more')({ component: MorePage });

/** Pages that run the business rather than the shop; any other page is listed under Shop. */
const BUSINESS: NavigationItem['href'][] = ['/reconciliation', '/users', '/compliance'];

const row = 'nav-link flex min-h-[52px] w-full items-center gap-4 px-4 text-left text-[15px] active:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring';

/** The phone's last tab: every page that isn't in the bottom bar, and the account. */
function MorePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const tabs = tabsFor(user?.role);
  const pages = navigationFor(user?.role).filter((item) => !tabs.includes(item));
  const isBusiness = (item: NavigationItem) => BUSINESS.includes(item.href);

  return (
    <DashboardLayout>
      <PhoneHeader title="More" />
      <div className="mx-auto flex max-w-lg flex-col gap-6 p-4">
        <h1 className="text-2xl font-semibold max-md:hidden">More</h1>
        <div className="flex items-center gap-3.5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">
            {getInitials(user?.full_name, user?.email)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-medium">{user?.full_name}</p>
            <p className="truncate text-sm text-muted-foreground">{user?.email}</p>
          </div>
          <span className="shrink-0 text-sm text-muted-foreground">{user?.role === USER_ROLE.MANAGER ? 'Manager' : 'Admin'}</span>
        </div>

        <PageGroup title="Shop" pages={pages.filter((item) => !isBusiness(item))} />
        <PageGroup title="Business" pages={pages.filter(isBusiness)} />
        <Group title="Account">
          {user?.role === USER_ROLE.ADMIN && <li><PageLink to="/settings" icon={Settings} title="Settings" /></li>}
          <li>
            <button type="button" className={`${row} text-destructive`}
              onClick={async () => { await logout(); navigate({ to: '/login' }); }}>
              <LogOut className="size-5" strokeWidth={1.6} aria-hidden="true" />
              Log out
            </button>
          </li>
        </Group>
      </div>
    </DashboardLayout>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="pb-1 text-xl font-semibold">{title}</h2>
      <ul className="phone-list md:divide-y">{children}</ul>
    </section>
  );
}

function PageGroup({ title, pages }: { title: string; pages: NavigationItem[] }) {
  if (pages.length === 0) return null;
  return <Group title={title}>{pages.map((item) => <li key={item.href}><PageLink to={item.href} icon={item.icon} title={item.title} /></li>)}</Group>;
}

function PageLink({ to, icon: Icon, title }: { to: NavigationItem['href'] | '/settings'; icon: NavigationItem['icon']; title: string }) {
  return (
    <Link to={to} className={row}>
      <Icon className="size-5 text-muted-foreground" strokeWidth={1.6} />
      <span className="flex-1">{title}</span>
      <ChevronRight className="size-4 text-muted-foreground/60" aria-hidden="true" />
    </Link>
  );
}
