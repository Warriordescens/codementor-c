import { useEffect, useMemo, useState } from 'react';
import { BookOpenCheck, Brain, CalendarClock, CheckCircle2, ChevronRight, Circle, Loader2, Sparkles } from 'lucide-react';
import { api } from '../../api/client';
import PracticePanel from './PracticePanel';
import GamesPanel from './GamesPanel';
import { GAMES } from '../../utils/games';
import { getLanguageMeta } from '../../utils/languages';
import { ACTIVITY_MODES, MODE_BY_SLUG } from '../../utils/activityModes';
import Badge from '../../components/ui/Badge';
import { formatRelativeTime } from '../../utils/formatters';
import { getLocale, t as tr } from '../../i18n';

function formatDue(dueAt) {
  if (!dueAt) return null;
  const d = new Date(dueAt);
  const overdue = d.getTime() < Date.now();
  return {
    overdue,
    label: d.toLocaleDateString(getLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
  };
}

function ActivityCard({ activity }) {
  const due = formatDue(activity.dueAt);
  const done = activity.status === 'done';
  return (
    <a
      href={`#/alumno/actividades/${activity.assignmentId}`}
      className="group flex items-center gap-4 rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 transition hover:border-indigo-500/40 hover:bg-slate-800/60"
    >
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          done ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'
        }`}
      >
        {done ? <CheckCircle2 className="h-5 w-5" /> : <Circle className="h-5 w-5" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-semibold text-white">{activity.title}</span>
          <span className="rounded-md border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
            {getLanguageMeta(activity.language).name}
          </span>
          {activity.isPractice && (
            <Badge tone="cyan">
              <Sparkles className="h-3 w-3" /> {tr('Práctica IA')}
            </Badge>
          )}
          {activity.status === 'in_progress' && <Badge tone="amber">{tr('En curso · {0} intentos', [activity.attempts])}</Badge>}
          {activity.grade !== null && activity.grade !== undefined && (
            <Badge tone={activity.grade >= 5 ? 'emerald' : 'rose'}>{tr('Nota:')} {activity.grade}</Badge>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
          <span>{activity.concept}</span>
          <span>·</span>
          <span>{tr(activity.difficulty)}</span>
          <span>·</span>
          <span>
            {activity.teacherName} · {formatRelativeTime(activity.publishedAt)}
          </span>
          {due && (
            <span className={`inline-flex items-center gap-1 ${due.overdue && !done ? 'text-rose-300' : ''}`}>
              <CalendarClock className="h-3 w-3" />
              {tr('Entrega:')} {due.label}
            </span>
          )}
        </div>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-indigo-300" />
    </a>
  );
}

export default function ActivitiesPage({ activities, loading, error, modeSlug, gameSlug, onPracticeCreated }) {
  const mode = MODE_BY_SLUG[modeSlug] || 'learning';
  const [memory, setMemory] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getLearningMemory()
      .then((res) => {
        if (!cancelled) setMemory(res?.memory || null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activities.length]);

  const counts = useMemo(() => {
    const c = { learning: 0, correction: 0 };
    for (const a of activities) if (a.status !== 'done' && c[a.mode] !== undefined) c[a.mode] += 1;
    return c;
  }, [activities]);

  const list = activities.filter((a) => a.mode === mode);
  const pending = list.filter((a) => a.status !== 'done');
  const done = list.filter((a) => a.status === 'done');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{tr('Actividades')}</h1>
        <p className="mt-0.5 text-xs text-slate-400">{tr('Elige un modo y resuelve tus tareas.')}</p>
      </div>

      {memory && (memory.masteredConcepts?.length > 0 || memory.inProgressConcepts?.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800/90 bg-slate-900/60 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-300">
            <Brain className="h-3.5 w-3.5 text-indigo-400" />
            {tr('Tu mapa de conceptos:')}
          </span>
          {memory.masteredConcepts?.slice(0, 4).map((c) => (
            <Badge key={c.concept} tone="emerald">
              ✓ {c.concept}
            </Badge>
          ))}
          {memory.inProgressConcepts?.slice(0, 3).map((c) => (
            <Badge key={c.concept} tone="amber">
              ◔ {c.concept}
            </Badge>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        {Object.entries(ACTIVITY_MODES).map(([key, meta]) => {
          const Icon = meta.icon;
          const active = key === mode;
          return (
            <a
              key={key}
              href={`#/alumno/actividades/modo/${meta.id}`}
              className={`rounded-2xl border p-4 transition ${
                active
                  ? 'border-indigo-500/50 bg-indigo-500/10 ring-1 ring-indigo-500/30'
                  : 'border-slate-800/90 bg-slate-900/60 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <Icon className={`h-5 w-5 ${active ? 'text-indigo-300' : 'text-slate-400'}`} />
                {key !== 'game' ? (
                  counts[key] > 0 && <Badge tone={meta.tone}>{counts[key]} {tr('por hacer')}</Badge>
                ) : (
                  <Badge tone="fuchsia">{GAMES.length} {GAMES.length === 1 ? tr('juego') : tr('juegos')}</Badge>
                )}
              </div>
              <div className="mt-2 text-sm font-bold text-white">{meta.label}</div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{meta.text}</p>
            </a>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</div>
      )}

      {mode === 'learning' && <PracticePanel onCreated={onPracticeCreated} />}

      {mode === 'game' ? (
        <GamesPanel gameSlug={gameSlug} />
      ) : loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
        </div>
      ) : (
        <div className="space-y-6">
          <section>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-200">
              <Circle className="h-4 w-4 text-amber-300" /> {tr('Por hacer')}
              <span className="text-xs font-normal text-slate-500">({pending.length})</span>
            </h2>
            {pending.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-800 px-4 py-6 text-center text-xs text-slate-500">
                {tr('¡Todo hecho en este modo! 🎉')}
              </p>
            ) : (
              <div className="space-y-2">{pending.map((a) => <ActivityCard key={a.assignmentId} activity={a} />)}</div>
            )}
          </section>
          <section>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-200">
              <BookOpenCheck className="h-4 w-4 text-emerald-300" /> {tr('Hechas')}
              <span className="text-xs font-normal text-slate-500">({done.length})</span>
            </h2>
            {done.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-800 px-4 py-6 text-center text-xs text-slate-500">
                {tr('Aún no has completado ninguna actividad de este modo.')}
              </p>
            ) : (
              <div className="space-y-2">{done.map((a) => <ActivityCard key={a.assignmentId} activity={a} />)}</div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
