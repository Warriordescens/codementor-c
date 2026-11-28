import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getStoredToken, setStoredToken, setUnauthorizedHandler } from '../api/client';
import { t as tr } from '../i18n';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken());
  const [profile, setProfile] = useState(null);
  const [globalPedagogyMode, setGlobalPedagogyMode] = useState('socratic');
  const [aiMode, setAiMode] = useState('demo');
  const [isLoading, setIsLoading] = useState(Boolean(getStoredToken()));
  const [authError, setAuthError] = useState(null);

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setProfile(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  const applyMe = useCallback((data) => {
    setProfile(data?.user || null);
    if (data?.globalPedagogyMode) setGlobalPedagogyMode(data.globalPedagogyMode);
    if (data?.aiMode) setAiMode(data.aiMode);
  }, []);

  const refreshMe = useCallback(async () => {
    const current = getStoredToken();
    if (!current) {
      setProfile(null);
      setIsLoading(false);
      return null;
    }
    setIsLoading(true);
    try {
      const data = await api.me(current);
      applyMe(data);
      setAuthError(null);
      return data;
    } catch (err) {
      if (err.status !== 401) {
        setAuthError(
          err.message || tr('No se pudo conectar con el servidor. Comprueba que el backend está activo.')
        );
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [applyMe]);

  useEffect(() => {
    if (token) refreshMe();
    else setIsLoading(false);
  }, [token, refreshMe]);

  const startSession = useCallback(
    async (result) => {
      setStoredToken(result.token);
      setToken(result.token);
      setProfile(result.user);
      setAuthError(null);
    },
    []
  );

  const login = useCallback(
    async (username, password) => {
      const result = await api.login({ username, password });
      await startSession(result);
      return result.user;
    },
    [startSession]
  );

  const register = useCallback(
    async (payload) => {
      const result = await api.register(payload);
      await startSession(result);
      return result.user;
    },
    [startSession]
  );

  const logout = useCallback(() => {
    clearSession();
    setAuthError(null);
    window.location.hash = '#/';
  }, [clearSession]);

  const getAccessToken = useCallback(async () => getStoredToken(), []);

  const updateUser = useCallback((nextUser) => {
    setProfile((prev) => {
      if (!nextUser) return null;
      return prev ? { ...prev, ...nextUser } : nextUser;
    });
  }, []);

  const updateUserPedagogy = useCallback((pedagogyMode, nextGlobalMode) => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            pedagogyMode,
            effectivePedagogyMode:
              pedagogyMode || nextGlobalMode || prev.effectivePedagogyMode || 'socratic',
          }
        : prev
    );
  }, []);

  const value = useMemo(
    () => ({
      user: profile,
      role: profile?.role || null,
      isAuthenticated: Boolean(profile && token),
      isLoading,
      authError,
      globalPedagogyMode,
      aiMode,
      login,
      register,
      logout,
      getAccessToken,
      refreshMe,
      updateUser,
      setGlobalPedagogyMode,
      updateUserPedagogy,
    }),
    [
      profile,
      token,
      isLoading,
      authError,
      globalPedagogyMode,
      aiMode,
      login,
      register,
      logout,
      getAccessToken,
      refreshMe,
      updateUser,
      updateUserPedagogy,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  }
  return ctx;
}
