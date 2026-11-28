import { useEffect, useState } from 'react';
import { Award, Loader2, MessageSquareQuote } from 'lucide-react';
import { api } from '../../api/client';
import Badge from '../../components/ui/Badge';
import { ACTIVITY_MODES } from '../../utils/activityModes';
import { t as tr } from '../../i18n';

function gradeTone(grade) {
  if (grade >= 9) return 'text-emerald-300';
  if (grade >= 5) return 'text-cyan-300';
  return 'text-rose-300';
}

export default function GradesPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.getMyGrades().then(setData).catch((err) => setError(err.message));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{tr('Notas')}</h1>
        <p className="mt-0.5 text-xs text-slate-400">{tr('Aquí aparecen las notas que tu profesor ha publicado.')}</p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</div>
      )}

      {!data && !error ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
        </div>
      ) : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs text-slate-400">{tr('Nota media')}</div>
              <div className={`mt-1 text-3xl font-bold ${data.average !== null ? gradeTone(data.average) : 'text-slate-500'}`}>
                {data.average !== null ? data.average.toFixed(2) : '—'}
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs text-slate-400">{tr('Notas publicadas')}</div>
              <div className="mt-1 text-3xl font-bold text-white">{data.grades.length}</div>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs text-slate-400">{tr('Pendientes de publicar')}</div>
              <div className="mt-1 text-3xl font-bold text-slate-300">{data.pendingCount}</div>
            </div>
          </div>

          {data.grades.length === 0 ? (
            <div className="glass-panel flex flex-col items-center gap-2 rounded-2xl px-6 py-14 text-center">
              <Award className="h-8 w-8 text-slate-600" />
              <p className="text-sm text-slate-400">{tr('Tu profesor todavía no ha publicado ninguna nota.')}</p>
            </div>
          ) : (
            <div className="glass-panel overflow-hidden rounded-2xl">
              <ul className="divide-y divide-slate-800/80">
                {data.grades.map((g) => {
                  const meta = ACTIVITY_MODES[g.mode] || ACTIVITY_MODES.correction;
                  return (
                    <li key={g.assignmentId} className="flex items-start gap-4 px-4 py-3.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-white">{g.title}</span>
                          <Badge tone={meta.tone}>{meta.short}</Badge>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">{g.concept}</div>
                        {g.feedback && (
                          <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-300">
                            <MessageSquareQuote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-300" />
                            {g.feedback}
                          </p>
                        )}
                      </div>
                      <div className={`text-2xl font-bold ${gradeTone(g.grade)}`}>{g.grade}</div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
