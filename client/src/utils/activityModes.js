import { Gamepad2, GraduationCap, Wrench } from 'lucide-react';

export const ACTIVITY_MODES = {
  learning: {
    id: 'aprendizaje',
    label: 'Modo aprendizaje',
    short: 'Aprendizaje',
    icon: GraduationCap,
    tone: 'indigo',
    text: 'La IA te plantea un problema y lo resuelves con bloques. Se corrige al enviarlo.',
  },
  correction: {
    id: 'correccion',
    label: 'Modo corrección',
    short: 'Corrección',
    icon: Wrench,
    tone: 'amber',
    text: 'Un programa con errores en bloques: arréglalo. Al corregirlo verás su código en C.',
  },
  game: {
    id: 'juego',
    label: 'Modo juego',
    short: 'Juego',
    icon: Gamepad2,
    tone: 'fuchsia',
    text: 'Retos con puntos y niveles. Muy pronto.',
  },
};

export const MODE_BY_SLUG = { aprendizaje: 'learning', correccion: 'correction', juego: 'game' };
