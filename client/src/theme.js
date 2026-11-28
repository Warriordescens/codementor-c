/**
 * Tema configurable: color principal (acento) y tono de fondo.
 * Se aplica sobrescribiendo las variables de color de Tailwind en :root,
 * así que todas las pantallas cambian al instante sin recompilar.
 */

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const LIGHT_T = { 50: 0.88, 100: 0.76, 200: 0.56, 300: 0.34, 400: 0.15 };
const DARK_T = { 600: 0.2, 700: 0.42, 800: 0.6, 900: 0.75, 950: 0.86 };

export const ACCENTS = [
  { id: 'melocoton', name: 'Melocotón', base: '#d9925a' },
  { id: 'salvia', name: 'Salvia', base: '#8db37a' },
  { id: 'menta', name: 'Menta', base: '#5fb8a0' },
  { id: 'cielo', name: 'Cielo', base: '#6fa8c9' },
  { id: 'lavanda', name: 'Lavanda', base: '#a594d4' },
  { id: 'rosa', name: 'Rosa', base: '#d68aa6' },
  { id: 'mostaza', name: 'Mostaza', base: '#d2ad5c' },
];

export const TONES = [
  {
    id: 'calido',
    name: 'Cálido',
    description: 'Carbón cálido, como papel a la luz de una lámpara',
    light: '#fbf6ee',
    dark: '#171513',
    scale: ['#f7f2ea', '#ede6da', '#ddd3c3', '#c6baa7', '#a29683', '#827765', '#615849', '#474036', '#322d27', '#24201c', '#1a1714'],
  },
  {
    id: 'neutro',
    name: 'Neutro',
    description: 'Grises limpios, sin tinte de color',
    light: '#f6f6f6',
    dark: '#141414',
    scale: ['#f5f5f5', '#e8e8e8', '#d4d4d4', '#b8b8b8', '#949494', '#767676', '#585858', '#404040', '#2c2c2c', '#202020', '#161616'],
  },
  {
    id: 'noche',
    name: 'Noche',
    description: 'Azul medianoche, tranquilo para programar de noche',
    light: '#f1f4f9',
    dark: '#10131a',
    scale: ['#eef2f8', '#dfe5ef', '#c8d1df', '#a9b5c8', '#8592a8', '#68758c', '#4e586c', '#3a4253', '#2a303d', '#1e232d', '#151921'],
  },
];

export const DEFAULT_PREFS = { accent: 'melocoton', tone: 'calido' };

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

function mix(a, b, t) {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t));
}

function toHex(rgb) {
  return `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function accentScale(base, tone) {
  const b = hexToRgb(base);
  const light = hexToRgb(tone.light);
  const dark = hexToRgb(tone.dark);
  return Object.fromEntries(
    STEPS.map((s) => [s, s === 500 ? base : s < 500 ? toHex(mix(b, light, LIGHT_T[s])) : toHex(mix(b, dark, DARK_T[s]))])
  );
}

export function getAccent(id) {
  return ACCENTS.find((a) => a.id === id) || ACCENTS[0];
}

export function getTone(id) {
  return TONES.find((t) => t.id === id) || TONES[0];
}

/** Aplica el tema a la página (variables CSS en :root). */
export function applyTheme(prefs = {}) {
  if (typeof document === 'undefined') return;
  const tone = getTone(prefs.tone);
  const accent = getAccent(prefs.accent);
  const root = document.documentElement.style;

  const scale = accentScale(accent.base, tone);
  for (const s of STEPS) {
    root.setProperty(`--color-indigo-${s}`, scale[s]);
    root.setProperty(`--color-orange-${s}`, scale[s]);
  }
  tone.scale.forEach((value, i) => root.setProperty(`--color-slate-${STEPS[i]}`, value));
  root.setProperty('--color-white', tone.light);
  root.setProperty('--app-bg', tone.scale[10]);
  root.setProperty('--app-surface', tone.scale[9]);
  document.documentElement.dataset.tone = tone.id;
}
