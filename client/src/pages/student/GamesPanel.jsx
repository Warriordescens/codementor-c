import { useRef } from 'react';
import { ArrowLeft, ChevronRight, Gamepad2, Maximize2 } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { GAMES, GAME_BY_ID } from '../../utils/games';
import { getUiLanguage, t as tr } from '../../i18n';

/** Tarjeta del catálogo: enlaza a #/alumno/actividades/modo/juego/<id> */
function GameCard({ game }) {
  const Icon = game.icon;
  return (
    <a
      href={`#/alumno/actividades/modo/juego/${game.id}`}
      className="group flex items-start gap-4 rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 transition hover:border-fuchsia-500/40 hover:bg-slate-800/60"
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-fuchsia-500/15 text-fuchsia-300">
        <Icon className="h-6 w-6" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-white">{game.title}</span>
          {game.concepts.map((c) => (
            <Badge key={c} tone="violet">{tr(c)}</Badge>
          ))}
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{game.tagline}</p>
      </div>
      <ChevronRight className="mt-3 h-4 w-4 shrink-0 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-fuchsia-300" />
    </a>
  );
}

/** Reproductor: el juego es un HTML autónomo, así que va en un iframe. */
function GamePlayer({ game }) {
  const frameRef = useRef(null);
  const Icon = game.icon;
  // El juego habla los mismos cuatro idiomas que la app, así que hereda el suyo
  const src = `${game.src}?embed=1&lang=${getUiLanguage()}`;

  const goFullscreen = () => {
    const el = frameRef.current;
    if (el?.requestFullscreen) el.requestFullscreen();
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <a
          href="#/alumno/actividades/modo/juego"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> {tr('Volver a los juegos')}
        </a>
        <span className="inline-flex items-center gap-2 text-sm font-bold text-white">
          <Icon className="h-4 w-4 text-fuchsia-300" /> {game.title}
        </span>
        <div className="flex-1" />
        <Button variant="secondary" size="sm" onClick={goFullscreen}>
          <Maximize2 className="h-4 w-4" /> {tr('Pantalla completa')}
        </Button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/60">
        <iframe
          ref={frameRef}
          src={src}
          title={game.title}
          className="block h-[calc(100vh-15rem)] min-h-[560px] w-full border-0 bg-white"
          allow="fullscreen"
        />
      </div>

      <p className="text-[11px] text-slate-500">
        {tr('Tu partida se guarda en este navegador.')}
      </p>
    </section>
  );
}

export default function GamesPanel({ gameSlug }) {
  const game = gameSlug ? GAME_BY_ID[gameSlug] : null;
  if (game) return <GamePlayer game={game} />;

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <Gamepad2 className="h-4 w-4 text-fuchsia-300" />
        <h2 className="text-sm font-bold text-slate-200">{tr('Juegos')}</h2>
        <span className="text-xs font-normal text-slate-500">({GAMES.length})</span>
      </div>
      {GAMES.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-800 px-4 py-6 text-center text-xs text-slate-500">
          {tr('Todavía no hay juegos disponibles.')}
        </p>
      ) : (
        <div className="space-y-2">
          {GAMES.map((g) => <GameCard key={g.id} game={g} />)}
        </div>
      )}
    </section>
  );
}
