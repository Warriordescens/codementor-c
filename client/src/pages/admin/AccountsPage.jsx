import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Lock, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { getInitials, ROLE_META } from '../../utils/formatters';
import { t as tr } from '../../i18n';

const fieldClass =
  'w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-400/70';
const ROLE_TONE = { admin: 'fuchsia', teacher: 'cyan', student: 'indigo' };
const ROLE_FILTERS = [
  ['all', 'Todos'],
  ['student', 'Alumnos'],
  ['teacher', 'Profesores'],
  ['admin', 'Admins'],
];

function Field({ label, children, error, hint }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-300">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-[11px] text-rose-300">{error}</span> : hint ? <span className="mt-1 block text-[11px] text-slate-500">{hint}</span> : null}
    </label>
  );
}

function AccountModal({ account, classes, isSelf, onClose, onSaved }) {
  const editing = Boolean(account);
  const [form, setForm] = useState({
    role: account?.role || 'student',
    name: account?.name || '',
    username: account?.username || '',
    password: '',
    classGroup: account?.classGroup && account.role !== 'admin' ? account.classGroup : classes[0]?.code || '1º DAW',
  });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    setSaving(true);
    setErrors({});
    setError(null);
    try {
      if (editing) {
        const payload = { name: form.name.trim() };
        if (!isSelf) payload.role = form.role;
        if (form.role !== 'admin') payload.classGroup = form.classGroup;
        if (form.password) payload.password = form.password;
        await api.updateAdminUser(account.id, payload);
      } else {
        await api.createAdminUser({
          role: form.role,
          name: form.name.trim(),
          username: form.username.trim(),
          password: form.password,
          ...(form.role !== 'admin' ? { classGroup: form.classGroup } : {}),
        });
      }
      onSaved(editing ? tr('Cuenta actualizada.') : tr('Cuenta creada.'));
    } catch (err) {
      const details = err.data?.details;
      if (Array.isArray(details)) {
        setErrors(Object.fromEntries(details.map((d) => [d.path, d.message])));
      } else if (err.data?.field) {
        setErrors({ [err.data.field]: err.message });
      } else {
        setError(err.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const roleOptions = editing
    ? isSelf
      ? ['admin']
      : ['student', 'teacher']
    : ['student', 'teacher', 'admin'];

  return (
    <Modal
      open
      onClose={() => !saving && onClose()}
      title={editing ? `Editar: ${account.name}` : tr('Nueva cuenta')}
      subtitle={editing ? `@${account.username}` : tr('El usuario podrá entrar con este usuario y contraseña.')}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            {tr('Cancelar')}
          </Button>
          <Button size="sm" onClick={save} loading={saving}>
            {editing ? tr('Guardar cambios') : tr('Crear cuenta')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={tr('Tipo de cuenta')} error={errors.role}>
          <div className="grid grid-cols-3 gap-2">
            {roleOptions.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setForm((f) => ({ ...f, role: r }))}
                className={`cursor-pointer rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                  form.role === r ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-100' : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
                }`}
              >
                {ROLE_META[r]?.shortLabel || r}
              </button>
            ))}
          </div>
        </Field>
        <Field label={tr('Nombre completo')} error={errors.name}>
          <input className={fieldClass} value={form.name} onChange={set('name')} />
        </Field>
        {!editing && (
          <Field label={tr('Usuario')} error={errors.username} hint={tr('Letras, números, punto, guion o guion bajo.')}>
            <input className={fieldClass} value={form.username} onChange={set('username')} autoComplete="off" />
          </Field>
        )}
        {form.role !== 'admin' && (
          <Field label={tr('Clase')} error={errors.classGroup}>
            <select className={fieldClass} value={form.classGroup} onChange={set('classGroup')}>
              {classes.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field
          label={editing ? tr('Nueva contraseña (opcional)') : 'Contraseña'}
          error={errors.password}
          hint={editing ? tr('Déjala vacía para no cambiarla.') : tr('Mínimo 6 caracteres.')}
        >
          <input type="password" className={fieldClass} value={form.password} onChange={set('password')} autoComplete="new-password" />
        </Field>
        {error && <p className="text-xs text-rose-300">{error}</p>}
      </div>
    </Modal>
  );
}

export default function AccountsPage() {
  const { user: me, refreshMe } = useAuth();
  const [data, setData] = useState(null);
  const [classes, setClasses] = useState([]);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(undefined); // undefined = cerrado, null = nueva cuenta
  const [deleting, setDeleting] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [users, m] = await Promise.all([api.getAdminUsers(), api.getMaintenance()]);
      setData(users);
      setClasses(m.classes || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const flash = (text) => {
    setNotice(text);
    setTimeout(() => setNotice(null), 4000);
  };

  const users = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.users || []).filter(
      (u) => (filter === 'all' || u.role === filter) && (!q || `${u.name} ${u.username} ${u.classGroup}`.toLowerCase().includes(q))
    );
  }, [data, filter, query]);

  const confirmDelete = async () => {
    setDeletingBusy(true);
    try {
      await api.deleteAdminUser(deleting.id);
      setDeleting(null);
      flash(tr('Cuenta eliminada.'));
      load();
    } catch (err) {
      setError(err.message);
      setDeleting(null);
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{tr('Cuentas')}</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            {tr('Crea cuentas de alumnos, profesores y administradores. Puedes modificar alumnos, profesores y tu propia cuenta.')}
          </p>
        </div>
        <Button size="sm" onClick={() => setEditing(null)}>
          <Plus className="h-4 w-4" /> {tr('Nueva cuenta')}
        </Button>
      </div>

      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            [tr('Total'), data.stats.total],
            [tr('Alumnos'), data.stats.students],
            [tr('Profesores'), data.stats.teachers],
            [tr('Admins'), data.stats.admins],
          ].map(([label, n]) => (
            <div key={label} className="glass-panel rounded-2xl p-4">
              <div className="text-xs text-slate-400">{label}</div>
              <div className="mt-1 text-2xl font-bold text-white">{n}</div>
            </div>
          ))}
        </div>
      )}

      {notice && <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">{notice}</div>}
      {error && <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</div>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {ROLE_FILTERS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium ${
                filter === id ? 'bg-indigo-500/20 text-indigo-100 ring-1 ring-indigo-500/40' : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr('Buscar...')}
            className="w-full rounded-xl border border-slate-800 bg-slate-950/60 py-2 pr-3 pl-8 text-xs text-white outline-none placeholder:text-slate-500 focus:border-indigo-500/60"
          />
        </div>
      </div>

      {!data ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
        </div>
      ) : (
        <div className="glass-panel overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-slate-800/80 text-[11px] tracking-wide text-slate-400 uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">{tr('Cuenta')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Rol')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Clase')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Acceso')}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {users.map((u) => {
                const isSelf = u.id === me?.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold text-white avatar-soft" style={{ backgroundColor: u.avatarColor }}>
                          {getInitials(u.name)}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-100">
                            {u.name} {isSelf && <span className="text-xs font-normal text-indigo-300">{tr('(tú)')}</span>}
                          </div>
                          <div className="text-[11px] text-slate-500">@{u.username}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={ROLE_TONE[u.role]}>{ROLE_META[u.role]?.shortLabel || u.role}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-300">{u.role === 'admin' ? '—' : u.classGroup}</td>
                    <td className="px-4 py-2.5 text-xs">
                      {u.isSimulated ? (
                        <span className="text-slate-500">{tr('Simulado (sin acceso)')}</span>
                      ) : u.hasPassword ? (
                        <span className="text-emerald-300">{tr('Con contraseña')}</span>
                      ) : (
                        <span className="text-amber-300">{tr('Sin contraseña')}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1">
                        {u.editable ? (
                          <>
                            <button type="button" onClick={() => setEditing(u)} title={tr('Editar')} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white">
                              <Pencil className="h-4 w-4" />
                            </button>
                            {!isSelf && (
                              <button type="button" onClick={() => setDeleting(u)} title={tr('Eliminar')} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300">
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </>
                        ) : (
                          <span title={tr('Las cuentas de otros administradores no se pueden modificar')} className="p-1.5 text-slate-600">
                            <Lock className="h-4 w-4" />
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing !== undefined && (
        <AccountModal
          account={editing}
          classes={classes}
          isSelf={editing?.id === me?.id}
          onClose={() => setEditing(undefined)}
          onSaved={(msg) => {
            if (editing?.id === me?.id) refreshMe();
            setEditing(undefined);
            flash(msg);
            load();
          }}
        />
      )}

      <Modal
        open={Boolean(deleting)}
        onClose={() => !deletingBusy && setDeleting(null)}
        title={tr('Eliminar cuenta')}
        subtitle={tr('Se borrarán también sus entregas, notas y mensajes. No se puede deshacer.')}
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setDeleting(null)} disabled={deletingBusy}>
              {tr('Cancelar')}
            </Button>
            <Button variant="danger" size="sm" onClick={confirmDelete} loading={deletingBusy}>
              {tr('Eliminar')}
            </Button>
          </>
        }
      >
        {deleting && (
          <p className="text-sm text-slate-300">
            {tr('¿Seguro que quieres eliminar a')} <strong className="text-white">{deleting.name}</strong> (@{deleting.username})?
          </p>
        )}
      </Modal>
    </div>
  );
}
