import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Database,
  Edit3,
  KeyRound,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getPedagogyMeta, PEDAGOGY_MODES, ROLE_META } from '../utils/formatters';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';

const EMPTY_FORM = {
  username: '',
  email: '',
  name: '',
  role: 'student',
  classGroup: '1º DAW',
  pedagogyMode: '',
};

export default function AdminPage() {
  const { user: currentUser, refreshMe } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  // Modals
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [savingUser, setSavingUser] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const flashSuccess = (msg) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getAdminUsers();
      setData(res);
    } catch (err) {
      setErrorMsg(err.message || 'No se pudieron cargar los datos de administración.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const users = data?.users || [];
  const stats = data?.stats || {};
  const system = data?.system || {};

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        String(u.name || '').toLowerCase().includes(q) ||
        String(u.username || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.classGroup || '').toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, search]);

  const openCreateModal = () => {
    setEditingUser(null);
    setForm(EMPTY_FORM);
    setUserModalOpen(true);
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    setForm({
      username: u.username || '',
      email: u.email || '',
      name: u.name || '',
      role: u.role || 'student',
      classGroup: u.classGroup || '1º DAW',
      pedagogyMode: u.pedagogyMode || '',
    });
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setSavingUser(true);
    setErrorMsg(null);
    try {
      if (editingUser) {
        await api.updateAdminUser(editingUser.id, {
          name: form.name.trim(),
          role: form.role,
          classGroup: form.classGroup.trim(),
          pedagogyMode: form.pedagogyMode || null,
        });
        flashSuccess(`Usuario "${form.name}" actualizado correctamente.`);
      } else {
        await api.createAdminUser({
          username: form.username.trim(),
          email: form.email.trim(),
          name: form.name.trim(),
          role: form.role,
          classGroup: form.classGroup.trim(),
        });
        flashSuccess(`Usuario "${form.name}" creado con éxito.`);
      }
      setUserModalOpen(false);
      await loadAdminData();
      if (editingUser && String(editingUser.id) === String(currentUser?.id)) {
        await refreshMe();
      }
    } catch (err) {
      setErrorMsg(err.message || 'No se pudo guardar el usuario.');
    } finally {
      setSavingUser(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await api.deleteAdminUser(deleteTarget.id);
      flashSuccess(`Usuario "${deleteTarget.name}" eliminado.`);
      setDeleteTarget(null);
      await loadAdminData();
    } catch (err) {
      setErrorMsg(err.message || 'No se pudo eliminar el usuario.');
    } finally {
      setDeleting(false);
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    setErrorMsg(null);
    try {
      await api.resetDemoData();
      setResetModalOpen(false);
      flashSuccess('Datos de demo reiniciados al estado inicial de presentación.');
      await Promise.all([loadAdminData(), refreshMe()]);
    } catch (err) {
      setErrorMsg(err.message || 'Error al reiniciar los datos de demo.');
    } finally {
      setResetting(false);
    }
  };

  const envChecklist = [
    {
      key: 'AUTH0_DOMAIN',
      desc: 'Dominio del tenant Auth0 (backend RS256)',
      ok: Boolean(system.auth0DomainConfigured ?? system.auth0Configured),
    },
    {
      key: 'AUTH0_AUDIENCE',
      desc: 'Identifier de la API en Auth0',
      ok: Boolean(system.auth0AudienceConfigured ?? system.auth0Configured),
    },
    { key: 'AUTH0_ROLE_CLAIM', desc: 'Claim RBAC (https://codementor.local/role)', ok: true },
    { key: 'VITE_AUTH0_DOMAIN', desc: 'Dominio Auth0 expuesto a Vite SPA', ok: Boolean(import.meta.env.VITE_AUTH0_DOMAIN) },
    { key: 'VITE_AUTH0_CLIENT_ID', desc: 'Client ID de la SPA en Auth0', ok: Boolean(import.meta.env.VITE_AUTH0_CLIENT_ID) },
    { key: 'OPENAI_API_KEY', desc: 'Clave API de OpenAI para tutor socrático real', ok: Boolean(system.openaiConfigured) },
    {
      key: 'DATABASE_URL',
      desc: 'Conexión PostgreSQL en Supabase (Session Pooler)',
      ok: Boolean(
        system.postgresConfigured ?? /postgres|supabase/i.test(String(system.dbEngine || ''))
      ),
    },
  ];

  if (loading && !data) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-slate-400">
        <Loader2 className="h-7 w-7 animate-spin text-fuchsia-400" />
        <span className="text-sm">Cargando consola de administración...</span>
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-[1600px] space-y-5 px-4 py-5 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              Consola de Administración
            </h1>
            <Badge tone="fuchsia">RBAC Admin</Badge>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Gestiona cuentas, roles de Auth0, estado del sistema y reinicio limpio de la demo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="danger" size="sm" onClick={() => setResetModalOpen(true)}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reiniciar datos de demo
          </Button>
          <Button variant="primary" size="sm" onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Nuevo usuario
          </Button>
        </div>
      </div>

      {/* Feedback alerts */}
      {errorMsg && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 animate-fade-in">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* System Overview Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Autenticación</span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-lg font-bold text-white">
            {system.authMode === 'auth0' ? 'Auth0 RS256' : 'Modo Demo Local'}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            {system.auth0Configured
              ? 'JWT verificados con Auth0'
              : 'Listo para activar en .env'}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Motor Mentor IA</span>
            <Sparkles className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-2 text-lg font-bold text-white">
            {system.aiMode === 'openai' ? 'OpenAI API' : 'IA Socrática Demo'}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Pedagogía global: {getPedagogyMeta(system.globalPedagogyMode).shortLabel}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Motor Base de Datos</span>
            <Database className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 font-mono text-sm font-bold text-white">
            {system.dbEngine || 'PostgreSQL (Supabase)'}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Node {system.nodeVersion || 'v22+'} ·{' '}
            {/postgres|supabase/i.test(String(system.dbEngine || ''))
              ? String(system.dbEngine).toLowerCase().includes('supabase')
                ? 'Supabase · Persistencia PostgreSQL en la nube'
                : 'Persistencia PostgreSQL'
              : 'Persistencia local'}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Usuarios por Rol</span>
            <Users className="h-4 w-4 text-fuchsia-400" />
          </div>
          <div className="mt-2 text-lg font-bold text-white">
            {stats.total ?? users.length} cuentas
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            {stats.admins ?? 0} admin · {stats.teachers ?? 0} prof · {stats.students ?? 0} alumnos
          </p>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid items-start gap-5 xl:grid-cols-12">
        {/* Users & Roles Table */}
        <div className="glass-panel overflow-hidden rounded-2xl xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 px-4 py-3.5">
            <div>
              <h2 className="text-sm font-bold text-white">Gestión de Usuarios y Roles</h2>
              <p className="text-[11px] text-slate-400">
                Crea usuarios, reasigna roles (admin / teacher / student) y edita grupos
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtrar usuario..."
                  className="w-44 rounded-lg border border-slate-700/80 bg-slate-900 py-1.5 pr-3 pl-8 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-400"
                />
              </div>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-indigo-400"
              >
                <option value="all">Todos los roles</option>
                <option value="admin">Administradores</option>
                <option value="teacher">Profesores</option>
                <option value="student">Alumnos</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800/90 bg-slate-900/70 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Usuario</th>
                  <th className="px-4 py-3">Rol</th>
                  <th className="px-4 py-3">Grupo</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredUsers.map((u) => {
                  const roleInfo = ROLE_META[u.role] || ROLE_META.student;
                  const isSelf = String(u.id) === String(currentUser?.id);

                  return (
                    <tr key={u.id} className="transition-colors hover:bg-slate-800/35">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-white">
                          {u.name}{' '}
                          {isSelf && (
                            <span className="ml-1 text-[10px] font-normal text-indigo-300">(Tú)</span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          @{u.username} · {u.email}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${roleInfo.badgeClass}`}
                        >
                          {roleInfo.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-300">
                        {u.classGroup || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge
                          tone={u.isSimulated ? 'slate' : 'emerald'}
                          className="whitespace-nowrap"
                        >
                          {u.isSimulated ? 'Simulado' : 'Cuenta real'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => openEditModal(u)}
                            title="Editar usuario"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Editar
                          </Button>
                          <Button
                            variant="danger"
                            size="xs"
                            disabled={isSelf}
                            onClick={() => setDeleteTarget(u)}
                            title={isSelf ? 'No puedes eliminar tu propia cuenta' : 'Eliminar'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Auth0 Integration Checklist */}
        <div className="space-y-5 xl:col-span-4">
          <div className="glass-panel rounded-2xl p-4">
            <div className="mb-3 flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                <KeyRound className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">Checklist Integración Auth0</h2>
                <p className="text-[11px] text-slate-400">
                  Variables en el archivo raíz <code className="text-indigo-300">.env</code>
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {envChecklist.map((item) => (
                <div
                  key={item.key}
                  className="flex items-start justify-between gap-2 rounded-xl border border-slate-800/85 bg-slate-900/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-semibold text-indigo-200">
                      {item.key}
                    </div>
                    <div className="text-[10px] text-slate-400">{item.desc}</div>
                  </div>
                  <Badge tone={item.ok ? 'emerald' : 'amber'} className="shrink-0">
                    {item.ok ? 'Listo' : 'Demo'}
                  </Badge>
                </div>
              ))}
            </div>

            <div className="mt-3.5 rounded-xl border border-indigo-500/25 bg-indigo-500/[0.07] p-3 text-[11px] leading-relaxed text-slate-300">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-indigo-300">
                <Cpu className="h-3.5 w-3.5" />
                Claim de rol RBAC
              </div>
              Configura la Post-Login Action en Auth0 para inyectar{' '}
              <code className="text-cyan-300">https://codementor.local/role</code> con valores{' '}
              <code className="text-fuchsia-300">admin</code>,{' '}
              <code className="text-cyan-300">teacher</code> o{' '}
              <code className="text-emerald-300">student</code>.
            </div>
          </div>

          <div className="glass-panel rounded-2xl border border-rose-500/25 p-4">
            <h3 className="text-sm font-bold text-white">Preparar Presentación / Hackathon</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Restaura la base de datos SQLite al estado inicial con los 4 perfiles reales, 6
              alumnos simulados, 3 retos en C y telemetría limpia.
            </p>
            <Button
              variant="danger"
              size="sm"
              className="mt-3 w-full"
              onClick={() => setResetModalOpen(true)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reiniciar datos de demo
            </Button>
          </div>
        </div>
      </div>

      {/* Create / Edit User Modal */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? `Editar usuario: ${editingUser.name}` : 'Crear nuevo usuario'}
        subtitle={
          editingUser
            ? 'Actualiza el rol RBAC, grupo o estilo pedagógico individual.'
            : 'Añade un nuevo perfil al directorio de CodeMentor C.'
        }
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setUserModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              form="admin-user-form"
              variant="primary"
              size="sm"
              loading={savingUser}
            >
              {editingUser ? 'Guardar cambios' : 'Crear usuario'}
            </Button>
          </>
        }
      >
        <form id="admin-user-form" onSubmit={handleSaveUser} className="space-y-3.5">
          {!editingUser && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Username *</label>
                <input
                  required
                  type="text"
                  value={form.username}
                  onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                  placeholder="ej: alumno3"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Email *</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="alumno3@codementor.local"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Nombre completo *</label>
            <input
              required
              type="text"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Ej: Marta Navarro"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Rol *</label>
              <select
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
              >
                <option value="student">Alumno (student)</option>
                <option value="teacher">Profesor (teacher)</option>
                <option value="admin">Administrador (admin)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Grupo / Clase</label>
              <input
                type="text"
                value={form.classGroup}
                onChange={(e) => setForm((f) => ({ ...f, classGroup: e.target.value }))}
                placeholder="1º DAW"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
              />
            </div>
          </div>

          {editingUser && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Pedagogía individual (opcional)
              </label>
              <select
                value={form.pedagogyMode}
                onChange={(e) => setForm((f) => ({ ...f, pedagogyMode: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
              >
                <option value="">Heredar modo global de la clase</option>
                {Object.values(PEDAGOGY_MODES).map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </form>
      </Modal>

      {/* Delete User Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Eliminar usuario"
        subtitle="Esta acción eliminará la cuenta y su actividad local en SQLite."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(null)}>
              Cancelar
            </Button>
            <Button variant="danger" size="sm" loading={deleting} onClick={handleDeleteUser}>
              Eliminar definitivamente
            </Button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-slate-300">
          ¿Seguro que deseas eliminar al usuario{' '}
          <strong className="text-white">{deleteTarget?.name}</strong> (
          <code className="text-indigo-300">@{deleteTarget?.username}</code>)?
        </p>
      </Modal>

      {/* Reset Demo Confirmation Modal */}
      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Reiniciar datos de demostración"
        subtitle="Ideal antes de una demo en directo con el jurado."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setResetModalOpen(false)}>
              Cancelar
            </Button>
            <Button variant="danger" size="sm" loading={resetting} onClick={handleResetDemo}>
              <RotateCcw className="h-3.5 w-3.5" />
              Sí, reiniciar demo
            </Button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-slate-300">
          Se restaurarán las 4 cuentas reales, los 6 alumnos simulados, los 3 retos de C, los chats
          iniciales y la pedagogía global al estado limpio de fábrica. ¿Continuar?
        </p>
      </Modal>
    </main>
  );
}
