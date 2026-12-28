import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { authService, type AuthUser } from '@/services/auth.service';
import { useQueryClient } from '@tanstack/react-query';
import { apiClient, hasSessionHint, isTemporary, signOutLater } from '@/services/api';
import { isOffline, onBackOnline } from '@/lib/connection';
import { loadAhead } from '@/lib/load-ahead';
import { forgetSavedData, keepSignedIn, savedUser } from '@/lib/saved-data';
import { refreshPush, turnPushOff } from '@/lib/push';
import { USER_ROLE } from 'shared';

interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

function isStaffUser(user: AuthUser): boolean {
  return user.role === USER_ROLE.ADMIN || user.role === USER_ROLE.MANAGER;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  // Opens straight away as whoever was signed in here last; the server confirms it below, and it
  // decides what every request may see or do.
  const [user, setUser] = useState<AuthUser | null>(savedUser);
  const [isLoading, setIsLoading] = useState(user === null);

  useEffect(() => {
    let confirmed = false;

    function signedOut() {
      apiClient.setAuthToken(null);
      setUser(null);
      setIsLoading(false);
      void forgetSavedData(queryClient);
    }

    // The access token is kept in memory only, so a page load restores the session from the
    // HttpOnly refresh cookie.
    async function confirmSession() {
      if (!hasSessionHint()) return signedOut();
      try {
        const token = await apiClient.restoreSession();
        const me = token ? await authService.me() : null;
        const authUser = me && { id: me.id, email: me.email, full_name: me.full_name, role: me.role };
        if (!authUser || !isStaffUser(authUser)) return signedOut();
        confirmed = true;
        keepSignedIn(authUser, queryClient);
        setUser(authUser);
        setIsLoading(false);
        loadAhead(queryClient, authUser);
      } catch (error) {
        // No internet is not a reason to sign anyone out.
        if (!isTemporary(error)) return signedOut();
        setIsLoading(false);
      }
    }

    window.addEventListener('bagstreet:auth-expired', signedOut);
    const stopWaiting = onBackOnline(() => {
      apiClient.finishSignOut().catch(() => {});
      if (!confirmed && hasSessionHint()) void confirmSession();
      void queryClient.invalidateQueries();
    });
    void confirmSession();

    return () => {
      window.removeEventListener('bagstreet:auth-expired', signedOut);
      stopWaiting();
    };
  }, [queryClient]);

  const userId = user?.id;
  useEffect(() => {
    if (userId) void refreshPush();
  }, [userId]);

  const login = async (email: string, password: string): Promise<AuthUser> => {
    await apiClient.finishSignOut().catch(() => {});
    const { access_token, user: authUser } = await authService.login(email, password);
    if (!isStaffUser(authUser)) {
      throw new Error('This account does not have admin access');
    }
    apiClient.setAuthToken(access_token);
    keepSignedIn(authUser, queryClient);
    setUser(authUser);
    loadAhead(queryClient, authUser);
    return authUser;
  };

  const logout = async () => {
    // While still signed in, and never in the way of logging out.
    if (!isOffline()) await turnPushOff().catch(() => {});
    try {
      await authService.logout();
    } catch {
      signOutLater();
    } finally {
      apiClient.setAuthToken(null);
      setUser(null);
      await forgetSavedData(queryClient);
    }
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
