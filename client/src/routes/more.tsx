import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { ChevronRight, LogOut, Settings } from 'lucide-react';
import { USER_ROLE } from 'shared';
import { useAuth } from '@/context/AuthContext';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PhoneHeader } from '@/components/layout/phone';
import { getInitials, navigationFor, tabsFor } from '@/components/layout/navigation';

export const Route = createFileRoute('/more')({ component: MorePage });

/** The phone's last tab: every page that isn't in the bottom bar, and the account. */
function MorePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const tabs = tabsFor(user?.role);
  const pages = navigationFor(user?.role).filter((item) => !tabs.includes(item));
  const row = 'nav-link flex min-h-14 w-full items-center gap-4 px-4 text-left text-[14px] active:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring';

  return (
    <DashboardLayout>
      <PhoneHeader title="More" />
      <div className="mx-auto flex max-w-lg flex-col gap-5 p-4">
        <h1 className="text-2xl font-semibold max-md:hidden">More</h1>
        <div className="flex items-center gap-3 rounded-2xl border bg-card p-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">
            {getInitials(user?.full_name, user?.email)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium">{user?.full_name}</p>
            <p className="truncate text-sm text-muted-foreground">{user?.email}</p>
            <p className="text-xs text-muted-foreground">{user?.role === USER_ROLE.MANAGER ? 'Manager' : 'Admin'}</p>
          </div>
        </div>

        {pages.length > 0 && (
          <nav aria-label="More pages" className="divide-y overflow-hidden rounded-2xl border bg-card">
            {pages.map((item) => (
              <Link key={item.href} to={item.href} className={row}>
                <item.icon className="size-5 text-muted-foreground" strokeWidth={1.6} />
                <span className="flex-1">{item.title}</span>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
              </Link>
            ))}
          </nav>
        )}

        <div className="divide-y overflow-hidden rounded-2xl border bg-card">
          {user?.role === USER_ROLE.ADMIN && (
            <Link to="/settings" className={row}>
              <Settings className="size-5 text-muted-foreground" strokeWidth={1.6} />
              <span className="flex-1">Settings</span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
            </Link>
          )}
          <button type="button" className={`${row} text-destructive`}
            onClick={async () => { await logout(); navigate({ to: '/login' }); }}>
            <LogOut className="size-5" strokeWidth={1.6} />
            Log out
          </button>
        </div>
      </div>
    </DashboardLayout>
  );
}
