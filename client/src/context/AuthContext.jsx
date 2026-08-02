import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../lib/api';

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [today, setToday] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function boot() {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      try {
        const data = await api.get('/auth/me');
        if (!active) return;
        setUser(data.user);
        setToday(data.today);
      } catch {
        /* token invalid — cleared by api layer */
      } finally {
        if (active) setLoading(false);
      }
    }
    boot();

    const onUnauthorized = () => {
      setUser(null);
      setToday(null);
    };
    window.addEventListener('korana:unauthorized', onUnauthorized);
    return () => {
      active = false;
      window.removeEventListener('korana:unauthorized', onUnauthorized);
    };
  }, []);

  const login = useCallback(async (username, password) => {
    const data = await api.post('/auth/login', { username, password });
    setToken(data.token);
    setUser(data.user);
    setToday(data.today);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setToday(null);
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const data = await api.get('/auth/me');
      setUser(data.user);
      setToday(data.today);
    } catch {
      /* ignore */
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, today, loading, login, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}
