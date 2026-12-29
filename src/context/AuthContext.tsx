import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { AuthUser } from '../types';

const DEMO_SESSION_KEY = 'koskii_demo_session_v1';

interface StoredSession {
  token: string;
  user: AuthUser;
}

interface AuthContextValue {
  accessToken: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  isSubmitting: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  loginAsDemo: () => void;
  logout: () => Promise<void>;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function createDemoUser(username?: string, email?: string): AuthUser {
  const cleanEmail = (email || 'demo@koskii.com').trim() || 'demo@koskii.com';
  const cleanUsername =
    (username || cleanEmail.split('@')[0] || 'demo_operator').trim() || 'demo_operator';
  return {
    id: 'demo-user-1',
    username: cleanUsername,
    email: cleanEmail,
    is_active: true,
    is_verified: true,
    roles: ['operator'],
  };
}

function loadStoredSession(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(DEMO_SESSION_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as StoredSession;
    if (parsed?.token && parsed?.user?.email) {
      return parsed;
    }
  } catch {
    // Ignore storage read errors.
  }
  return null;
}

function saveStoredSession(session: StoredSession | null): void {
  try {
    if (session) {
      window.localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(DEMO_SESSION_KEY);
    }
  } catch {
    // Ignore storage write errors.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StoredSession | null>(() => loadStoredSession());
  const [isSubmitting, setIsSubmitting] = useState(false);

  const establishDemoSession = useCallback((username?: string, email?: string) => {
    const next: StoredSession = {
      token: 'demo-local-session',
      user: createDemoUser(username, email),
    };
    saveStoredSession(next);
    setSession(next);
  }, []);

  const login = useCallback(
    async (email: string, _password: string) => {
      setIsSubmitting(true);
      try {
        establishDemoSession(undefined, email);
      } finally {
        setIsSubmitting(false);
      }
    },
    [establishDemoSession],
  );

  const register = useCallback(
    async (username: string, email: string, _password: string) => {
      setIsSubmitting(true);
      try {
        establishDemoSession(username, email);
      } finally {
        setIsSubmitting(false);
      }
    },
    [establishDemoSession],
  );

  const loginAsDemo = useCallback(() => {
    establishDemoSession('ananya_ops', 'demo@koskii.com');
  }, [establishDemoSession]);

  const logout = useCallback(async () => {
    saveStoredSession(null);
    setSession(null);
  }, []);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      // Kept for compatibility; all pages read directly from the local mock store.
      const headers = new Headers(init.headers);
      if (session?.token) {
        headers.set('Authorization', `Bearer ${session.token}`);
      }
      return fetch(input, { ...init, headers });
    },
    [session?.token],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      accessToken: session?.token ?? null,
      user: session?.user ?? null,
      isAuthenticated: Boolean(session?.token),
      isSubmitting,
      login,
      register,
      loginAsDemo,
      logout,
      authFetch,
    }),
    [session, isSubmitting, login, register, loginAsDemo, logout, authFetch],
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
