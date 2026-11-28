import ca from './ca.js';
import en from './en.js';
import sr from './sr.js';

/**
 * Traducción ligera de la interfaz (castellano, català, English, Srpski).
 * Las claves son los textos en castellano: si falta una traducción se muestra el original.
 * El idioma se lee al cargar la página; cambiarlo guarda la preferencia y recarga.
 */

export const PREFS_STORAGE_KEY = 'codementor_prefs';

export const UI_LANGUAGES = [
  { id: 'ca', name: 'Català' },
  { id: 'es', name: 'Castellano' },
  { id: 'en', name: 'English' },
  { id: 'sr', name: 'Srpski' },
];

const DICTIONARIES = { ca, en, sr };

export function readLocalPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_STORAGE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function writeLocalPrefs(prefs) {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Almacenamiento no disponible (modo privado): la preferencia dura hasta recargar
  }
}

function detectBrowserLanguage() {
  const nav = String((typeof navigator !== 'undefined' && navigator.language) || 'es').toLowerCase();
  if (nav.startsWith('ca')) return 'ca';
  if (nav.startsWith('en')) return 'en';
  if (nav.startsWith('sr')) return 'sr';
  return 'es';
}

const stored = readLocalPrefs().language;
const currentLanguage = UI_LANGUAGES.some((l) => l.id === stored) ? stored : detectBrowserLanguage();

if (typeof document !== 'undefined') document.documentElement.lang = currentLanguage;

export function getUiLanguage() {
  return currentLanguage;
}

/**
 * Traduce un texto. Admite variables: t('Hola {name}', { name }) o t('{0} de {1}', [a, b]).
 */
export function t(text, vars) {
  let out = currentLanguage === 'es' ? text : (DICTIONARIES[currentLanguage]?.[text] ?? text);
  if (vars) out = out.replace(/\{(\w+)\}/g, (match, key) => (vars[key] !== undefined ? String(vars[key]) : match));
  return out;
}

/** Locale para fechas y números según el idioma de la interfaz. */
export function getLocale() {
  return { es: 'es-ES', ca: 'ca-ES', en: 'en-GB', sr: 'sr-RS' }[currentLanguage] || 'es-ES';
}
