import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../api/client';
import { getUiLanguage, readLocalPrefs, writeLocalPrefs } from '../i18n';
import { applyTheme, DEFAULT_PREFS } from '../theme';
import { useAuth } from './AuthContext';

const PreferencesContext = createContext(null);

function initialPrefs() {
  return { ...DEFAULT_PREFS, ...readLocalPrefs(), language: getUiLanguage() };
}

/**
 * Preferencias de interfaz: idioma, color principal y tono de fondo.
 *  - Sin sesión: se guardan en este navegador (localStorage).
 *  - Con sesión: además se guardan en la cuenta y se recuperan al entrar desde otro equipo.
 * Cambiar el idioma recarga la página para traducir toda la interfaz de una vez.
 */
export function PreferencesProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const [prefs, setPrefs] = useState(initialPrefs);
  const [saving, setSaving] = useState(false);
  const syncedUserRef = useRef(null);

  useEffect(() => {
    applyTheme(prefs);
  }, [prefs]);

  // Al iniciar sesión: la configuración de la cuenta manda; si la cuenta no tiene, se sube la local
  useEffect(() => {
    if (!isAuthenticated || !user?.id || syncedUserRef.current === user.id) return;
    syncedUserRef.current = user.id;
    const remote = user.preferences || {};
    if (Object.keys(remote).length === 0) {
      apiFetch('/api/me/preferences', { method: 'PATCH', body: prefs }).catch(() => {});
      return;
    }
    const merged = { ...prefs, ...remote };
    writeLocalPrefs(merged);
    setPrefs(merged);
    if (merged.language && merged.language !== getUiLanguage()) window.location.reload();
  }, [isAuthenticated, user?.id, user?.preferences, prefs]);

  useEffect(() => {
    if (!isAuthenticated) syncedUserRef.current = null;
  }, [isAuthenticated]);

  const updatePrefs = useCallback(
    async (patch) => {
      const next = { ...prefs, ...patch };
      writeLocalPrefs(next);
      setPrefs(next);
      if (isAuthenticated) {
        setSaving(true);
        try {
          await apiFetch('/api/me/preferences', { method: 'PATCH', body: patch });
        } catch {
          // Se mantiene la copia local aunque falle el guardado en la cuenta
        } finally {
          setSaving(false);
        }
      }
      if (patch.language && patch.language !== getUiLanguage()) window.location.reload();
    },
    [prefs, isAuthenticated]
  );

  const resetPrefs = useCallback(
    () => updatePrefs({ accent: DEFAULT_PREFS.accent, tone: DEFAULT_PREFS.tone, colorblind: DEFAULT_PREFS.colorblind }),
    [updatePrefs]
  );

  const value = useMemo(
    () => ({ prefs, updatePrefs, resetPrefs, saving, savedInAccount: isAuthenticated }),
    [prefs, updatePrefs, resetPrefs, saving, isAuthenticated]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences debe usarse dentro de <PreferencesProvider>');
  return ctx;
}
