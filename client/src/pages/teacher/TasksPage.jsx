import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Blocks,
  CalendarClock,
  Eye,
  FileText,
  Loader2,
  Pencil,
  PenLine,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import { api } from '../../api/client';
import Badge from '../../components/ui/Badge';
import { Field, ModeBadge, ModePicker, ExercisePreview, PublishModal } from '../../components/teacher/ExerciseModals';
import FreeExerciseModal from '../../components/teacher/FreeExerciseModal';
import { fieldClass } from '../../components/teacher/fieldStyles';
import Button from '../../components/ui/Button';
import LanguagePicker from '../../components/ui/LanguagePicker';
import Modal from '../../components/ui/Modal';
import { useClassroom } from '../../context/ClassroomContext';
import { formatRelativeTime } from '../../utils/formatters';
import { getLanguageMeta } from '../../utils/languages';

const ACCEPT_DOCS = '.pdf,.docx,.txt,.md,.c,.h';
const MAX_DOC_BYTES = 10 * 1024 * 1024;

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error(tr('No se pudo leer "{0}".', [file.name])));
    reader.readAsDataURL(file);
  });
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
import { getLocale, t as tr } from '../../i18n';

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
        concept: templateType === 'condition_guard' ? tr('Condicionales if / else') : tr('Bucles for y acumuladores'),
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
      title={tr('Crear ejercicio a mano')}
      subtitle={tr('Define el enunciado y la lógica correcta; los bloques y las pruebas se generan solos.')}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            {tr('Cancelar')}
          </Button>
          <Button size="sm" onClick={submit} loading={loading}>
            {tr('Guardar borrador')}
          </Button>
        </>
      }
    >
      <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
        <ModePicker value={mode} onChange={setMode} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={tr('Título')}>
            <input className={fieldClass} value={form.title} onChange={set('title')} placeholder={tr('Ej.: Control de edad')} />
          </Field>
          <Field label={tr('Dificultad')}>
            <select className={fieldClass} value={form.difficulty} onChange={set('difficulty')}>
              <option value='Básico'>{tr('Básico')}</option>
              <option value='Intermedio'>{tr('Intermedio')}</option>
              <option value='Avanzado'>{tr('Avanzado')}</option>
            </select>
          </Field>
        </div>
        <Field label={tr('Enunciado')}>
          <textarea className={`${fieldClass} min-h-[80px]`} value={form.description} onChange={set('description')} />
        </Field>
        <Field label={tr('Plantilla')}>
          <select className={fieldClass} value={templateType} onChange={(e) => setTemplateType(e.target.value)}>
            <option value="condition_guard">{tr('Condicional: comparar una variable con un umbral')}</option>
            <option value="loop_accumulator">{tr('Bucle for que acumula hasta n')}</option>
          </select>
        </Field>

        {templateType === 'condition_guard' ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={tr('Variable')}>
              <input className={fieldClass} value={form.varName} onChange={set('varName')} />
            </Field>
            <Field label={tr('Umbral')}>
              <input type="number" className={fieldClass} value={form.threshold} onChange={set('threshold')} />
            </Field>
            <Field label={tr('Operador correcto')}>
              <select className={fieldClass} value={form.correctOp} onChange={set('correctOp')}>
                {OPS.map((o) => <option key={o}>{o}</option>)}
              </select>
            </Field>
            <Field label={tr('Devuelve si se cumple')}>
              <input className={fieldClass} value={form.trueReturn} onChange={set('trueReturn')} />
            </Field>
            <Field label={tr('Devuelve si no')}>
              <input className={fieldClass} value={form.falseReturn} onChange={set('falseReturn')} />
            </Field>
            <Field label={tr('Operador inicial (error)')}>
              <select className={fieldClass} value={form.initialOp} onChange={set('initialOp')}>
                {['=', ...OPS].map((o) => <option key={o}>{o}</option>)}
              </select>
            </Field>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label={tr('Empieza en i =')}>
              <select className={fieldClass} value={form.startVal} onChange={set('startVal')}>
                {['0', '1', '2'].map((o) => <option key={o}>{o}</option>)}
              </select>
            </Field>
            <Field label={tr('Condición correcta')}>
              <select className={fieldClass} value={form.correctCond} onChange={set('correctCond')}>
                <option value="<=">i &lt;= n</option>
                <option value="<">i &lt; n</option>
              </select>
            </Field>
            <Field label={tr('Acumula con')}>
              <select className={fieldClass} value={form.accumOp} onChange={set('accumOp')}>
                {['+=', '-=', '='].map((o) => <option key={o}>{o}</option>)}
              </select>
            </Field>
            <Field label={tr('Condición inicial (error)')}>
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
      title={tr('Editar ejercicio')}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            {tr('Cancelar')}
          </Button>
          <Button size="sm" onClick={save} loading={loading}>
            {tr('Guardar')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={tr('Título')}>
          <input className={fieldClass} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={tr('Enunciado')}>
          <textarea className={`${fieldClass} min-h-[120px]`} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        {error && <p className="text-xs text-rose-300">{error}</p>}
      </div>
    </Modal>
  );
}

function AiCreateModal({ open, onClose, onCreated }) {
  const inputRef = useRef(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState('learning');
  const [language, setLanguage] = useState('c');
  const [difficulty, setDifficulty] = useState('Básico');
  const [count, setCount] = useState(1);
  const [files, setFiles] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const addFiles = (fileList) => {
    const incoming = [...fileList];
    if (!incoming.length) return;
    setError(null);
    for (const f of incoming) {
      if (f.size > MAX_DOC_BYTES) {
        setError(tr('"{0}" supera el máximo de 10 MB.', [f.name]));
        return;
      }
    }
    setFiles((prev) => {
      const seen = new Set(prev.map((x) => `${x.name}:${x.size}`));
      return [...prev, ...incoming.filter((x) => !seen.has(`${x.name}:${x.size}`))].slice(0, 10);
    });
    if (inputRef.current) inputRef.current.value = '';
  };

  const removeFile = (idx) => setFiles((prev) => prev.filter((_, i) => i !== idx));

  const submit = async () => {
    if (title.trim().length < 2) {
      setError(tr('Escribe un título de al menos 2 caracteres.'));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const encodedFiles = await Promise.all(
        files.map(async (f) => ({
          filename: f.name,
          mimeType: f.type || '',
          contentBase64: await readFileAsBase64(f),
        }))
      );
      const res = await api.createExerciseWithAi({
        title: title.trim(),
        description: description.trim(),
        mode,
        language,
        difficulty,
        count: Number(count),
        files: encodedFiles,
      });
      setTitle('');
      setDescription('');
      setFiles([]);
      onCreated(res.exercises, res.generatedBy);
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
      title={tr('Crear ejercicio con IA')}
      subtitle={tr('Indica el título, la descripción y adjunta documentos (apuntes, PDF, Word o código) para que la IA genere los ejercicios.')}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            {tr('Cancelar')}
          </Button>
          <Button size="sm" onClick={submit} loading={loading} disabled={title.trim().length < 2}>
            {!loading && <Sparkles className="h-3.5 w-3.5" />}
            {loading
              ? count > 1
                ? tr('Generando {0} ejercicios...', [count])
                : tr('Generando ejercicio...')
              : tr('Generar con IA')}
          </Button>
        </>
      }
    >
      <div className="max-h-[68vh] space-y-4 overflow-y-auto pr-1">
        <Field label={tr('Título')}>
          <input
            className={fieldClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={tr('Ej.: Recorrido de arrays y búsqueda del máximo')}
            disabled={loading}
            autoFocus
          />
        </Field>
        <Field label={tr('Descripción / indicaciones para la IA')}>
          <textarea
            className={`${fieldClass} min-h-[84px]`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={tr('Describe qué deben practicar los alumnos, qué conceptos evaluar o el contexto del ejercicio...')}
            maxLength={2000}
            disabled={loading}
          />
        </Field>

        <div>
          <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Documentos de referencia (opcional)')}</span>
          <button
            type="button"
            onClick={() => !loading && inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (!loading) addFiles(e.dataTransfer.files);
            }}
            className={`flex w-full cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 border-dashed px-4 py-4 text-center transition ${
              dragging ? 'border-indigo-400 bg-indigo-500/10' : 'border-slate-700 hover:border-indigo-500/50 hover:bg-slate-800/40'
            }`}
          >
            <UploadCloud className="h-6 w-6 text-indigo-300" />
            <span className="text-xs font-semibold text-slate-100">{tr('Adjuntar documentos')}</span>
            <span className="text-[11px] text-slate-400">{tr('Arrastra aquí o haz clic · PDF, Word (.docx), TXT, MD o .c/.h · máx. 10 MB')}</span>
          </button>
          <input ref={inputRef} type="file" multiple accept={ACCEPT_DOCS} className="hidden" onChange={(e) => addFiles(e.target.files)} />
          {files.length > 0 && (
            <ul className="mt-2 divide-y divide-slate-800/70 rounded-xl border border-slate-800 bg-slate-950/50">
              {files.map((f, idx) => (
                <li key={`${f.name}-${idx}`} className="flex items-center gap-2 px-3 py-1.5 text-xs">
                  <FileText className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
                  <span className="min-w-0 flex-1 truncate text-slate-200">{f.name}</span>
                  <span className="text-[11px] text-slate-500">{formatFileSize(f.size)}</span>
                  <button
                    type="button"
                    onClick={() => removeFile(idx)}
                    disabled={loading}
                    title={tr('Quitar archivo')}
                    className="cursor-pointer rounded p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <ModePicker value={mode} onChange={setMode} />
        <LanguagePicker value={language} onChange={setLanguage} disabled={loading} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={tr('Dificultad')}>
            <select className={fieldClass} value={difficulty} onChange={(e) => setDifficulty(e.target.value)} disabled={loading}>
              <option value="Básico">{tr('Básico')}</option>
              <option value="Intermedio">{tr('Intermedio')}</option>
              <option value="Avanzado">{tr('Avanzado')}</option>
            </select>
          </Field>
          <Field label={tr('Cuántos ejercicios')}>
            <select className={fieldClass} value={count} onChange={(e) => setCount(e.target.value)} disabled={loading}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {error && <p className="text-xs text-rose-300">{error}</p>}
      </div>
    </Modal>
  );
}

export default function TasksPage() {
  const { activeClassroom, activeClassroomId, loadingClassrooms } = useClassroom();
  const [exercises, setExercises] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [filter, setFilter] = useState('all');

  const [manualOpen, setManualOpen] = useState(false);
  const [freeEditor, setFreeEditor] = useState(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  const [editing, setEditing] = useState(null);
  const [publishing, setPublishing] = useState(null);

  const load = useCallback(async () => {
    if (loadingClassrooms) return;
    try {
      if (activeClassroomId) {
        const [ex, as, st] = await Promise.all([
          api.getExercises(),
          api.getAssignments(),
          api.getTeacherStudents(),
        ]);
        setExercises(ex.exercises || []);
        setAssignments(as.assignments || []);
        setStudents(st.students || []);
      } else {
        const ex = await api.getExercises();
        setExercises(ex.exercises || []);
        setAssignments([]);
        setStudents([]);
      }
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [activeClassroomId, loadingClassrooms]);

  useEffect(() => {
    load();
  }, [load]);

  const flash = (text) => {
    setNotice(text);
    setTimeout(() => setNotice(null), 4000);
  };

  const openEdit = (ex) => {
    if (ex?.evalSpec?.templateType === 'ai_blocks') {
      setFreeEditor({ mode: 'edit', exercise: ex });
    } else {
      setEditing(ex);
    }
  };

  const onCreated = async (challenge, generatedBy) => {
    setManualOpen(false);
    await load();
    setPreview({ ...challenge, justCreated: true, generatedBy });
  };

  const onFreeSaved = async (challenge) => {
    const wasEdit = freeEditor?.mode === 'edit';
    setFreeEditor(null);
    await load();
    if (wasEdit) {
      flash(tr('Ejercicio actualizado.'));
    } else {
      setPreview({ ...challenge, justCreated: true, generatedBy: 'free' });
    }
  };

  const onAiCreated = async (createdList, generatedBy) => {
    setAiOpen(false);
    await load();
    if (createdList?.length > 1) {
      flash(tr('{0} ejercicios creados con IA como borrador.', [createdList.length]));
    }
    if (createdList?.[0]) {
      setPreview({ ...createdList[0], justCreated: true, generatedBy });
    }
  };

  const removeExercise = async (ex) => {
    const extra = ex.assignmentCount ? tr(' y retirar sus {0} tarea(s) publicada(s)', [ex.assignmentCount]) : '';
    if (!window.confirm(tr('¿Borrar "{0}"{1}?', [ex.title, extra]))) return;
    try {
      await api.deleteExercise(ex.id);
      flash(tr('Ejercicio borrado.'));
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const removeAssignment = async (a) => {
    if (!window.confirm(tr('¿Retirar la tarea "{0}" ({1})? Los alumnos dejarán de verla.', [a.title, a.audienceLabel]))) return;
    try {
      await api.deleteAssignment(a.id);
      flash(tr('Tarea retirada.'));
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
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{tr('Tareas')}</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            {tr('Crea ejercicios con el editor libre, plantillas rápidas o IA a partir de un tema, y publícalos en tu clase.')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setFreeEditor({ mode: 'create' })}>
            <Blocks className="h-3.5 w-3.5" /> {tr('Editor libre')}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setManualOpen(true)}>
            <PenLine className="h-3.5 w-3.5" /> {tr('Crear a mano')}
          </Button>
          <Button size="sm" onClick={() => setAiOpen(true)}>
            <Sparkles className="h-3.5 w-3.5" /> {tr('Crear ejercicio con IA')}
          </Button>
          <a
            href="#/profesor/temas"
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-100 transition hover:bg-indigo-500/25"
          >
            {tr('Desde un tema')}
          </a>
        </div>
      </div>

      {notice && <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">{notice}</div>}
      {error && <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</div>}

      <section>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-bold text-slate-200">{tr('Tareas publicadas (')}{assignments.length})</h2>
          {activeClassroom && <Badge tone="indigo">{activeClassroom.name}</Badge>}
        </div>
        {assignments.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-800 px-4 py-6 text-center text-xs text-slate-500">{tr('Aún no has publicado ninguna tarea.')}</p>
        ) : (
          <div className="glass-panel divide-y divide-slate-800/70 rounded-2xl">
            {assignments.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-white">{a.title}</span>
                    <ModeBadge mode={a.mode} />
                    <span className="rounded-md border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                      {getLanguageMeta(a.language).name}
                    </span>
                    {a.gradesPublished && <Badge tone="emerald">{tr('Notas publicadas')}</Badge>}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3 w-3" /> {a.audienceLabel}
                    </span>
                    <span>{tr('Publicada')} {formatRelativeTime(a.publishedAt)}</span>
                    {a.dueAt && (
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="h-3 w-3" /> {new Date(a.dueAt).toLocaleString(getLocale(), { dateStyle: 'short', timeStyle: 'short' })}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div className="text-sm font-bold text-white">
                      {a.done}/{a.targets}
                    </div>
                    <div className="text-[10px] text-slate-500">{tr('entregadas')}</div>
                  </div>
                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
                    <div className="h-full rounded-full bg-indigo-400" style={{ width: `${a.targets ? (a.done / a.targets) * 100 : 0}%` }} />
                  </div>
                  <a href={`#/profesor/notas/${a.id}`} className="text-xs font-semibold text-indigo-300 hover:text-indigo-200">
                    {tr('Notas')}
                  </a>
                  <button type="button" onClick={() => removeAssignment(a)} title={tr('Retirar tarea')} className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300">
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
          <h2 className="text-sm font-bold text-slate-200">{tr('Banco de ejercicios (')}{exercises.length})</h2>
          <div className="flex flex-wrap gap-1">
            {[
              ['all', tr('Todos')],
              ['drafts', tr('Sin publicar')],
              ['learning', tr('Aprendizaje')],
              ['correction', tr('Corrección')],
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
                <span className="rounded-md border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                  {getLanguageMeta(ex.language).name}
                </span>
                {ex.aiGenerated ? (
                  <Badge tone="cyan">
                    <Sparkles className="h-3 w-3" /> IA
                  </Badge>
                ) : ex.evalSpec?.templateType === 'ai_blocks' ? (
                  <Badge tone="indigo">
                    <Blocks className="h-3 w-3" /> {tr('Libre')}
                  </Badge>
                ) : null}
                {ex.assignmentCount === 0 ? <Badge tone="slate">{tr('Borrador')}</Badge> : <Badge tone="emerald">{tr('Publicado ×')}{ex.assignmentCount}</Badge>}
              </div>
              <div className="mt-2 text-sm font-semibold text-white">{ex.title}</div>
              <p className="mt-1 line-clamp-2 text-xs text-slate-400">{ex.description}</p>
              <div className="mt-1 text-[11px] text-slate-500">
                {ex.concept} · {tr(ex.difficulty)} · {ex.authorName}
              </div>
              <div className="mt-auto flex items-center gap-1 pt-3">
                <Button size="xs" onClick={() => setPublishing(ex)} disabled={!activeClassroom}>
                  <Send className="h-3 w-3" /> {tr('Publicar')}
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setPreview(ex)}>
                  <Eye className="h-3 w-3" /> {tr('Ver')}
                </Button>
                {ex.canEdit && (
                  <>
                    <Button size="xs" variant="ghost" onClick={() => openEdit(ex)}>
                      <Pencil className="h-3 w-3" /> {tr('Editar')}
                    </Button>
                    <button type="button" onClick={() => removeExercise(ex)} title={tr('Borrar')} className="ml-auto cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <ManualModal open={manualOpen} onClose={() => setManualOpen(false)} onCreated={onCreated} />
      <AiCreateModal open={aiOpen} onClose={() => setAiOpen(false)} onCreated={onAiCreated} />

      <FreeExerciseModal
        open={Boolean(freeEditor)}
        exercise={freeEditor?.mode === 'edit' ? freeEditor.exercise : null}
        onClose={() => setFreeEditor(null)}
        onSaved={onFreeSaved}
      />

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        maxWidth="max-w-xl"
        title={preview?.justCreated ? tr('Borrador creado: revísalo') : preview?.title}
        subtitle={
          preview?.justCreated
            ? `${preview.title}${preview.generatedBy === 'banco' ? tr(' · generado con el banco local') : preview.generatedBy === 'openai' ? tr(' · generado con OpenAI') : preview.generatedBy === 'free' ? tr(' · creado con el editor libre') : ''}`
            : undefined
        }
        footer={
          preview && (
            <>
              <Button variant="ghost" size="sm" onClick={() => setPreview(null)}>
                {tr('Cerrar')}
              </Button>
              {(preview.justCreated || preview.canEdit) && (
                <Button variant="secondary" size="sm" onClick={() => { openEdit(preview); setPreview(null); }}>
                  <Pencil className="h-3.5 w-3.5" /> {tr('Editar')}
                </Button>
              )}
              <Button size="sm" disabled={!activeClassroom} onClick={() => { setPublishing(preview); setPreview(null); }}>
                <Send className="h-3.5 w-3.5" /> {tr('Publicar')}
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
            flash(tr('Ejercicio actualizado.'));
            load();
          }}
        />
      )}

      {publishing && (
        <PublishModal
          exercise={publishing}
          classroom={activeClassroom}
          students={students}
          onClose={() => setPublishing(null)}
          onPublished={() => {
            setPublishing(null);
            flash(tr('Tarea publicada. Los alumnos ya la ven en sus actividades.'));
            load();
          }}
        />
      )}
    </div>
  );
}
