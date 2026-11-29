import { z } from 'zod';

/** Idiomas de la interfaz y cómo se nombran en las instrucciones a la IA. */
export const UI_LANGUAGES = {
  es: 'español',
  ca: 'catalán',
  en: 'inglés',
  sr: 'serbio',
};

/**
 * Validación única del idioma de interfaz para todas las rutas (chat, práctica con IA,
 * generación de ejercicios y preferencias). Así añadir un idioma solo exige tocar UI_LANGUAGES.
 */
export const uiLanguageSchema = z.enum(Object.keys(UI_LANGUAGES));

export function uiLanguageName(code) {
  return UI_LANGUAGES[code] || UI_LANGUAGES.es;
}
