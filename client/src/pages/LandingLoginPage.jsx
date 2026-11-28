import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Blocks,
  BrainCircuit,
  Code2,
  GraduationCap,
  KeyRound,
  Lock,
  Radio,
  ShieldCheck,
  Sparkles,
  Terminal,
  UserCheck,
  Users,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';

const DEMO_ACCOUNTS = [
  {
    username: 'admin',
    title: 'Administrador',
    persona: 'Control total del sistema',
    email: 'admin@codementor.local',
    password: 'Admin2024!',
    role: 'admin',
    tone: 'fuchsia',
    icon: ShieldCheck,
    accent: 'from-fuchsia-500/20 to-indigo-500/10 border-fuchsia-500/30 hover:border-fuchsia-400/60',
    highlights: 'Gestión de usuarios, roles Auth0, estado del servidor y reinicio de demo.',
  },
  {
    username: 'profe',
    title: 'Profesor',
    persona: 'Panel de aula en tiempo real',
    email: 'profe@codementor.local',
    password: 'Profe2024!',
    role: 'teacher',
    tone: 'cyan',
    icon: Users,
    accent: 'from-cyan-500/20 to-indigo-500/10 border-cyan-500/30 hover:border-cyan-400/60',
    highlights: 'Radar de errores, estados 🟢🟡🔴 en vivo, control pedagógico y pistas directas.',
  },
  {
    username: 'alumno1',
    title: 'Alumno 1 — Alex',
    persona: 'Estudiante 1º DAW',
    email: 'alumno1@codementor.local',
    password: 'Alumno2024!',
    role: 'student',
    tone: 'indigo',
    icon: GraduationCap,
    accent: 'from-indigo-500/20 to-violet-500/10 border-indigo-500/30 hover:border-indigo-400/60',
    highlights: 'Editor visual drag & drop, código C sincronizado y tutor IA socrático.',
  },
  {
    username: 'alumno2',
    title: 'Alumno 2 — Sofía',
    persona: 'Estudiante 1º DAW',
    email: 'alumno2@codementor.local',
    password: 'Alumno2024!',
    role: 'student',
    tone: 'emerald',
    icon: UserCheck,
    accent: 'from-emerald-500/20 to-cyan-500/10 border-emerald-500/30 hover:border-emerald-400/60',
    highlights: 'Ideal para probar en una segunda pestaña y ver telemetría en vivo en el panel.',
  },
];

export default function LandingLoginPage() {
  const { isDemoMode, authError, loginWithAuth0, loginAsDemoUser } = useAuth();
  const [loggingInUser, setLoggingInUser] = useState(null);
  const [health, setHealth] = useState(null);

  useEffect(() => {
    let mounted = true;
    api
      .health()
      .then((res) => {
        if (mounted) setHealth(res);
      })
      .catch(() => {
        if (mounted) setHealth({ status: 'offline' });
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleDemoLogin = async (username) => {
    setLoggingInUser(username);
    try {
      await loginAsDemoUser(username);
    } finally {
      setLoggingInUser(null);
    }
  };

  return (
    <div className="bg-ide-grid relative min-h-screen overflow-hidden px-4 py-10 sm:px-6 lg:px-8">
      {/* Ambient glows */}
      <div className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[720px] -translate-x-1/2 rounded-full bg-indigo-600/15 blur-3xl" />
      <div className="pointer-events-none absolute right-0 bottom-0 h-80 w-80 rounded-full bg-cyan-500/10 blur-3xl" />

      <div className="relative mx-auto max-w-6xl">
        {/* Top bar */}
        <div className="mb-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 shadow-lg shadow-indigo-500/30">
              <Terminal className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-white">
                CodeMentor <span className="text-indigo-400">C</span>
              </span>
              <p className="text-[11px] text-slate-400">Plataforma Educativa de Lógica en C</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDemoMode ? (
              <Badge tone="amber" dot pulse>
                Modo Demo Activo (Auth0 listo en .env)
              </Badge>
            ) : (
              <Badge tone="emerald" dot pulse>
                Auth0 Universal Login Activo
              </Badge>
            )}
            <Badge
              tone={health?.status === 'ok' ? 'emerald' : 'slate'}
              dot={health?.status === 'ok'}
            >
              {health?.status === 'ok'
                ? `Backend API listo (${health.aiMode === 'openai' ? 'OpenAI' : 'IA Demo'})`
                : 'Comprobando API...'}
            </Badge>
          </div>
        </div>

        {/* Hero Section */}
        <div className="mb-10 grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Powered by Auth0 &amp; IA Socrática en Tiempo Real</span>
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
              Aprende lógica en{' '}
              <span className="bg-gradient-to-r from-indigo-400 via-cyan-300 to-violet-400 bg-clip-text text-transparent">
                C sin miedo a la sintaxis
              </span>
            </h1>

            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Construye algoritmos arrastrando bloques visuales, observa al instante su traducción
              real a código C con resaltado sincronizado y recibe guía de un mentor socrático que
              nunca regala la solución.
            </p>

            {/* 3 key pillars */}
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3">
                <Blocks className="mb-2 h-4 w-4 text-indigo-400" />
                <div className="text-xs font-semibold text-white">Bloques ↔ Código C</div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Resaltado bidireccional línea a línea al pasar el cursor.
                </p>
              </div>
              <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3">
                <BrainCircuit className="mb-2 h-4 w-4 text-cyan-400" />
                <div className="text-xs font-semibold text-white">IA Socrática</div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  3 estilos: Analogías, Socrático paso a paso y Memoria C.
                </p>
              </div>
              <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3">
                <Radio className="mb-2 h-4 w-4 text-emerald-400" />
                <div className="text-xs font-semibold text-white">Pulso del Aula</div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Detecta 🟢 Razonando, 🟡 Atascado y 🔴 A voleo en vivo.
                </p>
              </div>
            </div>
          </div>

          {/* IDE visual preview snippet */}
          <div className="lg:col-span-5">
            <div className="glass-panel overflow-hidden rounded-2xl border border-slate-700/60">
              <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/80 px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
                  <span className="ml-2 font-mono text-[11px] text-slate-400">
                    guardia_acceso.c
                  </span>
                </div>
                <Badge tone="indigo">Reto #1 · = vs ==</Badge>
              </div>
              <div className="space-y-1 p-4 font-mono text-xs leading-relaxed">
                <div className="text-slate-500">
                  <span className="mr-3 select-none">1</span>
                  <span className="text-sky-400">const char*</span>{' '}
                  <span className="text-blue-400">verificar_acceso</span>(
                  <span className="text-sky-400">int</span> codigo) {'{'}
                </div>
                <div className="code-line-active -mx-4 flex items-center justify-between px-4 py-1">
                  <div>
                    <span className="mr-3 select-none text-indigo-300">2</span>
                    <span className="pl-3 text-purple-400">if</span> (codigo{' '}
                    <span className="rounded bg-indigo-500/30 px-1.5 py-0.5 font-bold text-indigo-200 ring-1 ring-indigo-400/50">
                      ==
                    </span>{' '}
                    <span className="text-orange-400">1234</span>) {'{'}
                  </div>
                  <span className="font-sans text-[10px] font-medium text-indigo-300">
                    ← bloque activo
                  </span>
                </div>
                <div>
                  <span className="mr-3 select-none text-slate-600">3</span>
                  <span className="pl-7 text-purple-400">return</span>{' '}
                  <span className="text-emerald-400">&quot;ACCESO CONCEDIDO&quot;</span>;
                </div>
                <div>
                  <span className="mr-3 select-none text-slate-600">4</span>
                  <span className="pl-3">{'}'} </span>
                  <span className="text-purple-400">else</span> {'{'}
                </div>
                <div>
                  <span className="mr-3 select-none text-slate-600">5</span>
                  <span className="pl-7 text-purple-400">return</span>{' '}
                  <span className="text-emerald-400">&quot;ACCESO DENEGADO&quot;</span>;
                </div>
                <div className="text-slate-500">
                  <span className="mr-3 select-none">6</span>
                  {'}'}
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-slate-800/80 bg-slate-950/60 px-4 py-2.5 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5 text-emerald-300">
                  <Code2 className="h-3.5 w-3.5" /> 4/4 casos superados (incl. casos límite)
                </span>
                <span className="text-indigo-300">🟢 Razonando</span>
              </div>
            </div>
          </div>
        </div>

        {/* Auth error banner */}
        {authError && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200 animate-fade-in">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <p className="font-semibold">Error de autenticación o conexión</p>
              <p className="mt-0.5 text-xs text-rose-200/85">{authError}</p>
            </div>
          </div>
        )}

        {/* Auth0 Mode OR Demo Mode Selector */}
        {!isDemoMode ? (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="glass-panel flex flex-col justify-between rounded-2xl p-6 lg:col-span-5">
              <div>
                <Badge tone="emerald" dot>
                  Auth0 RBAC Activado
                </Badge>
                <h2 className="mt-3 text-xl font-bold text-white">Acceso con Auth0</h2>
                <p className="mt-2 text-sm text-slate-300">
                  Inicia sesión mediante Universal Login. Tu rol (
                  <code className="text-indigo-300">admin</code>,{' '}
                  <code className="text-cyan-300">teacher</code> o{' '}
                  <code className="text-emerald-300">student</code>) se verifica automáticamente en
                  el JWT emitido por Auth0.
                </p>
              </div>
              <div className="mt-6">
                <Button size="lg" className="w-full" onClick={loginWithAuth0}>
                  <Lock className="h-4 w-4" />
                  Iniciar sesión con Auth0
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <p className="mt-2.5 text-center text-[11px] text-slate-400">
                  Redirección segura con PKCE + validación RS256 en el backend.
                </p>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-6 lg:col-span-7">
              <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
                <KeyRound className="h-4 w-4 text-indigo-400" />
                <span>Cuentas configuradas por rol</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((acc) => {
                  const Icon = acc.icon;
                  return (
                    <div
                      key={acc.username}
                      className="rounded-xl border border-slate-800/90 bg-slate-900/65 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Icon className="h-4 w-4 text-indigo-300" />
                          <span className="text-xs font-semibold text-white">{acc.title}</span>
                        </div>
                        <Badge tone={acc.tone}>{acc.role}</Badge>
                      </div>
                      <div className="mt-2 space-y-0.5 font-mono text-[11px] text-slate-400">
                        <div>{acc.email}</div>
                        <div className="text-slate-500">Clave: {acc.password}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="glass-panel rounded-2xl p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white">
                  Acceso rápido por rol (Modo Demo Local)
                </h2>
                <p className="text-xs text-slate-400">
                  Selecciona cualquier perfil para entrar con un clic. Auth0 se activa
                  automáticamente al añadir tus claves en <code className="text-indigo-300">.env</code>.
                </p>
              </div>
              <Badge tone="amber" dot>
                Modo Demo Activo (Auth0 listo en .env)
              </Badge>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {DEMO_ACCOUNTS.map((acc) => {
                const Icon = acc.icon;
                const isBusy = loggingInUser === acc.username;
                return (
                  <div
                    key={acc.username}
                    className={`group flex flex-col justify-between rounded-2xl border bg-gradient-to-b p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl ${acc.accent}`}
                  >
                    <div>
                      <div className="mb-3 flex items-center justify-between">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900/80 ring-1 ring-white/10">
                          <Icon className="h-4 w-4 text-white" />
                        </div>
                        <Badge tone={acc.tone}>{acc.role}</Badge>
                      </div>

                      <h3 className="text-sm font-bold text-white">{acc.title}</h3>
                      <p className="text-[11px] font-medium text-slate-300">{acc.persona}</p>
                      <p className="mt-2 text-xs leading-relaxed text-slate-400">
                        {acc.highlights}
                      </p>

                      <div className="mt-3 rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-2 font-mono text-[10px] text-slate-400">
                        <div className="truncate text-slate-300">{acc.email}</div>
                        <div className="mt-0.5 text-slate-500">Pass: {acc.password}</div>
                      </div>
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      loading={isBusy}
                      disabled={Boolean(loggingInUser) && !isBusy}
                      onClick={() => handleDemoLogin(acc.username)}
                      className="mt-4 w-full justify-between"
                    >
                      <span>Entrar ahora</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
