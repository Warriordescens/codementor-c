import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Auth0Provider, useAuth0 } from '@auth0/auth0-react';
import { api, setTokenProvider } from '../api/client';

const DEMO_STORAGE_KEY = 'codementor_demo_user';

const AUTH0_DOMAIN = (import.meta.env.VITE_AUTH0_DOMAIN || '').trim();
const AUTH0_CLIENT_ID = (import.meta.env.VITE_AUTH0_CLIENT_ID || '').trim();
const AUTH0_AUDIENCE = (import.meta.env.VITE_AUTH0_AUDIENCE || '').trim();
const AUTH0_ROLE_CLAIM =
  (import.meta.env.VITE_AUTH0_ROLE_CLAIM || 'https://codementor.local/role').trim();

export const HAS_AUTH0_CONFIG = Boolean(AUTH0_DOMAIN && AUTH0_CLIENT_ID);

const AuthContext = createContext(null);

function extractAuth0Role(auth0User) {
  if (!auth0User) return 'student';
  const claimVal =
    auth0User[AUTH0_ROLE_CLAIM] ||
    auth0User['https://codementor.local/role'] ||
    auth0User.app_metadata?.role ||
    auth0User.role;
  if (Array.isArray(claimVal)) return claimVal[0] || 'student';
  if (typeof claimVal === 'string' && claimVal) return claimVal;
  return 'student';
}

function DemoAuthBridge({ children }) {
  const [demoUsername, setDemoUsername] = useState(
    () => sessionStorage.getItem(DEMO_STORAGE_KEY) || ''
  );
  const [profile, setProfile] = useState(null);
  const [globalPedagogyMode, setGlobalPedagogyMode] = useState('socratic');
  const [authMode, setAuthMode] = useState('demo');
  const [aiMode, setAiMode] = useState('demo');
  const [isLoading, setIsLoading] = useState(Boolean(demoUsername));
  const [authError, setAuthError] = useState(null);

  const getAccessToken = useCallback(async () => {
    const active = demoUsername || sessionStorage.getItem(DEMO_STORAGE_KEY);
    return active ? `demo:${active}` : null;
  }, [demoUsername]);

  useEffect(() => {
    setTokenProvider(getAccessToken);
  }, [getAccessToken]);

  const refreshMe = useCallback(
    async (usernameOverride) => {
      const targetUser = usernameOverride ?? demoUsername;
      if (!targetUser) {
        setProfile(null);
        setIsLoading(false);
        return null;
      }
      setIsLoading(true);
      setAuthError(null);
      try {
        const data = await api.me(`demo:${targetUser}`);
        setProfile(data.user || null);
        if (data.globalPedagogyMode) setGlobalPedagogyMode(data.globalPedagogyMode);
        if (data.authMode) setAuthMode(data.authMode);
        if (data.aiMode) setAiMode(data.aiMode);
        return data;
      } catch (err) {
        setAuthError(
          err.message ||
            'No se pudo conectar con el servidor de CodeMentor C. Comprueba que el backend está activo en el puerto 3001.'
        );
        if (err.status === 401 || err.status === 404) {
          sessionStorage.removeItem(DEMO_STORAGE_KEY);
          setDemoUsername('');
          setProfile(null);
        }
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [demoUsername]
  );

  useEffect(() => {
    if (demoUsername) {
      refreshMe(demoUsername);
    } else {
      setProfile(null);
      setIsLoading(false);
    }
  }, [demoUsername, refreshMe]);

  const loginAsDemoUser = useCallback(
    async (username) => {
      const normalized = String(username || '').trim();
      if (!normalized) return;
      sessionStorage.setItem(DEMO_STORAGE_KEY, normalized);
      setDemoUsername(normalized);
      await refreshMe(normalized);
    },
    [refreshMe]
  );

  const loginWithAuth0 = useCallback(() => {
    setAuthError('Auth0 no está configurado en .env. Usando Modo Demo Local.');
  }, []);

  const logout = useCallback(() => {
    sessionStorage.removeItem(DEMO_STORAGE_KEY);
    setDemoUsername('');
    setProfile(null);
    setAuthError(null);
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
      isAuthenticated: Boolean(profile && demoUsername),
      isLoading,
      isDemoMode: true,
      authError,
      globalPedagogyMode,
      authMode,
      aiMode,
      loginWithAuth0,
      loginAsDemoUser,
      logout,
      getAccessToken,
      refreshMe,
      setGlobalPedagogyMode,
      updateUserPedagogy,
    }),
    [
      profile,
      demoUsername,
      isLoading,
      authError,
      globalPedagogyMode,
      authMode,
      aiMode,
      loginWithAuth0,
      loginAsDemoUser,
      logout,
      getAccessToken,
      refreshMe,
      updateUserPedagogy,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function Auth0Bridge({ children }) {
  const {
    user: auth0User,
    isAuthenticated: auth0Authenticated,
    isLoading: auth0Loading,
    error: auth0SdkError,
    loginWithRedirect,
    logout: auth0Logout,
    getAccessTokenSilently,
  } = useAuth0();

  const [profile, setProfile] = useState(null);
  const [globalPedagogyMode, setGlobalPedagogyMode] = useState('socratic');
  const [authMode, setAuthMode] = useState('auth0');
  const [aiMode, setAiMode] = useState('demo');
  const [profileLoading, setProfileLoading] = useState(false);
  const [authError, setAuthError] = useState(null);

  const getAccessToken = useCallback(async () => {
    if (!auth0Authenticated) return null;
    return getAccessTokenSilently(
      AUTH0_AUDIENCE ? { authorizationParams: { audience: AUTH0_AUDIENCE } } : undefined
    );
  }, [auth0Authenticated, getAccessTokenSilently]);

  useEffect(() => {
    setTokenProvider(getAccessToken);
  }, [getAccessToken]);

  const refreshMe = useCallback(async () => {
    if (!auth0Authenticated) {
      setProfile(null);
      return null;
    }
    setProfileLoading(true);
    setAuthError(null);
    try {
      const token = await getAccessToken();
      const data = await api.me(token);
      setProfile(data.user || null);
      if (data.globalPedagogyMode) setGlobalPedagogyMode(data.globalPedagogyMode);
      if (data.authMode) setAuthMode(data.authMode);
      if (data.aiMode) setAiMode(data.aiMode);
      return data;
    } catch (err) {
      setAuthError(err.message || 'Error al sincronizar perfil con el servidor.');
      return null;
    } finally {
      setProfileLoading(false);
    }
  }, [auth0Authenticated, getAccessToken]);

  useEffect(() => {
    if (!auth0Loading && auth0Authenticated) {
      refreshMe();
    } else if (!auth0Loading && !auth0Authenticated) {
      setProfile(null);
    }
  }, [auth0Loading, auth0Authenticated, refreshMe]);

  const loginWithAuth0 = useCallback(() => {
    return loginWithRedirect({
      authorizationParams: {
        redirect_uri: window.location.origin,
        ...(AUTH0_AUDIENCE ? { audience: AUTH0_AUDIENCE } : {}),
      },
    });
  }, [loginWithRedirect]);

  const loginAsDemoUser = useCallback(() => {
    setAuthError('Auth0 está activo; inicia sesión mediante Auth0 Universal Login.');
  }, []);

  const logout = useCallback(() => {
    setProfile(null);
    auth0Logout({ logoutParams: { returnTo: window.location.origin } });
  }, [auth0Logout]);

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

  const mergedUser = useMemo(() => {
    if (profile) return profile;
    if (!auth0User) return null;
    return {
      id: auth0User.sub,
      name: auth0User.name || auth0User.nickname || auth0User.email,
      email: auth0User.email,
      picture: auth0User.picture,
      role: extractAuth0Role(auth0User),
      pedagogyMode: null,
      classGroup: '1º DAW',
    };
  }, [profile, auth0User]);

  const value = useMemo(
    () => ({
      user: mergedUser,
      role: mergedUser?.role || null,
      isAuthenticated: Boolean(auth0Authenticated),
      isLoading: auth0Loading || (auth0Authenticated && profileLoading && !profile),
      isDemoMode: false,
      authError: authError || auth0SdkError?.message || null,
      globalPedagogyMode,
      authMode,
      aiMode,
      loginWithAuth0,
      loginAsDemoUser,
      logout,
      getAccessToken,
      refreshMe,
      setGlobalPedagogyMode,
      updateUserPedagogy,
    }),
    [
      mergedUser,
      auth0Authenticated,
      auth0Loading,
      profileLoading,
      profile,
      authError,
      auth0SdkError,
      globalPedagogyMode,
      authMode,
      aiMode,
      loginWithAuth0,
      loginAsDemoUser,
      logout,
      getAccessToken,
      refreshMe,
      updateUserPedagogy,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function AuthProvider({ children }) {
  if (HAS_AUTH0_CONFIG) {
    return (
      <Auth0Provider
        domain={AUTH0_DOMAIN}
        clientId={AUTH0_CLIENT_ID}
        authorizationParams={{
          redirect_uri: window.location.origin,
          ...(AUTH0_AUDIENCE ? { audience: AUTH0_AUDIENCE } : {}),
        }}
        useRefreshTokens={true}
        useRefreshTokensFallback={true}
        cacheLocation={
          import.meta.env.VITE_AUTH0_CACHE_LOCATION === 'localstorage'
            ? 'localstorage'
            : 'memory'
        }
      >
        <Auth0Bridge>{children}</Auth0Bridge>
      </Auth0Provider>
    );
  }
  return <DemoAuthBridge>{children}</DemoAuthBridge>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  }
  return ctx;
}
