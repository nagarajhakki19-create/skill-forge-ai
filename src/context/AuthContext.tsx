import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiService,
  type AuthUser,
  type LoginPayload,
  type RegisterPayload,
  setClientCsrfToken,
} from '../services/api';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const data = await apiService.auth.me();
      setUser(data.user);
      setClientCsrfToken(data.csrfToken);
      return data.user;
    } catch {
      setUser(null);
      setClientCsrfToken(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiService.auth
      .me()
      .then((data) => {
        if (!active) return;
        setUser(data.user);
        setClientCsrfToken(data.csrfToken);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setClientCsrfToken(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (payload: LoginPayload): Promise<AuthUser> => {
    const data = await apiService.auth.login(payload);
    setUser(data.user);
    setClientCsrfToken(data.csrfToken);
    return data.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload): Promise<AuthUser> => {
    const data = await apiService.auth.register(payload);
    setUser(data.user);
    setClientCsrfToken(data.csrfToken);
    return data.user;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    await apiService.auth.logout();
    localStorage.removeItem('sf_auth_token');
    localStorage.removeItem('sf_admin_token');
    localStorage.removeItem('sf_reg_session_id');
    setUser(null);
    setClientCsrfToken(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: user !== null,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
