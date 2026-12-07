import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import apiClient, {
  clearStoredAuth,
  getStoredToken,
  setUnauthorizedHandler,
  storeAuth,
} from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const forceClearSession = useCallback(() => {
    clearStoredAuth();
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(forceClearSession);
  }, [forceClearSession]);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const token = getStoredToken();
      if (!token) {
        if (active) setLoading(false);
        return;
      }

      try {
        const res = await apiClient.get('/auth/me');
        if (active) {
          setUser(res.data.user);
        }
      } catch {
        clearStoredAuth();
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const login = async (email, password) => {
    const res = await apiClient.post('/auth/login', { email, password });
    storeAuth(res.data.token, res.data.expires_at);
    setUser(res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await apiClient.post('/auth/register', payload);
    storeAuth(res.data.token, res.data.expires_at);
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // Clear local token even if server token already expired
    } finally {
      forceClearSession();
    }
  };

  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    isAdmin: user?.role === 'admin',
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
