import { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, GraduationCap, KeyRound, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import AuthLayout, { FormField } from '../components/auth/AuthLayout';
import { inputClass } from '../components/auth/formStyles';
import Button from '../components/ui/Button';
import { t as tr } from '../i18n';

const ACCOUNT_TYPES = [
  {
    role: 'student',
    title: tr('Alumno'),
    text: tr('Haz actividades, consulta tus notas y habla con tu profesor.'),
    icon: GraduationCap,
    tone: 'border-indigo-500/30 hover:border-indigo-400/70 text-indigo-300',
  },
  {
    role: 'teacher',
    title: tr('Profesor'),
    text: tr('Crea y publica tareas, pon notas y sigue a tus alumnos.'),
    icon: Users,
    tone: 'border-cyan-500/30 hover:border-cyan-400/70 text-cyan-300',
    needsCode: true,
  },
  {
    role: 'admin',
    title: tr('Administrador'),
    text: tr('Gestiona cuentas y el mantenimiento de la plataforma.'),
    icon: ShieldCheck,
    tone: 'border-fuchsia-500/30 hover:border-fuchsia-400/70 text-fuchsia-300',
    needsCode: true,
  },
];

export default function RegisterPage() {
  const { register } = useAuth();
  const [accountType, setAccountType] = useState(null);
  const [form, setForm] = useState({
    name: '',
    username: '',
    password: '',
    confirm: '',
    roleCode: '',
    classGroup: '',
  });
  const [classrooms, setClassrooms] = useState([]);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api
      .getClassrooms()
      .then((data) => {
        const list = data?.classrooms || [];
        setClassrooms(list);
        if (list[0]) setForm((f) => ({ ...f, classGroup: f.classGroup || list[0].code }));
      })
      .catch(() => setClassrooms([]));
  }, []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    if (form.password !== form.confirm) {
      setFieldErrors({ confirm: tr('Las contraseñas no coinciden.') });
      return;
    }

    setLoading(true);
    try {
      await register({
        role: accountType.role,
        name: form.name.trim(),
        username: form.username.trim(),
        password: form.password,
        roleCode: accountType.needsCode ? form.roleCode : '',
        classGroup: accountType.role === 'admin' ? undefined : form.classGroup || undefined,
      });
      window.location.hash = '#/';
    } catch (err) {
      const details = err.data?.details;
      if (Array.isArray(details) && details.length) {
        const map = {};
        for (const d of details) map[d.path] = d.message;
        setFieldErrors(map);
        setError(tr('Revisa los campos marcados.'));
      } else if (err.data?.field) {
        setFieldErrors({ [err.data.field]: err.message });
      } else {
        setError(err.message || tr('No se pudo crear la cuenta.'));
      }
    } finally {
      setLoading(false);
    }
  };

  // Paso 1: tipo de cuenta
  if (!accountType) {
    return (
      <AuthLayout wide>
        <div className="glass-panel rounded-2xl p-6 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-white">Create account</h1>
          <p className="mt-1 text-sm text-slate-400">{tr('¿Qué tipo de cuenta quieres crear?')}</p>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {ACCOUNT_TYPES.map((type) => {
              const Icon = type.icon;
              return (
                <button
                  key={type.role}
                  type="button"
                  onClick={() => setAccountType(type)}
                  className={`cursor-pointer rounded-2xl border bg-slate-900/60 p-4 text-left transition hover:bg-slate-800/60 ${type.tone}`}
                >
                  <Icon className="mb-3 h-6 w-6" />
                  <div className="text-sm font-bold text-white">{type.title}</div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">{type.text}</p>
                  {type.needsCode && (
                    <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-amber-300/90">
                      <KeyRound className="h-3 w-3" /> {tr('Requiere contraseña de acceso')}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          <p className="mt-6 text-center text-xs text-slate-400">
            {tr('¿Ya tienes cuenta?')}{' '}
            <a href="#/login" className="font-semibold text-indigo-300 hover:text-indigo-200">
              Log in
            </a>
          </p>
        </div>
      </AuthLayout>
    );
  }

  // Paso 2: datos de la cuenta
  const Icon = accountType.icon;
  return (
    <AuthLayout>
      <div className="glass-panel rounded-2xl p-6 sm:p-8">
        <button
          type="button"
          onClick={() => {
            setAccountType(null);
            setError(null);
            setFieldErrors({});
          }}
          className="mb-4 inline-flex cursor-pointer items-center gap-1 text-xs text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {tr('Cambiar tipo de cuenta')}
        </button>

        <div className="flex items-center gap-2.5">
          <Icon className={`h-6 w-6 ${accountType.tone.split(' ').pop()}`} />
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {tr('Cuenta de')} {accountType.title.toLowerCase()}
          </h1>
        </div>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          {accountType.needsCode && (
            <FormField
              label={tr('Contraseña de acceso de {0}', [accountType.title.toLowerCase()])}
              hint={tr('Te la facilita el centro o el equipo de CodeMentor C.')}
              error={fieldErrors.roleCode}
            >
              <input
                type="password"
                className={inputClass}
                value={form.roleCode}
                onChange={set('roleCode')}
                autoComplete="off"
                required
              />
            </FormField>
          )}

          <FormField label={tr('Nombre completo')} error={fieldErrors.name}>
            <input className={inputClass} value={form.name} onChange={set('name')} autoComplete="name" required />
          </FormField>

          <FormField
            label={tr('Usuario')}
            hint={tr('Letras, números, punto, guion o guion bajo (3-32 caracteres).')}
            error={fieldErrors.username}
          >
            <input
              className={inputClass}
              value={form.username}
              onChange={set('username')}
              autoComplete="username"
              required
            />
          </FormField>

          {accountType.role !== 'admin' && classrooms.length > 0 && (
            <FormField label={tr('Clase')} error={fieldErrors.classGroup}>
              <select className={inputClass} value={form.classGroup} onChange={set('classGroup')}>
                {classrooms.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FormField>
          )}

          <FormField label={tr('Contraseña')} hint={tr('Mínimo 6 caracteres.')} error={fieldErrors.password}>
            <input
              type="password"
              className={inputClass}
              value={form.password}
              onChange={set('password')}
              autoComplete="new-password"
              required
            />
          </FormField>

          <FormField label={tr('Repite la contraseña')} error={fieldErrors.confirm}>
            <input
              type="password"
              className={inputClass}
              value={form.confirm}
              onChange={set('confirm')}
              autoComplete="new-password"
              required
            />
          </FormField>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <Button type="submit" size="lg" className="w-full" loading={loading}>
            {!loading && <UserPlus className="h-4 w-4" />}
            {tr('Crear cuenta')}
          </Button>
        </form>
      </div>
    </AuthLayout>
  );
}
