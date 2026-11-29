import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Gamepad2, Maximize2, Medal, Loader2 } from 'lucide-react';
import { api } from '../../api/client';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import UserAvatar from '../../components/ui/UserAvatar';
import { GAMES, GAME_BY_ID } from '../../utils/games';
import { getUiLanguage, t as tr } from '../../i18n';

const SCORE_INTERVAL_MS = 20000;   // cada cuánto se envía la partida al servidor
const BOARD_INTERVAL_MS = 30000;   // cada cuánto se refresca la clasificación

function formatScore(n) {
  const v = Number(n) || 0;
  if (v < 10000) return String(v);
  if (v < 1e6) return `${(v / 1000).toFixed(1)}k`;
  if (v < 1e9) return `${(v / 1e6).toFixed(2)}M`;
  return `${(v / 1e9).toFixed(2)}B`;
}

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

/** Clasificación de la clase: por dinero o por prestigio. */
function Leaderboard({ gameId, refreshKey }) {
  const [board, setBoard] = useState(null);
  const [order, setOrder] = useState('money');
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    api
      .getGameLeaderboard(gameId, order)
      .then((data) => { setBoard(data); setError(null); })
      .catch((err) => setError(err.message));
  }, [gameId, order]);

  useEffect(() => {
    load();
    const id = setInterval(load, BOARD_INTERVAL_MS);
    return () => clearInterval(id);
  }, [load, refreshKey]);

  const tabs = [
    { id: 'money', label: tr('Dinero') },
    { id: 'petals', label: tr('Prestigio') },
  ];

  return (
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Medal className="h-4 w-4 text-amber-300" />
        <h3 className="text-sm font-bold text-white">{tr('Clasificación de la clase')}</h3>
        {board?.classroom?.name && (
          <span className="text-[11px] text-slate-500">{board.classroom.name}</span>
        )}
        <div className="flex-1" />
        <div className="flex gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setOrder(tab.id)}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                order === tab.id
                  ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="mt-2 text-xs text-rose-300">{error}</p>}

      {!board && !error ? (
        <div className="flex justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
        </div>
      ) : board?.entries?.length ? (
        <ul className="mt-3 space-y-1.5">
          {board.entries.map((e) => (
            <li
              key={e.userId}
              className={`flex items-center gap-3 rounded-xl px-3 py-2 text-xs ${
                e.isMe ? 'bg-indigo-500/10 ring-1 ring-indigo-500/30' : 'bg-slate-800/50'
              }`}
            >
              <span className="w-6 shrink-0 text-center font-mono font-bold text-slate-400">
                {e.rank}
              </span>
              <UserAvatar name={e.name} avatarColor={e.avatarColor} avatarUrl={e.avatarUrl} size="sm" />
              <span className="min-w-0 flex-1 truncate font-semibold text-slate-100">{e.name}</span>
              <span
                className="font-mono text-[11px] text-slate-400"
                title={tr('Dinero de la partida actual')}
              >
                ✿{formatScore(e.score)}
              </span>
              <span
                className={`font-mono text-[11px] ${order === 'money' ? 'font-bold text-amber-300' : 'text-slate-400'}`}
                title={tr('Récord histórico de dinero')}
              >
                ★{formatScore(e.bestScore)}
              </span>
              <span
                className={`font-mono text-[11px] ${order === 'petals' ? 'font-bold text-amber-300' : 'text-slate-400'}`}
                title={tr('Pétalos Dorados y ciclos completados')}
              >
                🌼{formatScore(e.petals)}
                {e.cycles > 0 && <span className="text-slate-500"> ·{e.cycles}</span>}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 rounded-xl border border-dashed border-slate-800 px-4 py-5 text-center text-[11px] text-slate-500">
          {tr('Nadie de la clase ha jugado todavía. Sé el primero.')}
        </p>
      )}

      <p className="mt-2 text-[10px] text-slate-500">
        {tr('✿ dinero actual · ★ récord histórico · 🌼 pétalos de prestigio y ciclos')}
      </p>
    </section>
  );
}

/** Reproductor: el juego es un HTML autónomo, así que va en un iframe. */
function GamePlayer({ game }) {
  const frameRef = useRef(null);
  const latestRef = useRef(null);
  const sentRef = useRef(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const Icon = game.icon;
  // El juego habla los mismos cuatro idiomas que la app, así que hereda el suyo
  const src = `${game.src}?embed=1&lang=${getUiLanguage()}`;

  // El juego publica su puntuación con postMessage; aquí solo se guarda la última
  useEffect(() => {
    const onMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      // Solo se aceptan puntuaciones del iframe del juego, no de otras ventanas o pestañas.
      if (event.source !== frameRef.current?.contentWindow) return;
      const data = event.data;
      if (!data || data.type !== 'sproutflow:score') return;
      latestRef.current = {
        score: Number(data.essence) || 0,
        best: Number(data.best) || 0,
        petals: Number(data.petals) || 0,
        cycles: Number(data.cycles) || 0,
      };
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Y cada 20 s se envía al servidor, solo si ha cambiado
  useEffect(() => {
    const flush = () => {
      const cur = latestRef.current;
      if (!cur) return;
      const key = `${cur.score}|${cur.best}|${cur.petals}|${cur.cycles}`;
      if (key === sentRef.current) return;
      sentRef.current = key;
      api
        .sendGameScore(game.id, cur)
        .then(() => setRefreshKey((k) => k + 1))
        .catch(() => { sentRef.current = null; });   // reintenta en el siguiente ciclo
    };
    const id = setInterval(flush, SCORE_INTERVAL_MS);
    return () => { clearInterval(id); flush(); };
  }, [game.id]);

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

      <Leaderboard gameId={game.id} refreshKey={refreshKey} />
    </section>
  );
}

export default function GamesPanel({ gameSlug }) {
  const game = gameSlug ? GAME_BY_ID[gameSlug] : null;
  if (game) return <GamePlayer game={game} />;

  return (
    <div className="space-y-4">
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

      {GAMES.length > 0 && <Leaderboard gameId={GAMES[0].id} refreshKey={0} />}
    </div>
  );
}
