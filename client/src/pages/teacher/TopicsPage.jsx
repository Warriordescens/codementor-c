import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  Loader2,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { api } from '../../api/client';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { ExercisePreview, Field, ModeBadge, ModePicker, PublishModal } from '../../components/teacher/ExerciseModals';
import { fieldClass } from '../../components/teacher/fieldStyles';
import { formatRelativeTime } from '../../utils/formatters';
import LanguagePicker from '../../components/ui/LanguagePicker';
import { getLanguageMeta } from '../../utils/languages';
import { getLocale, t as tr } from '../../i18n';

const ACCEPT = '.pdf,.docx,.txt,.md,.c,.h';
const MAX_BYTES = 10 * 1024 * 1024;

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error(tr('No se pudo leer el archivo.')));
    reader.readAsDataURL(file);
  });
}

function TopicModal({ topic, onClose, onSaved }) {
  const [title, setTitle] = useState(topic?.title || '');
  const [description, setDescription] = useState(topic?.description || '');
  const [visible, setVisible] = useState(topic ? topic.visibleToStudents : true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = { title: title.trim(), description: description.trim(), visibleToStudents: visible };
      const res = topic ? await api.updateTopic(topic.id, payload) : await api.createTopic(payload);
      onSaved(res.topic);
    } catch (err) {
      setError(err.data?.details?.[0]?.message || err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => !saving && onClose()}
      title={topic ? tr('Editar tema') : tr('Nuevo tema')}
      subtitle={tr('Después podrás subir los apuntes del tema.')}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            {tr('Cancelar')}
          </Button>
          <Button size="sm" onClick={save} loading={saving} disabled={title.trim().length < 2}>
            {topic ? 'Guardar' : tr('Crear tema')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={tr('Título')}>
          <input className={fieldClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr('Ej.: Tema 3 · Arrays')} autoFocus />
        </Field>
        <Field label={tr('Descripción (opcional)')} hint={tr('La ven los alumnos al elegir tema para practicar.')}>
          <textarea className={`${fieldClass} min-h-[80px]`} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-200">
          <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} className="accent-indigo-500" />
          {tr('Los alumnos pueden practicar este tema con IA')}
        </label>
        {error && <p className="text-xs text-rose-300">{error}</p>}
      </div>
    </Modal>
  );
}

function TopicList({ navigate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    api.getTopics().then(setData).catch((err) => setError(err.message));
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{tr('Temas')}</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            {tr('Sube los apuntes de cada tema y la IA generará ejercicios a partir de ellos.')}
          </p>
        </div>
        <Button size="sm" onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" /> {tr('Nuevo tema')}
        </Button>
      </div>

      {data && data.aiMode === 'demo' && (
        <div className="rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-4 py-2.5 text-xs text-indigo-200">
          {tr('Modo Demo IA activo: puedes generar ejercicios con el motor pedagógico local. Añade OPENAI_API_KEY en .env si prefieres usar OpenAI.')}
        </div>
      )}
      {error && <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</div>}

      {!data && !error ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
        </div>
      ) : data?.topics.length === 0 ? (
        <div className="glass-panel flex flex-col items-center gap-3 rounded-2xl px-6 py-14 text-center">
          <FolderOpen className="h-8 w-8 text-slate-600" />
          <p className="text-sm text-slate-400">{tr('Aún no hay temas. Crea el primero y sube sus apuntes.')}</p>
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> {tr('Nuevo tema')}
          </Button>
        </div>
      ) : data ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.topics.map((it) => (
            <a
              key={it.id}
              href={`#/profesor/temas/${it.id}`}
              className="group flex flex-col rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 transition hover:border-indigo-500/40 hover:bg-slate-800/60"
            >
              <div className="flex items-start justify-between gap-2">
                <BookOpen className="h-5 w-5 text-indigo-300" />
                {it.visibleToStudents ? (
                  <Badge tone="emerald">
                    <Eye className="h-3 w-3" /> {tr('Visible')}
                  </Badge>
                ) : (
                  <Badge tone="slate">
                    <EyeOff className="h-3 w-3" /> {tr('Oculto')}
                  </Badge>
                )}
              </div>
              <div className="mt-2 text-sm font-bold text-white">{it.title}</div>
              {it.description && <p className="mt-1 line-clamp-2 text-xs text-slate-400">{it.description}</p>}
              <div className="mt-auto flex gap-3 pt-3 text-[11px] text-slate-400">
                <span>
                  <FileText className="mr-1 inline h-3 w-3" />
                  {it.fileCount} apunte{it.fileCount === 1 ? '' : 's'}
                </span>
                <span>
                  <Sparkles className="mr-1 inline h-3 w-3" />
                  {it.exerciseCount} ejercicio{it.exerciseCount === 1 ? '' : 's'}
                </span>
              </div>
            </a>
          ))}
        </div>
      ) : null}

      {creating && (
        <TopicModal
          onClose={() => setCreating(false)}
          onSaved={(topic) => {
            setCreating(false);
            navigate(`/profesor/temas/${topic.id}`);
          }}
        />
      )}
    </div>
  );
}

function FileUploader({ topicId, onUploaded }) {
  const inputRef = useRef(null);
  const [uploads, setUploads] = useState([]);
  const [dragging, setDragging] = useState(false);

  const handleFiles = async (fileList) => {
    const files = [...fileList];
    if (!files.length) return;
    setUploads(files.map((f) => ({ name: f.name, status: 'uploading' })));
    for (const [i, file] of files.entries()) {
      const set = (patch) => setUploads((prev) => prev.map((u, j) => (j === i ? { ...u, ...patch } : u)));
      try {
        if (file.size > MAX_BYTES) throw new Error('Supera el máximo de 10 MB.');
        const contentBase64 = await readAsBase64(file);
        const res = await api.uploadTopicFile(topicId, { filename: file.name, mimeType: file.type, contentBase64 });
        set({ status: 'done', note: res.truncated ? tr('Texto recortado por ser muy largo') : null });
      } catch (err) {
        set({ status: 'error', note: err.message });
      }
    }
    onUploaded();
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition ${
          dragging ? 'border-indigo-400 bg-indigo-500/10' : 'border-slate-700 hover:border-indigo-500/50 hover:bg-slate-800/40'
        }`}
      >
        <UploadCloud className="h-7 w-7 text-indigo-300" />
        <span className="text-sm font-semibold text-slate-100">{tr('Sube los apuntes del tema')}</span>
        <span className="text-[11px] text-slate-400">{tr('Arrastra aquí o haz clic · PDF, Word (.docx), TXT, MD o .c · máx. 10 MB')}</span>
      </button>
      <input ref={inputRef} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => handleFiles(e.target.files)} />
      {uploads.length > 0 && (
        <ul className="mt-2 space-y-1">
          {uploads.map((u, i) => (
            <li key={`${u.name}-${i}`} className="flex items-center gap-2 text-xs">
              {u.status === 'uploading' && <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-300" />}
              <span className={u.status === 'error' ? 'text-rose-300' : u.status === 'done' ? 'text-emerald-300' : 'text-slate-300'}>
                {u.name}
                {u.status === 'uploading' && tr(' · subiendo y leyendo...')}
                {u.status === 'done' && ' · subido'}
                {u.note && ` · ${u.note}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function GeneratePanel({ topic, fileCount, aiConfigured, onGenerated }) {
  const [mode, setMode] = useState('learning');
  const [difficulty, setDifficulty] = useState('Básico');
  const [count, setCount] = useState(1);
  const [language, setLanguage] = useState('c');
  const [instructions, setInstructions] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const generate = async () => {
    setLoading(true);
    setResult(null);
    try {
      const res = await api.generateTopicExercises(topic.id, {
        mode,
        difficulty,
        count: Number(count),
        instructions: instructions.trim(),
        language,
      });
      setResult({ ok: res.exercises.length, errors: res.errors || [] });
      onGenerated(res.exercises);
    } catch (err) {
      setResult({ ok: 0, errors: [err.message] });
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="glass-panel rounded-2xl p-4">
      <h2 className="flex items-center gap-2 text-sm font-bold text-white">
        <Sparkles className="h-4 w-4 text-indigo-300" /> {tr('Generar ejercicios con IA')}
      </h2>
      <p className="mt-0.5 text-xs text-slate-400">
        {tr('La IA lee los apuntes del tema y crea ejercicios nuevos en bloques. Se guardan como borrador para que los revises antes de publicarlos.')}
      </p>
      <p className="mt-1 text-xs text-indigo-200/80">
        {tr('La IA solo genera ejercicios cuando pulsas el botón.')}
      </p>
      {!aiConfigured ? (
        <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          {tr('Añade OPENAI_API_KEY en el archivo .env para activar la generación.')}
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {fileCount === 0 && (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              {tr('Este tema no tiene apuntes: la IA solo usará el título y la descripción. Sube apuntes para mejores ejercicios.')}
            </p>
          )}
          <ModePicker value={mode} onChange={setMode} />
          <LanguagePicker value={language} onChange={setLanguage} disabled={loading} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tr('Dificultad')}>
              <select className={fieldClass} value={difficulty} onChange={(e) => setDifficulty(e.target.value)} disabled={loading}>
                <option value='Básico'>{tr('Básico')}</option>
                <option value='Intermedio'>{tr('Intermedio')}</option>
                <option value='Avanzado'>{tr('Avanzado')}</option>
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
          <Field label={tr('Indicaciones para la IA (opcional)')} hint={tr('Ej.: «usa bucles while», «que trabaje con arrays», «nivel de primer trimestre».')}>
            <textarea
              className={`${fieldClass} min-h-[60px]`}
              value={instructions}
              maxLength={500}
              onChange={(e) => setInstructions(e.target.value)}
              disabled={loading}
            />
          </Field>
          <Button onClick={generate} loading={loading}>
            {!loading && <Sparkles className="h-4 w-4" />}
            {loading ? `Generando ${count > 1 ? `${count} ejercicios` : 'ejercicio'}...` : tr('Usar IA para generar ejercicios')}
          </Button>
          {loading && <p className="text-[11px] text-indigo-200">{tr('Cada ejercicio tarda entre 10 y 40 segundos (la IA lo crea y otra pasada lo revisa).')}</p>}
          {result && result.ok > 0 && (
            <p className="text-xs text-emerald-300">
              {result.ok} ejercicio{result.ok === 1 ? '' : 's'} creado{result.ok === 1 ? '' : 's'} como borrador. Revísalos abajo.
            </p>
          )}
          {result?.errors.map((e, i) => (
            <p key={i} className="text-xs text-rose-300">
              {e}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

function TopicDetail({ topicId, navigate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [viewFile, setViewFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [publishing, setPublishing] = useState(null);
  const [students, setStudents] = useState([]);
  const [notice, setNotice] = useState(null);
  const [highlight, setHighlight] = useState([]);

  const load = useCallback(() => {
    api
      .getTopic(topicId)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((err) => setError(err.message));
  }, [topicId]);

  useEffect(() => {
    load();
    api
      .getTeacherStudents()
      .then((s) => setStudents(s.students || []))
      .catch(() => {});
  }, [load]);

  const flash = (text) => {
    setNotice(text);
    setTimeout(() => setNotice(null), 4000);
  };

  const openPreview = async (exerciseId) => {
    try {
      const res = await api.getChallenge(exerciseId);
      setPreview(res.challenge);
    } catch (err) {
      setError(err.message);
    }
  };

  const removeTopic = async () => {
    if (!window.confirm(tr('¿Borrar el tema "{0}" y sus apuntes? Los ejercicios ya creados se conservan.', [data.topic.title]))) return;
    try {
      await api.deleteTopic(topicId);
      navigate('/profesor/temas');
    } catch (err) {
      setError(err.message);
    }
  };

  const removeFile = async (file) => {
    if (!window.confirm(tr('¿Quitar "{0}" de los apuntes?', [file.filename]))) return;
    try {
      await api.deleteTopicFile(topicId, file.id);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const showFile = async (file) => {
    try {
      const res = await api.getTopicFile(topicId, file.id);
      setViewFile(res.file);
    } catch (err) {
      setError(err.message);
    }
  };

  const removeExercise = async (ex) => {
    const extra = ex.assignmentCount ? tr(' y retirar sus {0} tarea(s) publicada(s)', [ex.assignmentCount]) : '';
    if (!window.confirm(`¿Borrar "${ex.title}"${extra}?`)) return;
    try {
      await api.deleteExercise(ex.id);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (!data && !error) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="space-y-3">
        <a href="#/profesor/temas" className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> {tr('Volver a temas')}
        </a>
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</div>
      </div>
    );
  }

  const { topic, files, exercises } = data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <a href="#/profesor/temas" className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> {tr('Volver a temas')}
          </a>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{topic.title}</h1>
            {topic.visibleToStudents ? <Badge tone="emerald">{tr('Visible para practicar')}</Badge> : <Badge tone="slate">{tr('Oculto a los alumnos')}</Badge>}
          </div>
          {topic.description && <p className="mt-0.5 text-xs text-slate-400">{topic.description}</p>}
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
            <Pencil className="h-3.5 w-3.5" /> {tr('Editar')}
          </Button>
          <Button variant="danger" size="sm" onClick={removeTopic}>
            <Trash2 className="h-3.5 w-3.5" /> {tr('Borrar')}
          </Button>
        </div>
      </div>

      {notice && <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">{notice}</div>}
      {error && <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</div>}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="glass-panel space-y-3 rounded-2xl p-4">
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <FileText className="h-4 w-4 text-indigo-300" /> {tr('Apuntes (')}{files.length})
          </h2>
          <FileUploader topicId={topic.id} onUploaded={load} />
          {files.length > 0 && (
            <ul className="divide-y divide-slate-800/70 rounded-xl border border-slate-800">
              {files.map((f) => (
                <li key={f.id} className="flex items-center gap-3 px-3 py-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-slate-100">{f.filename}</div>
                    <div className="text-[11px] text-slate-500">
                      {formatSize(f.sizeBytes)} · {f.chars.toLocaleString(getLocale())} {tr('caracteres de texto ·')} {formatRelativeTime(f.createdAt)}
                    </div>
                  </div>
                  <button type="button" onClick={() => showFile(f)} title={tr('Ver el texto extraído')} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white">
                    <Eye className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => removeFile(f)} title={tr('Quitar')} className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <GeneratePanel
          topic={topic}
          fileCount={files.length}
          aiConfigured={data.aiConfigured}
          onGenerated={(created) => {
            setHighlight(created.map((c) => c.id));
            load();
          }}
        />
      </div>

      <section>
        <h2 className="mb-2 text-sm font-bold text-slate-200">{tr('Ejercicios generados en este tema (')}{exercises.length})</h2>
        {exercises.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-800 px-4 py-6 text-center text-xs text-slate-500">
            {tr('Todavía no hay ejercicios. Genera algunos con la IA.')}
          </p>
        ) : (
          <div className="glass-panel divide-y divide-slate-800/70 rounded-2xl">
            {exercises.map((ex) => (
              <div key={ex.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${highlight.includes(ex.id) ? 'bg-indigo-500/10' : ''}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-white">{ex.title}</span>
                    <ModeBadge mode={ex.mode} />
                    <span className="rounded-md border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                      {getLanguageMeta(ex.language).name}
                    </span>
                    {highlight.includes(ex.id) && <Badge tone="cyan">{tr('Nuevo')}</Badge>}
                    {ex.assignmentCount === 0 ? <Badge tone="slate">{tr('Borrador')}</Badge> : <Badge tone="emerald">{tr('Publicado ×')}{ex.assignmentCount}</Badge>}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {ex.concept} · {tr(ex.difficulty)}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button size="xs" variant="ghost" onClick={() => openPreview(ex.id)}>
                    <Eye className="h-3 w-3" /> {tr('Revisar')}
                  </Button>
                  <Button size="xs" onClick={() => setPublishing({ id: ex.id, title: ex.title })}>
                    <Send className="h-3 w-3" /> {tr('Publicar')}
                  </Button>
                  <button type="button" onClick={() => removeExercise(ex)} title={tr('Borrar')} className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {editing && (
        <TopicModal
          topic={topic}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            flash(tr('Tema actualizado.'));
            load();
          }}
        />
      )}

      <Modal open={Boolean(viewFile)} onClose={() => setViewFile(null)} maxWidth="max-w-3xl" title={viewFile?.filename} subtitle={tr('Texto que la IA usa como referencia')}>
        <pre className="max-h-[65vh] overflow-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs leading-relaxed text-slate-200">
          {viewFile?.text}
        </pre>
      </Modal>

      <Modal
        open={Boolean(preview) && !publishing}
        onClose={() => setPreview(null)}
        maxWidth="max-w-xl"
        title={preview?.title}
        footer={
          preview && (
            <>
              <Button variant="ghost" size="sm" onClick={() => setPreview(null)}>
                {tr('Cerrar')}
              </Button>
              <Button size="sm" onClick={() => setPublishing({ id: preview.id, title: preview.title })}>
                <Send className="h-3.5 w-3.5" /> {tr('Publicar')}
              </Button>
            </>
          )
        }
      >
        {preview && <ExercisePreview exercise={preview} />}
      </Modal>

      {publishing && (
        <PublishModal
          exercise={publishing}
          students={students}
          onClose={() => setPublishing(null)}
          onPublished={() => {
            setPublishing(null);
            setPreview(null);
            flash(tr('Tarea publicada. Los alumnos ya la ven en sus actividades.'));
            load();
          }}
        />
      )}
    </div>
  );
}

export default function TopicsPage({ topicId, navigate }) {
  return topicId ? <TopicDetail key={topicId} topicId={topicId} navigate={navigate} /> : <TopicList navigate={navigate} />;
}
