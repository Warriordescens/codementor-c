import { Sprout } from 'lucide-react';
import { t as tr } from '../i18n';

/**
 * Catálogo del modo juego. Cada juego es un HTML autónomo dentro de
 * client/public/juegos/ que se abre incrustado en un iframe.
 * Para añadir uno nuevo: deja su HTML ahí y añade una entrada aquí.
 */
export const GAMES = [
  {
    id: 'sproutflow',
    title: 'SproutFlow',
    src: '/juegos/sproutflow.html',
    icon: Sprout,
    tone: 'emerald',
    tagline: tr('Programa robots jardineros con diagramas de flujo para automatizar un invernadero.'),
    concepts: ['Condicionales', 'Bucles', 'Variables'],
  },
];

export const GAME_BY_ID = Object.fromEntries(GAMES.map((g) => [g.id, g]));
