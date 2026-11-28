import { useMemo, useState } from 'react';
import { School, Send, Sparkles } from 'lucide-react';
import { api } from '../../api/client';
import { useClassroom } from '../../context/ClassroomContext';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import UserAvatar from '../ui/UserAvatar';
import { ACTIVITY_MODES } from '../../utils/activityModes';
import { substituteTemplate } from '../../utils/formatters';
import { fieldClass } from './fieldStyles';
import { getLanguageMeta } from '../../utils/languages';
import { t as tr } from '../../i18n';

export function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-300">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

export function ModeBadge({ mode }) {
  const meta = ACTIVITY_MODES[mode] || ACTIVITY_MODES.correction;
  const Icon = meta.icon;
  return (
    <Badge tone={meta.tone}>
      <Icon className="h-3 w-3" /> {meta.short}
    </Badge>
  );
}

export function ModePicker({ value, onChange }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {['learning', 'correction'].map((m) => {
        const meta = ACTIVITY_MODES[m];
        const Icon = meta.icon;
        return (
          <button
            key={m}
            type="button"
            onClick={() => onChange(m)}
            className={`cursor-pointer rounded-xl border p-3 text-left transition ${
              value === m ? 'border-indigo-500/60 bg-indigo-500/10' : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
            }`}
          >
            <Icon className="mb-1 h-4 w-4 text-indigo-300" />
            <div className="text-xs font-bold text-white">{meta.label}</div>
            <div className="mt-0.5 text-[11px] leading-snug text-slate-400">{meta.text}</div>
          </button>
        );
      })}
    </div>
  );
}

/** Vista previa del ejercicio: enunciado + bloques iniciales como los verá el alumno. */
export function ExercisePreview({ exercise }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <ModeBadge mode={exercise.mode} />
        <Badge tone="cyan">{getLanguageMeta(exercise.language).name}</Badge>
        <Badge tone="slate">{exercise.concept}</Badge>
        <Badge tone="slate">{tr(exercise.difficulty)}</Badge>
        {exercise.aiGenerated && (
          <Badge tone="cyan">
            <Sparkles className="h-3 w-3" /> IA
          </Badge>
        )}
      </div>
      <p className="text-sm leading-relaxed text-slate-300">{exercise.description}</p>
      {exercise.goalSummary && (
        <p className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 px-3 py-2 text-xs text-indigo-200">
          <strong>{tr('Objetivo:')}</strong> {exercise.goalSummary}
        </p>
      )}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 font-mono text-xs text-slate-200">
        {(exercise.initialBlocks || []).map((b) => (
          <div key={b.id} style={{ paddingLeft: `${(b.indent || 0) * 18}px` }} className="py-0.5">
            {substituteTemplate(b.label, b)}
          </div>
        ))}
      </div>
      <p className="text-[11px] text-slate-500">
        {exercise.mode === 'correction'
          ? tr('El alumno ve estos bloques con errores; el código C se le muestra al corregirlos.')
          : tr('El alumno parte de estos bloques y debe configurarlos para cumplir el enunciado.')}
      </p>
      <AiSolution exercise={exercise} />
    </div>
  );
}

/** Solución en C de un ejercicio generado por IA (solo la ve el profesor). */
function AiSolution({ exercise }) {
  const [open, setOpen] = useState(false);
  const solution = exercise.evalSpec?.templateType === 'ai_blocks' ? exercise.evalSpec.solution : null;
  if (!solution) return null;

  const byId = new Map((exercise.initialBlocks || []).map((b) => [b.id, b]));
  const lines = solution.order.map((id) =>
    String(byId.get(id)?.cTemplate || '').replace(/\{\{(\w+)\}\}/g, (_, k) => solution.fields[id]?.[k] ?? '')
  );
  const code = [exercise.cWrapperTop, ...lines, exercise.cWrapperBottom].join('\n');

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="cursor-pointer text-xs font-semibold text-emerald-300 hover:text-emerald-200"
      >
        {open ? tr('Ocultar solución') : tr('Ver solución en {0}', [getLanguageMeta(exercise.language).name])}
      </button>
      {open && (
        <pre className="mt-2 max-h-72 overflow-auto rounded-xl border border-emerald-500/25 bg-slate-950/80 p-3 font-mono text-xs leading-relaxed text-emerald-100">
          {code}
        </pre>
      )}
    </div>
  );
}

export function PublishModal({
  exercise,
  students = [],
  classroom,
  activeClassroom: activeClassroomProp,
  onClose,
  onPublished,
}) {
  const { activeClassroom: ctxClassroom } = useClassroom();
  const currentClassroom = classroom || activeClassroomProp || ctxClassroom;

  const [audienceType, setAudienceType] = useState('class');
  const [selected, setSelected] = useState([]);
  const [dueAt, setDueAt] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const visibleStudents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? students.filter((s) => `${s.name} ${s.username}`.toLowerCase().includes(q)) : students;
  }, [students, query]);

  const toggle = (id) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const publish = async () => {
    setLoading(true);
    setError(null);
    try {
      await api.publishAssignment({
        challengeId: exercise.id,
        audienceType,
        ...(audienceType === 'students' ? { studentIds: selected } : {}),
        dueAt: dueAt ? new Date(dueAt).toISOString() : null,
      });
      onPublished();
    } catch (err) {
      setError(err.data?.details?.[0]?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  const options = [
    {
      id: 'class',
      label: tr('Toda la clase activa'),
      hint: currentClassroom
        ? tr('{0} ({1} alumnos)', [currentClassroom.name, students.length])
        : tr('{0} alumnos', [students.length]),
    },
    {
      id: 'students',
      label: tr('Alumnos concretos de esta clase'),
      hint: tr('Elige destinatarios individuales'),
    },
  ];

  return (
    <Modal
      open={Boolean(exercise)}
      onClose={() => !loading && onClose()}
      maxWidth="max-w-xl"
      title={tr('Publicar tarea')}
      subtitle={exercise?.title}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            {tr('Cancelar')}
          </Button>
          <Button size="sm" onClick={publish} loading={loading} disabled={audienceType === 'students' && !selected.length}>
            {!loading && <Send className="h-3.5 w-3.5" />}
            {tr('Publicar')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {currentClassroom && (
          <div className="flex items-center gap-2 rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-200">
            <School className="h-4 w-4 shrink-0 text-indigo-300" />
            <span>
              {tr('Se publicará en la clase activa:')}{' '}
              <strong className="text-white">{currentClassroom.name}</strong>
            </span>
          </div>
        )}

        <div>
          <span className="mb-1.5 block text-xs font-semibold text-slate-300">{tr('¿Para quién?')}</span>
          <div className="grid gap-2 sm:grid-cols-2">
            {options.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setAudienceType(o.id)}
                className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                  audienceType === o.id
                    ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-100'
                    : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-semibold text-white">{o.label}</div>
                <div className="mt-0.5 text-[11px] text-slate-400">{o.hint}</div>
              </button>
            ))}
          </div>
        </div>

        {audienceType === 'students' && (
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-300">
                {tr('Alumnos ({0} elegidos)', [selected.length])}
              </span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr('Buscar...')}
                className="w-40 rounded-lg border border-slate-800 bg-slate-950/60 px-2 py-1 text-xs text-white outline-none"
              />
            </div>
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/50 p-2">
              {visibleStudents.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  {tr('No hay alumnos disponibles en esta clase.')}
                </p>
              ) : (
                visibleStudents.map((s) => (
                  <label
                    key={s.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs text-slate-200 hover:bg-slate-800/60"
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(s.id)}
                      onChange={() => toggle(s.id)}
                      className="accent-indigo-500"
                    />
                    <UserAvatar
                      name={s.name}
                      username={s.username}
                      avatarUrl={s.avatarUrl}
                      avatarColor={s.avatarColor}
                      size="sm"
                    />
                    <span className="min-w-0 flex-1 truncate">{s.name}</span>
                    <span className="text-[10px] text-slate-500">@{s.username}</span>
                  </label>
                ))
              )}
            </div>
          </div>
        )}

        <Field label={tr('Fecha de entrega (opcional)')}>
          <input type="datetime-local" className={fieldClass} value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
        </Field>
        {error && <p className="text-xs text-rose-300">{error}</p>}
      </div>
    </Modal>
  );
}
