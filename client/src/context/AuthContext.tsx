import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { authService, type AuthUser } from '@/services/auth.service';
import { apiClient, hasSessionHint } from '@/services/api';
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
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    function handleAuthExpired() {
      apiClient.setAuthToken(null);
      setUser(null);
      setIsLoading(false);
    }

    window.addEventListener('bagstreet:auth-expired', handleAuthExpired);

    if (!hasSessionHint()) {
      setIsLoading(false);
      return () => window.removeEventListener('bagstreet:auth-expired', handleAuthExpired);
    }

    // The access token is kept in memory only, so a page load restores the session from the
    // HttpOnly refresh cookie.
    apiClient
      .restoreSession()
      .then((token) => (token ? authService.me() : null))
      .then((me) => {
        if (!me) {
          apiClient.setAuthToken(null);
          return;
        }
        const authUser = { id: me.id, email: me.email, full_name: me.full_name, role: me.role };
        if (!isStaffUser(authUser)) {
          apiClient.setAuthToken(null);
          setUser(null);
          return;
        }
        setUser(authUser);
      })
      .catch(() => {
        apiClient.setAuthToken(null);
      })
      .finally(() => setIsLoading(false));

    return () => window.removeEventListener('bagstreet:auth-expired', handleAuthExpired);
  }, []);

  const userId = user?.id;
  useEffect(() => {
    if (userId) void refreshPush();
  }, [userId]);

  const login = async (email: string, password: string): Promise<AuthUser> => {
    const { access_token, user: authUser } = await authService.login(email, password);
    if (!isStaffUser(authUser)) {
      throw new Error('This account does not have admin access');
    }
    apiClient.setAuthToken(access_token);
    setUser(authUser);
    return authUser;
  };

  const logout = async () => {
    // While still signed in, and never in the way of logging out.
    await turnPushOff().catch(() => {});
    try {
      await authService.logout();
    } finally {
      apiClient.setAuthToken(null);
      setUser(null);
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
