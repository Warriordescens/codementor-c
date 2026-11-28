/** Idiomas de la interfaz y cómo se nombran en las instrucciones a la IA. */
export const UI_LANGUAGES = {
  es: 'español',
  ca: 'catalán',
  en: 'inglés',
  sr: 'serbio',
};

export function uiLanguageName(code) {
  return UI_LANGUAGES[code] || UI_LANGUAGES.es;
}
