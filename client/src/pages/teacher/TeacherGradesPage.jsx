import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Eye, EyeOff, Loader2, RotateCcw } from 'lucide-react';
import { api } from '../../api/client';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { ACTIVITY_MODES } from '../../utils/activityModes';
import { getInitials } from '../../utils/formatters';
import { t as tr } from '../../i18n';

const BUCKETS = [
  { id: 'fail', label: '0 – 4,9', test: (s) => s < 5 },
  { id: 'pass', label: '5 – 6,9', test: (s) => s >= 5 && s < 7 },
  { id: 'good', label: '7 – 8,9', test: (s) => s >= 7 && s < 9 },
  { id: 'top', label: '9 – 10', test: (s) => s >= 9 },
];

const STATUS_META = {
  done: { label: tr('Entregada'), tone: 'emerald' },
  in_progress: { label: tr('En curso'), tone: 'amber' },
  pending: { label: tr('Sin empezar'), tone: 'slate' },
};

/** Distribución de notas: una sola serie (magnitud) en un tono, valores visibles y tooltip por barra. */
function GradeDistribution({ grades }) {
  const scored = grades.filter((g) => g.score !== null);
  const counts = BUCKETS.map((b) => ({ ...b, n: scored.filter((g) => b.test(g.score)).length }));
  const max = Math.max(1, ...counts.map((c) => c.n));
  const avg = scored.length ? scored.reduce((s, g) => s + g.score, 0) / scored.length : null;

  return (
    <div className="glass-panel rounded-2xl p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold text-white">{tr('Distribución de notas')}</h3>
        <span className="text-xs text-slate-400">
          {tr('Media:')} <strong className="text-slate-100">{avg !== null ? avg.toFixed(2) : '—'}</strong> · {scored.length} con nota
        </span>
      </div>
      <div className="mt-4 flex h-36 items-end gap-[2px]" role="img" aria-label={tr('Número de alumnos por tramo de nota')}>
        {counts.map((c) => (
          <div key={c.id} className="group relative flex h-full flex-1 flex-col items-center justify-end">
            <span className="mb-1 text-xs font-semibold text-slate-200">{c.n}</span>
            <div
              className="w-full max-w-[56px] rounded-t-[4px] bg-indigo-400/80 transition group-hover:bg-indigo-300"
              style={{ height: `${(c.n / max) * 100}%`, minHeight: c.n ? 4 : 0 }}
            />
            <div className="pointer-events-none absolute bottom-full mb-6 hidden rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] whitespace-nowrap text-slate-100 shadow-xl group-hover:block">
              {c.n} alumno{c.n === 1 ? '' : 's'} {tr('con nota')} {c.label}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-[2px] border-t border-slate-800 pt-1.5">
        {counts.map((c) => (
          <span key={c.id} className="flex-1 text-center text-[11px] text-slate-400">
            {c.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function GradeRow({ row, assignmentId, onSaved }) {
  const [score, setScore] = useState(row.manualScore ?? '');
  const [feedback, setFeedback] = useState(row.feedback || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const dirty = String(score) !== String(row.manualScore ?? '') || feedback !== (row.feedback || '');

  const save = async (override) => {
    setSaving(true);
    setError(null);
    try {
      const value = override !== undefined ? override : score === '' ? null : Number(score);
      await api.setGrade(assignmentId, row.userId, { score: value, feedback: override === null ? '' : feedback });
      onSaved();
    } catch (err) {
      setError(err.data?.details?.[0]?.message || err.message);
    } finally {
      setSaving(false);
    }
  };

  const status = STATUS_META[row.status];
  return (
    <tr className="align-top hover:bg-slate-800/30">
      <td className="px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold text-white avatar-soft" style={{ backgroundColor: row.avatarColor }}>
            {getInitials(row.name)}
          </div>
          <div>
            <div className="font-semibold text-slate-100">{row.name}</div>
            <div className="text-[11px] text-slate-500">{row.attempts} intentos</div>
          </div>
        </div>
      </td>
      <td className="px-4 py-2.5">
        <Badge tone={status.tone}>{status.label}</Badge>
      </td>
      <td className="px-4 py-2.5 text-sm text-slate-300">{row.autoScore ?? '—'}</td>
      <td className="px-4 py-2.5">
        <input
          type="number"
          min="0"
          max="10"
          step="0.25"
          value={score}
          onChange={(e) => setScore(e.target.value)}
          placeholder={row.autoScore !== null ? String(row.autoScore) : '—'}
          className="w-20 rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-sm text-white outline-none focus:border-indigo-400/70"
          aria-label={tr('Nota manual de {0}', [row.name])}
        />
      </td>
      <td className="px-4 py-2.5">
        <input
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder={tr('Comentario para el alumno')}
          maxLength={1000}
          className="w-full min-w-[180px] rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs text-white outline-none focus:border-indigo-400/70"
        />
        {error && <div className="mt-1 text-[11px] text-rose-300">{error}</div>}
      </td>
      <td className="px-4 py-2.5 text-lg font-bold text-white">{row.score ?? '—'}</td>
      <td className="px-4 py-2.5">
        <div className="flex gap-1">
          <Button size="xs" onClick={() => save()} disabled={!dirty} loading={saving} title={tr('Guardar nota')}>
            {!saving && <Check className="h-3 w-3" />}
          </Button>
          {row.manualScore !== null && (
            <Button size="xs" variant="ghost" onClick={() => save(null)} title={tr('Volver a la nota automática')}>
              <RotateCcw className="h-3 w-3" />
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
}

export default function TeacherGradesPage({ assignmentId, navigate }) {
  const [assignments, setAssignments] = useState(null);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);
  const [publishing, setPublishing] = useState(false);

  const loadList = useCallback(() => {
    api.getAssignments().then((d) => setAssignments(d.assignments || [])).catch((err) => setError(err.message));
  }, []);

  const loadDetail = useCallback(() => {
    if (!assignmentId) return;
    api.getAssignmentGrades(assignmentId).then(setDetail).catch((err) => setError(err.message));
  }, [assignmentId]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    setDetail(null);
    loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    if (!assignmentId && assignments?.length) navigate(`/profesor/notas/${assignments[0].id}`);
  }, [assignmentId, assignments, navigate]);

  const togglePublish = async () => {
    setPublishing(true);
    try {
      await api.publishGrades(assignmentId, !detail.assignment.gradesPublished);
      loadDetail();
      loadList();
    } catch (err) {
      setError(err.message);
    } finally {
      setPublishing(false);
    }
  };

  const realFirst = useMemo(
    () => (detail?.grades || []).slice().sort((a, b) => Number(a.isSimulated) - Number(b.isSimulated)),
    [detail]
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{tr('Notas')}</h1>
        <p className="mt-0.5 text-xs text-slate-400">
          {tr('La nota automática sale de la corrección (10 al primer intento, −0,5 por intento extra, mínimo 5 si se resuelve). Puedes ajustarla y decidir cuándo la ven los alumnos.')}
        </p>
      </div>

      {error && <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</div>}

      {!assignments ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
        </div>
      ) : assignments.length === 0 ? (
        <p className="glass-panel rounded-2xl px-6 py-12 text-center text-sm text-slate-400">
          {tr('Publica una tarea para empezar a poner notas.')}
        </p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
          <div className="glass-panel max-h-[70vh] overflow-y-auto rounded-2xl p-2">
            {assignments.map((a) => (
              <a
                key={a.id}
                href={`#/profesor/notas/${a.id}`}
                className={`block rounded-xl px-3 py-2.5 transition ${
                  String(a.id) === String(assignmentId) ? 'bg-indigo-500/15 ring-1 ring-indigo-500/30' : 'hover:bg-slate-800/60'
                }`}
              >
                <div className="truncate text-sm font-semibold text-slate-100">{a.title}</div>
                <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-400">
                  <span>
                    {ACTIVITY_MODES[a.mode]?.short} · {a.done}/{a.targets}
                  </span>
                  {a.gradesPublished ? <span className="text-emerald-300">{tr('Publicadas')}</span> : <span>{tr('Ocultas')}</span>}
                </div>
              </a>
            ))}
          </div>

          {!detail ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
            </div>
          ) : (
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-white">{detail.assignment.title}</h2>
                  <p className="text-xs text-slate-400">{detail.assignment.audienceLabel}</p>
                </div>
                <Button variant={detail.assignment.gradesPublished ? 'secondary' : 'success'} size="sm" onClick={togglePublish} loading={publishing}>
                  {detail.assignment.gradesPublished ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {detail.assignment.gradesPublished ? tr('Ocultar notas') : tr('Publicar notas')}
                </Button>
              </div>

              <GradeDistribution grades={detail.grades} />

              <div className="glass-panel overflow-x-auto rounded-2xl">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-slate-800/80 text-[11px] tracking-wide text-slate-400 uppercase">
                    <tr>
                      <th className="px-4 py-3 font-semibold">{tr('Alumno')}</th>
                      <th className="px-4 py-3 font-semibold">{tr('Estado')}</th>
                      <th className="px-4 py-3 font-semibold">{tr('Automática')}</th>
                      <th className="px-4 py-3 font-semibold">{tr('Ajuste')}</th>
                      <th className="px-4 py-3 font-semibold">{tr('Comentario')}</th>
                      <th className="px-4 py-3 font-semibold">{tr('Final')}</th>
                      <th className="px-4 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {realFirst.map((row) => (
                      <GradeRow
                        key={`${row.userId}-${row.manualScore}-${row.feedback}`}
                        row={row}
                        assignmentId={assignmentId}
                        onSaved={() => {
                          loadDetail();
                          loadList();
                        }}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
