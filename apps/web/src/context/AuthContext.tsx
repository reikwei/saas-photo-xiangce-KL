import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, apiRequest, setApiHandlers } from '../lib/api';
import { isTenantSuspended } from '../lib/format';
import type { AuthResponse, LoginTenant, Plan, Role, SessionUser } from '../types';

interface AuthState {
  user: SessionUser;
  tenant: LoginTenant | null;
  plan: Plan | null;
  impersonated: boolean;
  impersonatedBy: string | null;
}

interface AuthContextValue {
  auth: AuthState | null;
  loading: boolean;
  readOnly: boolean;
  suspended: boolean;
  isOwner: boolean;
  login: (
    email: string,
    password: string,
    options?: { role?: Role },
  ) => Promise<AuthResponse>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  updateUser: (user: SessionUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toAuthState(res: AuthResponse): AuthState {
  return {
    user: res.user,
    tenant: res.tenant,
    plan: res.plan,
    impersonated: Boolean(res.impersonated),
    impersonatedBy: res.impersonated_by ?? null,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [loading, setLoading] = useState(true);
  const [suspendedFlag, setSuspendedFlag] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await apiRequest<AuthResponse>('/api/auth/me', { skipAuthRedirect: true });
      setAuth(toAuthState(res));
      setSuspendedFlag(false);
    } catch {
      setAuth(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiRequest<AuthResponse>('/api/auth/me', { skipAuthRedirect: true });
        if (!cancelled) {
          setAuth(toAuthState(res));
          setSuspendedFlag(false);
        }
      } catch {
        if (!cancelled) setAuth(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setApiHandlers({
      onUnauthorized: () => {
        setAuth(null);
        setSuspendedFlag(false);
      },
      onSuspended: () => setSuspendedFlag(true),
    });
  }, []);

  const login = useCallback(
    async (email: string, password: string, options?: { role?: Role }) => {
      const res = await apiRequest<AuthResponse>('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        skipAuthRedirect: true,
      });
      if (options?.role && res.user.role !== options.role) {
        try {
          await apiRequest('/api/auth/logout', { method: 'POST', skipAuthRedirect: true });
        } catch {
          // ignore logout failure; the mismatch error is what matters
        }
        throw new ApiError(403, 'role_mismatch');
      }
      setAuth(toAuthState(res));
      setSuspendedFlag(false);
      return res;
    },
    [],
  );

  const updateUser = useCallback((user: SessionUser) => {
    setAuth((prev) => (prev ? { ...prev, user } : prev));
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', skipAuthRedirect: true });
    } catch {
      // logout is idempotent; clear local state regardless
    }
    setAuth(null);
    setSuspendedFlag(false);
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const suspendedByTenant = isTenantSuspended(auth?.tenant);
    return {
      auth,
      loading,
      suspended: suspendedByTenant || suspendedFlag,
      readOnly: suspendedByTenant || suspendedFlag,
      isOwner: auth?.user.role === 'owner',
      login,
      logout,
      refresh,
      updateUser,
    };
  }, [auth, loading, suspendedFlag, login, logout, refresh, updateUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
