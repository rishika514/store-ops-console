import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { AuthUser, TokenResponse } from '../types';

interface AuthContextValue {
  accessToken: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  isSubmitting: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function parseErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data?.detail === 'string') {
      return data.detail;
    }
    if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
      return String(data.detail[0].msg);
    }
    if (typeof data?.message === 'string') {
      return data.message;
    }
  } catch {
    // Ignore JSON parsing errors and fall back.
  }
  return fallback;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // JWT tokens live strictly in React memory state — never localStorage or sessionStorage.
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadCurrentUser = useCallback(async (token: string): Promise<AuthUser> => {
    const meRes = await fetch('/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
      credentials: 'include',
    });
    if (!meRes.ok) {
      throw new Error('Could not load signed-in profile.');
    }
    return (await meRes.json()) as AuthUser;
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      setIsSubmitting(true);
      try {
        const res = await fetch('/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            username: email.trim(),
            password,
          }),
        });
        if (!res.ok) {
          throw new Error(await parseErrorMessage(res, 'Invalid email or password.'));
        }
        const tokens = (await res.json()) as TokenResponse;
        const profile = await loadCurrentUser(tokens.access_token);
        setAccessToken(tokens.access_token);
        setUser(profile);
      } finally {
        setIsSubmitting(false);
      }
    },
    [loadCurrentUser],
  );

  const register = useCallback(
    async (username: string, email: string, password: string) => {
      setIsSubmitting(true);
      try {
        const res = await fetch('/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            username: username.trim(),
            email: email.trim(),
            password,
          }),
        });
        if (!res.ok) {
          throw new Error(await parseErrorMessage(res, 'Could not create account.'));
        }
        const tokens = (await res.json()) as TokenResponse;
        const profile = await loadCurrentUser(tokens.access_token);
        setAccessToken(tokens.access_token);
        setUser(profile);
      } finally {
        setIsSubmitting(false);
      }
    },
    [loadCurrentUser],
  );

  const logout = useCallback(async () => {
    const token = accessToken;
    setAccessToken(null);
    setUser(null);
    try {
      await fetch('/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
    } catch {
      // Clear local auth state regardless of network outcome.
    }
  }, [accessToken]);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (accessToken) {
        headers.set('Authorization', `Bearer ${accessToken}`);
      }
      const response = await fetch(input, {
        ...init,
        headers,
        credentials: 'include',
      });
      if (response.status === 401) {
        setAccessToken(null);
        setUser(null);
      }
      return response;
    },
    [accessToken],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      accessToken,
      user,
      isAuthenticated: Boolean(accessToken),
      isSubmitting,
      login,
      register,
      logout,
      authFetch,
    }),
    [accessToken, user, isSubmitting, login, register, logout, authFetch],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
