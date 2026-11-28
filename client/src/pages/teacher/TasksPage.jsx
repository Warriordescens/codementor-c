import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Eye,
  Loader2,
  Pencil,
  PenLine,
  Send,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../../api/client';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { ACTIVITY_MODES } from '../../utils/activityModes';
import { formatRelativeTime, substituteTemplate } from '../../utils/formatters';

const fieldClass =
  'w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-400/70';

function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-300">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

function ModeBadge({ mode }) {
  const meta = ACTIVITY_MODES[mode] || ACTIVITY_MODES.correction;
  const Icon = meta.icon;
  return (
    <Badge tone={meta.tone}>
      <Icon className="h-3 w-3" /> {meta.short}
    </Badge>
  );
}

function ModePicker({ value, onChange }) {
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
function ExercisePreview({ exercise }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <ModeBadge mode={exercise.mode} />
        <Badge tone="slate">{exercise.concept}</Badge>
        <Badge tone="slate">{exercise.difficulty}</Badge>
        {exercise.aiGenerated && (
          <Badge tone="cyan">
            <Sparkles className="h-3 w-3" /> IA
          </Badge>
        )}
      </div>
      <p className="text-sm leading-relaxed text-slate-300">{exercise.description}</p>
      {exercise.goalSummary && (
        <p className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 px-3 py-2 text-xs text-indigo-200">
          <strong>Objetivo:</strong> {exercise.goalSummary}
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
          ? 'El alumno ve estos bloques con errores; el código C se le muestra al corregirlos.'
          : 'El alumno parte de estos bloques y debe configurarlos para cumplir el enunciado.'}
      </p>
    </div>
  );
}

function GenerateModal({ open, onClose, aiMode, onCreated }) {
  const [mode, setMode] = useState('learning');
  const [templateType, setTemplateType] = useState('');
  const [difficulty, setDifficulty] = useState('Básico');
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const submit = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.generateExercise({
        mode,
        difficulty,
        ...(templateType ? { templateType } : {}),
        ...(topic.trim() ? { topic: topic.trim() } : {}),
      });
      onCreated(res.challenge, res.generatedBy);
      setTopic('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !loading && onClose()}
      maxWidth="max-w-xl"
      title="Generar ejercicio con IA"
      subtitle="Se guarda como borrador: podrás revisarlo y editarlo antes de publicarlo."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button size="sm" onClick={submit} loading={loading}>
            {!loading && <Sparkles className="h-3.5 w-3.5" />}
            Generar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ModePicker value={mode} onChange={setMode} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tipo de ejercicio">
            <select className={fieldClass} value={templateType} onChange={(e) => setTemplateType(e.target.value)}>
              <option value="">Que elija la IA</option>
              <option value="condition_guard">Condicionales (if / else)</option>
              <option value="loop_accumulator">Bucles (for)</option>
            </select>
          </Field>
          <Field label="Dificultad">
            <select className={fieldClass} value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              <option>Básico</option>
              <option>Intermedio</option>
              <option>Avanzado</option>
            </select>
          </Field>
        </div>
        <Field
          label="Tema (opcional)"
          hint={
            aiMode === 'openai'
              ? 'La IA inventará un contexto sobre este tema.'
              : 'Sin clave de OpenAI se usa el banco local de ejercicios (el tema se ignora).'
          }
        >
          <input className={fieldClass} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Ej.: fútbol, videojuegos, cocina..." />
        </Field>
        {error && <p className="text-xs text-rose-300">{error}</p>}
      </div>
    </Modal>
  );
}

const OPS = ['==', '!=', '>=', '<=', '>', '<'];

function ManualModal({ open, onClose, onCreated }) {
  const [mode, setMode] = useState('correction');
  const [templateType, setTemplateType] = useState('condition_guard');
  const [form, setForm] = useState({
    title: '',
    description: '',
    difficulty: 'Básico',
    varName: 'edad',
    threshold: '18',
    correctOp: '>=',
    initialOp: '=',
    trueReturn: '"ADULTO"',
    falseReturn: '"MENOR"',
    startVal: '1',
    correctCond: '<=',
    initialCond: '<',
    accumOp: '+=',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async () => {
    setLoading(true);
    setError(null);
    const evalSpec =
      templateType === 'condition_guard'
        ? {
            templateType,
            varName: form.varName.trim(),
            threshold: Number(form.threshold),
            correctOp: form.correctOp,
            initialOp: form.initialOp,
            trueReturn: form.trueReturn.trim(),
            falseReturn: form.falseReturn.trim(),
          }
        : {
            templateType,
            startVal: Number(form.startVal),
            correctCond: form.correctCond,
            initialCond: form.initialCond,
            accumOp: form.accumOp,
          };
    try {
      const res = await api.createExercise({
        mode,
        title: form.title.trim(),
        description: form.description.trim(),
        difficulty: form.difficulty,
        concept: templateType === 'condition_guard' ? 'Condicionales if / else' : 'Bucles for y acumuladores',
        evalSpec,
      });
      onCreated(res.challenge);
    } catch (err) {
      setError(err.data?.details?.map((d) => `${d.path}: ${d.message}`).join(' · ') || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !loading && onClose()}
      maxWidth="max-w-2xl"
      title="Crear ejercicio a mano"
      subtitle="Define el enunciado y la lógica correcta; los bloques y las pruebas se generan solos."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button size="sm" onClick={submit} loading={loading}>
            Guardar borrador
          </Button>
        </>
      }
    >
      <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
        <ModePicker value={mode} onChange={setMode} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Título">
            <input className={fieldClass} value={form.title} onChange={set('title')} placeholder="Ej.: Control de edad" />
          </Field>
          <Field label="Dificultad">
            <select className={fieldClass} value={form.difficulty} onChange={set('difficulty')}>
              <option>Básico</option>
              <option>Intermedio</option>
              <option>Avanzado</option>
            </select>
          </Field>
        </div>
        <Field label="Enunciado">
          <textarea className={`${fieldClass} min-h-[80px]`} value={form.description} onChange={set('description')} />
        </Field>
        <Field label="Plantilla">
          <select className={fieldClass} value={templateType} onChange={(e) => setTemplateType(e.target.value)}>
            <option value="condition_guard">Condicional: comparar una variable con un umbral</option>
            <option value="loop_accumulator">Bucle for que acumula hasta n</option>
          </select>
        </Field>

        {templateType === 'condition_guard' ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Variable">
              <input className={fieldClass} value={form.varName} onChange={set('varName')} />
            </Field>
            <Field label="Umbral">
              <input type="number" className={fieldClass} value={form.threshold} onChange={set('threshold')} />
            </Field>
            <Field label="Operador correcto">
              <select className={fieldClass} value={form.correctOp} onChange={set('correctOp')}>
                {OPS.map((o) => <option key={o}>{o}</option>)}
              </select>
            </Field>
            <Field label="Devuelve si se cumple">
              <input className={fieldClass} value={form.trueReturn} onChange={set('trueReturn')} />
            </Field>
            <Field label="Devuelve si no">
              <input className={fieldClass} value={form.falseReturn} onChange={set('falseReturn')} />
            </Field>
            <Field label="Operador inicial (error)">
              <select className={fieldClass} value={form.initialOp} onChange={set('initialOp')}>
                {['=', ...OPS].map((o) => <option key={o}>{o}</option>)}
              </select>
            </Field>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Empieza en i =">
              <select className={fieldClass} value={form.startVal} onChange={set('startVal')}>
                {['0', '1', '2'].map((o) => <option key={o}>{o}</option>)}
              </select>
            </Field>
            <Field label="Condición correcta">
              <select className={fieldClass} value={form.correctCond} onChange={set('correctCond')}>
                <option value="<=">i &lt;= n</option>
                <option value="<">i &lt; n</option>
              </select>
            </Field>
            <Field label="Acumula con">
              <select className={fieldClass} value={form.accumOp} onChange={set('accumOp')}>
                {['+=', '-=', '='].map((o) => <option key={o}>{o}</option>)}
              </select>
            </Field>
            <Field label="Condición inicial (error)">
              <select className={fieldClass} value={form.initialCond} onChange={set('initialCond')}>
                {['<', '<=', '!=', '>'].map((o) => <option key={o}>{o}</option>)}
              </select>
            </Field>
          </div>
        )}
        {error && <p className="text-xs text-rose-300">{error}</p>}
      </div>
    </Modal>
  );
}

function EditModal({ exercise, onClose, onSaved }) {
  const [title, setTitle] = useState(exercise?.title || '');
  const [description, setDescription] = useState(exercise?.description || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const save = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.updateExercise(exercise.id, { title: title.trim(), description: description.trim() });
      onSaved(res.challenge);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={Boolean(exercise)}
      onClose={() => !loading && onClose()}
      maxWidth="max-w-xl"
      title="Editar ejercicio"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button size="sm" onClick={save} loading={loading}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Título">
          <input className={fieldClass} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Enunciado">
          <textarea className={`${fieldClass} min-h-[120px]`} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        {error && <p className="text-xs text-rose-300">{error}</p>}
      </div>
    </Modal>
  );
}

function PublishModal({ exercise, classes, students, onClose, onPublished }) {
  const [audienceType, setAudienceType] = useState('all');
  const [audienceClass, setAudienceClass] = useState(classes[0]?.code || '');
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
        ...(audienceType === 'class' ? { audienceClass } : {}),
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
    { id: 'all', label: 'Todos los alumnos' },
    { id: 'class', label: 'Una clase' },
    { id: 'students', label: 'Alumnos concretos' },
  ];

  return (
    <Modal
      open={Boolean(exercise)}
      onClose={() => !loading && onClose()}
      maxWidth="max-w-xl"
      title="Publicar tarea"
      subtitle={exercise?.title}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button size="sm" onClick={publish} loading={loading} disabled={audienceType === 'students' && !selected.length}>
            {!loading && <Send className="h-3.5 w-3.5" />}
            Publicar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-slate-300">¿Para quién?</span>
          <div className="grid grid-cols-3 gap-2">
            {options.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setAudienceType(o.id)}
                className={`cursor-pointer rounded-xl border px-2 py-2.5 text-xs font-semibold transition ${
                  audienceType === o.id
                    ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-100'
                    : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        {audienceType === 'class' && (
          <Field label="Clase">
            <select className={fieldClass} value={audienceClass} onChange={(e) => setAudienceClass(e.target.value)}>
              {classes.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.students} alumnos)
                </option>
              ))}
            </select>
          </Field>
        )}

        {audienceType === 'students' && (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">Alumnos ({selected.length} elegidos)</span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar..."
                className="w-36 rounded-lg border border-slate-800 bg-slate-950/60 px-2 py-1 text-xs text-white outline-none"
              />
            </div>
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/50 p-2">
              {visibleStudents.map((s) => (
                <label key={s.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs text-slate-200 hover:bg-slate-800/60">
                  <input type="checkbox" checked={selected.includes(s.id)} onChange={() => toggle(s.id)} className="accent-indigo-500" />
                  <span className="flex-1">{s.name}</span>
                  <span className="text-[10px] text-slate-500">{s.classGroup}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <Field label="Fecha de entrega (opcional)">
          <input type="datetime-local" className={fieldClass} value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
        </Field>
        {error && <p className="text-xs text-rose-300">{error}</p>}
      </div>
    </Modal>
  );
}

export default function TasksPage() {
  const [exercises, setExercises] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [aiMode, setAiMode] = useState('demo');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [filter, setFilter] = useState('all');

  const [generateOpen, setGenerateOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  const [editing, setEditing] = useState(null);
  const [publishing, setPublishing] = useState(null);

  const load = useCallback(async () => {
    try {
      const [ex, as, cl, st] = await Promise.all([
        api.getExercises(),
        api.getAssignments(),
        api.getTeacherClasses(),
        api.getTeacherStudents(),
      ]);
      setExercises(ex.exercises || []);
      setAiMode(ex.aiMode || 'demo');
      setAssignments(as.assignments || []);
      setClasses(cl.classes || []);
      setStudents(st.students || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const flash = (text) => {
    setNotice(text);
    setTimeout(() => setNotice(null), 4000);
  };

  const onCreated = async (challenge, generatedBy) => {
    setGenerateOpen(false);
    setManualOpen(false);
    await load();
    setPreview({ ...challenge, justCreated: true, generatedBy });
  };

  const removeExercise = async (ex) => {
    const extra = ex.assignmentCount ? ` y retirar sus ${ex.assignmentCount} tarea(s) publicada(s)` : '';
    if (!window.confirm(`¿Borrar "${ex.title}"${extra}?`)) return;
    try {
      await api.deleteExercise(ex.id);
      flash('Ejercicio borrado.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const removeAssignment = async (a) => {
    if (!window.confirm(`¿Retirar la tarea "${a.title}" (${a.audienceLabel})? Los alumnos dejarán de verla.`)) return;
    try {
      await api.deleteAssignment(a.id);
      flash('Tarea retirada.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const filtered = exercises.filter((e) => (filter === 'all' ? true : filter === 'drafts' ? e.assignmentCount === 0 : e.mode === filter));

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">Tareas</h1>
          <p className="mt-0.5 text-xs text-slate-400">Crea ejercicios (a mano o con IA) y publícalos para tus alumnos.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setManualOpen(true)}>
            <PenLine className="h-3.5 w-3.5" /> Crear a mano
          </Button>
          <Button size="sm" onClick={() => setGenerateOpen(true)}>
            <Sparkles className="h-3.5 w-3.5" /> Generar con IA
          </Button>
        </div>
      </div>

      {notice && <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">{notice}</div>}
      {error && <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</div>}

      <section>
        <h2 className="mb-2 text-sm font-bold text-slate-200">Tareas publicadas ({assignments.length})</h2>
        {assignments.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-800 px-4 py-6 text-center text-xs text-slate-500">Aún no has publicado ninguna tarea.</p>
        ) : (
          <div className="glass-panel divide-y divide-slate-800/70 rounded-2xl">
            {assignments.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-white">{a.title}</span>
                    <ModeBadge mode={a.mode} />
                    {a.gradesPublished && <Badge tone="emerald">Notas publicadas</Badge>}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3 w-3" /> {a.audienceLabel}
                    </span>
                    <span>Publicada {formatRelativeTime(a.publishedAt)}</span>
                    {a.dueAt && (
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="h-3 w-3" /> {new Date(a.dueAt).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div className="text-sm font-bold text-white">
                      {a.done}/{a.targets}
                    </div>
                    <div className="text-[10px] text-slate-500">entregadas</div>
                  </div>
                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
                    <div className="h-full rounded-full bg-indigo-400" style={{ width: `${a.targets ? (a.done / a.targets) * 100 : 0}%` }} />
                  </div>
                  <a href={`#/profesor/notas/${a.id}`} className="text-xs font-semibold text-indigo-300 hover:text-indigo-200">
                    Notas
                  </a>
                  <button type="button" onClick={() => removeAssignment(a)} title="Retirar tarea" className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-200">Banco de ejercicios ({exercises.length})</h2>
          <div className="flex flex-wrap gap-1">
            {[
              ['all', 'Todos'],
              ['drafts', 'Sin publicar'],
              ['learning', 'Aprendizaje'],
              ['correction', 'Corrección'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                  filter === id ? 'bg-indigo-500/20 text-indigo-100 ring-1 ring-indigo-500/40' : 'text-slate-400 hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((ex) => (
            <div key={ex.id} className="flex flex-col rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <ModeBadge mode={ex.mode} />
                {ex.aiGenerated && (
                  <Badge tone="cyan">
                    <Sparkles className="h-3 w-3" /> IA
                  </Badge>
                )}
                {ex.assignmentCount === 0 ? <Badge tone="slate">Borrador</Badge> : <Badge tone="emerald">Publicado ×{ex.assignmentCount}</Badge>}
              </div>
              <div className="mt-2 text-sm font-semibold text-white">{ex.title}</div>
              <p className="mt-1 line-clamp-2 text-xs text-slate-400">{ex.description}</p>
              <div className="mt-1 text-[11px] text-slate-500">
                {ex.concept} · {ex.difficulty} · {ex.authorName}
              </div>
              <div className="mt-auto flex items-center gap-1 pt-3">
                <Button size="xs" onClick={() => setPublishing(ex)}>
                  <Send className="h-3 w-3" /> Publicar
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setPreview(ex)}>
                  <Eye className="h-3 w-3" /> Ver
                </Button>
                {ex.canEdit && (
                  <>
                    <Button size="xs" variant="ghost" onClick={() => setEditing(ex)}>
                      <Pencil className="h-3 w-3" /> Editar
                    </Button>
                    <button type="button" onClick={() => removeExercise(ex)} title="Borrar" className="ml-auto cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <GenerateModal open={generateOpen} onClose={() => setGenerateOpen(false)} aiMode={aiMode} onCreated={onCreated} />
      <ManualModal open={manualOpen} onClose={() => setManualOpen(false)} onCreated={onCreated} />

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        maxWidth="max-w-xl"
        title={preview?.justCreated ? 'Borrador creado: revísalo' : preview?.title}
        subtitle={
          preview?.justCreated
            ? `${preview.title}${preview.generatedBy === 'banco' ? ' · generado con el banco local' : preview.generatedBy === 'openai' ? ' · generado con OpenAI' : ''}`
            : undefined
        }
        footer={
          preview && (
            <>
              <Button variant="ghost" size="sm" onClick={() => setPreview(null)}>
                Cerrar
              </Button>
              {(preview.justCreated || preview.canEdit) && (
                <Button variant="secondary" size="sm" onClick={() => { setEditing(preview); setPreview(null); }}>
                  <Pencil className="h-3.5 w-3.5" /> Editar
                </Button>
              )}
              <Button size="sm" onClick={() => { setPublishing(preview); setPreview(null); }}>
                <Send className="h-3.5 w-3.5" /> Publicar
              </Button>
            </>
          )
        }
      >
        {preview && <ExercisePreview exercise={preview} />}
      </Modal>

      {editing && (
        <EditModal
          exercise={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            flash('Ejercicio actualizado.');
            load();
          }}
        />
      )}

      {publishing && (
        <PublishModal
          exercise={publishing}
          classes={classes}
          students={students}
          onClose={() => setPublishing(null)}
          onPublished={() => {
            setPublishing(null);
            flash('Tarea publicada. Los alumnos ya la ven en sus actividades.');
            load();
          }}
        />
      )}
    </div>
  );
}
