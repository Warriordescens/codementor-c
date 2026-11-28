import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  School,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../../api/client';
import { useClassroom } from '../../context/ClassroomContext';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import UserAvatar from '../../components/ui/UserAvatar';
import { fieldClass } from '../../components/teacher/fieldStyles';
import { getLocale, t as tr } from '../../i18n';

function ClassroomFormModal({ classroom, onClose, onSaved }) {
  const editing = Boolean(classroom);
  const [name, setName] = useState(classroom?.name || '');
  const [description, setDescription] = useState(classroom?.description || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) return;
    setSaving(true);
    setError(null);
    try {
      const payload = { name: name.trim(), description: description.trim() };
      const res = editing
        ? await api.updateClassroom(classroom.id, payload)
        : await api.createClassroom(payload);
      onSaved(res.classroom);
    } catch (err) {
      setError(err.data?.details?.[0]?.message || err.message || tr('No se pudo guardar la clase.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => !saving && onClose()}
      maxWidth="max-w-lg"
      title={editing ? tr('Editar clase') : tr('Nueva clase')}
      subtitle={
        editing
          ? tr('Actualiza el nombre o la descripción visible para tus alumnos.')
          : tr('Se generará automáticamente un código de invitación único.')
      }
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            {tr('Cancelar')}
          </Button>
          <Button size="sm" onClick={handleSubmit} loading={saving} disabled={name.trim().length < 2}>
            {editing ? tr('Guardar cambios') : tr('Crear clase')}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-300">
            {tr('Nombre de la clase')}
          </span>
          <input
            className={fieldClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={tr('Ej.: 2º DAW · Programación')}
            maxLength={80}
            autoFocus
            required
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-300">
            {tr('Descripción (opcional)')}
          </span>
          <textarea
            className={`${fieldClass} min-h-[84px]`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={tr('Ej.: Fundamentos de C, estructuras de control y punteros')}
            maxLength={400}
          />
        </label>
        {error && <p className="text-xs text-rose-300">{error}</p>}
      </form>
    </Modal>
  );
}

function formatJoinedDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(getLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function ClassroomsPage({ navigate }) {
  const { classrooms, activeClassroomId, loadingClassrooms, setActiveClassroomId, refreshClassrooms } =
    useClassroom();

  const [selectedId, setSelectedId] = useState(() => activeClassroomId || classrooms[0]?.id || null);
  const [detail, setDetail] = useState(null);
  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  const [addUsername, setAddUsername] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [addError, setAddError] = useState(null);
  const [removingId, setRemovingId] = useState(null);

  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  // Mantener una clase seleccionada válida
  useEffect(() => {
    if (classrooms.length === 0) {
      setSelectedId(null);
      setDetail(null);
      setMembers([]);
      return;
    }
    if (!selectedId || !classrooms.some((c) => Number(c.id) === Number(selectedId))) {
      setSelectedId(activeClassroomId || classrooms[0].id);
    }
  }, [classrooms, selectedId, activeClassroomId]);

  const loadMembers = useCallback(async (id) => {
    if (!id) {
      setDetail(null);
      setMembers([]);
      return;
    }
    setLoadingMembers(true);
    setError(null);
    try {
      const res = await api.getClassroomMembers(id);
      setDetail(res.classroom || null);
      setMembers(res.members || []);
    } catch (err) {
      setError(err.message || tr('No se pudieron cargar los datos de la clase.'));
    } finally {
      setLoadingMembers(false);
    }
  }, []);

  useEffect(() => {
    setCopied(false);
    setAddError(null);
    if (selectedId) loadMembers(selectedId);
  }, [selectedId, loadMembers]);

  const selectedSummary = useMemo(
    () => classrooms.find((c) => Number(c.id) === Number(selectedId)) || null,
    [classrooms, selectedId]
  );

  const currentClassroom = detail && Number(detail.id) === Number(selectedId) ? detail : selectedSummary;

  const handleCopyCode = async () => {
    const code = currentClassroom?.joinCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback silencioso si el portapapeles no está disponible
    }
  };

  const handleRegenerateCode = async () => {
    if (!selectedId || regenerating) return;
    if (
      !window.confirm(
        tr('¿Generar un código de invitación nuevo? El código anterior dejará de funcionar para nuevos alumnos.')
      )
    ) {
      return;
    }
    setRegenerating(true);
    setError(null);
    try {
      const res = await api.updateClassroom(selectedId, { regenerateCode: true });
      setDetail(res.classroom);
      await refreshClassrooms(activeClassroomId);
      flash(tr('Código de invitación regenerado.'));
    } catch (err) {
      setError(err.message || tr('No se pudo regenerar el código.'));
    } finally {
      setRegenerating(false);
    }
  };

  const handleDeleteClassroom = async () => {
    if (!selectedId) return;
    setDeleting(true);
    setError(null);
    try {
      const removedName = currentClassroom?.name || '';
      await api.deleteClassroom(selectedId);
      setDeleteOpen(false);
      await refreshClassrooms();
      flash(tr('Clase "{0}" eliminada.', [removedName]));
    } catch (err) {
      setError(err.message || tr('No se pudo eliminar la clase.'));
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    const clean = addUsername.trim().replace(/^@/, '');
    if (!clean || !selectedId || addingMember) return;
    setAddingMember(true);
    setAddError(null);
    try {
      const res = await api.addClassroomMember(selectedId, clean);
      setMembers(res.members || []);
      setAddUsername('');
      await refreshClassrooms(activeClassroomId);
      flash(tr('Alumno añadido a la clase.'));
    } catch (err) {
      setAddError(err.data?.details?.[0]?.message || err.message || tr('No se pudo añadir al alumno.'));
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveMember = async (member) => {
    if (!selectedId || removingId) return;
    if (!window.confirm(tr('¿Quitar a {0} de esta clase?', [member.name]))) return;
    setRemovingId(member.id);
    setError(null);
    try {
      const res = await api.removeClassroomMember(selectedId, member.id);
      setMembers(res.members || []);
      await refreshClassrooms(activeClassroomId);
      flash(tr('{0} ha salido de la clase.', [member.name]));
    } catch (err) {
      setError(err.message || tr('No se pudo quitar al alumno.'));
    } finally {
      setRemovingId(null);
    }
  };

  if (loadingClassrooms) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{tr('Mis clases')}</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            {tr('Organiza tus grupos, comparte el código de invitación y gestiona los alumnos de cada clase.')}
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          {tr('Nueva clase')}
        </Button>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {classrooms.length === 0 ? (
        <div className="glass-panel flex flex-col items-center gap-3 rounded-2xl px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30">
            <School className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-white">{tr('Aún no has creado ninguna clase')}</h2>
          <p className="max-w-md text-xs leading-relaxed text-slate-400">
            {tr('Crea tu primera clase para obtener un código de invitación, matricular alumnos y publicar actividades.')}
          </p>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            {tr('Crear primera clase')}
          </Button>
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[320px_1fr]">
          {/* Columna izquierda: listado de clases */}
          <div className="glass-panel space-y-1.5 rounded-2xl p-2">
            {classrooms.map((c) => {
              const isSelected = Number(c.id) === Number(selectedId);
              const isActive = Number(c.id) === Number(activeClassroomId);
              return (
                <div
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(c.id);
                    }
                  }}
                  className={`cursor-pointer rounded-xl border p-3 transition ${
                    isSelected
                      ? 'border-indigo-500/50 bg-indigo-500/12 ring-1 ring-indigo-500/30'
                      : 'border-transparent bg-slate-900/40 hover:border-slate-800 hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-white">{c.name}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3 w-3" /> {tr('{0} alumnos', [c.studentCount ?? 0])}
                        </span>
                        {c.joinCode && (
                          <>
                            <span>·</span>
                            <span className="font-mono text-indigo-300/90">{c.joinCode}</span>
                          </>
                        )}
                      </div>
                    </div>
                    {isActive && <Badge tone="emerald">{tr('Activa')}</Badge>}
                  </div>

                  {!isActive && (
                    <div className="mt-2.5 flex justify-end">
                      <Button
                        size="xs"
                        variant="secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveClassroomId(c.id);
                          setSelectedId(c.id);
                          flash(tr('Clase activa cambiada a "{0}".', [c.name]));
                        }}
                      >
                        {tr('Activar clase')}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Columna derecha: detalle de la clase seleccionada */}
          {currentClassroom && (
            <div className="min-w-0 space-y-5">
              {/* Cabecera + Código de invitación */}
              <section className="glass-panel rounded-2xl p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-white">{currentClassroom.name}</h2>
                      {Number(currentClassroom.id) === Number(activeClassroomId) ? (
                        <Badge tone="emerald" dot>
                          {tr('Clase activa')}
                        </Badge>
                      ) : (
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() => {
                            setActiveClassroomId(currentClassroom.id);
                            flash(tr('Clase activa cambiada a "{0}".', [currentClassroom.name]));
                          }}
                        >
                          {tr('Activar clase')}
                        </Button>
                      )}
                    </div>
                    {currentClassroom.description ? (
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        {currentClassroom.description}
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">{tr('Sin descripción.')}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setActiveClassroomId(currentClassroom.id);
                        navigate?.('/profesor/aula');
                      }}
                    >
                      {tr('Abrir aula')}
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
                      <Pencil className="h-3.5 w-3.5" />
                      {tr('Editar')}
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
                      <Trash2 className="h-3.5 w-3.5" />
                      {tr('Eliminar')}
                    </Button>
                  </div>
                </div>

                {/* Bloque destacado: Código de invitación */}
                {currentClassroom.joinCode && (
                  <div className="mt-5 rounded-2xl border border-indigo-500/30 bg-indigo-500/[0.07] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-200">
                          <KeyRound className="h-3.5 w-3.5" />
                          {tr('Código de invitación')}
                        </div>
                        <div className="mt-1.5 inline-flex items-center rounded-xl border border-indigo-400/35 bg-slate-950/85 px-4 py-2 font-mono text-2xl font-bold tracking-[0.22em] text-indigo-100 select-all">
                          {currentClassroom.joinCode}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button size="sm" onClick={handleCopyCode}>
                          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {copied ? tr('Copiado') : tr('Copiar código')}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={handleRegenerateCode}
                          loading={regenerating}
                        >
                          {!regenerating && <RefreshCw className="h-3.5 w-3.5" />}
                          {tr('Regenerar código')}
                        </Button>
                      </div>
                    </div>
                    <p className="mt-2.5 text-[11px] text-slate-400">
                      {tr(
                        'Comparte este código con tus alumnos para que se unan desde su barra superior o al crear su cuenta.'
                      )}
                    </p>
                  </div>
                )}
              </section>

              {/* Alumnos de la clase */}
              <section className="glass-panel rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {tr('Alumnos de la clase ({0})', [members.length])}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {tr('Añade alumnos existentes por su nombre de usuario o gestiona los matriculados.')}
                    </p>
                  </div>
                </div>

                {/* Añadir alumno por usuario */}
                <form onSubmit={handleAddMember} className="mt-4 flex flex-wrap items-start gap-2">
                  <div className="min-w-[200px] flex-1">
                    <input
                      value={addUsername}
                      onChange={(e) => {
                        setAddUsername(e.target.value);
                        if (addError) setAddError(null);
                      }}
                      placeholder={tr('Añadir alumno por usuario (ej.: alumno1)')}
                      className={fieldClass}
                    />
                    {addError && <p className="mt-1 text-xs text-rose-300">{addError}</p>}
                  </div>
                  <Button type="submit" size="md" loading={addingMember} disabled={!addUsername.trim()}>
                    {!addingMember && <UserPlus className="h-4 w-4" />}
                    {tr('Añadir alumno')}
                  </Button>
                </form>

                {loadingMembers ? (
                  <div className="flex justify-center py-10">
                    <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
                  </div>
                ) : members.length === 0 ? (
                  <p className="mt-4 rounded-xl border border-dashed border-slate-800 px-4 py-8 text-center text-xs text-slate-500">
                    {tr(
                      'Todavía no hay alumnos en esta clase. Comparte el código de invitación o añádelos por su usuario.'
                    )}
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-slate-800/70 rounded-xl border border-slate-800/80 bg-slate-950/35">
                    {members.map((m) => (
                      <div key={m.id} className="flex items-center gap-3 px-3.5 py-2.5">
                        <UserAvatar
                          name={m.name}
                          username={m.username}
                          avatarUrl={m.avatarUrl}
                          avatarColor={m.avatarColor}
                          size="lg"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-slate-100">
                            {m.name}{' '}
                            {m.isSimulated && (
                              <span className="text-[10px] font-normal text-slate-500">
                                {tr('(simulado)')}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                            <span>@{m.username}</span>
                            <span>·</span>
                            <span>{tr('Se unió el {0}', [formatJoinedDate(m.joinedAt)])}</span>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <a
                            href={`#/profesor/mensajes/${m.id}`}
                            title={tr('Enviar mensaje')}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-indigo-500/15 hover:text-indigo-200"
                          >
                            <MessageSquare className="h-4 w-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(m)}
                            disabled={removingId === m.id}
                            title={tr('Quitar de la clase')}
                            className="cursor-pointer rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-40"
                          >
                            <UserMinus className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      {createOpen && (
        <ClassroomFormModal
          onClose={() => setCreateOpen(false)}
          onSaved={async (created) => {
            setCreateOpen(false);
            await refreshClassrooms(created.id);
            setSelectedId(created.id);
            flash(tr('Clase "{0}" creada y activada.', [created.name]));
          }}
        />
      )}

      {editOpen && currentClassroom && (
        <ClassroomFormModal
          classroom={currentClassroom}
          onClose={() => setEditOpen(false)}
          onSaved={async (updated) => {
            setEditOpen(false);
            setDetail(updated);
            await refreshClassrooms(activeClassroomId);
            flash(tr('Clase actualizada.'));
          }}
        />
      )}

      <Modal
        open={deleteOpen}
        onClose={() => !deleting && setDeleteOpen(false)}
        maxWidth="max-w-md"
        title={tr('Eliminar clase')}
        subtitle={currentClassroom?.name}
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              {tr('Cancelar')}
            </Button>
            <Button variant="danger" size="sm" onClick={handleDeleteClassroom} loading={deleting}>
              <Trash2 className="h-3.5 w-3.5" />
              {tr('Sí, eliminar clase')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-300">
          {tr(
            'Se eliminará la clase "{0}", sus tareas publicadas y sus temas. Los ejercicios del banco y las cuentas de los alumnos se conservan. Esta acción no se puede deshacer.',
            [currentClassroom?.name || '']
          )}
        </p>
      </Modal>
    </div>
  );
}
