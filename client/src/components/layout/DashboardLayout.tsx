import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { ChevronDown, LogOut, Settings, ShoppingBag } from 'lucide-react';
import { NotificationBell } from './NotificationBell';
import { OfflineNotice } from './OfflineNotice';
import { useNotificationStream } from '@/hooks/useNotifications';
import { USER_ROLE } from 'shared';
import { useIsMobile } from '@/hooks/use-mobile';
import { getInitials, isManagerPage, navigationFor } from './navigation';
import { PhoneTabs } from './phone';

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);

  const isMobile = useIsMobile();

  useNotificationStream();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      navigate({ to: '/login', replace: true });
    }
  }, [isLoading, isAuthenticated, navigate]);

  const isManager = user?.role === USER_ROLE.MANAGER;
  const isManagerAllowedPage = isManagerPage(location.pathname);
  const visibleNavigation = navigationFor(user?.role);

  useEffect(() => {
    if (!isLoading && isAuthenticated && isManager && !isManagerAllowedPage) {
      navigate({ to: '/orders', replace: true });
    }
  }, [isLoading, isAuthenticated, isManager, isManagerAllowedPage, navigate]);

  useEffect(() => {
    if (!accountMenuOpen) return;

    function handlePointerDown(event: MouseEvent) {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false);
        accountButtonRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  if (isLoading) {
    // The splash from index.html, until the session is back.
    if (isMobile) return <div role="status" aria-label="Loading" className="splash"><img src="/icon-192.png" alt="" /></div>;
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <div role="status" aria-label="Loading" className="h-8 w-8 animate-spin rounded-full border-4 border-solid border-primary border-r-transparent" />
      </div>
    );
  }

  if (!isAuthenticated) return null;

  if (isManager && !isManagerAllowedPage) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <div role="status" aria-label="Loading" className="h-8 w-8 animate-spin rounded-full border-4 border-solid border-primary border-r-transparent" />
      </div>
    );
  }

  const handleLogout = async () => {
    setAccountMenuOpen(false);
    await logout();
    navigate({ to: '/login' });
  };

  const handleSettings = () => {
    setAccountMenuOpen(false);
    if (user?.role === USER_ROLE.ADMIN) {
      navigate({ to: '/settings' });
    }
  };

  const userInitials = getInitials(user?.full_name, user?.email);
  const roleLabel = user?.role === USER_ROLE.MANAGER ? 'Manager' : 'Admin';

  return (
    <SidebarProvider>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[200] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:outline-none focus:ring-[3px] focus:ring-ring/50"
      >
        Skip to content
      </a>
      <div className="flex min-h-dvh w-full bg-background">
        {/* Phones have a bottom bar and a header per page (PhoneHeader) instead. */}
        {!isMobile && <Sidebar>
          <SidebarContent>
            {/* Brand */}
            <div className="border-b border-sidebar-border p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                  <ShoppingBag className="h-4 w-4" strokeWidth={1.5} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-sidebar-foreground">Bagstreet</p>
                  <p className="text-xs text-[var(--sidebar-fg-muted)]">{roleLabel}</p>
                </div>
              </div>
            </div>

            {/* Navigation */}
            <SidebarGroup>
              <SidebarGroupLabel>Management</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {visibleNavigation.map((item) => {
                    const isActive = location.pathname === item.href;
                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton asChild isActive={isActive}>
                          <Link to={item.href}>
                            <item.icon className="h-[18px] w-[18px]" strokeWidth={1.5} />
                            <span>{item.title}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>}

        {/* Main Content */}
        <main className="phone-screen flex-1 flex flex-col min-w-0">
          {/* Top Bar */}
          {!isMobile && <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
            <div className="flex h-14 items-center gap-4 px-4 sm:px-6">
              <SidebarTrigger />
              <div className="flex-1" />
              <div className="flex items-center gap-3">
                <NotificationBell />
                <div ref={accountMenuRef} className="relative">
                  <button
                    ref={accountButtonRef}
                    type="button"
                    onClick={() => setAccountMenuOpen((open) => !open)}
                    className="ui-press flex h-9 items-center gap-2 rounded-full border border-border bg-card px-1.5 pr-2 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    aria-controls="account-menu"
                    aria-expanded={accountMenuOpen}
                    aria-label="Open account menu"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums">
                      {userInitials}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.5} />
                  </button>

                  <div
                    inert={!accountMenuOpen}
                    data-state={accountMenuOpen ? 'open' : 'closed'}
                    id="account-menu"
                    className="ui-menu absolute right-0 top-11 z-[100] w-64 overflow-hidden rounded-xl border border-border bg-background shadow-[var(--shadow-dropdown)]"
                  >
                    <div className="border-b border-border px-4 py-3">
                      <p className="truncate text-sm font-medium">{user?.full_name}</p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">{user?.email}</p>
                      <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">{user?.role}</p>
                    </div>
                    <div className="p-1.5">
                      {user?.role === USER_ROLE.ADMIN && (
                        <button
                          type="button"
                          onClick={handleSettings}
                          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        >
                          <Settings className="h-4 w-4" strokeWidth={1.5} />
                          Settings
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-destructive/40"
                      >
                        <LogOut className="h-4 w-4" strokeWidth={1.5} />
                        Logout
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <OfflineNotice />
          </header>}

          {/* Page Content */}
          <div id="main-content" tabIndex={-1} className="flex-1 outline-none">{children}</div>
          {isMobile && <PhoneTabs />}
        </main>
      </div>
    </SidebarProvider>
  );
}
