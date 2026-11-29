import { useState } from 'react';
import { AlertCircle, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AuthLayout, { FormField } from '../components/auth/AuthLayout';
import { inputClass } from '../components/auth/formStyles';
import Button from '../components/ui/Button';
import { t as tr } from '../i18n';

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(username.trim(), password);
      window.location.hash = '#/';
    } catch (err) {
      setError(err.message || tr('No se pudo iniciar sesión.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div className="glass-panel rounded-2xl p-6 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight text-white">{tr('Iniciar sesión')}</h1>
        <p className="mt-1 text-sm text-slate-400">{tr('Entra con tu usuario y contraseña.')}</p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <FormField label={tr('Usuario')}>
            <input
              className={inputClass}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoFocus
              required
            />
          </FormField>
          <FormField label={tr('Contraseña')}>
            <input
              type="password"
              className={inputClass}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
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
            {!loading && <LogIn className="h-4 w-4" />}
            {tr('Entrar')}
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-400">
          {tr('¿No tienes cuenta?')}{' '}
          <a href="#/registro" className="font-semibold text-indigo-300 hover:text-indigo-200">
            {tr('Crear cuenta')}
          </a>
        </p>
      </div>
    </AuthLayout>
  );
}
