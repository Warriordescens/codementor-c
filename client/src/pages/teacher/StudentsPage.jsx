import { useEffect, useMemo, useState } from 'react';
import { Loader2, MessageSquare, Search } from 'lucide-react';
import { api } from '../../api/client';
import { useClassroom } from '../../context/ClassroomContext';
import Badge from '../../components/ui/Badge';
import UserAvatar from '../../components/ui/UserAvatar';
import { formatRelativeTime, getBehaviorMeta } from '../../utils/formatters';
import { t as tr } from '../../i18n';

const BEHAVIOR_TONE = { reasoning: 'emerald', stuck: 'amber', guessing: 'rose' };

export default function StudentsPage() {
  const { activeClassroom } = useClassroom();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    api.getTeacherStudents().then(setData).catch((err) => setError(err.message));
  }, []);

  const students = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = data?.students || [];
    return q ? list.filter((s) => `${s.name} ${s.username} ${s.classGroup}`.toLowerCase().includes(q)) : list;
  }, [data, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{tr('Alumnos')}</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            {data ? `${data.students.length} alumnos · ${data.totalAssignments} tareas publicadas` : 'Cargando...'}
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr('Buscar alumno o clase...')}
            className="w-full rounded-xl border border-slate-800 bg-slate-950/60 py-2 pr-3 pl-8 text-xs text-white outline-none placeholder:text-slate-500 focus:border-indigo-500/60"
          />
        </div>
      </div>

      {error && <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</div>}

      {!data && !error ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
        </div>
      ) : data ? (
        <div className="glass-panel overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-800/80 text-[11px] tracking-wide text-slate-400 uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">{tr('Alumno')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Clase')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Resueltas')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Intentos')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Estado')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Última actividad')}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {students.map((s) => {
                const behavior = s.behaviorStatus ? getBehaviorMeta(s.behaviorStatus) : null;
                return (
                  <tr key={s.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5">
                      <a href={`#/perfil/${s.id}`} className="group flex items-center gap-2.5">
                        <UserAvatar
                          name={s.name}
                          username={s.username}
                          avatarUrl={s.avatarUrl}
                          avatarColor={s.avatarColor}
                          size="lg"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-100 group-hover:text-indigo-200">
                            {s.name} {s.isSimulated && <span className="text-[10px] font-normal text-slate-500">(simulado)</span>}
                          </div>
                          <div className="text-[11px] text-slate-500">@{s.username}</div>
                        </div>
                      </a>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-300">{activeClassroom?.name || s.classGroup || '—'}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-200">
                      {s.solved} / {data.totalAssignments}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-300">{s.attempts}</td>
                    <td className="px-4 py-2.5">
                      {behavior ? <Badge tone={BEHAVIOR_TONE[s.behaviorStatus] || 'slate'}>{behavior.shortLabel}</Badge> : <span className="text-xs text-slate-500">{tr('Sin actividad')}</span>}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-400">
                      {s.lastActivity ? formatRelativeTime(s.lastActivity) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <a
                        href={`#/profesor/mensajes/${s.id}`}
                        title={tr('Enviar mensaje')}
                        className="inline-flex rounded-lg p-1.5 text-slate-400 transition hover:bg-indigo-500/15 hover:text-indigo-200"
                      >
                        <MessageSquare className="h-4 w-4" />
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
