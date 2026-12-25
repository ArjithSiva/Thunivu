import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  AuthResponseSchema,
  type LoginRequest,
  type PublicUser,
  type RegisterRequest,
  type UpdateProfileRequest,
} from '@thunivu/shared';
import { apiRequest, ApiRequestError } from './api.js';
import { revokeAllObjectUrls } from './blobRegistry.js';
import { clearOfflineWordBank } from './offlineWordBank.js';

interface AuthContextValue {
  user: PublicUser | null;
  demoNotice: string | null;
  loading: boolean;
  wakingUp: boolean;
  refresh: () => Promise<void>;
  register: (input: RegisterRequest) => Promise<PublicUser>;
  login: (input: LoginRequest) => Promise<PublicUser>;
  logout: () => Promise<void>;
  updateProfile: (input: UpdateProfileRequest) => Promise<PublicUser>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [demoNotice, setDemoNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [wakingUp, setWakingUp] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    const coldStartTimer = window.setTimeout(() => setWakingUp(true), 3500);
    try {
      const raw = await apiRequest<unknown>('/api/auth/me');
      const parsed = AuthResponseSchema.parse(raw);
      setUser(parsed.user);
      setDemoNotice(parsed.demoNotice ?? null);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        setUser(null);
      } else {
        setUser(null);
      }
    } finally {
      window.clearTimeout(coldStartTimer);
      setWakingUp(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const register = useCallback(async (input: RegisterRequest) => {
    const raw = await apiRequest<unknown>('/api/auth/register', { method: 'POST', body: input });
    const parsed = AuthResponseSchema.parse(raw);
    setUser(parsed.user);
    setDemoNotice(parsed.demoNotice ?? null);
    return parsed.user;
  }, []);

  const login = useCallback(async (input: LoginRequest) => {
    const raw = await apiRequest<unknown>('/api/auth/login', { method: 'POST', body: input });
    const parsed = AuthResponseSchema.parse(raw);
    setUser(parsed.user);
    setDemoNotice(parsed.demoNotice ?? null);
    return parsed.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      // Shared-device privacy cleanup: revoke all in-memory audio blob URLs,
      // wipe opt-in offline Word Bank IndexedDB store, and clear session cache.
      revokeAllObjectUrls();
      await clearOfflineWordBank();
      try {
        window.sessionStorage.clear();
      } catch {
        // ignore
      }
      setUser(null);
    }
  }, []);

  const updateProfile = useCallback(async (input: UpdateProfileRequest) => {
    const raw = await apiRequest<unknown>('/api/auth/profile', { method: 'PATCH', body: input });
    const parsed = AuthResponseSchema.parse(raw);
    setUser(parsed.user);
    setDemoNotice(parsed.demoNotice ?? null);
    return parsed.user;
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, demoNotice, loading, wakingUp, refresh, register, login, logout, updateProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider.');
  return ctx;
}
