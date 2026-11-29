import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Database,
  Loader2,
  Plus,
  RotateCcw,
  School,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../../api/client';
import { useClassroom } from '../../context/ClassroomContext';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { t as tr } from '../../i18n';

const fieldClass =
  'w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-400/70';

function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(i ? 1 : 0)} ${units[i]}`;
}

function formatUptime(s) {
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
}

const ACTIONS = [
  {
    id: 'ai-chats',
    title: tr('Borrar conversaciones con la IA'),
    text: tr('Elimina el historial del tutor de IA de todos los alumnos.'),
  },
  {
    id: 'direct-messages',
    title: tr('Borrar mensajes directos'),
    text: tr('Elimina todos los mensajes entre alumnos y profesores.'),
  },
  {
    id: 'submissions',
    title: tr('Borrar entregas y progreso'),
    text: tr('Elimina entregas, progreso de actividades y notas ajustadas. Las tareas se mantienen.'),
  },
  {
    id: 'game-scores',
    title: tr('Borrar la clasificación del juego'),
    text: tr('Elimina las puntuaciones del ranking del modo juego de todas las clases. Las partidas guardadas en cada navegador no se tocan.'),
  },
  {
    id: 'reset',
    title: tr('Reiniciar datos de demo'),
    text: tr('Vuelve al estado inicial: usuarios de demo, tareas iniciales y actividad simulada. Borra las cuentas creadas.'),
  },
];

export default function MaintenancePage() {
  const { refreshClassrooms } = useClassroom();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [newClass, setNewClass] = useState({ name: '', description: '', teacherId: '' });
  const [classError, setClassError] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const load = useCallback(() => {
    api.getMaintenance().then(setData).catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const flash = (text) => {
    setNotice(text);
    setTimeout(() => setNotice(null), 5000);
  };

  const runAction = async () => {
    setBusy(true);
    try {
      const res = confirm.id === 'reset' ? await api.resetDemoData() : await api.purgeData(confirm.id);
      flash(res.message || tr('Hecho.'));
      setConfirm(null);
      load();
      refreshClassrooms().catch(() => {});
    } catch (err) {
      setError(err.message);
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  const addClass = async (e) => {
    e.preventDefault();
    setClassError(null);
    const name = newClass.name.trim();
    if (name.length < 2) return;
    try {
      await api.createClass({
        code: name,
        name,
        description: newClass.description.trim() || undefined,
        teacherId: newClass.teacherId ? Number(newClass.teacherId) : null,
      });
      setNewClass({ name: '', description: '', teacherId: '' });
      flash(tr('Clase {0} creada.', [name]));
      load();
      refreshClassrooms().catch(() => {});
    } catch (err) {
      setClassError(err.data?.details?.[0]?.message || err.message);
    }
  };

  const removeClass = async (cls) => {
    const key = cls.id ?? cls.code;
    try {
      await api.deleteClass(key);
      flash(tr('Clase {0} eliminada.', [cls.name || cls.code]));
      load();
      refreshClassrooms().catch(() => {});
    } catch (err) {
      setError(err.message);
    }
  };

  const copyCode = async (cls) => {
    if (!cls.joinCode) return;
    try {
      await navigator.clipboard.writeText(cls.joinCode);
      setCopiedId(cls.id ?? cls.code);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Portapapeles no disponible
    }
  };

  if (!data && !error) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{tr('Mantenimiento')}</h1>
        <p className="mt-0.5 text-xs text-slate-400">{tr('Estado del sistema, clases y limpieza de datos.')}</p>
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

      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                {tr('Servidor')} <Activity className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-1 flex items-center gap-2 text-lg font-bold text-white">
                <Badge tone="emerald" dot>
                  {tr('Operativo')}
                </Badge>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                {tr('Node')} {data.system.nodeVersion} · activo {formatUptime(data.system.uptimeSeconds)}
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                {tr('Base de datos')} <Database className="h-4 w-4 text-indigo-400" />
              </div>
              <div className="mt-1 truncate font-mono text-sm font-bold text-white" title={data.system.dbEngine}>
                {data.system.dbEngine}
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                {formatBytes(data.system.dbSizeBytes)} · {data.system.migrations.length} migraciones
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                {tr('Inteligencia artificial')} <Sparkles className="h-4 w-4 text-cyan-400" />
              </div>
              <div className="mt-1 text-lg font-bold text-white">
                {data.system.aiMode === 'openai' ? 'OpenAI' : tr('Modo demo')}
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                {data.system.aiMode === 'openai'
                  ? tr('Tutor y generador con OpenAI')
                  : tr('Añade OPENAI_API_KEY en .env para activarla')}
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                {tr('Clases')} <School className="h-4 w-4 text-fuchsia-400" />
              </div>
              <div className="mt-1 text-lg font-bold text-white">{data.classes.length}</div>
              <p className="mt-1 text-[11px] text-slate-400">
                {data.classes.reduce((s, c) => s + (c.students ?? 0), 0)} {tr('matrículas en total')}
              </p>
            </div>
          </div>

          <section className="glass-panel rounded-2xl p-4">
            <h2 className="text-sm font-bold text-white">{tr('Datos guardados')}</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {data.counts.map((c) => (
                <div key={c.table} className="rounded-xl border border-slate-800 bg-slate-950/40 px-3 py-2">
                  <div className="text-[11px] text-slate-400">{tr(c.label)}</div>
                  <div className="text-lg font-bold text-white">{c.count}</div>
                </div>
              ))}
            </div>
          </section>

          <section className="glass-panel rounded-2xl p-4">
            <h2 className="text-sm font-bold text-white">{tr('Clases')}</h2>
            <p className="text-xs text-slate-400">
              {tr('Cada clase dispone de un código de invitación para que los alumnos se unan.')}
            </p>
            <div className="mt-3 space-y-2">
              {data.classes.map((c) => {
                const rowKey = c.id ?? c.code;
                const isCopied = copiedId === rowKey;
                return (
                  <div
                    key={rowKey}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/40 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-white">{c.name}</span>
                        {c.joinCode && (
                          <span className="rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-indigo-200">
                            {c.joinCode}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {tr('{0} alumnos', [c.students ?? 0])} ·{' '}
                        {c.teacherName ? tr('Tutor: {0}', [c.teacherName]) : tr('Sin tutor')}
                        {c.description ? ` · ${c.description}` : ''}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {c.joinCode && (
                        <button
                          type="button"
                          onClick={() => copyCode(c)}
                          title={isCopied ? tr('Copiado') : tr('Copiar código')}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-300 transition hover:bg-slate-800 hover:text-white"
                        >
                          {isCopied ? (
                            <Check className="h-3.5 w-3.5 text-emerald-300" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span className="hidden sm:inline">{isCopied ? tr('Copiado') : tr('Copiar')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeClass(c)}
                        disabled={c.students > 0}
                        title={c.students > 0 ? tr('Tiene alumnos: no se puede borrar') : tr('Borrar clase')}
                        className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={addClass} className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Nueva clase')}</span>
                <input
                  className={fieldClass}
                  value={newClass.name}
                  onChange={(e) => setNewClass((f) => ({ ...f, name: e.target.value }))}
                  placeholder={tr('Ej.: 2º DAW')}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-300">
                  {tr('Descripción (opcional)')}
                </span>
                <input
                  className={fieldClass}
                  value={newClass.description}
                  onChange={(e) => setNewClass((f) => ({ ...f, description: e.target.value }))}
                  placeholder={tr('Ej.: Curso de mañana')}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-300">{tr('Tutor (opcional)')}</span>
                <select
                  className={fieldClass}
                  value={newClass.teacherId}
                  onChange={(e) => setNewClass((f) => ({ ...f, teacherId: e.target.value }))}
                >
                  <option value="">{tr('Sin tutor')}</option>
                  {data.teachers.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="submit" size="md" disabled={newClass.name.trim().length < 2}>
                <Plus className="h-4 w-4" /> {tr('Añadir')}
              </Button>
            </form>
            {classError && <p className="mt-2 text-xs text-rose-300">{classError}</p>}
          </section>

          <section className="rounded-2xl border border-rose-500/25 bg-rose-500/5 p-4">
            <h2 className="text-sm font-bold text-rose-200">{tr('Zona de limpieza')}</h2>
            <p className="text-xs text-rose-200/70">
              {tr('Estas acciones afectan a todos los usuarios y no se pueden deshacer.')}
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {ACTIONS.map((a) => (
                <div
                  key={a.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">{a.title}</div>
                    <p className="mt-0.5 text-[11px] text-slate-400">{a.text}</p>
                  </div>
                  <Button variant="danger" size="xs" onClick={() => setConfirm(a)}>
                    {a.id === 'reset' ? <RotateCcw className="h-3 w-3" /> : <Trash2 className="h-3 w-3" />}
                    {a.id === 'reset' ? tr('Reiniciar') : tr('Borrar')}
                  </Button>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      <Modal
        open={Boolean(confirm)}
        onClose={() => !busy && setConfirm(null)}
        title={confirm?.title}
        subtitle={tr('Esta acción no se puede deshacer.')}
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setConfirm(null)} disabled={busy}>
              {tr('Cancelar')}
            </Button>
            <Button variant="danger" size="sm" onClick={runAction} loading={busy}>
              {tr('Confirmar')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-300">{confirm?.text}</p>
      </Modal>
    </div>
  );
}
