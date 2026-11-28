import { Gamepad2, GraduationCap, Wrench } from 'lucide-react';
import { t as tr } from '../i18n';

export const ACTIVITY_MODES = {
  learning: {
    id: 'aprendizaje',
    label: tr('Modo aprendizaje'),
    short: tr('Aprendizaje'),
    icon: GraduationCap,
    tone: 'indigo',
    text: tr('La IA te plantea un problema y lo resuelves con bloques. Se corrige al enviarlo.'),
  },
  correction: {
    id: 'correccion',
    label: tr('Modo corrección'),
    short: tr('Corrección'),
    icon: Wrench,
    tone: 'amber',
    text: tr('Un programa con errores en bloques: arréglalo. Al corregirlo verás su código en C.'),
  },
  game: {
    id: 'juego',
    label: tr('Modo juego'),
    short: tr('Juego'),
    icon: Gamepad2,
    tone: 'fuchsia',
    text: tr('Retos con puntos y niveles. Muy pronto.'),
  },
};

export const MODE_BY_SLUG = { aprendizaje: 'learning', correccion: 'correction', juego: 'game' };
