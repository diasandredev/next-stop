import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { api } from '@/lib/api';
import { authClient } from '@/lib/authClient';
import { db } from '@/utils/db';
import type { AppUser } from '@/types/auth';

interface AuthContextType {
  user: AppUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isGoogleEnabled: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function mapAuthError(err: { code?: string; message?: string; status?: number }): Error & { code?: string } {
  const error = new Error(err.message || 'Authentication failed') as Error & { code?: string };
  const code = err.code ?? '';
  if (code === 'INVALID_EMAIL_OR_PASSWORD' || code === 'INVALID_PASSWORD' || code === 'USER_NOT_FOUND') {
    error.code = 'auth/invalid-credential';
  } else if (code === 'USER_ALREADY_EXISTS' || code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL') {
    error.code = 'auth/email-already-in-use';
  } else if (code === 'PASSWORD_TOO_SHORT') {
    error.code = 'auth/weak-password';
  } else if (err.status === 429) {
    error.code = 'auth/too-many-requests';
  } else {
    error.code = code || undefined;
  }
  return error;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { data: sessionData, isPending } = authClient.useSession();
  const [isGoogleEnabled, setIsGoogleEnabled] = useState(false);

  const user = useMemo<AppUser | null>(() => {
    const u = sessionData?.user;
    if (!u) return null;
    return {
      uid: u.id,
      email: u.email ?? null,
      displayName: u.name ?? null,
      photoURL: u.image ?? null,
    };
  }, [sessionData?.user]);

  useEffect(() => {
    if (isPending) return;
    if (user) {
      localStorage.setItem('kanban_auth', 'true');
    } else {
      localStorage.removeItem('kanban_auth');
    }
  }, [user, isPending]);

  useEffect(() => {
    let active = true;
    api
      .authProviders()
      .then((res) => {
        if (active) setIsGoogleEnabled(Boolean(res.google));
      })
      .catch(() => {
        // ignore provider check errors
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authClient.signIn.email({ email, password });
    if (res.error) {
      throw mapAuthError(res.error);
    }
  }, []);

  const signup = useCallback(async (email: string, password: string) => {
    const name = email.split('@')[0] || 'User';
    const res = await authClient.signUp.email({ email, password, name });
    if (res.error) {
      throw mapAuthError(res.error);
    }
  }, []);

  const loginWithGoogle = useCallback(async () => {
    const res = await authClient.signIn.social({
      provider: 'google',
      callbackURL: '/board',
    });
    if (res.error) {
      throw mapAuthError(res.error);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authClient.signOut();
    } finally {
      localStorage.clear();
      await db.clearAll();
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading: isPending,
        isGoogleEnabled,
        login,
        signup,
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
