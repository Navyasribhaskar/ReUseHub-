import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { PublicUser, UserRole } from '../../shared/types.ts';
import { apiRequest, setAuthToken } from '../lib/api.ts';

interface AuthContextValue {
  user: PublicUser | null;
  unreadNotifications: number;
  adminClaimRequired: boolean;
  envAdminConfigured: boolean;
  loading: boolean;
  refreshUser: () => Promise<void>;
  refreshSetupStatus: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
  login: (email: string, password: string) => Promise<PublicUser>;
  register: (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    city: string;
    location: string;
    primaryRole: Exclude<UserRole, 'admin'>;
    roles: Exclude<UserRole, 'admin'>[];
  }) => Promise<PublicUser>;
  claimAdmin: (payload: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<PublicUser>;
  logout: () => Promise<void>;
  updateLocalUser: (user: PublicUser) => void;
  setUnreadNotifications: (count: number) => void;
  hasRole: (role: UserRole) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [adminClaimRequired, setAdminClaimRequired] = useState(false);
  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);
  const [loading, setLoading] = useState(true);

  const refreshSetupStatus = useCallback(async () => {
    try {
      const res = await apiRequest<{ adminClaimRequired: boolean; envAdminConfigured: boolean }>(
        '/api/auth/setup-status',
      );
      setAdminClaimRequired(res.adminClaimRequired);
      setEnvAdminConfigured(res.envAdminConfigured);
    } catch {
      // Ignore setup status fetch error on boot
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: PublicUser; unreadNotifications: number }>('/api/auth/me');
      setUser(res.user);
      setUnreadNotifications(res.unreadNotifications);
    } catch {
      setAuthToken(null);
      setUser(null);
      setUnreadNotifications(0);
    }
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    if (!user) {
      setUnreadNotifications(0);
      return;
    }
    try {
      const res = await apiRequest<{ unreadCount: number }>('/api/notifications');
      setUnreadNotifications(res.unreadCount);
    } catch {
      // Quietly ignore
    }
  }, [user]);

  useEffect(() => {
    (async () => {
      await refreshSetupStatus();
      setLoading(false);
    })();
  }, [refreshSetupStatus]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setAuthToken(res.token);
    setUser(res.user);
    try {
      const notif = await apiRequest<{ unreadCount: number }>('/api/notifications');
      setUnreadNotifications(notif.unreadCount);
    } catch {
      setUnreadNotifications(0);
    }
    return res.user;
  }, []);

  const register = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
      city: string;
      location: string;
      primaryRole: Exclude<UserRole, 'admin'>;
      roles: Exclude<UserRole, 'admin'>[];
    }) => {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/register', {
        method: 'POST',
        body: payload,
      });
      setAuthToken(res.token);
      setUser(res.user);
      setUnreadNotifications(1);
      return res.user;
    },
    [],
  );

  const claimAdmin = useCallback(
    async (payload: { fullName: string; email: string; password: string }) => {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/claim-admin', {
        method: 'POST',
        body: payload,
      });
      setAuthToken(res.token);
      setUser(res.user);
      setAdminClaimRequired(false);
      return res.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
    setUnreadNotifications(0);
  }, []);

  const hasRole = useCallback(
    (role: UserRole) => Boolean(user && (user.primaryRole === role || user.roles.includes(role))),
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        unreadNotifications,
        adminClaimRequired,
        envAdminConfigured,
        loading,
        refreshUser,
        refreshSetupStatus,
        refreshUnreadCount,
        login,
        register,
        claimAdmin,
        logout,
        updateLocalUser: setUser,
        setUnreadNotifications,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
