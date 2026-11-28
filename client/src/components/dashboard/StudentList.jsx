import { useMemo, useState } from 'react';
import { Code2, MessageSquare, Search, Sparkles, UserCheck } from 'lucide-react';
import {
  formatRelativeTime,
  getBehaviorMeta,
  getErrorTagMeta,
  getInitials,
  getPedagogyMeta,
} from '../../utils/formatters';
import Badge from '../ui/Badge';
import { t as tr } from '../../i18n';

const FILTERS = [
  { key: 'all', label: tr('Todos') },
  { key: 'reasoning', label: tr('🟢 Razonando') },
  { key: 'stuck', label: tr('🟡 Atascados') },
  { key: 'guessing', label: tr('🔴 A voleo') },
];

export default function StudentList({
  students = [],
  selectedStudentId,
  filterStatus = 'all',
  onFilterChange,
  onSelectStudent,
}) {
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    const c = { all: students.length, reasoning: 0, stuck: 0, guessing: 0 };
    students.forEach((s) => {
      const st = s.behaviorStatus || 'reasoning';
      if (st in c) c[st] += 1;
    });
    return c;
  }, [students]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((s) => {
      if (filterStatus !== 'all' && (s.behaviorStatus || 'reasoning') !== filterStatus) {
        return false;
      }
      if (!q) return true;
      return (
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.username || '').toLowerCase().includes(q) ||
        String(s.classGroup || '').toLowerCase().includes(q)
      );
    });
  }, [students, filterStatus, query]);

  return (
    <div className="glass-panel flex flex-col overflow-hidden rounded-2xl">
      {/* Header + Filter Controls */}
      <div className="space-y-3 border-b border-slate-800/90 px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">{tr('Alumnos en el Aula')}</h3>
            <p className="text-[11px] text-slate-400">
              {tr('Pulsa en un alumno para inspeccionar su código C, enviarle pistas o ajustar su IA')}
            </p>
          </div>
          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr('Buscar alumno...')}
              className="w-full rounded-lg border border-slate-700/80 bg-slate-900/90 py-1.5 pr-3 pl-8 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => {
            const active = filterStatus === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => onFilterChange?.(f.key)}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-all ${
                  active
                    ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-100'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                {f.label}{' '}
                <span className="ml-1 rounded bg-slate-950/60 px-1.5 py-0.5 text-[10px]">
                  {counts[f.key] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* List */}
      <div className="divide-y divide-slate-800/75 max-h-[540px] overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {tr('No hay alumnos que coincidan con el filtro seleccionado.')}
          </div>
        ) : (
          filtered.map((student) => {
            const isSelected = String(student.id) === String(selectedStudentId);
            const beh = getBehaviorMeta(student.behaviorStatus);
            const errMeta = getErrorTagMeta(student.lastErrorTag);
            const totalChallenges = student.totalChallenges || 3;
            const completed = student.completedChallenges || 0;
            const pct = Math.round((completed / totalChallenges) * 100);
            const hasOverride = Boolean(student.pedagogyMode);

            return (
              <button
                key={student.id}
                type="button"
                onClick={() => onSelectStudent?.(student)}
                className={`flex w-full cursor-pointer flex-col gap-2.5 px-4 py-3 text-left transition-all sm:flex-row sm:items-center sm:justify-between ${
                  isSelected
                    ? 'bg-indigo-500/15 ring-1 ring-inset ring-indigo-400/45'
                    : 'hover:bg-slate-800/45'
                }`}
              >
                {/* Left: Identity & Status */}
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className="avatar-soft flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white shadow-inner ring-1 ring-white/10"
                    style={{
                      backgroundColor: student.avatarColor || '#4f46e5',
                    }}
                  >
                    {getInitials(student.name || student.username)}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-white">
                        {student.name || student.username}
                      </span>
                      {!student.isSimulated && (
                        <Badge tone="cyan" className="py-0 text-[10px]">
                          <UserCheck className="h-2.5 w-2.5" /> {tr('En sesión')}
                        </Badge>
                      )}
                      {hasOverride && (
                        <Badge tone="violet" className="py-0 text-[10px]">
                          <Sparkles className="h-2.5 w-2.5" />
                          {getPedagogyMeta(student.pedagogyMode).shortLabel}
                        </Badge>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      <span>{student.classGroup || '1º DAW'}</span>
                      <span>·</span>
                      <span className="truncate max-w-[190px] text-slate-300">
                        {student.currentChallengeTitle || 'Reto 1'}
                      </span>
                      <span>·</span>
                      <span>{formatRelativeTime(student.lastActivityAt)}</span>
                    </div>

                    {(student.lastErrorLabel || errMeta) && (
                      <div className="mt-1.5">
                        <span className="inline-flex items-center rounded-md border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-200">
                          {tr('Último error:')} {student.lastErrorLabel || errMeta?.short}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Status badge + Progress + Telemetry */}
                <div className="flex shrink-0 flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${beh.badgeClass}`}
                  >
                    {beh.shortLabel}
                  </span>

                  <div className="flex items-center gap-3 text-[11px] text-slate-400">
                    <div className="flex items-center gap-1.5" title={tr('Retos completados')}>
                      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all bg-indigo-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono text-slate-300">
                        {completed}/{totalChallenges}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1" title={tr('Veces que vio código C')}>
                      <Code2 className="h-3 w-3 text-cyan-400" />
                      {student.cCodeToggles ?? 0}
                    </span>
                    <span className="inline-flex items-center gap-1" title={tr('Consultas al chat IA')}>
                      <MessageSquare className="h-3 w-3 text-indigo-400" />
                      {student.chatCount ?? 0}
                    </span>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
